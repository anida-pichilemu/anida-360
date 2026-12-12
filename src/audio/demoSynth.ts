import type { EspecieTerritorial, TerritorioSecano } from '../types/bioacustica';

/**
 * Generador procedural de paisajes sonoros del Secano Costero chileno usando Web Audio AudioBuffer
 * de duración finita exacta (p. ej. 25.0 s a 48.000 Hz mono), convertido a WAV PCM 16-bit Blob URL.
 * Garantiza que `audio.duration` sea siempre finito y exacto (nunca Infinity ni NaN) y sincroniza
 * los bursts vocales exactamente en los mismos timestamps `t` que los datos de análisis.
 */

const SYNTH_SAMPLE_RATE = 48000;

export interface EventoVocalProgramado {
  id: number;
  tInicio: number;
  tFin: number;
  tCentro: number;
  especie: EspecieTerritorial;
}

function crearPrng(seedInit: number): () => number {
  let state = seedInit >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function escribirString(view: DataView, offset: number, str: string) {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

function codificarWavMono(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const dataBytes = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  escribirString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  escribirString(view, 8, 'WAVE');
  escribirString(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM
  view.setUint16(20, 1, true); // Linear PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  escribirString(view, 36, 'data');
  view.setUint32(40, dataBytes, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  return buffer;
}

function calcularDuracionVocalizacion(especie: EspecieTerritorial): number {
  const notas = especie.patron === 'trino' ? 5 : especie.patron === 'canto' ? 4 : 3;
  const durNotaSec =
    especie.patron === 'trino'
      ? 0.085
      : especie.patron === 'silbido'
        ? 0.22
        : 0.13;
  const pausaSec = especie.patron === 'trino' ? 0.04 : 0.075;
  return notas * durNotaSec + (notas - 1) * pausaSec;
}

function inyectarVocalizacionCentrada(
  out: Float32Array,
  centerSec: number,
  especie: EspecieTerritorial,
  rand: () => number,
): { tInicio: number; tFin: number } {
  const notas = especie.patron === 'trino' ? 5 : especie.patron === 'canto' ? 4 : 3;
  const durNotaSec =
    especie.patron === 'trino'
      ? 0.085
      : especie.patron === 'silbido'
        ? 0.22
        : 0.13;
  const pausaSec = especie.patron === 'trino' ? 0.04 : 0.075;
  const durTotalSec = notas * durNotaSec + (notas - 1) * pausaSec;

  const startSec = Math.max(0, centerSec - durTotalSec * 0.5);
  let cursor = Math.round(startSec * SYNTH_SAMPLE_RATE);

  for (let n = 0; n < notas; n++) {
    const len = Math.floor(durNotaSec * SYNTH_SAMPLE_RATE);
    const freq0 = especie.frecuenciaBaseHz * (0.98 + rand() * 0.04);
    const freqShift = especie.patron === 'silbido' ? -380 : especie.patron === 'trino' ? 520 : 260;

    // Envolvente de frase simétrica para que el pico energético coincida exactamente con centerSec
    const posNota = notas > 1 ? n / (notas - 1) : 0.5;
    const pesoCentro = 0.72 + 0.28 * Math.sin(Math.PI * posNota);

    let phase = 0;
    for (let i = 0; i < len; i++) {
      const idx = cursor + i;
      if (idx < 0 || idx >= out.length) continue;

      const u = i / len;
      const env = Math.sin(Math.PI * u) * Math.pow(1 - u * 0.2, 0.7);
      const vibrato =
        especie.patron === 'trino'
          ? Math.sin(2 * Math.PI * 28 * (i / SYNTH_SAMPLE_RATE)) * 165
          : 0;
      const f = freq0 + freqShift * u + vibrato;

      phase += (2 * Math.PI * f) / SYNTH_SAMPLE_RATE;
      const armonico = 0.24 * Math.sin(phase * 2);
      out[idx] += (Math.sin(phase) + armonico) * env * pesoCentro * 0.36;
    }

    const pausa = Math.floor(pausaSec * SYNTH_SAMPLE_RATE);
    cursor += len + pausa;
  }

  return {
    tInicio: Number(startSec.toFixed(3)),
    tFin: Number((startSec + durTotalSec).toFixed(3)),
  };
}

export function generarAudioTerritorioWav(territorio: TerritorioSecano): {
  wavBuffer: ArrayBuffer;
  audioBuffer: AudioBuffer;
  objectUrl: string;
  duracionExactaSeg: number;
  eventosProgramados: EventoVocalProgramado[];
} {
  let seed = 0;
  for (let i = 0; i < territorio.id.length; i++) {
    seed = (seed * 31 + territorio.id.charCodeAt(i)) >>> 0;
  }
  const rand = crearPrng(seed + 1337);

  const duracionExactaSeg = Math.max(10, Math.round(territorio.duracionDemoSeg));
  const totalSamples = duracionExactaSeg * SYNTH_SAMPLE_RATE;

  // Construir AudioBuffer real de duración finita exacta mediante OfflineAudioContext
  const offline = new OfflineAudioContext(1, totalSamples, SYNTH_SAMPLE_RATE);
  const audioBuffer = offline.createBuffer(1, totalSamples, SYNTH_SAMPLE_RATE);
  const out = audioBuffer.getChannelData(0);

  let lpGrave = 0;
  let lpMedio = 0;
  let bpPrev = 0;

  const { oleaje, viento, bosque, aves } = territorio.perfilAcustico;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / SYNTH_SAMPLE_RATE;
    const white = rand() * 2 - 1;

    // Capa 1: Oleaje y viento de baja frecuencia (40 - 300 Hz)
    lpGrave = lpGrave * 0.985 + white * 0.015;
    const cicloOla = 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(t * 0.65 + 0.4), 2.2);
    const rafagaViento = 0.5 + 0.5 * Math.sin(t * 0.31 + 1.2) * Math.cos(t * 0.17);
    const capaAtmosfera = lpGrave * (oleaje * 1.45 * cicloOla + viento * 0.9 * rafagaViento);

    // Capa 2: Follaje / matorral / estero en frecuencias medias (400 - 1.800 Hz)
    lpMedio = lpMedio * 0.88 + white * 0.12;
    const hpMedio = lpMedio - bpPrev * 0.94;
    bpPrev = lpMedio;
    const modulacionBosque = 0.55 + 0.45 * Math.sin(t * 0.9 + 2.1);
    const capaBosque = hpMedio * bosque * 0.42 * modulacionBosque;

    out[i] = capaAtmosfera + capaBosque;
  }

  // Capa 3: Centrar cada impulso vocal exactamente sobre un tCentro de ventana (múltiplo de 0.5 s en [2.5, dur-2.5])
  const numEventos = Math.max(6, Math.round(aves * 9));
  const eventosProgramados: EventoVocalProgramado[] = [];
  const especies = territorio.especies;

  if (especies.length > 0) {
    const tMinCentro = 2.5;
    const tMaxCentro = Math.max(tMinCentro + 1.0, duracionExactaSeg - 2.5);
    const span = tMaxCentro - tMinCentro;
    let ultimoCentro = -1;

    for (let e = 0; e < numEventos; e++) {
      const fraccion = numEventos > 1 ? e / (numEventos - 1) : 0.5;
      let tCentro = Math.round((tMinCentro + fraccion * span) * 2) / 2;
      if (tCentro <= ultimoCentro + 1.0) {
        tCentro = Number((ultimoCentro + 1.5).toFixed(2));
      }
      if (tCentro > tMaxCentro) break;
      ultimoCentro = tCentro;

      const especie = especies[e % especies.length];
      // Garantizar margen simétrico dentro del buffer
      const mitad = calcularDuracionVocalizacion(especie) * 0.5;
      if (tCentro - mitad < 0.2 || tCentro + mitad > duracionExactaSeg - 0.2) continue;

      const { tInicio, tFin } = inyectarVocalizacionCentrada(out, tCentro, especie, rand);

      eventosProgramados.push({
        id: e,
        tInicio,
        tFin,
        tCentro: Number(tCentro.toFixed(2)),
        especie,
      });
    }
  }

  // Normalización suave con margen anti-clipping
  let peak = 0.001;
  for (let i = 0; i < out.length; i++) {
    const a = Math.abs(out[i]);
    if (a > peak) peak = a;
  }
  const gain = 0.85 / peak;
  for (let i = 0; i < out.length; i++) {
    out[i] *= gain;
  }

  const wavBuffer = codificarWavMono(out, SYNTH_SAMPLE_RATE);
  const blob = new Blob([wavBuffer], { type: 'audio/wav' });
  const objectUrl = URL.createObjectURL(blob);

  return {
    wavBuffer,
    audioBuffer,
    objectUrl,
    duracionExactaSeg,
    eventosProgramados,
  };
}
