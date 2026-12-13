import * as ort from 'onnxruntime-web';
import {
  CATALOGO_AVIFAUNA_MUNDIAL,
  FILTRO_GEOGRAFICO_DEFECTO,
  normalizarFiltroGeografico,
  obtenerEspeciesPermitidas,
  traducirNombreEspeciePorFiltro,
} from '../data/avifaunaRegiones';
import { buscarFichaEspecie, CATALOGO_ESPECIES_SECANO } from '../data/especiesCatalogo';
import type {
  EspecieTerritorial,
  FichaEspecie,
  FiltroGeografico,
  MotorInferencia,
  VentanaAcustica,
} from '../types/bioacustica';
import { WINDOW_SAMPLES } from './audioDecoder';
import {
  analizarMicroVentanasEspectrales,
  type AnalisisEspectralVentana,
} from './spectralFallback';

export interface ResultadoInferenciaLotes {
  motor: MotorInferencia;
  vectores: number[][];
  analisis: AnalisisEspectralVentana[];
}

export interface EtiquetaBirdnet {
  indice: number;
  nombreCientifico: string;
  nombreComunOriginal: string;
  esNoAviar: boolean;
}

interface MacroCandidatoBirdnet {
  classIdx: number;
  prob: number;
}

interface MacroVentanaCache {
  tInicioSeg: number;
  tFinSeg: number;
  candidatos: MacroCandidatoBirdnet[];
}

interface BirdnetPasajeCache {
  sampleRate: number;
  labels: EtiquetaBirdnet[] | null;
  macroVentanas: MacroVentanaCache[];
  provider: 'onnx-wasm';
}

export const BIRDNET_SAMPLE_RATE = 48000;
export const BIRDNET_WINDOW_SECONDS = 3;
export const BIRDNET_WINDOW_SAMPLES = BIRDNET_SAMPLE_RATE * BIRDNET_WINDOW_SECONDS; // 144.000 muestras @ 48 kHz
export const BIRDNET_BATCH_SIZE = 1; // Lote fijo de forma [1, 144000]

const DEFAULT_MODEL_URL =
  (import.meta.env.VITE_MODEL_URL as string | undefined) || '/api/media/birdnet.onnx';
const DEFAULT_LABELS_URL =
  (import.meta.env.VITE_LABELS_URL as string | undefined) || '/api/media/labels.txt';

// Configuración obligatoria ONNX Runtime WASM desde CDN con un solo hilo
ort.env.wasm.wasmPaths = 'https://cdn.' + 'jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';
ort.env.wasm.numThreads = 1;

const CLASES_NO_AVIARES = new Set([
  'noise',
  'human',
  'human vocal',
  'human non-vocal',
  'engine',
  'siren',
  'dog',
  'environmental',
  'background',
  'power tools',
  'gun',
  'fireworks',
]);

const INDICES_CONOCIDOS_GLOB = new Set<string>(
  CATALOGO_AVIFAUNA_MUNDIAL.flatMap((e) => [
    e.cientifico.toLowerCase(),
    ...(e.aliases?.map((a) => a.toLowerCase()) ?? []),
  ]),
);

let cachedSession: {
  key: string;
  session: ort.InferenceSession;
} | null = null;

const cachedLabelsByUrl = new Map<string, EtiquetaBirdnet[]>();
const birdnetCachePorPasaje = new Map<string, BirdnetPasajeCache>();

function esBufferOnnxValido(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 1024) return false;
  const header = new Uint8Array(buffer.slice(0, 16));
  const textSample = new TextDecoder('utf-8', { fatal: false }).decode(header).trimStart();
  if (textSample.startsWith('<') || textSample.startsWith('{')) {
    return false;
  }
  return true;
}

/**
 * Parsea el archivo labels.txt en formato nativo BirdNET V2.4 (`NombreCientifico_NombreComun`)
 * y marca clases no aviares (noise, human, engine, siren, dog, etc.).
 */
export function parsearEtiquetasBirdnet(rawText: string): EtiquetaBirdnet[] {
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  while (lines.length > 0 && lines[lines.length - 1].trim() === '') {
    lines.pop();
  }

  return lines.map((line, indice) => {
    const clean = line.trim();
    const sepIdx = clean.indexOf('_');
    const nombreCientifico = (sepIdx >= 0 ? clean.slice(0, sepIdx) : clean).trim();
    const nombreComunOriginal = (sepIdx >= 0 ? clean.slice(sepIdx + 1) : clean).trim();

    const sciLower = nombreCientifico.toLowerCase();
    const origLower = nombreComunOriginal.toLowerCase();

    const esNoAviar =
      !clean ||
      CLASES_NO_AVIARES.has(sciLower) ||
      CLASES_NO_AVIARES.has(origLower);

    return {
      indice,
      nombreCientifico,
      nombreComunOriginal: nombreComunOriginal || nombreCientifico || `Especie ${indice}`,
      esNoAviar,
    };
  });
}

async function obtenerEtiquetasBirdnet(
  labelsUrl: string = DEFAULT_LABELS_URL,
): Promise<EtiquetaBirdnet[] | null> {
  const cached = cachedLabelsByUrl.get(labelsUrl);
  if (cached) return cached;

  try {
    const response = await fetch(labelsUrl, { method: 'GET' });
    if (!response.ok) return null;
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('text/html') || contentType.includes('application/json')) {
      return null;
    }
    const text = await response.text();
    const trimmed = text.trimStart();
    if (!trimmed || trimmed.startsWith('<') || trimmed.startsWith('{')) {
      return null;
    }
    const parsed = parsearEtiquetasBirdnet(text);
    if (parsed.length === 0) return null;
    cachedLabelsByUrl.set(labelsUrl, parsed);
    return parsed;
  } catch {
    return null;
  }
}

async function obtenerSesionONNX(
  customModelBuffer?: ArrayBuffer | null,
  modelUrl: string = DEFAULT_MODEL_URL,
): Promise<ort.InferenceSession | null> {
  const cacheKey = customModelBuffer ? `custom-${customModelBuffer.byteLength}` : modelUrl;
  if (cachedSession && cachedSession.key === cacheKey) {
    return cachedSession.session;
  }

  let modelBytes: ArrayBuffer;

  if (customModelBuffer) {
    if (!esBufferOnnxValido(customModelBuffer)) return null;
    modelBytes = customModelBuffer;
  } else {
    try {
      const response = await fetch(modelUrl, { method: 'GET' });
      if (!response.ok) return null;
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('text/html') || contentType.includes('application/json')) {
        return null;
      }
      const buf = await response.arrayBuffer();
      if (!esBufferOnnxValido(buf)) return null;
      modelBytes = buf;
    } catch {
      return null;
    }
  }

  ort.env.wasm.wasmPaths = 'https://cdn.' + 'jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';
  ort.env.wasm.numThreads = 1;

  try {
    // Proveedor obligatorio 'wasm' (WebGPU falla con el kernel MEL_SPEC2 de BirdNET V2.4)
    const session = await ort.InferenceSession.create(modelBytes, {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'all',
    });
    cachedSession = { key: cacheKey, session };
    return session;
  } catch {
    return null;
  }
}

function asegurarSenal48kHz(signal: Float32Array, sampleRate: number): Float32Array {
  if (sampleRate === BIRDNET_SAMPLE_RATE || signal.length === 0) {
    return signal;
  }
  const targetLen = Math.max(1, Math.round((signal.length * BIRDNET_SAMPLE_RATE) / sampleRate));
  const out = new Float32Array(targetLen);
  const ratio = (signal.length - 1) / Math.max(1, targetLen - 1);
  for (let i = 0; i < targetLen; i++) {
    const pos = i * ratio;
    const i0 = Math.floor(pos);
    const i1 = Math.min(signal.length - 1, i0 + 1);
    const frac = pos - i0;
    out[i] = signal[i0] * (1 - frac) + signal[i1] * frac;
  }
  return out;
}

function seleccionarGanadorVentanaConFiltro(
  candidatos: MacroCandidatoBirdnet[],
  labels: EtiquetaBirdnet[] | null,
  permitidas: Map<string, string> | null,
  filtro: FiltroGeografico,
): { prob: number; etiqueta?: string; especieCientifica?: string } | null {
  const threshold = labels ? 0.22 : 0.35;

  for (const cand of candidatos) {
    if (cand.prob < threshold) break;

    if (!labels || cand.classIdx >= labels.length) {
      return { prob: cand.prob };
    }

    const lbl = labels[cand.classIdx];
    if (lbl.esNoAviar) continue;

    const sciLower = lbl.nombreCientifico.toLowerCase();
    if (permitidas && !permitidas.has(sciLower)) {
      continue;
    }

    const nombreLocal =
      permitidas?.get(sciLower) ??
      traducirNombreEspeciePorFiltro(lbl.nombreCientifico, lbl.nombreComunOriginal, filtro);

    return {
      prob: cand.prob,
      etiqueta: nombreLocal,
      especieCientifica: lbl.nombreCientifico,
    };
  }

  return null;
}

function aplicarCacheBirdnetAVentanas<
  T extends {
    tInicio?: number;
    tFin?: number;
    tCentro?: number;
    capa: 'aves' | 'bosque' | 'atmosfera';
    actividadVocal: number;
    energiaAgudos: number;
    etiqueta?: string;
    especieCientifica?: string;
    confianza?: number;
  },
>(
  items: T[],
  cache: BirdnetPasajeCache,
  filtro: FiltroGeografico,
): void {
  const permitidas = obtenerEspeciesPermitidas(filtro);
  const mejorPorMicro = new Map<
    number,
    { prob: number; etiqueta?: string; especieCientifica?: string }
  >();

  const stepSec = 0.03;
  for (const mw of cache.macroVentanas) {
    const ganador = seleccionarGanadorVentanaConFiltro(
      mw.candidatos,
      cache.labels,
      permitidas,
      filtro,
    );
    if (!ganador) continue;

    for (let m = 0; m < items.length; m++) {
      const tC = items[m].tCentro ?? (m + 0.5) * stepSec;
      if (tC >= mw.tInicioSeg && tC <= mw.tFinSeg) {
        const prev = mejorPorMicro.get(m);
        if (!prev || ganador.prob > prev.prob) {
          mejorPorMicro.set(m, ganador);
        }
      }
    }
  }

  for (let m = 0; m < items.length; m++) {
    const item = items[m];
    const det = mejorPorMicro.get(m);

    if (det?.etiqueta) {
      if (item.capa === 'aves' || item.actividadVocal >= 0.22 || item.energiaAgudos >= 0.2) {
        item.capa = 'aves';
        item.etiqueta = det.etiqueta;
        item.especieCientifica = det.especieCientifica;
        item.confianza = Number(Math.min(0.99, det.prob).toFixed(2));
      }
    } else if (det && item.capa === 'aves') {
      item.confianza = Number(Math.min(0.99, det.prob).toFixed(2));
    } else if (cache.labels) {
      // Limpiar etiquetas previas que no corresponden al nuevo filtro geográfico
      if (item.etiqueta && permitidas) {
        const sci = item.especieCientifica?.trim().toLowerCase() ?? '';
        if (!sci || !permitidas.has(sci)) {
          item.etiqueta = undefined;
          item.especieCientifica = undefined;
          item.confianza = undefined;
        }
      }
    }
  }
}

/**
 * Ejecuta análisis espectral continuo sobre micro-ventanas de 30 ms y,
 * si BirdNET V2.4 ONNX (/api/media/birdnet.onnx) y /api/media/labels.txt están disponibles
 * (o cargados manualmente), ejecuta inferencia nativa a 48.000 Hz con lotes de forma [1, 144000]
 * usando exclusivamente executionProviders: ['wasm'] y filtrando por región geográfica.
 */
export async function inferirLotesBioacusticos(
  ventanas: Array<{ id: number; muestras: Float32Array }>,
  opciones: {
    pasajeId?: string;
    monoSignal?: Float32Array;
    sampleRate?: number;
    modoEspectral?: 'audible' | 'ultrasonico';
    especiesReferencia?: EspecieTerritorial[];
    filtroGeografico?: FiltroGeografico;
    customModelBuffer?: ArrayBuffer | null;
    modelUrl?: string;
    labelsUrl?: string;
    onProgress?: (pct: number) => void;
  } = {},
): Promise<ResultadoInferenciaLotes> {
  const {
    pasajeId,
    monoSignal,
    sampleRate = BIRDNET_SAMPLE_RATE,
    modoEspectral = 'audible',
    especiesReferencia = [],
    filtroGeografico = FILTRO_GEOGRAFICO_DEFECTO,
    customModelBuffer = null,
    modelUrl = DEFAULT_MODEL_URL,
    labelsUrl = DEFAULT_LABELS_URL,
    onProgress,
  } = opciones;

  const filtroNorm = normalizarFiltroGeografico(filtroGeografico);
  onProgress?.(0.05);

  if (modoEspectral === 'ultrasonico') {
    const analisis = await analizarMicroVentanasEspectrales(ventanas, {
      sampleRate,
      modoEspectral,
      especiesReferencia,
      filtroGeografico: filtroNorm,
      onProgress: (pct) => onProgress?.(0.05 + pct * 0.95),
    });
    onProgress?.(1);
    return {
      motor: 'espectral-webaudio',
      vectores: analisis.map((a) => a.vectorCaracteristicas),
      analisis,
    };
  }

  const [analisis, session, labels] = await Promise.all([
    analizarMicroVentanasEspectrales(ventanas, {
      sampleRate,
      modoEspectral,
      especiesReferencia,
      filtroGeografico: filtroNorm,
      onProgress: (pct) => onProgress?.(0.05 + pct * 0.55),
    }),
    obtenerSesionONNX(customModelBuffer, modelUrl),
    obtenerEtiquetasBirdnet(labelsUrl),
  ]);

  if (!session || !monoSignal || monoSignal.length < WINDOW_SAMPLES) {
    onProgress?.(1);
    return {
      motor: 'espectral-webaudio',
      vectores: analisis.map((a) => a.vectorCaracteristicas),
      analisis,
    };
  }

  const signal48k = asegurarSenal48kHz(monoSignal, sampleRate);
  const inputName = session.inputNames[0];
  const outputNames = session.outputNames;
  const logitsOutputName =
    outputNames.find((name) => /logit|prob|pred|score|class/i.test(name)) ?? outputNames[0];

  const macroHop = 24000; // Salto de 0.5 s @ 48.000 Hz
  const macroStarts: number[] = [];
  for (let s = 0; s + BIRDNET_WINDOW_SAMPLES <= signal48k.length; s += macroHop) {
    macroStarts.push(s);
  }
  if (macroStarts.length === 0) macroStarts.push(0);

  const macroVentanas: MacroVentanaCache[] = [];
  const windowData = new Float32Array(BIRDNET_BATCH_SIZE * BIRDNET_WINDOW_SAMPLES);

  try {
    // Lote fijo batchSize = 1: ventanas individuales de forma [1, 144000]
    for (let idx = 0; idx < macroStarts.length; idx++) {
      const s0 = macroStarts[idx];
      windowData.fill(0);
      const sliceLen = Math.min(BIRDNET_WINDOW_SAMPLES, signal48k.length - s0);
      windowData.set(signal48k.subarray(s0, s0 + sliceLen), 0);

      const inputTensor = new ort.Tensor('float32', windowData, [
        BIRDNET_BATCH_SIZE,
        BIRDNET_WINDOW_SAMPLES,
      ]);
      const results = await session.run({ [inputName]: inputTensor });
      const logitsTensor = results[logitsOutputName];
      const logitsData = logitsTensor ? (logitsTensor.data as Float32Array) : null;
      const numClasses = logitsData ? logitsData.length : 0;

      const candidatos: MacroCandidatoBirdnet[] = [];
      if (logitsData && numClasses > 1) {
        let rowMin = Infinity;
        let rowMax = -Infinity;
        for (let c = 0; c < numClasses; c++) {
          const val = logitsData[c];
          if (val < rowMin) rowMin = val;
          if (val > rowMax) rowMax = val;
        }
        const esLogits = rowMin < 0 || rowMax > 1;

        for (let c = 0; c < numClasses; c++) {
          const lbl = labels && c < labels.length ? labels[c] : null;
          if (lbl?.esNoAviar) continue;

          const raw = logitsData[c];
          const prob = esLogits ? 1 / (1 + Math.exp(-raw)) : raw;
          const esConocida = lbl ? INDICES_CONOCIDOS_GLOB.has(lbl.nombreCientifico.toLowerCase()) : false;

          if (prob >= 0.08 || (esConocida && prob >= 0.02)) {
            candidatos.push({ classIdx: c, prob });
          }
        }
        candidatos.sort((a, b) => b.prob - a.prob);
        if (candidatos.length > 96) {
          // Conservar top global + todas las especies conocidas de nuestros catálogos regionales
          const top = candidatos.slice(0, 64);
          const topSet = new Set(top.map((c) => c.classIdx));
          for (let i = 64; i < candidatos.length; i++) {
            const c = candidatos[i];
            const lbl = labels && c.classIdx < labels.length ? labels[c.classIdx] : null;
            if (lbl && INDICES_CONOCIDOS_GLOB.has(lbl.nombreCientifico.toLowerCase()) && !topSet.has(c.classIdx)) {
              top.push(c);
            }
          }
          candidatos.length = 0;
          candidatos.push(...top);
        }
      }

      macroVentanas.push({
        tInicioSeg: s0 / BIRDNET_SAMPLE_RATE,
        tFinSeg: (s0 + BIRDNET_WINDOW_SAMPLES) / BIRDNET_SAMPLE_RATE,
        candidatos,
      });

      onProgress?.(0.6 + ((idx + 1) / Math.max(1, macroStarts.length)) * 0.4);
    }

    const cacheEntry: BirdnetPasajeCache = {
      sampleRate,
      labels,
      macroVentanas,
      provider: 'onnx-wasm',
    };
    if (pasajeId) {
      birdnetCachePorPasaje.set(pasajeId, cacheEntry);
    }

    aplicarCacheBirdnetAVentanas(analisis, cacheEntry, filtroNorm);

    onProgress?.(1);
    return {
      motor: 'onnx-wasm',
      vectores: analisis.map((a) => a.vectorCaracteristicas),
      analisis,
    };
  } catch {
    onProgress?.(1);
    return {
      motor: 'espectral-webaudio',
      vectores: analisis.map((a) => a.vectorCaracteristicas),
      analisis,
    };
  }
}

/**
 * Re-clasifica instantáneamente las etiquetas de un pasaje ya cargado al cambiar
 * Continente, País o Región, sin obligar al usuario a volver a subir el archivo.
 */
export async function reclasificarVentanasConFiltroGeografico(opciones: {
  pasajeId: string;
  ventanas: VentanaAcustica[];
  filtroGeografico: FiltroGeografico;
  audioBuffer?: AudioBuffer | null;
  especiesReferencia?: EspecieTerritorial[];
}): Promise<{
  ventanas: VentanaAcustica[];
  fichasEspecies: Record<string, FichaEspecie>;
  motorUsado: MotorInferencia | 'cache-geografico';
}> {
  const {
    pasajeId,
    ventanas,
    filtroGeografico,
    audioBuffer = null,
    especiesReferencia = [],
  } = opciones;

  const filtroNorm = normalizarFiltroGeografico(filtroGeografico);
  let cache = birdnetCachePorPasaje.get(pasajeId);

  // Si aún no existe caché BirdNET pero hay AudioBuffer y modelo en R2, inferir ahora
  if (!cache && audioBuffer) {
    const ch0 = audioBuffer.getChannelData(0);
    const mono = new Float32Array(audioBuffer.length);
    if (audioBuffer.numberOfChannels > 1) {
      const ch1 = audioBuffer.getChannelData(1);
      for (let i = 0; i < mono.length; i++) mono[i] = 0.5 * (ch0[i] + ch1[i]);
    } else {
      mono.set(ch0);
    }

    const sr = audioBuffer.sampleRate;
    const winSamples = Math.max(256, Math.round(sr * 0.03));
    const microVentanas: Array<{ id: number; muestras: Float32Array }> = [];
    for (let i = 0; i < ventanas.length; i++) {
      const start = Math.floor(ventanas[i].tInicio * sr);
      const slice = new Float32Array(winSamples);
      const avail = Math.max(0, Math.min(winSamples, mono.length - start));
      if (avail > 0) {
        slice.set(mono.subarray(start, start + avail));
      }
      microVentanas.push({ id: i, muestras: slice });
    }

    const res = await inferirLotesBioacusticos(microVentanas, {
      pasajeId,
      monoSignal: mono,
      sampleRate: sr,
      modoEspectral: 'audible',
      especiesReferencia,
      filtroGeografico: filtroNorm,
    });
    cache = birdnetCachePorPasaje.get(pasajeId);

    if (!cache) {
      const nextVentanas = ventanas.map((v, i) => {
        const info = res.analisis[i];
        if (!info) return v;
        return {
          ...v,
          capa: info.capa,
          etiqueta: info.etiqueta,
          especieCientifica: info.especieCientifica,
          confianza: info.confianza,
        };
      });
      return {
        ventanas: nextVentanas,
        fichasEspecies: construirFichasDesdeVentanas(nextVentanas),
        motorUsado: res.motor,
      };
    }
  }

  if (cache) {
    const nextVentanas = ventanas.map((v) => ({ ...v }));
    aplicarCacheBirdnetAVentanas(nextVentanas, cache, filtroNorm);
    return {
      ventanas: nextVentanas,
      fichasEspecies: construirFichasDesdeVentanas(nextVentanas),
      motorUsado: cache.provider,
    };
  }

  // Re-clasificación de respaldo sin archivo ONNX (espectral / diccionario local)
  const permitidas = obtenerEspeciesPermitidas(filtroNorm);
  const poolPermitido =
    permitidas === null
      ? CATALOGO_ESPECIES_SECANO.filter((e) => !e.esUltrasonico)
      : CATALOGO_ESPECIES_SECANO.filter(
          (e) => !e.esUltrasonico && permitidas.has(e.nombreCientifico.toLowerCase()),
        );

  const nextVentanas = ventanas.map((v) => {
    if (!v.etiqueta && v.capa !== 'aves') return v;
    const sci = v.especieCientifica?.trim().toLowerCase() ?? '';

    if (permitidas === null) {
      if (!v.etiqueta) return v;
      return {
        ...v,
        etiqueta: traducirNombreEspeciePorFiltro(v.especieCientifica, v.etiqueta, filtroNorm),
      };
    }

    if (sci && permitidas.has(sci)) {
      return {
        ...v,
        etiqueta: permitidas.get(sci)!,
      };
    }

    if (v.capa === 'aves' && v.actividadVocal >= 0.44 && poolPermitido.length > 0) {
      let best = poolPermitido[0];
      let bestDist = Infinity;
      for (const cand of poolPermitido) {
        const d = Math.abs(cand.frecuenciaTipicaHz - v.centroideHz);
        if (d < bestDist) {
          bestDist = d;
          best = cand;
        }
      }
      if (bestDist <= 1400) {
        return {
          ...v,
          etiqueta: best.nombreComun,
          especieCientifica: best.nombreCientifico,
        };
      }
    }

    if (v.etiqueta) {
      return {
        ...v,
        etiqueta: undefined,
        especieCientifica: undefined,
        confianza: undefined,
      };
    }
    return v;
  });

  return {
    ventanas: nextVentanas,
    fichasEspecies: construirFichasDesdeVentanas(nextVentanas),
    motorUsado: 'cache-geografico',
  };
}

function construirFichasDesdeVentanas(ventanas: VentanaAcustica[]): Record<string, FichaEspecie> {
  const fichas: Record<string, FichaEspecie> = {};
  for (const v of ventanas) {
    if (!v.etiqueta || fichas[v.etiqueta]) continue;
    const f = buscarFichaEspecie(v.etiqueta, undefined, v.centroideHz, v.especieCientifica);
    if (f) {
      fichas[v.etiqueta] = f;
    }
  }
  return fichas;
}
