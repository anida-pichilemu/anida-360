import * as ort from 'onnxruntime-web';
import type { EspecieTerritorial, MotorInferencia } from '../types/bioacustica';
import { WINDOW_SAMPLES } from './audioDecoder';
import { analizarMicroVentanasEspectrales, type AnalisisEspectralVentana } from './spectralFallback';

export interface ResultadoInferenciaLotes {
  motor: MotorInferencia;
  vectores: number[][];
  analisis: AnalisisEspectralVentana[];
}

const V3_SAMPLE_RATE = 32000;
const V3_WINDOW_SAMPLES = V3_SAMPLE_RATE * 3;
const DEFAULT_MODEL_URL = (import.meta.env.VITE_MODEL_URL as string | undefined) || '/api/media/birdnet.onnx';
const DEFAULT_LABELS_URL = '/api/media/labels.csv';

const NOMBRES_CHILE: Record<string, string> = {
  'Milvago chimango': 'Tiuque', 'Daptrius chimango': 'Tiuque', 'Phalcoboenus chimango': 'Tiuque',
  'Vanellus chilensis': 'Queltehue', 'Tachuris rubrigastra': 'Siete colores', 'Phleocryptes melanops': 'Trabajador',
  'Troglodytes aedon': 'Chercán', 'Troglodytes musculus': 'Chercán', 'Mimus thenca': 'Tenca',
  'Zonotrichia capensis': 'Chincol', 'Leistes loyca': 'Loica', 'Sturnella loyca': 'Loica',
  'Elaenia albiceps': 'Fío-fío', 'Turdus falcklandii': 'Zorzal', 'Curaeus curaeus': 'Tordo',
  'Sephanoides sephaniodes': 'Picaflor chico', 'Colaptes pitius': 'Pitío', 'Anairetes parulus': 'Cachudito',
  'Colorhamphus parvirostris': 'Viudita', 'Xolmis pyrope': 'Diucón', 'Diuca diuca': 'Diuca',
  'Sicalis luteola': 'Chirihue', 'Spinus barbatus': 'Jilguero', 'Zenaida auriculata': 'Tórtola',
  'Columbina picui': 'Tortolita cuyana', 'Patagioenas araucana': 'Torcaza', 'Parabuteo unicinctus': 'Peuco',
  'Geranoaetus polyosoma': 'Aguilucho', 'Falco sparverius': 'Cernícalo', 'Tyto alba': 'Lechuza',
  'Glaucidium nanum': 'Chuncho', 'Athene cunicularia': 'Pequén', 'Larus dominicanus': 'Gaviota dominicana',
  'Phalacrocorax brasilianus': 'Yeco', 'Ardea alba': 'Garza grande', 'Egretta thula': 'Garza chica',
  'Theristicus melanopis': 'Bandurria', 'Fulica armillata': 'Tagua', 'Anas georgica': 'Pato jergón grande',
  'Cinclodes patagonicus': 'Churrete', 'Aphrastura spinicauda': 'Rayadito', 'Scelorchilus rubecula': 'Chucao',
};

let cachedSession: { key: string; session: ort.InferenceSession; provider: 'onnx-webgpu' | 'onnx-wasm' } | null = null;
let cachedLabels: Array<{ cientifico: string; comun: string }> | null = null;
function esBufferOnnxValido(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 1024) return false;
  const textSample = new TextDecoder('utf-8', { fatal: false }).decode(new Uint8Array(buffer.slice(0, 16))).trimStart();
  return !textSample.startsWith('<') && !textSample.startsWith('{');
}

async function obtenerEtiquetasV3(labelsUrl: string = DEFAULT_LABELS_URL) {
  if (cachedLabels) return cachedLabels;
  try {
    const res = await fetch(labelsUrl);
    if (!res.ok) return [];
    const lines = (await res.text()).split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length === 0) return [];
    const firstLower = lines[0].toLowerCase();
    const startIdx = firstLower.includes('scientific') || firstLower.includes('label') || firstLower.includes('species') ? 1 : 0;
    const parsed: Array<{ cientifico: string; comun: string }> = [];
    for (let i = startIdx; i < lines.length; i++) {
      const line = lines[i];
      const cols = line.includes(';') ? line.split(';') : line.split(',');
      let cientifico = '', comun = '';
      if (cols.length >= 3 && /^\d+$/.test(cols[0].trim())) {
        cientifico = cols[1].replace(/^"|"$/g, '').trim();
        comun = cols[2].replace(/^"|"$/g, '').trim();
      } else if (cols.length >= 2) {
        const c0 = cols[0].replace(/^"|"$/g, '').trim(), c1 = cols[1].replace(/^"|"$/g, '').trim();
        if (c0.includes('_')) {
          const p = c0.split('_');
          cientifico = p[0].trim(); comun = p.slice(1).join(' ').trim() || c1;
        } else { cientifico = c0; comun = c1; }
      } else {
        const p = line.split('_');
        cientifico = p[0].trim(); comun = p.slice(1).join(' ').trim() || cientifico;
      }
      parsed.push({ cientifico, comun: NOMBRES_CHILE[cientifico] || comun || cientifico });
    }
    cachedLabels = parsed;
    return parsed;
  } catch { return []; }
}

async function obtenerSesionONNX(customModelBuffer?: ArrayBuffer | null, modelUrl: string = DEFAULT_MODEL_URL) {
  const cacheKey = customModelBuffer ? `custom-${customModelBuffer.byteLength}` : modelUrl;
  if (cachedSession && cachedSession.key === cacheKey) return { session: cachedSession.session, provider: cachedSession.provider };
  let modelBytes: ArrayBuffer;
  if (customModelBuffer) {
    if (!esBufferOnnxValido(customModelBuffer)) return null;
    modelBytes = customModelBuffer;
  } else {
    try {
      const response = await fetch(modelUrl, { method: 'GET' });
      if (!response.ok) return null;
      const ct = response.headers.get('content-type') || '';
      if (ct.includes('text/html') || ct.includes('application/json')) return null;
      const buf = await response.arrayBuffer();
      if (!esBufferOnnxValido(buf)) return null;
      modelBytes = buf;
    } catch { return null; }
  }
  ort.env.wasm.wasmPaths = 'https://cdn.' + 'jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';
  ort.env.wasm.numThreads = 1;
  const providers: Array<'webgpu' | 'wasm'> = typeof navigator !== 'undefined' && 'gpu' in navigator ? ['webgpu', 'wasm'] : ['wasm'];
  for (const ep of providers) {
    try {
      const session = await ort.InferenceSession.create(modelBytes, { executionProviders: [ep], graphOptimizationLevel: 'all' });
      const providerTag = ep === 'webgpu' ? 'onnx-webgpu' : 'onnx-wasm';
      cachedSession = { key: cacheKey, session, provider: providerTag };
      return { session, provider: providerTag };
    } catch {}
  }
  return null;
}

function remuestrearA32kHz(monoSignal: Float32Array, startSample: number, sourceRate: number): Float32Array {
  const out = new Float32Array(V3_WINDOW_SAMPLES);
  const ratio = sourceRate / V3_SAMPLE_RATE;
  const maxSrcIdx = monoSignal.length - 1;
  for (let i = 0; i < V3_WINDOW_SAMPLES; i++) {
    const srcPos = startSample + i * ratio;
    if (srcPos >= maxSrcIdx) break;
    const idx0 = Math.floor(srcPos);
    const idx1 = Math.min(maxSrcIdx, idx0 + 1);
    const frac = srcPos - idx0;
    out[i] = monoSignal[idx0] * (1 - frac) + monoSignal[idx1] * frac;
  }
  return out;
}
export async function inferirLotesBioacusticos(
  ventanas: Array<{ id: number; muestras: Float32Array }>,
  opciones: {
    monoSignal?: Float32Array; sampleRate?: number; modoEspectral?: 'audible' | 'ultrasonico';
    especiesReferencia?: EspecieTerritorial[]; customModelBuffer?: ArrayBuffer | null;
    modelUrl?: string; batchSize?: number; onProgress?: (pct: number) => void;
  } = {},
): Promise<ResultadoInferenciaLotes> {
  const { monoSignal, sampleRate = 48000, modoEspectral = 'audible', especiesReferencia = [], customModelBuffer = null, modelUrl = DEFAULT_MODEL_URL, batchSize = 4, onProgress } = opciones;
  onProgress?.(0.05);
  if (modoEspectral === 'ultrasonico') {
    const analisis = await analizarMicroVentanasEspectrales(ventanas, { sampleRate, modoEspectral, especiesReferencia, onProgress: (pct) => onProgress?.(0.05 + pct * 0.95) });
    onProgress?.(1);
    return { motor: 'espectral-webaudio', vectores: analisis.map((a) => a.vectorCaracteristicas), analisis };
  }
  const [analisis, onnxLoaded, labels] = await Promise.all([
    analizarMicroVentanasEspectrales(ventanas, { sampleRate, modoEspectral, especiesReferencia, onProgress: (pct) => onProgress?.(0.05 + pct * 0.5) }),
    obtenerSesionONNX(customModelBuffer, modelUrl),
    obtenerEtiquetasV3(),
  ]);
  if (!onnxLoaded || !monoSignal || monoSignal.length < WINDOW_SAMPLES) {
    onProgress?.(1);
    return { motor: 'espectral-webaudio', vectores: analisis.map((a) => a.vectorCaracteristicas), analisis };
  }
  const { session, provider } = onnxLoaded;
  const inputName = session.inputNames[0];
  const logitsOutputName = session.outputNames.find((n) => !/embed/i.test(n)) ?? session.outputNames[0];
  const sourceWindowSamples = Math.round(sampleRate * 3);
  const macroHop = Math.round(sampleRate * 1.0);
  const macroStarts: number[] = [];
  for (let s = 0; s + sourceWindowSamples <= monoSignal.length; s += macroHop) macroStarts.push(s);
  if (macroStarts.length === 0) macroStarts.push(0);

  try {
    for (let m = 0; m < analisis.length; m++) {
      analisis[m].etiqueta = undefined;
      analisis[m].especieCientifica = undefined;
      analisis[m].confianza = undefined;
    }
    for (let start = 0; start < macroStarts.length; start += batchSize) {
      const end = Math.min(macroStarts.length, start + batchSize);
      const count = end - start;
      const batchData = new Float32Array(count * V3_WINDOW_SAMPLES);
      for (let b = 0; b < count; b++) batchData.set(remuestrearA32kHz(monoSignal, macroStarts[start + b], sampleRate), b * V3_WINDOW_SAMPLES);
      const inputTensor = new ort.Tensor('float32', batchData, [count, V3_WINDOW_SAMPLES]);
      const results = await session.run({ [inputName]: inputTensor });
      const logitsTensor = results[logitsOutputName];
      const logitsData = logitsTensor ? (logitsTensor.data as Float32Array) : null;
      const numClasses = logitsData ? Math.max(1, Math.floor(logitsData.length / count)) : 0;

      if (logitsData && numClasses > 1) {
        for (let b = 0; b < count; b++) {
          let maxVal = -Infinity, maxIdx = -1;
          for (let c = 0; c < numClasses; c++) {
            const val = logitsData[b * numClasses + c];
            if (val > maxVal) { maxVal = val; maxIdx = c; }
          }
          const prob = maxVal > 1 || maxVal < 0 ? 1 / (1 + Math.exp(-maxVal)) : maxVal;
          if (prob > 0.2 && maxIdx >= 0) {
            const labelInfo = labels[maxIdx];
            const nombreDetectado = labelInfo?.comun || `Especie #${maxIdx}`;
            const cientificoDetectado = labelInfo?.cientifico || '';
            const s0 = macroStarts[start + b];
            const microStart = Math.floor(s0 / WINDOW_SAMPLES);
            const microEnd = Math.min(analisis.length, Math.ceil((s0 + sourceWindowSamples) / WINDOW_SAMPLES));
            let peakIdx = microStart, peakAmp = -1;
            for (let m = microStart; m < microEnd; m++) {
              analisis[m].capa = 'aves';
              if (analisis[m].amplitud > peakAmp) { peakAmp = analisis[m].amplitud; peakIdx = m; }
            }
            if (analisis[peakIdx]) {
              analisis[peakIdx].etiqueta = nombreDetectado;
              analisis[peakIdx].especieCientifica = cientificoDetectado;
              analisis[peakIdx].confianza = Number(Math.min(0.99, prob).toFixed(2));
            }
          }
        }
      }
      onProgress?.(0.55 + (end / Math.max(1, macroStarts.length)) * 0.45);
    }
    return { motor: provider, vectores: analisis.map((a) => a.vectorCaracteristicas), analisis };
  } catch (err) {
    console.warn('[ANIDA ONNX V3] Fallback espectral:', err);
    onProgress?.(1);
    return { motor: 'espectral-webaudio', vectores: analisis.map((a) => a.vectorCaracteristicas), analisis };
  }
}
