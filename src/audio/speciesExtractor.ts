import { buscarFichaEspecie } from '../data/especiesCatalogo';
import type { FichaEspecie, PasajeJSON, VentanaAcustica } from '../types/bioacustica';

export interface SegmentoTemporalEspecie {
  tInicio: number;
  tFin: number;
}

export interface EspecieDetectadaResumen {
  nombreComun: string;
  nombreCientifico: string;
  ventanasCount: number;
  ventanaIndices: number[];
  segmentos: SegmentoTemporalEspecie[];
  duracionTotalSeg: number;
  minHz: number;
  maxHz: number;
  promedioHz: number;
  confianzaMax: number;
  ficha: FichaEspecie;
}

export interface SegmentoTimelineMap {
  outStart: number;
  outEnd: number;
  srcStart: number;
  srcEnd: number;
}

/**
 * Agrupa las detecciones de especies en un pasaje bioacústico, calcula bandas de frecuencia
 * e intervalos temporales fusionados (con margen de 120 ms para conservar ataques y colas de canto).
 */
export function detectarEspeciesEnPasaje(
  ventanas: VentanaAcustica[],
  duracionPasajeSeg: number,
  fichasOverride?: Record<string, FichaEspecie>,
): EspecieDetectadaResumen[] {
  const grupos = new Map<
    string,
    {
      indices: number[];
      scientifica?: string;
      minHz: number;
      maxHz: number;
      sumHz: number;
      maxConf: number;
      rawSpans: SegmentoTemporalEspecie[];
    }
  >();

  for (let i = 0; i < ventanas.length; i++) {
    const v = ventanas[i];
    if (!v.etiqueta || v.activa === false) continue;

    const key = v.etiqueta.trim();
    if (!key) continue;

    let g = grupos.get(key);
    if (!g) {
      g = {
        indices: [],
        scientifica: v.especieCientifica,
        minHz: v.centroideHz,
        maxHz: v.centroideHz,
        sumHz: 0,
        maxConf: v.confianza ?? 0.72,
        rawSpans: [],
      };
      grupos.set(key, g);
    }

    g.indices.push(i);
    if (!g.scientifica && v.especieCientifica) g.scientifica = v.especieCientifica;
    if (v.centroideHz < g.minHz) g.minHz = v.centroideHz;
    if (v.centroideHz > g.maxHz) g.maxHz = v.centroideHz;
    g.sumHz += v.centroideHz;
    if ((v.confianza ?? 0) > g.maxConf) g.maxConf = v.confianza ?? g.maxConf;

    // Margen de 140 ms a cada lado para capturar el inicio y el decaimiento completo de la sílaba
    g.rawSpans.push({
      tInicio: Math.max(0, v.tInicio - 0.14),
      tFin: Math.min(Math.max(duracionPasajeSeg, v.tFin), v.tFin + 0.18),
    });
  }

  const resumenes: EspecieDetectadaResumen[] = [];

  for (const [nombreComun, g] of grupos.entries()) {
    // Expandir ventanaIndices para incluir micro-ventanas activas vecinas dentro de los mismos spans
    const spanMerged: SegmentoTemporalEspecie[] = [];
    const sortedSpans = [...g.rawSpans].sort((a, b) => a.tInicio - b.tInicio);
    for (const sp of sortedSpans) {
      const prev = spanMerged[spanMerged.length - 1];
      if (prev && sp.tInicio <= prev.tFin + 0.25) {
        prev.tFin = Math.max(prev.tFin, sp.tFin);
      } else {
        spanMerged.push({ tInicio: sp.tInicio, tFin: sp.tFin });
      }
    }

    const indicesCompletos: number[] = [];
    for (let i = 0; i < ventanas.length; i++) {
      const v = ventanas[i];
      if (v.activa === false) continue;
      if (v.etiqueta && v.etiqueta.trim() === nombreComun) {
        indicesCompletos.push(i);
        continue;
      }
      if (
        !v.etiqueta &&
        v.capa === 'aves' &&
        spanMerged.some((s) => v.tCentro >= s.tInicio && v.tCentro <= s.tFin)
      ) {
        indicesCompletos.push(i);
      }
    }

    const duracionTotalSeg = spanMerged.reduce((acc, s) => acc + (s.tFin - s.tInicio), 0);
    const promedioHz = Math.round(g.sumHz / Math.max(1, g.indices.length));
    const fichaBase = buscarFichaEspecie(
      nombreComun,
      fichasOverride,
      promedioHz,
      g.scientifica,
    )!;

    resumenes.push({
      nombreComun,
      nombreCientifico: fichaBase.nombreCientifico || g.scientifica || 'Especie vocal',
      ventanasCount: indicesCompletos.length,
      ventanaIndices: indicesCompletos,
      segmentos: spanMerged,
      duracionTotalSeg: Number(duracionTotalSeg.toFixed(2)),
      minHz: Math.round(g.minHz),
      maxHz: Math.round(g.maxHz),
      promedioHz,
      confianzaMax: Number(g.maxConf.toFixed(2)),
      ficha: fichaBase,
    });
  }

  return resumenes.sort((a, b) => b.ventanasCount - a.ventanasCount);
}

/**
 * Sintetiza un AudioBuffer limpio exclusivo con las vocalizaciones de una sola especie,
 * concatenando sus segmentos temporales con un crossfade raised-cosine suave de 15 ms.
 */
export function extraerAudioEspecieBuffer(
  sourceBuffer: AudioBuffer,
  segmentos: SegmentoTemporalEspecie[],
  crossfadeSeg = 0.015,
): { audioBuffer: AudioBuffer; timelineMap: SegmentoTimelineMap[] } {
  const sr = sourceBuffer.sampleRate;
  const numCh = sourceBuffer.numberOfChannels;
  const totalSrc = sourceBuffer.length;

  if (segmentos.length === 0 || totalSrc === 0) {
    return { audioBuffer: sourceBuffer, timelineMap: [] };
  }

  const slices: Array<{ startSample: number; endSample: number; srcStart: number; srcEnd: number }> = [];
  for (const seg of segmentos) {
    const startSample = Math.max(0, Math.min(totalSrc - 1, Math.floor(seg.tInicio * sr)));
    const endSample = Math.max(startSample + 1, Math.min(totalSrc, Math.ceil(seg.tFin * sr)));
    slices.push({
      startSample,
      endSample,
      srcStart: startSample / sr,
      srcEnd: endSample / sr,
    });
  }

  const fadeSamples = Math.max(8, Math.round(crossfadeSeg * sr)); // 15 ms @ 48 kHz = 720 muestras

  // Calcular largo total considerando solapamientos de crossfade entre segmentos consecutivos
  let outLen = 0;
  for (let i = 0; i < slices.length; i++) {
    const len = slices[i].endSample - slices[i].startSample;
    if (i === 0) {
      outLen += len;
    } else {
      const prevLen = slices[i - 1].endSample - slices[i - 1].startSample;
      const overlap = Math.min(fadeSamples, Math.floor(len * 0.35), Math.floor(prevLen * 0.35));
      outLen += Math.max(1, len - overlap);
    }
  }

  const outBuffer = new AudioBuffer({
    length: Math.max(1, outLen),
    numberOfChannels: numCh,
    sampleRate: sr,
  });

  const timelineMap: SegmentoTimelineMap[] = [];
  let cursor = 0;

  for (let sIdx = 0; sIdx < slices.length; sIdx++) {
    const sl = slices[sIdx];
    const segLen = sl.endSample - sl.startSample;
    const prevLen = sIdx > 0 ? slices[sIdx - 1].endSample - slices[sIdx - 1].startSample : 0;
    const overlap =
      sIdx === 0
        ? 0
        : Math.min(fadeSamples, Math.floor(segLen * 0.35), Math.floor(prevLen * 0.35));

    const writeStart = Math.max(0, cursor - overlap);
    const edgeIn = sIdx === 0 ? Math.min(fadeSamples, Math.floor(segLen * 0.25)) : overlap;
    const edgeOut =
      sIdx === slices.length - 1 ? Math.min(fadeSamples, Math.floor(segLen * 0.25)) : 0;

    timelineMap.push({
      outStart: writeStart / sr,
      outEnd: (writeStart + segLen) / sr,
      srcStart: sl.srcStart,
      srcEnd: sl.srcEnd,
    });

    for (let ch = 0; ch < numCh; ch++) {
      const srcData = sourceBuffer.getChannelData(ch);
      const dstData = outBuffer.getChannelData(ch);

      for (let i = 0; i < segLen; i++) {
        const outPos = writeStart + i;
        if (outPos >= outLen) break;

        let sample = srcData[sl.startSample + i];

        // Crossfade entrada (raised-cosine)
        if (i < edgeIn && edgeIn > 0) {
          const p = i / edgeIn;
          const gainIn = 0.5 - 0.5 * Math.cos(Math.PI * p);
          if (sIdx > 0 && overlap > 0) {
            const gainOut = 0.5 + 0.5 * Math.cos(Math.PI * p);
            dstData[outPos] = dstData[outPos] * gainOut + sample * gainIn;
            continue;
          } else {
            sample *= gainIn;
          }
        }

        // Fade-out final del último segmento
        if (edgeOut > 0 && i >= segLen - edgeOut) {
          const rem = (segLen - i) / edgeOut;
          const gainEnd = 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, rem));
          sample *= gainEnd;
        }

        dstData[outPos] = sample;
      }
    }

    cursor = writeStart + segLen;
  }

  return { audioBuffer: outBuffer, timelineMap };
}

/**
 * Mapea un instante de tiempo del AudioBuffer extraído de la especie hacia el tiempo original del pasaje,
 * manteniendo la sincronización exacta de destellos y líneas en la Bóveda 360°.
 */
export function mapearTiempoEspecieAOriginal(
  tExtraido: number,
  timelineMap: SegmentoTimelineMap[],
): number {
  for (let i = 0; i < timelineMap.length; i++) {
    const seg = timelineMap[i];
    if (tExtraido >= seg.outStart && tExtraido <= seg.outEnd) {
      const localOffset = tExtraido - seg.outStart;
      return Math.min(seg.srcEnd, seg.srcStart + localOffset);
    }
  }
  return timelineMap[timelineMap.length - 1]?.srcEnd ?? tExtraido;
}

/**
 * Construye un PasajeJSON independiente con solo los puntos y ficha de una especie individual
 * para exportación JSON/CSV o publicación directa en Cloudflare D1/R2.
 */
export function construirPasajeIndividualEspecie(
  pasajeOrigen: PasajeJSON,
  resumen: EspecieDetectadaResumen,
  timelineMap?: SegmentoTimelineMap[],
): PasajeJSON {
  const indexSet = new Set(resumen.ventanaIndices);
  const ventanasFiltradas: VentanaAcustica[] = [];

  for (let i = 0; i < pasajeOrigen.ventanas.length; i++) {
    if (!indexSet.has(i)) continue;
    const v = pasajeOrigen.ventanas[i];
    let tInicio = v.tInicio;
    let tFin = v.tFin;
    let tCentro = v.tCentro;

    if (timelineMap && timelineMap.length > 0) {
      const matchSeg = timelineMap.find(
        (m) => v.tCentro >= m.srcStart - 0.05 && v.tCentro <= m.srcEnd + 0.05,
      );
      if (matchSeg) {
        const shift = matchSeg.outStart - matchSeg.srcStart;
        tInicio = Number(Math.max(0, v.tInicio + shift).toFixed(3));
        tFin = Number(Math.max(tInicio + 0.01, v.tFin + shift).toFixed(3));
        tCentro = Number(Math.max(0, v.tCentro + shift).toFixed(3));
      }
    }

    ventanasFiltradas.push({
      ...v,
      id: ventanasFiltradas.length,
      tInicio,
      tFin,
      tCentro,
      etiqueta: resumen.ficha.nombreComun,
      especieCientifica: resumen.ficha.nombreCientifico,
      activa: true,
    });
  }

  const duracionFinal =
    timelineMap && timelineMap.length > 0
      ? Number(timelineMap[timelineMap.length - 1].outEnd.toFixed(2))
      : Math.max(0.5, resumen.duracionTotalSeg);

  return {
    version: '1.0',
    id: `${pasajeOrigen.id}-${resumen.ficha.id}`,
    titulo: `${resumen.ficha.nombreComun} · ${pasajeOrigen.localidad}`,
    localidad: pasajeOrigen.localidad,
    descripcion: resumen.ficha.descripcionCanto,
    duracionSeg: duracionFinal,
    sampleRate: pasajeOrigen.sampleRate,
    ventanaSeg: pasajeOrigen.ventanaSeg,
    saltoSeg: pasajeOrigen.saltoSeg,
    motor: pasajeOrigen.motor,
    modoEspectral: pasajeOrigen.modoEspectral ?? 'audible',
    tipoRegistro: 'especie',
    especiePrincipal: resumen.ficha,
    fichasEspecies: {
      [resumen.ficha.nombreComun]: resumen.ficha,
    },
    creadoEn: new Date().toISOString(),
    estadisticas: {
      totalVentanas: ventanasFiltradas.length,
      eventosVocales: ventanasFiltradas.length,
      avesPct: 100,
      bosquePct: 0,
      atmosferaPct: 0,
    },
    ventanas: ventanasFiltradas,
  };
}
