/**
 * Decodificador Bioacústico de Alta Resolución Temporal en Navegador
 * - Modo estándar ('audible'): remuestrea a 48.000 Hz mono y segmenta en micro-ventanas de 30 ms.
 * - Modo nativo / ultrasónico ('ultrasonico'): conserva la tasa de muestreo nativa del archivo
 *   (96.000 Hz, 192.000 Hz, etc.) leyendo directamente cabeceras WAV PCM/Float cuando aplica,
 *   para no truncar frecuencias superiores a 24 kHz.
 */

import type { ModoEspectral } from '../types/bioacustica';

export const TARGET_SAMPLE_RATE = 48000;
export const WINDOW_SECONDS = 0.03;
export const HOP_SECONDS = 0.03;
export const WINDOW_SAMPLES = Math.round(TARGET_SAMPLE_RATE * WINDOW_SECONDS); // 1.440 muestras
export const HOP_SAMPLES = Math.round(TARGET_SAMPLE_RATE * HOP_SECONDS); // 1.440 muestras

export interface AudioSegmentado {
  sampleRate: number;
  windowSamples: number;
  hopSamples: number;
  duracionSeg: number;
  sourceBuffer: AudioBuffer;
  monoSignal: Float32Array;
  ventanas: Array<{
    id: number;
    tInicio: number;
    tFin: number;
    tCentro: number;
    muestras: Float32Array;
  }>;
}

interface WavNativoDecodificado {
  sampleRate: number;
  mono: Float32Array;
  duracionSeg: number;
}

/**
 * Lee directamente archivos WAV PCM (8/16/24/32-bit int o 32-bit float) sin pasar por el
 * remuestreo de hardware del AudioContext del sistema operativo, preservando 96 kHz / 192 kHz.
 */
function intentarDecodificarWavNativo(arrayBuffer: ArrayBuffer): WavNativoDecodificado | null {
  if (arrayBuffer.byteLength < 44) return null;
  const view = new DataView(arrayBuffer);

  const riff =
    String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3));
  const wave =
    String.fromCharCode(view.getUint8(8), view.getUint8(9), view.getUint8(10), view.getUint8(11));
  if (riff !== 'RIFF' || wave !== 'WAVE') return null;

  let offset = 12;
  let audioFormat = 0;
  let numChannels = 0;
  let sampleRate = 0;
  let bitsPerSample = 0;
  let dataOffset = -1;
  let dataSize = 0;

  while (offset + 8 <= arrayBuffer.byteLength) {
    const chunkId = String.fromCharCode(
      view.getUint8(offset),
      view.getUint8(offset + 1),
      view.getUint8(offset + 2),
      view.getUint8(offset + 3),
    );
    const chunkSize = view.getUint32(offset + 4, true);
    const chunkDataStart = offset + 8;

    if (chunkId === 'fmt ' && chunkSize >= 16 && chunkDataStart + 16 <= arrayBuffer.byteLength) {
      audioFormat = view.getUint16(chunkDataStart, true);
      numChannels = view.getUint16(chunkDataStart + 2, true);
      sampleRate = view.getUint32(chunkDataStart + 4, true);
      bitsPerSample = view.getUint16(chunkDataStart + 14, true);
      // WAVE_FORMAT_EXTENSIBLE (0xFFFE)
      if (audioFormat === 0xfffe && chunkSize >= 40 && chunkDataStart + 26 <= arrayBuffer.byteLength) {
        audioFormat = view.getUint16(chunkDataStart + 24, true);
      }
    } else if (chunkId === 'data') {
      dataOffset = chunkDataStart;
      dataSize = Math.min(chunkSize, arrayBuffer.byteLength - chunkDataStart);
      break;
    }

    offset = chunkDataStart + chunkSize + (chunkSize % 2);
  }

  if (
    dataOffset < 0 ||
    dataSize <= 0 ||
    numChannels < 1 ||
    numChannels > 8 ||
    sampleRate < 8000 ||
    sampleRate > 384000 ||
    (audioFormat !== 1 && audioFormat !== 3)
  ) {
    return null;
  }

  const bytesPerSample = bitsPerSample >> 3;
  if (bytesPerSample < 1 || bytesPerSample > 4) return null;

  const blockAlign = numChannels * bytesPerSample;
  const numFrames = Math.floor(dataSize / blockAlign);
  if (numFrames <= 0) return null;

  const mono = new Float32Array(numFrames);
  const invCh = 1 / numChannels;

  if (audioFormat === 1 && bitsPerSample === 16) {
    for (let f = 0; f < numFrames; f++) {
      let acc = 0;
      const base = dataOffset + f * blockAlign;
      for (let ch = 0; ch < numChannels; ch++) {
        acc += view.getInt16(base + ch * 2, true) / 32768;
      }
      mono[f] = acc * invCh;
    }
  } else if (audioFormat === 1 && bitsPerSample === 24) {
    for (let f = 0; f < numFrames; f++) {
      let acc = 0;
      const base = dataOffset + f * blockAlign;
      for (let ch = 0; ch < numChannels; ch++) {
        const p = base + ch * 3;
        let val = view.getUint8(p) | (view.getUint8(p + 1) << 8) | (view.getUint8(p + 2) << 16);
        if (val & 0x800000) val |= ~0xffffff;
        acc += val / 8388608;
      }
      mono[f] = acc * invCh;
    }
  } else if (audioFormat === 1 && bitsPerSample === 32) {
    for (let f = 0; f < numFrames; f++) {
      let acc = 0;
      const base = dataOffset + f * blockAlign;
      for (let ch = 0; ch < numChannels; ch++) {
        acc += view.getInt32(base + ch * 4, true) / 2147483648;
      }
      mono[f] = acc * invCh;
    }
  } else if (audioFormat === 3 && bitsPerSample === 32) {
    for (let f = 0; f < numFrames; f++) {
      let acc = 0;
      const base = dataOffset + f * blockAlign;
      for (let ch = 0; ch < numChannels; ch++) {
        acc += view.getFloat32(base + ch * 4, true);
      }
      mono[f] = acc * invCh;
    }
  } else if (audioFormat === 1 && bitsPerSample === 8) {
    for (let f = 0; f < numFrames; f++) {
      let acc = 0;
      const base = dataOffset + f * blockAlign;
      for (let ch = 0; ch < numChannels; ch++) {
        acc += (view.getUint8(base + ch) - 128) / 128;
      }
      mono[f] = acc * invCh;
    }
  } else {
    return null;
  }

  return {
    sampleRate,
    mono,
    duracionSeg: numFrames / sampleRate,
  };
}

export function crearAudioBufferDesdeMono(mono: Float32Array, sampleRate: number): AudioBuffer {
  const safeRate = Math.max(8000, Math.min(384000, Math.round(sampleRate)));
  try {
    const buf = new AudioBuffer({
      length: mono.length,
      numberOfChannels: 1,
      sampleRate: safeRate,
    });
    buf.getChannelData(0).set(mono);
    return buf;
  } catch {
    // Respaldo si el navegador limita AudioBuffer a <= 96 kHz
    const fallbackSr = Math.min(96000, safeRate);
    const targetLen = Math.max(1, Math.round((mono.length * fallbackSr) / safeRate));
    const buf = new AudioBuffer({
      length: targetLen,
      numberOfChannels: 1,
      sampleRate: fallbackSr,
    });
    const dst = buf.getChannelData(0);
    const ratio = (mono.length - 1) / Math.max(1, targetLen - 1);
    for (let i = 0; i < targetLen; i++) {
      const pos = i * ratio;
      const i0 = Math.floor(pos);
      const i1 = Math.min(mono.length - 1, i0 + 1);
      const frac = pos - i0;
      dst[i] = mono[i0] * (1 - frac) + mono[i1] * frac;
    }
    return buf;
  }
}

export interface OpcionesDecodificacion {
  modoEspectral?: ModoEspectral;
  preservarSampleRateNativo?: boolean;
  onProgress?: (pct: number) => void;
}

/**
 * Decodifica un ArrayBuffer o AudioBuffer a señal mono y segmenta en micro-ventanas de 30 ms.
 * En modo ultrasónico conserva el sampleRate nativo del archivo (96 kHz / 192 kHz, etc.).
 */
export async function decodificarYSegmentarAudio(
  input: ArrayBuffer | AudioBuffer,
  opcionesOrProgress?: OpcionesDecodificacion | ((pct: number) => void),
): Promise<AudioSegmentado> {
  const opciones: OpcionesDecodificacion =
    typeof opcionesOrProgress === 'function'
      ? { onProgress: opcionesOrProgress }
      : opcionesOrProgress ?? {};

  const {
    modoEspectral = 'audible',
    preservarSampleRateNativo = modoEspectral === 'ultrasonico',
    onProgress,
  } = opciones;

  onProgress?.(0.1);

  let sourceBuffer: AudioBuffer;
  let effectiveSampleRate = TARGET_SAMPLE_RATE;
  let monoSignal: Float32Array;
  let duracionSeg: number;

  if (input instanceof AudioBuffer) {
    sourceBuffer = input;
    duracionSeg = sourceBuffer.duration;
    onProgress?.(0.45);

    if (preservarSampleRateNativo) {
      effectiveSampleRate = sourceBuffer.sampleRate;
      const len = sourceBuffer.length;
      monoSignal = new Float32Array(len);
      const ch0 = sourceBuffer.getChannelData(0);
      if (sourceBuffer.numberOfChannels > 1) {
        const ch1 = sourceBuffer.getChannelData(1);
        for (let i = 0; i < len; i++) monoSignal[i] = 0.5 * (ch0[i] + ch1[i]);
      } else {
        monoSignal.set(ch0);
      }
    } else {
      effectiveSampleRate = TARGET_SAMPLE_RATE;
      const totalTargetSamples = Math.max(
        WINDOW_SAMPLES,
        Math.ceil(duracionSeg * TARGET_SAMPLE_RATE),
      );
      const offlineCtx = new OfflineAudioContext(1, totalTargetSamples, TARGET_SAMPLE_RATE);
      const bufferSource = offlineCtx.createBufferSource();
      bufferSource.buffer = sourceBuffer;
      bufferSource.connect(offlineCtx.destination);
      bufferSource.start(0);
      const resampledBuffer = await offlineCtx.startRendering();
      monoSignal = resampledBuffer.getChannelData(0);
    }
  } else {
    // 1. Intentar decodificador WAV nativo cuando se solicita preservar el sample rate (ej. 96/192 kHz)
    const wavNativo = preservarSampleRateNativo ? intentarDecodificarWavNativo(input) : null;

    if (wavNativo) {
      effectiveSampleRate = wavNativo.sampleRate;
      monoSignal = wavNativo.mono;
      duracionSeg = wavNativo.duracionSeg;
      sourceBuffer = crearAudioBufferDesdeMono(wavNativo.mono, wavNativo.sampleRate);
      onProgress?.(0.55);
    } else {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const decodeCtx = new AudioCtx();
      try {
        sourceBuffer = await decodeCtx.decodeAudioData(input.slice(0));
      } finally {
        await decodeCtx.close().catch(() => {});
      }

      onProgress?.(0.45);
      duracionSeg = sourceBuffer.duration;

      if (preservarSampleRateNativo) {
        effectiveSampleRate = sourceBuffer.sampleRate;
        const len = sourceBuffer.length;
        monoSignal = new Float32Array(len);
        const ch0 = sourceBuffer.getChannelData(0);
        if (sourceBuffer.numberOfChannels > 1) {
          const ch1 = sourceBuffer.getChannelData(1);
          for (let i = 0; i < len; i++) monoSignal[i] = 0.5 * (ch0[i] + ch1[i]);
        } else {
          monoSignal.set(ch0);
        }
      } else {
        effectiveSampleRate = TARGET_SAMPLE_RATE;
        const totalTargetSamples = Math.max(
          WINDOW_SAMPLES,
          Math.ceil(duracionSeg * TARGET_SAMPLE_RATE),
        );
        const offlineCtx = new OfflineAudioContext(1, totalTargetSamples, TARGET_SAMPLE_RATE);
        const bufferSource = offlineCtx.createBufferSource();
        bufferSource.buffer = sourceBuffer;
        bufferSource.connect(offlineCtx.destination);
        bufferSource.start(0);
        const resampledBuffer = await offlineCtx.startRendering();
        monoSignal = resampledBuffer.getChannelData(0);
      }
    }
  }

  onProgress?.(0.75);

  const windowSamples = Math.max(256, Math.round(effectiveSampleRate * WINDOW_SECONDS));
  const hopSamples = Math.max(256, Math.round(effectiveSampleRate * HOP_SECONDS));

  const ventanas: AudioSegmentado['ventanas'] = [];
  const totalVentanasMax = Math.max(
    1,
    Math.floor((monoSignal.length - windowSamples) / hopSamples) + 1,
  );

  for (let i = 0; i < totalVentanasMax; i++) {
    const startSample = i * hopSamples;
    const endSample = startSample + windowSamples;
    const slice = new Float32Array(windowSamples);

    if (endSample <= monoSignal.length) {
      slice.set(monoSignal.subarray(startSample, endSample));
    } else {
      const available = Math.max(0, monoSignal.length - startSample);
      if (available > 0) {
        slice.set(monoSignal.subarray(startSample, startSample + available));
      }
    }

    const tInicio = startSample / effectiveSampleRate;
    const tFin = Math.min(duracionSeg, (startSample + windowSamples) / effectiveSampleRate);
    ventanas.push({
      id: i,
      tInicio,
      tFin,
      tCentro: (tInicio + tFin) * 0.5,
      muestras: slice,
    });
  }

  onProgress?.(1);

  return {
    sampleRate: effectiveSampleRate,
    windowSamples,
    hopSamples,
    duracionSeg,
    sourceBuffer,
    monoSignal,
    ventanas,
  };
}
