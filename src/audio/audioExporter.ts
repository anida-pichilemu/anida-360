export type FormatoAudioExport = 'wav' | 'mp3' | 'ogg';

interface LameMp3Encoder {
  encodeBuffer: (left: Int16Array, right?: Int16Array) => Int8Array;
  flush: () => Int8Array;
}

interface LameJsGlobal {
  Mp3Encoder: new (channels: number, sampleRate: number, kbps: number) => LameMp3Encoder;
}

const LAMEJS_CDN = 'https://cdn.jsdelivr.net/npm/lamejs@1.2.1/lame.min.js';
let lameLoadPromise: Promise<LameJsGlobal> | null = null;

function cargarLameJs(): Promise<LameJsGlobal> {
  const win = window as unknown as { lamejs?: LameJsGlobal };
  if (win.lamejs?.Mp3Encoder) {
    return Promise.resolve(win.lamejs);
  }
  if (lameLoadPromise) return lameLoadPromise;

  lameLoadPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = LAMEJS_CDN;
    script.async = true;
    script.onload = () => {
      if (win.lamejs?.Mp3Encoder) {
        resolve(win.lamejs);
      } else {
        lameLoadPromise = null;
        reject(new Error('No se pudo inicializar el codificador MP3 (lamejs).'));
      }
    };
    script.onerror = () => {
      lameLoadPromise = null;
      reject(new Error('No se pudo cargar lamejs desde CDN para exportar MP3.'));
    };
    document.head.appendChild(script);
  });

  return lameLoadPromise;
}

function escribirString(view: DataView, offset: number, str: string) {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

/**
 * Codificador nativo en JavaScript puro a WAV 16-bit PCM sin pérdida.
 */
export function codificarAudioBufferWav(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataBytes = numFrames * blockAlign;

  const arrayBuffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(arrayBuffer);

  escribirString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  escribirString(view, 8, 'WAVE');
  escribirString(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  escribirString(view, 36, 'data');
  view.setUint32(40, dataBytes, true);

  const left = buffer.getChannelData(0);
  const right = numChannels > 1 ? buffer.getChannelData(1) : null;

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    const l = Math.max(-1, Math.min(1, left[i]));
    view.setInt16(offset, l < 0 ? l * 0x8000 : l * 0x7fff, true);
    offset += 2;
    if (right) {
      const r = Math.max(-1, Math.min(1, right[i]));
      view.setInt16(offset, r < 0 ? r * 0x8000 : r * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

/**
 * Codifica un AudioBuffer a MP3 (192 kbps) usando lamejs vía CDN.
 */
export async function codificarAudioBufferMp3(
  buffer: AudioBuffer,
  onProgress?: (pct: number) => void,
): Promise<Blob> {
  const lamejs = await cargarLameJs();
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const encoder = new lamejs.Mp3Encoder(numChannels, sampleRate, 192);

  const leftFloat = buffer.getChannelData(0);
  const rightFloat = numChannels > 1 ? buffer.getChannelData(1) : null;

  const leftInt16 = new Int16Array(leftFloat.length);
  for (let i = 0; i < leftFloat.length; i++) {
    const s = Math.max(-1, Math.min(1, leftFloat[i]));
    leftInt16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }

  let rightInt16: Int16Array | undefined;
  if (rightFloat) {
    rightInt16 = new Int16Array(rightFloat.length);
    for (let i = 0; i < rightFloat.length; i++) {
      const s = Math.max(-1, Math.min(1, rightFloat[i]));
      rightInt16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
  }

  const chunkSize = 1152;
  const mp3Chunks: ArrayBuffer[] = [];

  for (let i = 0; i < leftInt16.length; i += chunkSize) {
    const end = Math.min(leftInt16.length, i + chunkSize);
    const lSub = leftInt16.subarray(i, end);
    const rSub = rightInt16 ? rightInt16.subarray(i, end) : undefined;
    const encoded = encoder.encodeBuffer(lSub, rSub);
    if (encoded.length > 0) {
      const copy = new Uint8Array(encoded.length);
      copy.set(encoded);
      mp3Chunks.push(copy.buffer);
    }

    if ((i / chunkSize) % 180 === 0) {
      onProgress?.(i / Math.max(1, leftInt16.length));
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  const tail = encoder.flush();
  if (tail.length > 0) {
    const copy = new Uint8Array(tail.length);
    copy.set(tail);
    mp3Chunks.push(copy.buffer);
  }
  onProgress?.(1);

  return new Blob(mp3Chunks, { type: 'audio/mpeg' });
}

/**
 * Codifica un AudioBuffer usando MediaRecorder con `audio/ogg; codecs=opus`
 * y respaldo automático (WebM/Opus o WAV) si el navegador no soporta OGG nativo.
 */
export async function codificarAudioBufferOgg(
  buffer: AudioBuffer,
  onProgress?: (pct: number) => void,
): Promise<{ blob: Blob; extension: 'ogg' | 'webm' | 'wav' }> {
  if (typeof MediaRecorder === 'undefined') {
    onProgress?.(1);
    return { blob: codificarAudioBufferWav(buffer), extension: 'wav' };
  }

  const candidatos: Array<{ mime: string; ext: 'ogg' | 'webm' }> = [
    { mime: 'audio/ogg; codecs=opus', ext: 'ogg' },
    { mime: 'audio/ogg', ext: 'ogg' },
    { mime: 'audio/webm; codecs=opus', ext: 'webm' },
    { mime: 'audio/webm', ext: 'webm' },
  ];

  const elegido = candidatos.find((c) => MediaRecorder.isTypeSupported(c.mime));
  if (!elegido) {
    onProgress?.(1);
    return { blob: codificarAudioBufferWav(buffer), extension: 'wav' };
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx({ sampleRate: buffer.sampleRate });

  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    const dest = ctx.createMediaStreamDestination();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(dest);

    const recorder = new MediaRecorder(dest.stream, {
      mimeType: elegido.mime,
      audioBitsPerSecond: 192000,
    });

    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const stopPromise = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: elegido.mime }));
      recorder.onerror = () => reject(new Error('Error en MediaRecorder al generar OGG.'));
    });

    const durMs = buffer.duration * 1000;
    const t0 = performance.now();
    const progressTimer = window.setInterval(() => {
      onProgress?.(Math.min(0.98, (performance.now() - t0) / Math.max(100, durMs)));
    }, 200);

    recorder.start(250);
    source.start(0);

    await new Promise<void>((resolve) => {
      source.onended = () => resolve();
    });

    window.clearInterval(progressTimer);
    if (recorder.state !== 'inactive') {
      recorder.stop();
    }

    const blob = await stopPromise;
    onProgress?.(1);
    return { blob, extension: elegido.ext };
  } catch {
    onProgress?.(1);
    return { blob: codificarAudioBufferWav(buffer), extension: 'wav' };
  } finally {
    ctx.close().catch(() => {});
  }
}

export function sanitizarNombreArchivo(nombre: string): string {
  return (
    nombre
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'pasaje'
  );
}

export function dispararDescargaBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
