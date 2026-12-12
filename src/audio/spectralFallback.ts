import type { CapaClasificada, EspecieTerritorial } from '../types/bioacustica';
import { TARGET_SAMPLE_RATE, WINDOW_SAMPLES } from './audioDecoder';

export interface AnalisisEspectralVentana {
  vectorCaracteristicas: number[];
  capa: CapaClasificada;
  energiaGraves: number;
  energiaMedios: number;
  energiaAgudos: number;
  centroideHz: number;
  dispersionHz: number;
  flujoEspectral: number;
  amplitudRaw: number;
  amplitud: number;
  actividadVocal: number;
  etiqueta?: string;
  especieCientifica?: string;
  confianza?: number;
}

const FFT_SIZE = 2048;
const BIN_HZ = TARGET_SAMPLE_RATE / FFT_SIZE; // 23.4375 Hz
const MIN_BIN = 2; // ~47 Hz
const MAX_BIN = 512; // 12.000 Hz
const GRAVES_END_BIN = 18; // ~420 Hz
const MEDIOS_END_BIN = 85; // ~2.000 Hz

// Tablas FFT Radix-2 y ventana de Hann precalculadas (cero asignaciones por ventana)
const BIT_REV = new Uint16Array(FFT_SIZE);
const COS_TABLE = new Float32Array(FFT_SIZE >> 1);
const SIN_TABLE = new Float32Array(FFT_SIZE >> 1);
const HANN_WIN = new Float32Array(WINDOW_SAMPLES);

(function initFftTables() {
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
    HANN_WIN[n] = 0.5 * (1 - Math.cos((2 * Math.PI * n) / Math.max(1, WINDOW_SAMPLES - 1)));
  }
})();

function fftInPlace(re: Float32Array, im: Float32Array) {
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

  for (let size = 2; size <= FFT_SIZE; size <<= 1) {
    const halfSize = size >> 1;
    const tableStep = FFT_SIZE / size;
    for (let i = 0; i < FFT_SIZE; i += size) {
      let k = 0;
      for (let j = i; j < i + halfSize; j++) {
        const l = j + halfSize;
        const c = COS_TABLE[k];
        const s = SIN_TABLE[k];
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
}

function emparejarEspecie(
  peakHz: number,
  actividadVocal: number,
  especiesReferencia: EspecieTerritorial[],
): { etiqueta?: string; especieCientifica?: string; confianza?: number } {
  if (especiesReferencia.length === 0) return {};
  let best = especiesReferencia[0];
  let minDiff = Infinity;
  for (let i = 0; i < especiesReferencia.length; i++) {
    const diff = Math.abs(especiesReferencia[i].frecuenciaBaseHz - peakHz);
    if (diff < minDiff) {
      minDiff = diff;
      best = especiesReferencia[i];
    }
  }
  return {
    etiqueta: best.nombreComun,
    especieCientifica: best.nombreCientifico,
    confianza: Number(Math.min(0.97, 0.55 + actividadVocal * 0.42).toFixed(2)),
  };
}

/**
 * Analiza todas las micro-ventanas de 30 ms secuencialmente mediante FFT de 2048 puntos,
 * calculando Centroide Espectral (X), Dispersión Espectral (Y), Flujo Espectral (Z) y Amplitud.
 */
export async function analizarMicroVentanasEspectrales(
  ventanas: Array<{ id: number; muestras: Float32Array }>,
  especiesReferencia: EspecieTerritorial[] = [],
  onProgress?: (pct: number) => void,
): Promise<AnalisisEspectralVentana[]> {
  const re = new Float32Array(FFT_SIZE);
  const im = new Float32Array(FFT_SIZE);
  const mag = new Float32Array(MAX_BIN + 1);
  const normMag = new Float32Array(MAX_BIN + 1);
  const prevNormMag = new Float32Array(MAX_BIN + 1);

  const resultados: AnalisisEspectralVentana[] = [];
  let prevRms = 0;

  for (let idx = 0; idx < ventanas.length; idx++) {
    const muestras = ventanas[idx].muestras;
    const len = Math.min(muestras.length, WINDOW_SAMPLES);

    let sumSq = 0;
    re.fill(0);
    im.fill(0);

    for (let n = 0; n < len; n++) {
      const s = muestras[n];
      sumSq += s * s;
      re[n] = s * HANN_WIN[n];
    }

    const rms = Math.sqrt(sumSq / Math.max(1, len));
    fftInPlace(re, im);

    let sumMag = 0;
    let sumFreqMag = 0;
    let rawGraves = 0;
    let rawMedios = 0;
    let rawAgudos = 0;
    let peakAgudoMag = -1;
    let peakAgudoBin = MEDIOS_END_BIN + 1;

    for (let k = MIN_BIN; k <= MAX_BIN; k++) {
      const m = Math.hypot(re[k], im[k]);
      mag[k] = m;
      const freq = k * BIN_HZ;
      sumMag += m;
      sumFreqMag += freq * m;

      if (k <= GRAVES_END_BIN) {
        rawGraves += m;
      } else if (k <= MEDIOS_END_BIN) {
        rawMedios += m;
      } else {
        rawAgudos += m;
        if (m > peakAgudoMag) {
          peakAgudoMag = m;
          peakAgudoBin = k;
        }
      }
    }

    const safeSum = Math.max(1e-8, sumMag);
    const centroideHz = Math.round(sumFreqMag / safeSum);

    // Dispersión espectral (desviación estándar alrededor del centroide en Hz) + Flujo espectral
    let varSum = 0;
    let fluxSq = 0;
    for (let k = MIN_BIN; k <= MAX_BIN; k++) {
      const m = mag[k];
      const df = k * BIN_HZ - centroideHz;
      varSum += df * df * m;

      const nm = m / safeSum;
      normMag[k] = nm;
      if (idx > 0) {
        const diff = nm - prevNormMag[k];
        if (diff > 0) fluxSq += diff * diff;
      }
      prevNormMag[k] = nm;
    }

    const dispersionHz = Math.round(Math.sqrt(varSum / safeSum));
    const shapeFlux = Math.sqrt(fluxSq);
    const onsetEnergy = Math.max(0, rms - prevRms);
    const flujoEspectral =
      idx === 0
        ? 0
        : Number((shapeFlux * (0.35 + Math.min(1, rms * 8) * 0.65) + onsetEnergy * 3.8).toFixed(5));
    prevRms = rms;

    // Bandas normalizadas
    const avgGraves = rawGraves / (GRAVES_END_BIN - MIN_BIN + 1);
    const avgMedios = rawMedios / (MEDIOS_END_BIN - GRAVES_END_BIN);
    const avgAgudos = rawAgudos / (MAX_BIN - MEDIOS_END_BIN);
    const sumaBandas = avgGraves + avgMedios + avgAgudos + 1e-8;

    const energiaGraves = Math.min(1, (avgGraves / sumaBandas) * 1.4);
    const energiaMedios = Math.min(1, (avgMedios / sumaBandas) * 1.55);
    const energiaAgudos = Math.min(1, (avgAgudos / sumaBandas) * 1.95);

    // Prominencia vocal instantánea para resaltar trinos agudos y ataques rápidos
    const tonoAgudoRatio = peakAgudoMag / (avgAgudos + 1e-8);
    const actividadVocal = Math.min(
      1,
      Math.max(
        0,
        energiaAgudos * 0.55 +
          Math.min(0.35, Math.max(0, tonoAgudoRatio - 2.2) * 0.06) +
          Math.min(0.25, rms * 2.2),
      ),
    );

    let capa: CapaClasificada = 'atmosfera';
    if (centroideHz >= 1650 || (energiaAgudos >= 0.42 && actividadVocal >= 0.44)) {
      capa = 'aves';
    } else if (centroideHz >= 430 || energiaMedios >= energiaGraves * 0.9) {
      capa = 'bosque';
    } else {
      capa = 'atmosfera';
    }

    let etiquetaInfo: { etiqueta?: string; especieCientifica?: string; confianza?: number } = {};
    if (capa === 'aves' && actividadVocal >= 0.54 && rms >= 0.04) {
      etiquetaInfo = emparejarEspecie(
        peakAgudoBin * BIN_HZ,
        actividadVocal,
        especiesReferencia,
      );
    }

    resultados.push({
      vectorCaracteristicas: [
        centroideHz,
        dispersionHz,
        flujoEspectral,
        energiaGraves,
        energiaMedios,
        energiaAgudos,
        rms,
      ],
      capa,
      energiaGraves: Number(energiaGraves.toFixed(3)),
      energiaMedios: Number(energiaMedios.toFixed(3)),
      energiaAgudos: Number(energiaAgudos.toFixed(3)),
      centroideHz,
      dispersionHz,
      flujoEspectral,
      amplitudRaw: rms,
      amplitud: Number(Math.min(1, rms * 3.2).toFixed(3)),
      actividadVocal: Number(actividadVocal.toFixed(3)),
      ...etiquetaInfo,
    });

    if (idx % 200 === 0 && idx > 0) {
      onProgress?.(idx / Math.max(1, ventanas.length));
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  onProgress?.(1);
  return resultados;
}

export function analizarVentanaEspectral(
  muestras: Float32Array,
  especiesReferencia: EspecieTerritorial[] = [],
): AnalisisEspectralVentana {
  const re = new Float32Array(FFT_SIZE);
  const im = new Float32Array(FFT_SIZE);
  const mag = new Float32Array(MAX_BIN + 1);
  const len = Math.min(muestras.length, WINDOW_SAMPLES);

  let sumSq = 0;
  for (let n = 0; n < len; n++) {
    const s = muestras[n];
    sumSq += s * s;
    re[n] = s * HANN_WIN[n];
  }
  const rms = Math.sqrt(sumSq / Math.max(1, len));
  fftInPlace(re, im);

  let sumMag = 0;
  let sumFreqMag = 0;
  let rawGraves = 0;
  let rawMedios = 0;
  let rawAgudos = 0;
  let peakAgudoMag = -1;
  let peakAgudoBin = MEDIOS_END_BIN + 1;

  for (let k = MIN_BIN; k <= MAX_BIN; k++) {
    const m = Math.hypot(re[k], im[k]);
    mag[k] = m;
    sumMag += m;
    sumFreqMag += k * BIN_HZ * m;
    if (k <= GRAVES_END_BIN) rawGraves += m;
    else if (k <= MEDIOS_END_BIN) rawMedios += m;
    else {
      rawAgudos += m;
      if (m > peakAgudoMag) {
        peakAgudoMag = m;
        peakAgudoBin = k;
      }
    }
  }

  const safeSum = Math.max(1e-8, sumMag);
  const centroideHz = Math.round(sumFreqMag / safeSum);
  let varSum = 0;
  for (let k = MIN_BIN; k <= MAX_BIN; k++) {
    const df = k * BIN_HZ - centroideHz;
    varSum += df * df * mag[k];
  }
  const dispersionHz = Math.round(Math.sqrt(varSum / safeSum));

  const avgGraves = rawGraves / (GRAVES_END_BIN - MIN_BIN + 1);
  const avgMedios = rawMedios / (MEDIOS_END_BIN - GRAVES_END_BIN);
  const avgAgudos = rawAgudos / (MAX_BIN - MEDIOS_END_BIN);
  const sumaBandas = avgGraves + avgMedios + avgAgudos + 1e-8;

  const energiaGraves = Math.min(1, (avgGraves / sumaBandas) * 1.4);
  const energiaMedios = Math.min(1, (avgMedios / sumaBandas) * 1.55);
  const energiaAgudos = Math.min(1, (avgAgudos / sumaBandas) * 1.95);
  const actividadVocal = Math.min(1, Math.max(0, energiaAgudos * 0.65 + Math.min(0.35, rms * 2.5)));

  let capa: CapaClasificada = 'atmosfera';
  if (centroideHz >= 1650 || energiaAgudos >= 0.45) capa = 'aves';
  else if (centroideHz >= 430 || energiaMedios >= energiaGraves * 0.9) capa = 'bosque';

  const etiquetaInfo =
    capa === 'aves' && actividadVocal >= 0.54
      ? emparejarEspecie(peakAgudoBin * BIN_HZ, actividadVocal, especiesReferencia)
      : {};

  return {
    vectorCaracteristicas: [centroideHz, dispersionHz, 0, energiaGraves, energiaMedios, energiaAgudos, rms],
    capa,
    energiaGraves: Number(energiaGraves.toFixed(3)),
    energiaMedios: Number(energiaMedios.toFixed(3)),
    energiaAgudos: Number(energiaAgudos.toFixed(3)),
    centroideHz,
    dispersionHz,
    flujoEspectral: 0,
    amplitudRaw: rms,
    amplitud: Number(Math.min(1, rms * 3.2).toFixed(3)),
    actividadVocal: Number(actividadVocal.toFixed(3)),
    ...etiquetaInfo,
  };
}
