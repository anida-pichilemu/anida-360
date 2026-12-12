import * as ort from 'onnxruntime-web';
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

const BIRDNET_WINDOW_SAMPLES = 48000 * 3; // 144.000 muestras (3 s @ 48 kHz)

const DEFAULT_MODEL_URL =
  (import.meta.env.VITE_MODEL_URL as string | undefined) || '/api/media/birdnet.onnx';

let cachedSession: {
  key: string;
  session: ort.InferenceSession;
  provider: 'onnx-webgpu' | 'onnx-wasm';
} | null = null;

function esBufferOnnxValido(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 1024) return false;
  const header = new Uint8Array(buffer.slice(0, 16));
  const textSample = new TextDecoder('utf-8', { fatal: false }).decode(header).trimStart();
  if (textSample.startsWith('<') || textSample.startsWith('{')) {
    return false;
  }
  return true;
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

  ort.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';
  ort.env.wasm.numThreads = Math.min(4, navigator.hardwareConcurrency || 2);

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

/**
 * Ejecuta análisis espectral continuo sobre micro-ventanas de 30 ms y,
 * si hay un modelo birdnet.onnx disponible, lo aplica por macro-lotes de 3 s
 * para enriquecer la confianza de detección bioacústica.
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
    batchSize?: number;
    onProgress?: (pct: number) => void;
  } = {},
): Promise<ResultadoInferenciaLotes> {
  const {
    monoSignal,
    sampleRate = 48000,
    modoEspectral = 'audible',
    especiesReferencia = [],
    customModelBuffer = null,
    modelUrl = DEFAULT_MODEL_URL,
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

  // Ejecutar análisis de micro-ventanas (30 ms) y carga neuronal BirdNET ONNX en paralelo
  const [analisis, onnxLoaded] = await Promise.all([
    analizarMicroVentanasEspectrales(ventanas, {
      sampleRate,
      modoEspectral,
      especiesReferencia,
      onProgress: (pct) => onProgress?.(0.05 + pct * 0.6),
    }),
    obtenerSesionONNX(customModelBuffer, modelUrl),
  ]);

  if (!onnxLoaded || !monoSignal || monoSignal.length < WINDOW_SAMPLES) {
    onProgress?.(1);
    return {
      motor: 'espectral-webaudio',
      vectores: analisis.map((a) => a.vectorCaracteristicas),
      analisis,
    };
  }

  const { session, provider } = onnxLoaded;
  const inputName = session.inputNames[0];
  const outputNames = session.outputNames;
  const logitsOutputName =
    outputNames.find((name) => /logit|prob|pred|score|class/i.test(name)) ?? outputNames[0];

  const macroHop = 24000; // 0.5 s
  const macroStarts: number[] = [];
  for (let s = 0; s + BIRDNET_WINDOW_SAMPLES <= monoSignal.length; s += macroHop) {
    macroStarts.push(s);
  }
  if (macroStarts.length === 0) macroStarts.push(0);

  try {
    for (let start = 0; start < macroStarts.length; start += batchSize) {
      const end = Math.min(macroStarts.length, start + batchSize);
      const count = end - start;
      const batchData = new Float32Array(count * BIRDNET_WINDOW_SAMPLES);

      for (let b = 0; b < count; b++) {
        const s0 = macroStarts[start + b];
        const sliceLen = Math.min(BIRDNET_WINDOW_SAMPLES, monoSignal.length - s0);
        batchData.set(monoSignal.subarray(s0, s0 + sliceLen), b * BIRDNET_WINDOW_SAMPLES);
      }

      const inputTensor = new ort.Tensor('float32', batchData, [count, BIRDNET_WINDOW_SAMPLES]);
      const results = await session.run({ [inputName]: inputTensor });
      const logitsTensor = results[logitsOutputName];
      const logitsData = logitsTensor ? (logitsTensor.data as Float32Array) : null;
      const numClasses = logitsData ? Math.max(1, Math.floor(logitsData.length / count)) : 0;

      if (logitsData && numClasses > 1) {
        for (let b = 0; b < count; b++) {
          let maxVal = -Infinity;
          for (let c = 0; c < numClasses; c++) {
            const val = logitsData[b * numClasses + c];
            if (val > maxVal) maxVal = val;
          }
          const prob = maxVal > 1 || maxVal < 0 ? 1 / (1 + Math.exp(-maxVal)) : maxVal;
          if (prob > 0.35) {
            const s0 = macroStarts[start + b];
            const microStart = Math.floor(s0 / WINDOW_SAMPLES);
            const microEnd = Math.min(
              analisis.length,
              Math.ceil((s0 + BIRDNET_WINDOW_SAMPLES) / WINDOW_SAMPLES),
            );
            for (let m = microStart; m < microEnd; m++) {
              if (analisis[m].capa === 'aves') {
                analisis[m].confianza = Number(Math.min(0.99, prob).toFixed(2));
              }
            }
          }
        }
      }

      onProgress?.(0.65 + (end / Math.max(1, macroStarts.length)) * 0.35);
    }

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
