/**
 * Decodificador Bioacústico de Alta Resolución Temporal en Navegador
 * Utiliza AudioContext + OfflineAudioContext para remuestrear a 48.000 Hz en mono
 * y segmentar en micro-ventanas continuas de 30 ms (salto de 0.03 s, ~33.3 puntos/s).
 */

export const TARGET_SAMPLE_RATE = 48000;
export const WINDOW_SECONDS = 0.03;
export const HOP_SECONDS = 0.03;
export const WINDOW_SAMPLES = Math.round(TARGET_SAMPLE_RATE * WINDOW_SECONDS); // 1.440 muestras
export const HOP_SAMPLES = Math.round(TARGET_SAMPLE_RATE * HOP_SECONDS); // 1.440 muestras

export interface AudioSegmentado {
  sampleRate: number;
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

/**
 * Decodifica un ArrayBuffer o AudioBuffer a mono 48.000 Hz usando OfflineAudioContext
 * y genera ventanas deslizantes de 3 segundos con salto de 0.5 segundos.
 */
export async function decodificarYSegmentarAudio(
  input: ArrayBuffer | AudioBuffer,
  onProgress?: (pct: number) => void,
): Promise<AudioSegmentado> {
  onProgress?.(0.1);

  let sourceBuffer: AudioBuffer;

  if (input instanceof AudioBuffer) {
    sourceBuffer = input;
  } else {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const decodeCtx = new AudioCtx();
    try {
      sourceBuffer = await decodeCtx.decodeAudioData(input.slice(0));
    } finally {
      await decodeCtx.close().catch(() => {});
    }
  }

  onProgress?.(0.45);

  const duracionSeg = sourceBuffer.duration;
  const totalTargetSamples = Math.max(
    WINDOW_SAMPLES,
    Math.ceil(duracionSeg * TARGET_SAMPLE_RATE),
  );

  // Remuestreo determinista a 48.000 Hz Mono mediante OfflineAudioContext
  const offlineCtx = new OfflineAudioContext(1, totalTargetSamples, TARGET_SAMPLE_RATE);
  const bufferSource = offlineCtx.createBufferSource();
  bufferSource.buffer = sourceBuffer;
  bufferSource.connect(offlineCtx.destination);
  bufferSource.start(0);

  const resampledBuffer = await offlineCtx.startRendering();
  const monoSignal = resampledBuffer.getChannelData(0);

  onProgress?.(0.75);

  const ventanas: AudioSegmentado['ventanas'] = [];
  const totalVentanasMax = Math.max(
    1,
    Math.floor((monoSignal.length - WINDOW_SAMPLES) / HOP_SAMPLES) + 1,
  );

  for (let i = 0; i < totalVentanasMax; i++) {
    const startSample = i * HOP_SAMPLES;
    const endSample = startSample + WINDOW_SAMPLES;
    const slice = new Float32Array(WINDOW_SAMPLES);

    if (endSample <= monoSignal.length) {
      slice.set(monoSignal.subarray(startSample, endSample));
    } else {
      const available = Math.max(0, monoSignal.length - startSample);
      if (available > 0) {
        slice.set(monoSignal.subarray(startSample, startSample + available));
      }
    }

    const tInicio = startSample / TARGET_SAMPLE_RATE;
    const tFin = Math.min(duracionSeg, (startSample + WINDOW_SAMPLES) / TARGET_SAMPLE_RATE);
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
    sampleRate: TARGET_SAMPLE_RATE,
    duracionSeg,
    sourceBuffer,
    monoSignal,
    ventanas,
  };
}
