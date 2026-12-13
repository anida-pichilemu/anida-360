import * as ort from 'onnxruntime-web';
import { CATALOGO_ESPECIES_SECANO } from '../data/especiesCatalogo';
import type { EspecieTerritorial, MotorInferencia } from '../types/bioacustica';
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
  nombreComun: string;
  esNoAviar: boolean;
}

export const BIRDNET_SAMPLE_RATE = 48000;
export const BIRDNET_WINDOW_SECONDS = 3;
export const BIRDNET_WINDOW_SAMPLES = BIRDNET_SAMPLE_RATE * BIRDNET_WINDOW_SECONDS; // 144.000 muestras @ 48 kHz

const DEFAULT_MODEL_URL =
  (import.meta.env.VITE_MODEL_URL as string | undefined) || '/api/media/birdnet.onnx';
const DEFAULT_LABELS_URL =
  (import.meta.env.VITE_LABELS_URL as string | undefined) || '/api/media/labels.txt';

// Mapeo prioritario de nombres científicos BirdNET V2.4 a nombres comunes chilenos (Secano Costero)
const MAPA_ESPECIES_CHILE: Record<string, string> = {
  'milvago chimango': 'Tiuque',
  'daptrius chimango': 'Tiuque',
  'diuca diuca': 'Diuca',
  'vanellus chilensis': 'Queltehue',
  'tachuris rubrigastra': 'Siete colores',
  'phleocryptes melanops': 'Trabajador',
  'troglodytes aedon': 'Chercán',
  'mimus thenca': 'Tenca',
  'zonotrichia capensis': 'Chincol',
  'leistes loyca': 'Loica',
  'sturnella loyca': 'Loica',
  'elaenia albiceps': 'Fío-fío',
};

for (const esp of CATALOGO_ESPECIES_SECANO) {
  const key = esp.nombreCientifico.trim().toLowerCase();
  if (key && !MAPA_ESPECIES_CHILE[key]) {
    MAPA_ESPECIES_CHILE[key] = esp.nombreComun;
  }
}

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

function configurarEntornoOnnxWasm(): void {
  ort.env.wasm.wasmPaths = 'https://cdn.' + 'jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';
  ort.env.wasm.numThreads = 1;
}

configurarEntornoOnnxWasm();

let cachedSession: {
  key: string;
  session: ort.InferenceSession;
  provider: 'onnx-webgpu' | 'onnx-wasm';
} | null = null;

const cachedLabelsByUrl = new Map<string, EtiquetaBirdnet[]>();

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
 * y traduce especies del Secano Costero chileno a su nombre común local.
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
    const nombreOriginal = (sepIdx >= 0 ? clean.slice(sepIdx + 1) : clean).trim();

    const sciLower = nombreCientifico.toLowerCase();
    const origLower = nombreOriginal.toLowerCase();
    const nombreComun =
      MAPA_ESPECIES_CHILE[sciLower] || nombreOriginal || nombreCientifico || `Especie ${indice}`;

    const esNoAviar =
      !clean ||
      CLASES_NO_AVIARES.has(sciLower) ||
      CLASES_NO_AVIARES.has(origLower);

    return {
      indice,
      nombreCientifico,
      nombreComun,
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
): Promise<{
  session: ort.InferenceSession;
  provider: 'onnx-webgpu' | 'onnx-wasm';
} | null> {
  const cacheKey = customModelBuffer ? `custom-${customModelBuffer.byteLength}` : modelUrl;
  if (cachedSession && cachedSession.key === cacheKey) {
    return { session: cachedSession.session, provider: cachedSession.provider };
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

  configurarEntornoOnnxWasm();

  const hasWebGpu = typeof navigator !== 'undefined' && 'gpu' in navigator;
  const providers: Array<'webgpu' | 'wasm'> = hasWebGpu ? ['webgpu', 'wasm'] : ['wasm'];

  for (const ep of providers) {
    try {
      const session = await ort.InferenceSession.create(modelBytes, {
        executionProviders: [ep],
        graphOptimizationLevel: 'all',
      });
      const providerTag = ep === 'webgpu' ? 'onnx-webgpu' : 'onnx-wasm';
      cachedSession = { key: cacheKey, session, provider: providerTag };
      return { session, provider: providerTag };
    } catch {
      // Intentar siguiente proveedor (WebGPU -> WASM)
    }
  }

  return null;
}

function asegurarSeñal48kHz(signal: Float32Array, sampleRate: number): Float32Array {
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

/**
 * Ejecuta análisis espectral continuo sobre micro-ventanas de 30 ms y,
 * si el modelo BirdNET V2.4 ONNX (/api/media/birdnet.onnx) y sus etiquetas
 * (/api/media/labels.txt) están disponibles en R2 (o cargados manualmente),
 * ejecuta inferencia nativa a 48.000 Hz (144.000 muestras = 3 s) por macro-lotes.
 */
export async function inferirLotesBioacusticos(
  ventanas: Array<{ id: number; muestras: Float32Array }>,
  opciones: {
    monoSignal?: Float32Array;
    sampleRate?: number;
    modoEspectral?: 'audible' | 'ultrasonico';
    especiesReferencia?: EspecieTerritorial[];
    customModelBuffer?: ArrayBuffer | null;
    modelUrl?: string;
    labelsUrl?: string;
    batchSize?: number;
    onProgress?: (pct: number) => void;
  } = {},
): Promise<ResultadoInferenciaLotes> {
  const {
    monoSignal,
    sampleRate = BIRDNET_SAMPLE_RATE,
    modoEspectral = 'audible',
    especiesReferencia = [],
    customModelBuffer = null,
    modelUrl = DEFAULT_MODEL_URL,
    labelsUrl = DEFAULT_LABELS_URL,
    batchSize = 8,
    onProgress,
  } = opciones;

  onProgress?.(0.05);

  // En modo ultrasónico (96/192 kHz) usamos exclusivamente el análisis espectral de banda alta
  if (modoEspectral === 'ultrasonico') {
    const analisis = await analizarMicroVentanasEspectrales(ventanas, {
      sampleRate,
      modoEspectral,
      especiesReferencia,
      onProgress: (pct) => onProgress?.(0.05 + pct * 0.95),
    });
    onProgress?.(1);
    return {
      motor: 'espectral-webaudio',
      vectores: analisis.map((a) => a.vectorCaracteristicas),
      analisis,
    };
  }

  // Ejecutar análisis de micro-ventanas (30 ms), carga de birdnet.onnx y carga de labels.txt en paralelo
  const [analisis, onnxLoaded, labels] = await Promise.all([
    analizarMicroVentanasEspectrales(ventanas, {
      sampleRate,
      modoEspectral,
      especiesReferencia,
      onProgress: (pct) => onProgress?.(0.05 + pct * 0.6),
    }),
    obtenerSesionONNX(customModelBuffer, modelUrl),
    obtenerEtiquetasBirdnet(labelsUrl),
  ]);

  if (!onnxLoaded || !monoSignal || monoSignal.length < WINDOW_SAMPLES) {
    onProgress?.(1);
    return {
      motor: 'espectral-webaudio',
      vectores: analisis.map((a) => a.vectorCaracteristicas),
      analisis,
    };
  }

  const signal48k = asegurarSeñal48kHz(monoSignal, sampleRate);
  const { session, provider } = onnxLoaded;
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

  const mejorDeteccionPorMicro = new Map<
    number,
    { prob: number; etiqueta?: string; especieCientifica?: string }
  >();

  try {
    for (let start = 0; start < macroStarts.length; start += batchSize) {
      const end = Math.min(macroStarts.length, start + batchSize);
      const count = end - start;
      const batchData = new Float32Array(count * BIRDNET_WINDOW_SAMPLES);

      for (let b = 0; b < count; b++) {
        const s0 = macroStarts[start + b];
        const sliceLen = Math.min(BIRDNET_WINDOW_SAMPLES, signal48k.length - s0);
        batchData.set(signal48k.subarray(s0, s0 + sliceLen), b * BIRDNET_WINDOW_SAMPLES);
      }

      const inputTensor = new ort.Tensor('float32', batchData, [count, BIRDNET_WINDOW_SAMPLES]);
      const results = await session.run({ [inputName]: inputTensor });
      const logitsTensor = results[logitsOutputName];
      const logitsData = logitsTensor ? (logitsTensor.data as Float32Array) : null;
      const numClasses = logitsData ? Math.max(1, Math.floor(logitsData.length / count)) : 0;

      if (logitsData && numClasses > 1) {
        const microPorPaso = Math.max(1, Math.round(sampleRate * 0.03));

        for (let b = 0; b < count; b++) {
          const baseOffset = b * numClasses;
          let rowMin = Infinity;
          let rowMax = -Infinity;
          let bestClassIdx = -1;
          let bestAvianScore = -Infinity;

          for (let c = 0; c < numClasses; c++) {
            const val = logitsData[baseOffset + c];
            if (val < rowMin) rowMin = val;
            if (val > rowMax) rowMax = val;

            if (labels && c < labels.length && labels[c].esNoAviar) {
              continue;
            }
            if (val > bestAvianScore) {
              bestAvianScore = val;
              bestClassIdx = c;
            }
          }

          if (bestClassIdx < 0) continue;

          const esLogits = rowMin < 0 || rowMax > 1;
          const prob = esLogits
            ? 1 / (1 + Math.exp(-bestAvianScore))
            : bestAvianScore;

          const labelObj = labels && bestClassIdx < labels.length ? labels[bestClassIdx] : null;
          const threshold = labelObj ? 0.25 : 0.35;

          if (prob >= threshold) {
            const s0_48k = macroStarts[start + b];
            const tInicioSeg = s0_48k / BIRDNET_SAMPLE_RATE;
            const tFinSeg = (s0_48k + BIRDNET_WINDOW_SAMPLES) / BIRDNET_SAMPLE_RATE;
            const microStart = Math.max(0, Math.floor((tInicioSeg * sampleRate) / microPorPaso));
            const microEnd = Math.min(
              analisis.length,
              Math.ceil((tFinSeg * sampleRate) / microPorPaso),
            );

            for (let m = microStart; m < microEnd; m++) {
              const prev = mejorDeteccionPorMicro.get(m);
              if (!prev || prob > prev.prob) {
                mejorDeteccionPorMicro.set(m, {
                  prob,
                  etiqueta: labelObj?.nombreComun,
                  especieCientifica: labelObj?.nombreCientifico,
                });
              }
            }
          }
        }
      }

      onProgress?.(0.65 + (end / Math.max(1, macroStarts.length)) * 0.35);
    }

    for (const [m, det] of mejorDeteccionPorMicro.entries()) {
      const item = analisis[m];
      if (!item) continue;

      if (det.etiqueta) {
        if (item.capa === 'aves' || item.actividadVocal >= 0.22 || item.energiaAgudos >= 0.2) {
          item.capa = 'aves';
          item.etiqueta = det.etiqueta;
          item.especieCientifica = det.especieCientifica;
          item.confianza = Number(Math.min(0.99, det.prob).toFixed(2));
        }
      } else if (item.capa === 'aves') {
        item.confianza = Number(Math.min(0.99, det.prob).toFixed(2));
      }
    }

    onProgress?.(1);
    return {
      motor: provider,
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
