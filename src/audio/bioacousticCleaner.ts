import type { CapaClasificada, VentanaAcustica } from '../types/bioacustica';
import { HOP_SAMPLES, TARGET_SAMPLE_RATE, WINDOW_SAMPLES } from './audioDecoder';

const FFT_SIZE = 2048;
const BIN_HZ = TARGET_SAMPLE_RATE / FFT_SIZE; // 23.4375 Hz
const MIN_BIN = 2; // ~47 Hz
const MAX_BIN = 512; // 12.000 Hz
const NUM_BINS = MAX_BIN - MIN_BIN + 1; // 511 bins
const GRAVES_END_BIN = 18;
const MEDIOS_END_BIN = 85;

// Tablas FFT/IFFT Radix-2 precalculadas
const BIT_REV = new Uint16Array(FFT_SIZE);
const COS_TABLE = new Float32Array(FFT_SIZE >> 1);
const SIN_TABLE = new Float32Array(FFT_SIZE >> 1);
const HANN_ANALYSIS = new Float32Array(WINDOW_SAMPLES);
const HANN_STFT = new Float32Array(FFT_SIZE);

(function initTables() {
  const bits = Math.log2(FFT_SIZE);
  for (let i = 0; i < FFT_SIZE; i++) {
    let rev = 0;
    let x = i;
    for (let b = 0; b < bits; b++) {
      rev = (rev << 1) | (x & 1);
      x >>= 1;
    }
    BIT_REV[i] = rev;
  }
  for (let i = 0; i < FFT_SIZE >> 1; i++) {
    const angle = (-2 * Math.PI * i) / FFT_SIZE;
    COS_TABLE[i] = Math.cos(angle);
    SIN_TABLE[i] = Math.sin(angle);
  }
  for (let n = 0; n < WINDOW_SAMPLES; n++) {
    HANN_ANALYSIS[n] = 0.5 * (1 - Math.cos((2 * Math.PI * n) / Math.max(1, WINDOW_SAMPLES - 1)));
  }
  for (let n = 0; n < FFT_SIZE; n++) {
    HANN_STFT[n] = 0.5 * (1 - Math.cos((2 * Math.PI * n) / FFT_SIZE));
  }
})();

function fftRadix2(re: Float32Array, im: Float32Array, inverse = false) {
  for (let i = 0; i < FFT_SIZE; i++) {
    const j = BIT_REV[i];
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
  }

  const sign = inverse ? -1 : 1;
  for (let size = 2; size <= FFT_SIZE; size <<= 1) {
    const halfSize = size >> 1;
    const tableStep = FFT_SIZE / size;
    for (let i = 0; i < FFT_SIZE; i += size) {
      let k = 0;
      for (let j = i; j < i + halfSize; j++) {
        const l = j + halfSize;
        const c = COS_TABLE[k];
        const s = SIN_TABLE[k] * sign;
        const tRe = re[l] * c - im[l] * s;
        const tIm = re[l] * s + im[l] * c;
        re[l] = re[j] - tRe;
        im[l] = im[j] - tIm;
        re[j] += tRe;
        im[j] += tIm;
        k += tableStep;
      }
    }
  }

  if (inverse) {
    const invN = 1 / FFT_SIZE;
    for (let i = 0; i < FFT_SIZE; i++) {
      re[i] *= invN;
      im[i] *= invN;
    }
  }
}

export interface CacheEspectralPasaje {
  numFrames: number;
  /** Magnitudes crudas [frame * NUM_BINS + binOffset] */
  magnitudes: Float32Array;
  /** Piso de ruido (percentil 20 por bin de frecuencia) */
  noiseFloor20: Float32Array;
  /** Amplitud RMS cruda por micro-ventana */
  rmsRaw: Float32Array;
  /** Percentil 98 de RMS para normalizar escala */
  rmsP98: number;
  /** Percentil 98 de energía espectral cruda */
  fftEnergyP98: number;
  /** Límites robustos de ejes en el paisaje crudo para mantener consistencia espacial */
  axisStats: {
    xMed: number;
    xSpan: number;
    yMed: number;
    ySpan: number;
    zMed: number;
    zSpan: number;
  };
}

function calcularPercentil(arr: Float32Array | number[], p: number): number {
  const sorted = Array.from(arr).sort((a, b) => a - b);
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * p)));
  return sorted[idx];
}

function statsEje(valores: number[]): { med: number; span: number } {
  if (valores.length === 0) return { med: 0, span: 1 };
  const sorted = [...valores].sort((a, b) => a - b);
  const p04 = sorted[Math.floor((sorted.length - 1) * 0.04)];
  const p50 = sorted[Math.floor((sorted.length - 1) * 0.5)];
  const p96 = sorted[Math.floor((sorted.length - 1) * 0.96)];
  return { med: p50, span: Math.max(1e-5, (p96 - p04) * 0.5) };
}

/**
 * Extrae y cachea el espectrograma de micro-ventanas (30 ms) junto al piso de ruido
 * (percentil 20 por bin de frecuencia) para permitir limpieza instantánea al mover el slider.
 */
export function construirCacheEspectral(buffer: AudioBuffer): CacheEspectralPasaje {
  const mono = new Float32Array(buffer.length);
  const ch0 = buffer.getChannelData(0);
  if (buffer.numberOfChannels > 1) {
    const ch1 = buffer.getChannelData(1);
    for (let i = 0; i < buffer.length; i++) {
      mono[i] = 0.5 * (ch0[i] + ch1[i]);
    }
  } else {
    mono.set(ch0);
  }

  // Remuestrear linealmente solo si sampleRate difiere de 48 kHz
  let signal48k = mono;
  if (Math.abs(buffer.sampleRate - TARGET_SAMPLE_RATE) > 10) {
    const targetLen = Math.max(WINDOW_SAMPLES, Math.round((mono.length * TARGET_SAMPLE_RATE) / buffer.sampleRate));
    signal48k = new Float32Array(targetLen);
    const ratio = (mono.length - 1) / Math.max(1, targetLen - 1);
    for (let i = 0; i < targetLen; i++) {
      const pos = i * ratio;
      const i0 = Math.floor(pos);
      const i1 = Math.min(mono.length - 1, i0 + 1);
      const frac = pos - i0;
      signal48k[i] = mono[i0] * (1 - frac) + mono[i1] * frac;
    }
  }

  const numFrames = Math.max(
    1,
    Math.floor((signal48k.length - WINDOW_SAMPLES) / HOP_SAMPLES) + 1,
  );
  const magnitudes = new Float32Array(numFrames * NUM_BINS);
  const rmsRaw = new Float32Array(numFrames);
  const fftEnergies = new Float32Array(numFrames);

  const re = new Float32Array(FFT_SIZE);
  const im = new Float32Array(FFT_SIZE);
  const prevNorm = new Float32Array(NUM_BINS);

  const rawX: number[] = [];
  const rawY: number[] = [];
  const rawZ: number[] = [];

  for (let f = 0; f < numFrames; f++) {
    const start = f * HOP_SAMPLES;
    re.fill(0);
    im.fill(0);
    let sumSq = 0;

    for (let n = 0; n < WINDOW_SAMPLES; n++) {
      const s = start + n < signal48k.length ? signal48k[start + n] : 0;
      sumSq += s * s;
      re[n] = s * HANN_ANALYSIS[n];
    }
    const rms = Math.sqrt(sumSq / WINDOW_SAMPLES);
    rmsRaw[f] = rms;

    fftRadix2(re, im, false);

    let sumMag = 0;
    let sumFreqMag = 0;
    const baseOffset = f * NUM_BINS;

    for (let b = 0; b < NUM_BINS; b++) {
      const k = MIN_BIN + b;
      const m = Math.hypot(re[k], im[k]);
      magnitudes[baseOffset + b] = m;
      sumMag += m;
      sumFreqMag += k * BIN_HZ * m;
    }

    const safeSum = Math.max(1e-8, sumMag);
    const cent = sumFreqMag / safeSum;
    let varSum = 0;
    let fluxSq = 0;
    let sqRaw = 0;
    for (let b = 0; b < NUM_BINS; b++) {
      const m = magnitudes[baseOffset + b];
      sqRaw += m * m;
      const df = (MIN_BIN + b) * BIN_HZ - cent;
      varSum += df * df * m;
      const nm = m / safeSum;
      if (f > 0) {
        const diff = nm - prevNorm[b];
        if (diff > 0) fluxSq += diff * diff;
      }
      prevNorm[b] = nm;
    }
    fftEnergies[f] = Math.sqrt(sqRaw / NUM_BINS);

    const disp = Math.sqrt(varSum / safeSum);
    const flux = f === 0 ? 0 : Math.sqrt(fluxSq) * (0.35 + Math.min(1, rms * 8) * 0.65);

    rawX.push(Math.log2(Math.max(45, cent)));
    rawY.push(Math.log2(Math.max(35, disp)));
    rawZ.push(Math.log1p(Math.max(0, flux) * 24));
  }

  // Calcular piso de ruido = percentil 20 por bin de frecuencia a lo largo del pasaje
  const noiseFloor20 = new Float32Array(NUM_BINS);
  const binCol = new Float32Array(numFrames);
  const p20Idx = Math.max(0, Math.floor((numFrames - 1) * 0.2));

  for (let b = 0; b < NUM_BINS; b++) {
    for (let f = 0; f < numFrames; f++) {
      binCol[f] = magnitudes[f * NUM_BINS + b];
    }
    binCol.sort();
    noiseFloor20[b] = binCol[p20Idx];
  }

  const stX = statsEje(rawX);
  const stY = statsEje(rawY);
  const stZ = statsEje(rawZ);
  const rmsP98 = Math.max(1e-4, calcularPercentil(rmsRaw, 0.98));
  const fftEnergyP98 = Math.max(1e-4, calcularPercentil(fftEnergies, 0.98));

  return {
    numFrames,
    magnitudes,
    noiseFloor20,
    rmsRaw,
    rmsP98,
    fftEnergyP98,
    axisStats: {
      xMed: stX.med,
      xSpan: stX.span,
      yMed: stY.med,
      ySpan: stY.span,
      zMed: stZ.med,
      zSpan: stZ.span,
    },
  };
}

export function calcularFrecuenciaCorteHz(
  aislamientoPct: number,
  modoEspectral: 'audible' | 'ultrasonico' = 'audible',
): number {
  if (aislamientoPct <= 0) return 0;
  const t = Math.min(1, Math.max(0, aislamientoPct / 100));
  if (modoEspectral === 'ultrasonico') {
    // Filtro pasa-altos ultrasónico: 20.000 Hz a 46.000 Hz
    return Math.round(20000 + t * 26000);
  }
  // Rango audible: 800 Hz a 2200 Hz (por defecto ~1200 Hz en 29%-35%)
  return Math.round(800 + t * 1400);
}

/**
 * Recalcula instantáneamente las propiedades 3D, Planitud Espectral y estado activo/inactivo
 * de todas las micro-ventanas sin redecodificar el audio.
 */
export function aplicarLimpiezaInstantanea(
  ventanasBase: VentanaAcustica[],
  cache: CacheEspectralPasaje | null,
  aislamientoPct: number,
  modoEspectral: 'audible' | 'ultrasonico' = 'audible',
): VentanaAcustica[] {
  if (aislamientoPct <= 0.5) {
    return ventanasBase.map((v) => ({
      ...v,
      activa: true,
    }));
  }

  const nivel = Math.min(1, Math.max(0, aislamientoPct / 100));
  const cutoffHz = calcularFrecuenciaCorteHz(aislamientoPct, modoEspectral);

  // Fallback si se cargó un pasaje.json sin buffer de audio o en modo ultrasónico
  if (!cache || cache.numFrames !== ventanasBase.length || modoEspectral === 'ultrasonico') {
    const minAmp = 0.08 + nivel * 0.36;
    return ventanasBase.map((v) => {
      const amp = v.amplitud ?? v.actividadVocal;
      const activa = v.centroideHz >= cutoffHz * 0.92 && amp >= minAmp;
      return {
        ...v,
        activa,
      };
    });
  }

  const { numFrames, magnitudes, noiseFloor20, fftEnergyP98, axisStats } = cache;
  const reductionFactor = 0.65 + nivel * 2.55; // Sustracción espectral adaptativa
  const flatnessLimit = 0.56 - nivel * 0.34; // Planitud espectral máxima permitida (0.56 -> 0.22)
  const minCleanEnergyRatio = 0.05 + nivel * 0.24; // Umbral de silencio tras limpieza

  // Precalcular respuesta del filtro pasa-altos (4º orden equivalente al BiquadFilterNode en cascada)
  const hpGain = new Float32Array(NUM_BINS);
  for (let b = 0; b < NUM_BINS; b++) {
    const f = (MIN_BIN + b) * BIN_HZ;
    const ratio = cutoffHz / Math.max(1, f);
    hpGain[b] = 1 / Math.sqrt(1 + Math.pow(ratio, 8));
  }

  const prevCleanNorm = new Float32Array(NUM_BINS);
  const cleanSpec = new Float32Array(NUM_BINS);
  const out: VentanaAcustica[] = new Array(ventanasBase.length);

  for (let f = 0; f < numFrames; f++) {
    const baseV = ventanasBase[f];
    const baseOffset = f * NUM_BINS;

    let sumClean = 0;
    let sumActiveClean = 0;
    let sumFreqClean = 0;
    let sumLogClean = 0;
    let activeBinsCount = 0;
    let sqEnergy = 0;
    let rawGraves = 0;
    let rawMedios = 0;
    let rawAgudos = 0;

    for (let b = 0; b < NUM_BINS; b++) {
      const k = MIN_BIN + b;
      const magHP = magnitudes[baseOffset + b] * hpGain[b];
      const floorHP = noiseFloor20[b] * hpGain[b];
      const gated = Math.max(0, magHP - reductionFactor * floorHP);
      cleanSpec[b] = gated;

      if (k * BIN_HZ >= cutoffHz * 0.8) {
        sumActiveClean += gated;
        sumLogClean += Math.log(gated + 1e-7);
        activeBinsCount++;
      }

      sumClean += gated;
      sumFreqClean += k * BIN_HZ * gated;
      sqEnergy += gated * gated;

      if (k <= GRAVES_END_BIN) rawGraves += gated;
      else if (k <= MEDIOS_END_BIN) rawMedios += gated;
      else rawAgudos += gated;
    }

    const meanActiveMag = sumActiveClean / Math.max(1, activeBinsCount);
    const geomMean = Math.exp(sumLogClean / Math.max(1, activeBinsCount));
    const planitudEspectral = Math.min(1, Math.max(0, geomMean / (meanActiveMag + 1e-7)));

    const cleanEnergy = Math.sqrt(sqEnergy / NUM_BINS);
    const ampClean = Math.min(1, Math.max(0, Math.pow(cleanEnergy / fftEnergyP98, 0.72)));

    const safeSum = Math.max(1e-8, sumClean);
    const centroideHz = sumClean > 1e-6 ? Math.round(sumFreqClean / safeSum) : baseV.centroideHz;

    let varSum = 0;
    let fluxSq = 0;
    for (let b = 0; b < NUM_BINS; b++) {
      const g = cleanSpec[b];
      const df = (MIN_BIN + b) * BIN_HZ - centroideHz;
      varSum += df * df * g;
      const nm = g / safeSum;
      if (f > 0) {
        const diff = nm - prevCleanNorm[b];
        if (diff > 0) fluxSq += diff * diff;
      }
      prevCleanNorm[b] = nm;
    }

    const dispersionHz = sumClean > 1e-6 ? Math.round(Math.sqrt(varSum / safeSum)) : (baseV.dispersionHz ?? 0);
    const fluxClean = f === 0 ? 0 : Math.sqrt(fluxSq) * (0.35 + ampClean * 0.65);

    const xNorm = Math.tanh(((Math.log2(Math.max(45, centroideHz)) - axisStats.xMed) / axisStats.xSpan) * 0.85);
    const yNorm = Math.tanh(((Math.log2(Math.max(35, dispersionHz)) - axisStats.yMed) / axisStats.ySpan) * 0.85);
    const zNorm = Math.tanh(((Math.log1p(fluxClean * 24) - axisStats.zMed) / axisStats.zSpan) * 0.85);

    // Umbral de Planitud Espectral + Energía Mínima: desactiva ruido blanco/viento o silencio
    const activa = ampClean >= minCleanEnergyRatio && planitudEspectral <= flatnessLimit;

    const avgG = rawGraves / (GRAVES_END_BIN - MIN_BIN + 1);
    const avgM = rawMedios / (MEDIOS_END_BIN - GRAVES_END_BIN);
    const avgA = rawAgudos / (MAX_BIN - MEDIOS_END_BIN);
    const sumB = avgG + avgM + avgA + 1e-8;

    let capa: CapaClasificada = baseV.capa;
    if (activa && (centroideHz >= 1500 || avgA / sumB > 0.35)) {
      capa = 'aves';
    }

    out[f] = {
      ...baseV,
      coords: [Number(xNorm.toFixed(4)), Number(yNorm.toFixed(4)), Number(zNorm.toFixed(4))],
      capa,
      centroideHz,
      dispersionHz,
      flujoEspectral: Number(fluxClean.toFixed(4)),
      amplitud: Number(Math.max(0.06, ampClean).toFixed(3)),
      planitudEspectral: Number(planitudEspectral.toFixed(3)),
      activa,
    };
  }

  return out;
}

/**
 * Cadena real de limpieza de audio (OfflineAudioContext BiquadFilterNode Highpass +
 * Sustracción Espectral Adaptativa en STFT/ISTFT + Puerta de Planitud Espectral)
 * para escuchar la comparación entre el audio original y el audio filtrado.
 */
export async function generarAudioLimpioBuffer(
  sourceBuffer: AudioBuffer,
  aislamientoPct: number,
): Promise<AudioBuffer> {
  if (aislamientoPct <= 0.5) return sourceBuffer;

  const nivel = Math.min(1, Math.max(0, aislamientoPct / 100));
  const cutoffHz = calcularFrecuenciaCorteHz(aislamientoPct);

  // 1. Filtro Pasa-Altos (BiquadFilterNode en cascada vía OfflineAudioContext)
  const offline = new OfflineAudioContext(1, sourceBuffer.length, sourceBuffer.sampleRate);
  const src = offline.createBufferSource();
  src.buffer = sourceBuffer;

  const hp1 = offline.createBiquadFilter();
  hp1.type = 'highpass';
  hp1.frequency.value = cutoffHz;
  hp1.Q.value = 0.707;

  const hp2 = offline.createBiquadFilter();
  hp2.type = 'highpass';
  hp2.frequency.value = cutoffHz;
  hp2.Q.value = 0.707;

  src.connect(hp1);
  hp1.connect(hp2);
  hp2.connect(offline.destination);
  src.start(0);

  const hpBuffer = await offline.startRendering();
  const hpData = hpBuffer.getChannelData(0);

  // 2. STFT (hop = 512, Hann 2048) -> Percentil 20 por bin -> Sustracción Espectral + Gate de Planitud
  const hop = 512;
  const numFrames = Math.max(1, Math.floor((hpData.length - FFT_SIZE) / hop) + 1);
  const halfBins = (FFT_SIZE >> 1) + 1; // 1025 bins
  const binHz = sourceBuffer.sampleRate / FFT_SIZE;

  const framesRe = new Array<Float32Array>(numFrames);
  const framesIm = new Array<Float32Array>(numFrames);
  const framesMag = new Array<Float32Array>(numFrames);

  for (let f = 0; f < numFrames; f++) {
    const start = f * hop;
    const re = new Float32Array(FFT_SIZE);
    const im = new Float32Array(FFT_SIZE);
    for (let n = 0; n < FFT_SIZE; n++) {
      re[n] = (start + n < hpData.length ? hpData[start + n] : 0) * HANN_STFT[n];
    }
    fftRadix2(re, im, false);
    const mag = new Float32Array(halfBins);
    for (let k = 0; k < halfBins; k++) {
      mag[k] = Math.hypot(re[k], im[k]);
    }
    framesRe[f] = re;
    framesIm[f] = im;
    framesMag[f] = mag;
  }

  // Perfil de ruido: percentil 20 de magnitud en cada bin
  const noiseProfile = new Float32Array(halfBins);
  const col = new Float32Array(numFrames);
  const p20Idx = Math.max(0, Math.floor((numFrames - 1) * 0.2));
  for (let k = 0; k < halfBins; k++) {
    for (let f = 0; f < numFrames; f++) {
      col[f] = framesMag[f][k];
    }
    col.sort();
    noiseProfile[k] = col[p20Idx];
  }

  const reductionFactor = 0.65 + nivel * 2.15;
  const flatnessLimit = 0.58 - nivel * 0.34;
  const outSamples = new Float32Array(hpData.length);
  const normWin = new Float32Array(hpData.length);
  const gainBins = new Float32Array(halfBins);
  const smoothGainBins = new Float32Array(halfBins).fill(1);

  // Medir energía de referencia P98
  const frameEnergies = new Float32Array(numFrames);
  for (let f = 0; f < numFrames; f++) {
    let e = 0;
    const m = framesMag[f];
    for (let k = 1; k < halfBins; k++) e += m[k] * m[k];
    frameEnergies[f] = Math.sqrt(e / halfBins);
  }
  const p98FrameE = Math.max(1e-4, calcularPercentil(frameEnergies, 0.98));
  const minEnergyGate = p98FrameE * (0.035 + nivel * 0.18);
  const spectralFloor = 0.045;
  let gateEnv = 1.0;

  for (let f = 0; f < numFrames; f++) {
    const re = framesRe[f];
    const im = framesIm[f];
    const mag = framesMag[f];

    let sumClean = 0;
    let sumLog = 0;
    let activeK = 0;
    let sqClean = 0;

    for (let k = 0; k < halfBins; k++) {
      const m = mag[k];
      const cleanM = Math.max(0, m - reductionFactor * noiseProfile[k]);
      const g = m > 1e-8 ? Math.max(spectralFloor, cleanM / m) : spectralFloor;
      gainBins[k] = g;

      if (k * binHz >= cutoffHz * 0.8 && k * binHz <= 12000) {
        sumClean += cleanM;
        sumLog += Math.log(cleanM + 1e-7);
        sqClean += cleanM * cleanM;
        activeK++;
      }
    }

    const meanC = sumClean / Math.max(1, activeK);
    const geomC = Math.exp(sumLog / Math.max(1, activeK));
    const flatness = geomC / (meanC + 1e-7);
    const frameCleanE = Math.sqrt(sqClean / Math.max(1, activeK));

    // Puerta temporal con ataque rápido (conserva sílabas de trinos) y caída orgánica (sin cortes metálicos)
    const gateTarget = flatness <= flatnessLimit && frameCleanE >= minEnergyGate ? 1.0 : 0.04;
    const gateCoeff = gateTarget > gateEnv ? 0.78 : 0.24;
    gateEnv = gateEnv + (gateTarget - gateEnv) * gateCoeff;

    // Suavizado espectral de 5 bins + suavizado temporal por bin para eliminar "musical noise"
    for (let k = 0; k < halfBins; k++) {
      const gM2 = gainBins[Math.max(0, k - 2)];
      const gM1 = gainBins[Math.max(0, k - 1)];
      const g0 = gainBins[k];
      const gP1 = gainBins[Math.min(halfBins - 1, k + 1)];
      const gP2 = gainBins[Math.min(halfBins - 1, k + 2)];
      const gFreqSmooth = 0.1 * gM2 + 0.2 * gM1 + 0.4 * g0 + 0.2 * gP1 + 0.1 * gP2;

      const prevG = smoothGainBins[k];
      const coeff = gFreqSmooth > prevG ? 0.68 : 0.28;
      const gTemporal = prevG + (gFreqSmooth - prevG) * coeff;
      smoothGainBins[k] = gTemporal;

      const finalG = gTemporal * gateEnv;
      re[k] *= finalG;
      im[k] *= finalG;
      if (k > 0 && k < FFT_SIZE >> 1) {
        const mirror = FFT_SIZE - k;
        re[mirror] *= finalG;
        im[mirror] *= finalG;
      }
    }

    fftRadix2(re, im, true);

    const start = f * hop;
    for (let n = 0; n < FFT_SIZE; n++) {
      const idx = start + n;
      if (idx >= outSamples.length) break;
      const w = HANN_STFT[n];
      outSamples[idx] += re[n] * w;
      normWin[idx] += w * w;
    }
  }

  const outCtx = new OfflineAudioContext(1, sourceBuffer.length, sourceBuffer.sampleRate);
  const cleanBuffer = outCtx.createBuffer(1, sourceBuffer.length, sourceBuffer.sampleRate);
  const dst = cleanBuffer.getChannelData(0);

  const fadeSamples = Math.min(240, Math.floor(outSamples.length * 0.05));
  for (let i = 0; i < outSamples.length; i++) {
    let val = normWin[i] > 1e-4 ? outSamples[i] / normWin[i] : 0;
    if (i < fadeSamples) val *= i / fadeSamples;
    else if (i > outSamples.length - fadeSamples) {
      val *= (outSamples.length - i) / fadeSamples;
    }
    dst[i] = Math.max(-0.98, Math.min(0.98, val));
  }

  return cleanBuffer;
}

/**
 * Silencia los micro-segmentos de 30 ms correspondientes a nodos apagados en la máscara activa,
 * aplicando un crossfade raised-cosine de 10 ms en cada borde de transición para evitar clics.
 */
export function aplicarMascaraVentanasAlBuffer(
  baseBuffer: AudioBuffer,
  ventanas: VentanaAcustica[],
  activeMask: boolean[],
): AudioBuffer {
  const totalSamples = baseBuffer.length;
  const sr = baseBuffer.sampleRate;
  const numChannels = baseBuffer.numberOfChannels;

  if (totalSamples === 0 || ventanas.length === 0) {
    return baseBuffer;
  }

  let allActive = true;
  for (let i = 0; i < ventanas.length; i++) {
    if (activeMask[i] === false) {
      allActive = false;
      break;
    }
  }
  if (allActive) {
    return baseBuffer;
  }

  // 1. Construir máscara binaria por muestra desde las micro-ventanas de 30 ms
  const rawMask = new Float32Array(totalSamples);
  for (let i = 0; i < ventanas.length; i++) {
    if (activeMask[i] === false) continue;
    const v = ventanas[i];
    const s0 = Math.max(0, Math.floor(v.tInicio * sr));
    const isLast = i === ventanas.length - 1;
    const s1 = isLast
      ? totalSamples
      : Math.min(totalSamples, Math.ceil(v.tFin * sr));
    for (let s = s0; s < s1; s++) {
      rawMask[s] = 1;
    }
  }

  // 2. Suavizado temporal O(N) con ventana centrada de 10 ms + curva raised-cosine (0 clics)
  const fadeSamples = Math.max(16, Math.round(0.01 * sr)); // 10 ms exactos (480 muestras @ 48 kHz)
  const halfLeft = Math.floor(fadeSamples / 2);
  const halfRight = fadeSamples - halfLeft;

  const prefix = new Float64Array(totalSamples + 1);
  for (let i = 0; i < totalSamples; i++) {
    prefix[i + 1] = prefix[i] + rawMask[i];
  }

  const smoothGain = new Float32Array(totalSamples);
  for (let i = 0; i < totalSamples; i++) {
    const a = Math.max(0, i - halfLeft);
    const b = Math.min(totalSamples, i + halfRight);
    const avg = (prefix[b] - prefix[a]) / Math.max(1, b - a);
    // Curva raised-cosine sobre la rampa lineal de 10 ms
    smoothGain[i] = avg <= 0 ? 0 : avg >= 1 ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * avg);
  }

  // 3. Aplicar ganancia suave a todos los canales del AudioBuffer
  const outBuffer = new AudioBuffer({
    length: totalSamples,
    numberOfChannels: numChannels,
    sampleRate: sr,
  });

  for (let ch = 0; ch < numChannels; ch++) {
    const src = baseBuffer.getChannelData(ch);
    const dst = outBuffer.getChannelData(ch);
    for (let i = 0; i < totalSamples; i++) {
      dst[i] = src[i] * smoothGain[i];
    }
  }

  return outBuffer;
}

