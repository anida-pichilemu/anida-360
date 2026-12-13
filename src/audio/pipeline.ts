import { FILTRO_GEOGRAFICO_DEFECTO } from '../data/avifaunaRegiones';
import { buscarFichaEspecie } from '../data/especiesCatalogo';
import type {
  EspecieTerritorial,
  FichaEspecie,
  FiltroGeografico,
  ModoEspectral,
  PasajeJSON,
  ProgresoProcesamiento,
  VentanaAcustica,
} from '../types/bioacustica';
import {
  decodificarYSegmentarAudio,
  HOP_SECONDS,
  WINDOW_SECONDS,
} from './audioDecoder';
import type { EventoVocalProgramado } from './demoSynth';
import { inferirLotesBioacusticos } from './onnxEngine';
import { proyectarEspacioTimbre3D } from './timbreProjector';

export interface OpcionesPipeline {
  id: string;
  titulo: string;
  localidad: string;
  descripcion: string;
  modoEspectral?: ModoEspectral;
  preservarSampleRateNativo?: boolean;
  especiesReferencia?: EspecieTerritorial[];
  eventosProgramados?: EventoVocalProgramado[];
  filtroGeografico?: FiltroGeografico;
  customModelBuffer?: ArrayBuffer | null;
  onProgress?: (estado: ProgresoProcesamiento) => void;
  onAudioDecoded?: (buffer: AudioBuffer) => void;
}

/**
 * Pipeline bioacústico de alta resolución temporal en navegador:
 * Audio -> Decodificación (48 kHz audible o sampleRate nativo 96/192 kHz en modo ultrasónico)
 * -> FFT Radix-2 (Centroide, Dispersión, Flujo Espectral, Amplitud) + ONNX opcional
 * -> Espacio de Timbre 3D directo -> PasajeJSON
 */
export async function procesarPasajeAudio(
  audioInput: ArrayBuffer | AudioBuffer,
  opciones: OpcionesPipeline,
): Promise<PasajeJSON> {
  const {
    id,
    titulo,
    localidad,
    descripcion,
    modoEspectral = 'audible',
    preservarSampleRateNativo = modoEspectral === 'ultrasonico',
    especiesReferencia = [],
    eventosProgramados,
    filtroGeografico = FILTRO_GEOGRAFICO_DEFECTO,
    customModelBuffer = null,
    onProgress,
    onAudioDecoded,
  } = opciones;

  onProgress?.({
    etapa: 'decodificando',
    progreso: 0.08,
    detalle:
      modoEspectral === 'ultrasonico'
        ? 'Leyendo tasa de muestreo nativa (96/192 kHz) para banda ultrasónica…'
        : 'Decodificando y remuestreando a 48.000 Hz mono…',
  });

  const segmentado = await decodificarYSegmentarAudio(audioInput, {
    modoEspectral,
    preservarSampleRateNativo,
    onProgress: (pct) => {
      onProgress?.({
        etapa: 'decodificando',
        progreso: 0.08 + pct * 0.25,
        detalle: 'Segmentando pasaje en micro-ventanas continuas de 30 ms…',
      });
    },
  });

  onAudioDecoded?.(segmentado.sourceBuffer);

  onProgress?.({
    etapa: 'inferencia',
    progreso: 0.35,
    detalle:
      modoEspectral === 'ultrasonico'
        ? `Analizando espectro 20 kHz – ${Math.round(segmentado.sampleRate / 2000)} kHz…`
        : 'Calculando Centroide, Dispersión y Flujo Espectral por micro-ventana…',
  });

  const inferencia = await inferirLotesBioacusticos(segmentado.ventanas, {
    pasajeId: id,
    monoSignal: segmentado.monoSignal,
    sampleRate: segmentado.sampleRate,
    modoEspectral,
    especiesReferencia,
    filtroGeografico,
    customModelBuffer,
    onProgress: (pct) => {
      onProgress?.({
        etapa: 'inferencia',
        progreso: 0.35 + pct * 0.4,
        detalle:
          customModelBuffer && modoEspectral !== 'ultrasonico'
            ? 'Analizando micro-ventanas de 30 ms e inferencia BirdNET ONNX…'
            : 'Extrayendo espacio de timbre continuo (30 ms)…',
      });
    },
  });

  // Etiquetado exacto de especies para eventos programados preservando las métricas reales de cada micro-ventana
  if (eventosProgramados && eventosProgramados.length > 0 && segmentado.ventanas.length > 0) {
    const eventoPorVentana = new Map<number, EventoVocalProgramado>();

    for (const ev of eventosProgramados) {
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < segmentado.ventanas.length; i++) {
        const dist = Math.abs(segmentado.ventanas[i].tCentro - ev.tCentro);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = i;
        }
      }
      if (bestDist <= 0.1) {
        eventoPorVentana.set(bestIdx, ev);
      }
    }

    for (let i = 0; i < segmentado.ventanas.length; i++) {
      const tCentro = segmentado.ventanas[i].tCentro;
      const item = inferencia.analisis[i];
      const evExacto = eventoPorVentana.get(i);

      if (evExacto) {
        item.capa = 'aves';
        item.etiqueta = evExacto.especie.nombreComun;
        item.especieCientifica = evExacto.especie.nombreCientifico;
        item.confianza = 0.96;
      } else {
        item.etiqueta = undefined;
        item.especieCientifica = undefined;
        item.confianza = undefined;
        const dentroDeBurst = eventosProgramados.some(
          (ev) => tCentro >= ev.tInicio && tCentro <= ev.tFin,
        );
        if (dentroDeBurst && item.energiaAgudos >= 0.3) {
          item.capa = 'aves';
        }
      }
    }
  }

  onProgress?.({
    etapa: 'proyeccion',
    progreso: 0.78,
    detalle: 'Mapeando Espacio de Timbre 3D (Centroide · Dispersión · Flujo)…',
  });

  await new Promise((r) => setTimeout(r, 12));

  const { coords3D, amplitudes } = proyectarEspacioTimbre3D(inferencia.analisis);

  let avesCount = 0;
  let bosqueCount = 0;
  let atmosferaCount = 0;
  let eventosVocales = 0;
  const fichasEspecies: Record<string, FichaEspecie> = {};

  const ventanas: VentanaAcustica[] = segmentado.ventanas.map((seg, idx) => {
    const info = inferencia.analisis[idx];
    if (info.capa === 'aves') avesCount++;
    else if (info.capa === 'bosque') bosqueCount++;
    else atmosferaCount++;

    if (info.etiqueta) {
      eventosVocales++;
      if (!fichasEspecies[info.etiqueta]) {
        const ficha = buscarFichaEspecie(
          info.etiqueta,
          undefined,
          info.centroideHz,
          info.especieCientifica,
        );
        if (ficha) {
          fichasEspecies[info.etiqueta] = ficha;
        }
      }
    }

    return {
      id: seg.id,
      tInicio: Number(seg.tInicio.toFixed(3)),
      tFin: Number(seg.tFin.toFixed(3)),
      tCentro: Number(seg.tCentro.toFixed(3)),
      coords: coords3D[idx] ?? [0, 0, 0],
      capa: info.capa,
      energiaGraves: info.energiaGraves,
      energiaMedios: info.energiaMedios,
      energiaAgudos: info.energiaAgudos,
      centroideHz: info.centroideHz,
      dispersionHz: info.dispersionHz,
      flujoEspectral: info.flujoEspectral,
      amplitud: amplitudes[idx] ?? info.amplitud,
      actividadVocal: info.actividadVocal,
      etiqueta: info.etiqueta,
      especieCientifica: info.especieCientifica,
      confianza: info.confianza,
    };
  });

  const total = Math.max(1, ventanas.length);

  const pasaje: PasajeJSON = {
    version: '1.0',
    id,
    titulo,
    localidad,
    descripcion,
    duracionSeg: Number(segmentado.duracionSeg.toFixed(2)),
    sampleRate: segmentado.sampleRate,
    ventanaSeg: WINDOW_SECONDS,
    saltoSeg: HOP_SECONDS,
    motor: inferencia.motor,
    modoEspectral,
    tipoRegistro: 'pasaje',
    filtroGeografico,
    fichasEspecies,
    creadoEn: new Date().toISOString(),
    estadisticas: {
      totalVentanas: ventanas.length,
      eventosVocales,
      avesPct: Math.round((avesCount / total) * 100),
      bosquePct: Math.round((bosqueCount / total) * 100),
      atmosferaPct: Math.round((atmosferaCount / total) * 100),
    },
    ventanas,
  };

  onProgress?.({
    etapa: 'listo',
    progreso: 1,
    detalle: 'Espacio de timbre 3D preparado.',
  });

  return pasaje;
}

/**
 * Valida un objeto pasaje.json cargado por el usuario o desde R2.
 */
export function validarPasajeJSON(raw: unknown): PasajeJSON {
  if (!raw || typeof raw !== 'object') {
    throw new Error('El archivo pasaje.json no contiene un objeto válido.');
  }
  const obj = raw as Partial<PasajeJSON>;
  if (!Array.isArray(obj.ventanas) || obj.ventanas.length === 0) {
    throw new Error('El archivo pasaje.json no contiene ventanas espaciales.');
  }

  return {
    version: obj.version || '1.0',
    id: obj.id || `pasaje-${Date.now()}`,
    titulo: obj.titulo || 'Pasaje sonoro importado',
    localidad: obj.localidad || 'Secano Costero',
    descripcion: obj.descripcion || 'Registro bioacústico preprocesado.',
    duracionSeg: Number(obj.duracionSeg || obj.ventanas[obj.ventanas.length - 1]?.tFin || 30),
    sampleRate: Number(obj.sampleRate || 48000),
    ventanaSeg: Number(obj.ventanaSeg || 3),
    saltoSeg: Number(obj.saltoSeg || 0.5),
    motor: obj.motor || 'preprocesado',
    modoEspectral:
      obj.modoEspectral === 'ultrasonico' ||
      (Number(obj.sampleRate || 48000) >= 88200 &&
        obj.ventanas.some((v) => v.centroideHz >= 20000))
        ? 'ultrasonico'
        : 'audible',
    tipoRegistro: obj.tipoRegistro === 'especie' ? 'especie' : 'pasaje',
    filtroGeografico: obj.filtroGeografico,
    especiePrincipal: obj.especiePrincipal,
    fichasEspecies: obj.fichasEspecies,
    creadoEn: obj.creadoEn || new Date().toISOString(),
    estadisticas: obj.estadisticas || {
      totalVentanas: obj.ventanas.length,
      eventosVocales: obj.ventanas.filter((v) => Boolean(v.etiqueta)).length,
      avesPct: 34,
      bosquePct: 33,
      atmosferaPct: 33,
    },
    ventanas: obj.ventanas,
  };
}

