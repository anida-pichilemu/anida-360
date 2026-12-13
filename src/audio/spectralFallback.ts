import { obtenerEspeciesPermitidas } from '../data/avifaunaRegiones';
import { CATALOGO_ESPECIES_SECANO } from '../data/especiesCatalogo';
import type {
  CapaClasificada,
  EspecieTerritorial,
  FiltroGeografico,
  ModoEspectral,
} from '../types/bioacustica';
import { TARGET_SAMPLE_RATE } from './audioDecoder';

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

interface FftTables {
  fftSize: number;
  bitRev: Uint16Array;
  cos: Float32Array;
  sin: Float32Array;
}

const fftTableCache = new Map<number, FftTables>();
const hannCache = new Map<number, Float32Array>();

function getFftTables(fftSize: number): FftTables {
  const cached = fftTableCache.get(fftSize);
  if (cached) return cached;

  const bits = Math.log2(fftSize);
  const bitRev = new Uint16Array(fftSize);
  const cos = new Float32Array(fftSize >> 1);
  const sin = new Float32Array(fftSize >> 1);

  for (let i = 0; i < fftSize; i++) {
    let rev = 0;
    let x = i;
    for (let b = 0; b < bits; b++) {
      rev = (rev << 1) | (x & 1);
      x >>= 1;
    }
    bitRev[i] = rev;
  }
  for (let i = 0; i < fftSize >> 1; i++) {
    const angle = (-2 * Math.PI * i) / fftSize;
    cos[i] = Math.cos(angle);
    sin[i] = Math.sin(angle);
  }

  const tables = { fftSize, bitRev, cos, sin };
  fftTableCache.set(fftSize, tables);
  return tables;
}

function getHannWindow(length: number): Float32Array {
  const cached = hannCache.get(length);
  if (cached) return cached;
  const win = new Float32Array(length);
  for (let n = 0; n < length; n++) {
    win[n] = 0.5 * (1 - Math.cos((2 * Math.PI * n) / Math.max(1, length - 1)));
  }
  hannCache.set(length, win);
  return win;
}

function elegirFftSize(windowSamples: number): number {
  let size = 2048;
  while (size < windowSamples && size < 16384) {
    size <<= 1;
  }
  return size;
}

function fftInPlace(re: Float32Array, im: Float32Array, tables: FftTables) {
  const { fftSize, bitRev, cos, sin } = tables;
  for (let i = 0; i < fftSize; i++) {
    const j = bitRev[i];
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
  }

  for (let size = 2; size <= fftSize; size <<= 1) {
    const halfSize = size >> 1;
    const tableStep = fftSize / size;
    for (let i = 0; i < fftSize; i += size) {
      let k = 0;
      for (let j = i; j < i + halfSize; j++) {
        const l = j + halfSize;
        const c = cos[k];
        const s = sin[k];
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
  centroideHz: number,
  dispersionHz: number,
  flujoEspectral: number,
  actividadVocal: number,
  especiesReferencia: EspecieTerritorial[],
  isUltra: boolean,
  filtroGeografico?: FiltroGeografico,
): { etiqueta?: string; especieCientifica?: string; confianza?: number } {
  const poolBase = CATALOGO_ESPECIES_SECANO.filter((e) => Boolean(e.esUltrasonico) === isUltra);
  const permitidas = !isUltra && filtroGeografico ? obtenerEspeciesPermitidas(filtroGeografico) : null;
  const poolGeografico =
    permitidas !== null
      ? poolBase.filter((e) => permitidas.has(e.nombreCientifico.toLowerCase()))
      : poolBase;
  const poolRegional = poolGeografico.length > 0 ? poolGeografico : poolBase;
  const nombresPrioritarios = new Set(
    especiesReferencia.map((e) => e.nombreComun.toLowerCase()),
  );

  // Combinar especies locales prioritarias + aves regionales clave del Secano Costero
  const candidatas =
    poolRegional.length > 0
      ? poolRegional
      : especiesReferencia.map((e) => ({
          id: e.nombreComun.toLowerCase(),
          nombreComun: e.nombreComun,
          nombreCientifico: e.nombreCientifico,
          habitat: 'Secano Costero',
          rangoHz: [Math.round(e.frecuenciaBaseHz * 0.75), Math.round(e.frecuenciaBaseHz * 1.25)] as [number, number],
          frecuenciaTipicaHz: e.frecuenciaBaseHz,
          dispersionTipicaHz: 750,
          flujoMin: 0.06,
          patron: e.patron,
          descripcionCanto: '',
        }));

  if (candidatas.length === 0) return {};

  const freqMix = peakHz * 0.55 + centroideHz * 0.45;
  let best = candidatas[0];
  let bestScore = Infinity;

  for (let i = 0; i < candidatas.length; i++) {
    const c = candidatas[i];
    // Distancia normalizada en frecuencia, dispersión y modulación (flujo)
    const freqNorm = isUltra ? 9000 : 850;
    const dispNorm = isUltra ? 3500 : 420;
    const dFreq = Math.abs(c.frecuenciaTipicaHz - freqMix) / freqNorm;
    const dDisp = Math.abs(c.dispersionTipicaHz - dispersionHz) / dispNorm;
    const dFlux = flujoEspectral < c.flujoMin ? (c.flujoMin - flujoEspectral) * 4.5 : 0;
    const fueraRango =
      freqMix < c.rangoHz[0] || freqMix > c.rangoHz[1] ? 0.55 : 0;
    // Prioridad territorial si la especie pertenece al inventario de la localidad
    const priorBonus = nombresPrioritarios.has(c.nombreComun.toLowerCase()) ? -0.38 : 0;

    const score = dFreq * 1.15 + dDisp * 0.42 + dFlux + fueraRango + priorBonus;
    if (score < bestScore) {
      bestScore = score;
      best = c;
    }
  }

  return {
    etiqueta: best.nombreComun,
    especieCientifica: best.nombreCientifico,
    confianza: Number(Math.min(0.98, Math.max(0.56, 0.74 + actividadVocal * 0.24 - Math.max(0, bestScore) * 0.08)).toFixed(2)),
  };
}

export interface OpcionesAnalisisEspectral {
  sampleRate?: number;
  modoEspectral?: ModoEspectral;
  especiesReferencia?: EspecieTerritorial[];
  filtroGeografico?: FiltroGeografico;
  onProgress?: (pct: number) => void;
}

/**
 * Analiza todas las micro-ventanas de 30 ms secuencialmente mediante FFT Radix-2,
 * soportando tanto espectro audible (20 Hz - 20 kHz @ 48 kHz) como espectro ultrasónico
 * (20 kHz - 96 kHz @ 96/192 kHz nativos).
 */
export async function analizarMicroVentanasEspectrales(
  ventanas: Array<{ id: number; muestras: Float32Array }>,
  especiesOrOpciones: EspecieTerritorial[] | OpcionesAnalisisEspectral = [],
  onProgressFallback?: (pct: number) => void,
): Promise<AnalisisEspectralVentana[]> {
  const opts: OpcionesAnalisisEspectral = Array.isArray(especiesOrOpciones)
    ? { especiesReferencia: especiesOrOpciones, onProgress: onProgressFallback }
    : especiesOrOpciones;

  const sampleRate = opts.sampleRate ?? TARGET_SAMPLE_RATE;
  const modoEspectral = opts.modoEspectral ?? 'audible';
  const especiesReferencia = opts.especiesReferencia ?? [];
  const filtroGeografico = opts.filtroGeografico;
  const onProgress = opts.onProgress;

  const sampleLen = ventanas[0]?.muestras.length ?? Math.round(sampleRate * 0.03);
  const fftSize = elegirFftSize(sampleLen);
  const tables = getFftTables(fftSize);
  const hann = getHannWindow(sampleLen);
  const binHz = sampleRate / fftSize;
  const nyquist = sampleRate * 0.49;

  const isUltra = modoEspectral === 'ultrasonico';
  const minHz = isUltra ? (nyquist > 22000 ? 20000 : Math.max(8000, nyquist * 0.45)) : 45;
  const maxHz = isUltra ? Math.min(96000, nyquist) : Math.min(18000, nyquist);

  const minBin = Math.max(1, Math.floor(minHz / binHz));
  const maxBin = Math.min((fftSize >> 1) - 1, Math.max(minBin + 6, Math.floor(maxHz / binHz)));
  const gravesEndHz = isUltra ? Math.min(maxHz * 0.55, 35000) : 420;
  const mediosEndHz = isUltra ? Math.min(maxHz * 0.8, 58000) : 2000;
  const gravesEndBin = Math.max(minBin + 1, Math.min(maxBin - 2, Math.floor(gravesEndHz / binHz)));
  const mediosEndBin = Math.max(gravesEndBin + 1, Math.min(maxBin - 1, Math.floor(mediosEndHz / binHz)));

  const re = new Float32Array(fftSize);
  const im = new Float32Array(fftSize);
  const mag = new Float32Array(maxBin + 1);
  const normMag = new Float32Array(maxBin + 1);
  const prevNormMag = new Float32Array(maxBin + 1);

  const resultados: AnalisisEspectralVentana[] = [];
  let prevRms = 0;

  for (let idx = 0; idx < ventanas.length; idx++) {
    const muestras = ventanas[idx].muestras;
    const len = Math.min(muestras.length, sampleLen);

    let sumSq = 0;
    re.fill(0);
    im.fill(0);

    for (let n = 0; n < len; n++) {
      const s = muestras[n];
      sumSq += s * s;
      re[n] = s * hann[n];
    }

    const rms = Math.sqrt(sumSq / Math.max(1, len));
    fftInPlace(re, im, tables);

    let sumMag = 0;
    let sumFreqMag = 0;
    let rawGraves = 0;
    let rawMedios = 0;
    let rawAgudos = 0;
    let peakAgudoMag = -1;
    let peakAgudoBin = mediosEndBin + 1;

    for (let k = minBin; k <= maxBin; k++) {
      const m = Math.hypot(re[k], im[k]);
      mag[k] = m;
      const freq = k * binHz;
      sumMag += m;
      sumFreqMag += freq * m;

      if (k <= gravesEndBin) {
        rawGraves += m;
      } else if (k <= mediosEndBin) {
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

    let varSum = 0;
    let fluxSq = 0;
    for (let k = minBin; k <= maxBin; k++) {
      const m = mag[k];
      const df = k * binHz - centroideHz;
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

    const avgGraves = rawGraves / Math.max(1, gravesEndBin - minBin + 1);
    const avgMedios = rawMedios / Math.max(1, mediosEndBin - gravesEndBin);
    const avgAgudos = rawAgudos / Math.max(1, maxBin - mediosEndBin);
    const sumaBandas = avgGraves + avgMedios + avgAgudos + 1e-8;

    const energiaGraves = Math.min(1, (avgGraves / sumaBandas) * 1.4);
    const energiaMedios = Math.min(1, (avgMedios / sumaBandas) * 1.55);
    const energiaAgudos = Math.min(1, (avgAgudos / sumaBandas) * 1.95);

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
    if (isUltra) {
      if (centroideHz >= 32000 || (energiaAgudos >= 0.4 && actividadVocal >= 0.4)) {
        capa = 'aves'; // Pulsos ultrasónicos / quirópteros
      } else if (centroideHz >= 21000 || energiaMedios >= energiaGraves * 0.85) {
        capa = 'bosque'; // Insectos nocturnos / armónicos
      } else {
        capa = 'atmosfera';
      }
    } else {
      if (centroideHz >= 1650 || (energiaAgudos >= 0.42 && actividadVocal >= 0.44)) {
        capa = 'aves';
      } else if (centroideHz >= 430 || energiaMedios >= energiaGraves * 0.9) {
        capa = 'bosque';
      } else {
        capa = 'atmosfera';
      }
    }

    let etiquetaInfo: { etiqueta?: string; especieCientifica?: string; confianza?: number } = {};
    if (capa === 'aves' && actividadVocal >= (isUltra ? 0.4 : 0.46) && rms >= (isUltra ? 0.015 : 0.03)) {
      etiquetaInfo = emparejarEspecie(
        peakAgudoBin * binHz,
        centroideHz,
        dispersionHz,
        flujoEspectral,
        actividadVocal,
        especiesReferencia,
        isUltra,
        filtroGeografico,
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

  // Consistencia temporal por ráfaga vocal (agrupa ventanas cercanas <= 6 pasos y unifica la especie dominante)
  let burstStart = -1;
  let gapCount = 0;
  const finalizarRafaga = (endIdx: number) => {
    if (burstStart === -1 || endIdx < burstStart) return;
    const votos = new Map<string, { count: number; sumConf: number; cientifica?: string }>();
    for (let j = burstStart; j <= endIdx; j++) {
      const r = resultados[j];
      if (!r.etiqueta) continue;
      const cur = votos.get(r.etiqueta) ?? { count: 0, sumConf: 0, cientifica: r.especieCientifica };
      cur.count++;
      cur.sumConf += r.confianza ?? 0.7;
      votos.set(r.etiqueta, cur);
    }
    if (votos.size > 0) {
      let winNombre = '';
      let winStats: { count: number; sumConf: number; cientifica?: string } = {
        count: -1,
        sumConf: 0,
      };
      for (const [nom, st] of votos.entries()) {
        if (st.count > winStats.count || (st.count === winStats.count && st.sumConf > winStats.sumConf)) {
          winNombre = nom;
          winStats = st;
        }
      }
      const confAvg = Number(Math.min(0.98, winStats.sumConf / Math.max(1, winStats.count)).toFixed(2));
      for (let j = burstStart; j <= endIdx; j++) {
        if (resultados[j].capa === 'aves' && resultados[j].actividadVocal >= 0.36) {
          resultados[j].etiqueta = winNombre;
          resultados[j].especieCientifica = winStats.cientifica;
          resultados[j].confianza = confAvg;
        }
      }
    }
    burstStart = -1;
    gapCount = 0;
  };

  for (let i = 0; i < resultados.length; i++) {
    const r = resultados[i];
    if (r.etiqueta) {
      if (burstStart === -1) burstStart = i;
      gapCount = 0;
    } else if (burstStart !== -1) {
      gapCount++;
      if (gapCount > 6) {
        finalizarRafaga(i - gapCount);
      }
    }
  }
  if (burstStart !== -1) {
    finalizarRafaga(resultados.length - 1);
  }

  onProgress?.(1);
  return resultados;
}
