import type * as THREE from 'three';
import type { PasajeJSON, VentanaAcustica } from '../types/bioacustica';

interface OpcionesMatematica {
  aislamientoPct: number;
  frecuenciaCorteHz: number;
  radioMinEsfera: number;
  radioMaxEsfera: number;
}

function redondear(n: number, decimales = 4): number {
  const factor = 10 ** decimales;
  return Math.round(n * factor) / factor;
}

function escaparCeldaCsv(valor: string | number | boolean | undefined): string {
  if (valor === undefined || valor === null) return '';
  const texto = String(valor);
  if (/[",\n\r]/.test(texto)) {
    return `"${texto.replace(/"/g, '""')}"`;
  }
  return texto;
}

/**
 * Construye el JSON completo de la matemática de todos los puntos del pasaje,
 * incluyendo coordenadas esféricas exactas [x, y, z], radio, azimut, elevación,
 * coordenadas logarítmicas de timbre y parámetros de limpieza aplicados.
 */
export function construirMatematicaCompletaPasaje(
  pasaje: PasajeJSON,
  ventanasActivas: VentanaAcustica[],
  puntos3DEsfera: THREE.Vector3[],
  opciones: OpcionesMatematica,
): PasajeJSON {
  let minHz = Infinity;
  let maxHz = -Infinity;
  let sumHz = 0;
  let sumDisp = 0;
  let sumFlujo = 0;
  let activos = 0;

  const ventanasEnriquecidas: VentanaAcustica[] = ventanasActivas.map((v, idx) => {
    const pt = puntos3DEsfera[idx];
    const x = pt ? pt.x : v.coords[0];
    const y = pt ? pt.y : v.coords[1];
    const z = pt ? pt.z : v.coords[2];
    const r = Math.hypot(x, y, z);
    const azimut = (Math.atan2(z, x) * 180) / Math.PI;
    const elevacion = r > 1e-6 ? (Math.asin(Math.max(-1, Math.min(1, y / r))) * 180) / Math.PI : 0;

    const logX = Math.log2(Math.max(45, v.centroideHz));
    const dispHz = v.dispersionHz ?? Math.round(v.centroideHz * 0.35);
    const logY = Math.log2(Math.max(35, dispHz));
    const flujo = v.flujoEspectral ?? 0;
    const logZ = Math.log1p(Math.max(0, flujo) * 24);

    if (v.activa !== false) {
      activos++;
      if (v.centroideHz < minHz) minHz = v.centroideHz;
      if (v.centroideHz > maxHz) maxHz = v.centroideHz;
      sumHz += v.centroideHz;
      sumDisp += dispHz;
      sumFlujo += flujo;
    }

    return {
      ...v,
      coords3DEsfera: [redondear(x, 4), redondear(y, 4), redondear(z, 4)],
      radioEsfera: redondear(r, 4),
      azimutGrados: redondear(azimut, 2),
      elevacionGrados: redondear(elevacion, 2),
      coordenadasTimbreLog: [redondear(logX, 4), redondear(logY, 4), redondear(logZ, 4)],
    };
  });

  const denom = Math.max(1, activos);

  return {
    ...pasaje,
    matematica3D: {
      proyeccion: 'boveda-esferica-360',
      radioMinEsfera: opciones.radioMinEsfera,
      radioMaxEsfera: opciones.radioMaxEsfera,
      centroideOrigen: [0, 0, 0],
      ejesTimbre: {
        x: 'Centroide Espectral (log2 Hz)',
        y: 'Dispersión Espectral (log2 Hz)',
        z: 'Flujo Espectral (log1p)',
      },
      aislamientoPct: opciones.aislamientoPct,
      frecuenciaCorteHz: opciones.frecuenciaCorteHz,
      totalPuntos: ventanasEnriquecidas.length,
      puntosActivos: activos,
      puntosSilenciados: ventanasEnriquecidas.length - activos,
      estadisticasFrecuencia: {
        centroideMinHz: activos > 0 ? Math.round(minHz) : 0,
        centroideMaxHz: activos > 0 ? Math.round(maxHz) : 0,
        centroidePromedioHz: activos > 0 ? Math.round(sumHz / denom) : 0,
        dispersionPromedioHz: activos > 0 ? Math.round(sumDisp / denom) : 0,
        flujoPromedio: activos > 0 ? redondear(sumFlujo / denom, 4) : 0,
      },
    },
    ventanas: ventanasEnriquecidas,
  };
}

/**
 * Genera una tabla CSV UTF-8 (con BOM para compatibilidad directa en Excel, Python y R)
 * con toda la matemática espacial y espectral de cada micro-ventana del pasaje.
 */
export function generarCsvMatematicaPuntos(pasajeEnriquecido: PasajeJSON): string {
  const columnas = [
    'id',
    't_inicio_s',
    't_centro_s',
    't_fin_s',
    'activa',
    'capa',
    'x_esfera',
    'y_esfera',
    'z_esfera',
    'radio_esfera',
    'azimut_deg',
    'elevacion_deg',
    'timbre_norm_x',
    'timbre_norm_y',
    'timbre_norm_z',
    'timbre_log_x',
    'timbre_log_y',
    'timbre_log_z',
    'centroide_hz',
    'dispersion_hz',
    'flujo_espectral',
    'planitud_espectral',
    'amplitud',
    'energia_graves',
    'energia_medios',
    'energia_agudos',
    'actividad_vocal',
    'especie',
    'especie_cientifica',
  ];

  const filas: string[] = [columnas.join(',')];

  for (const v of pasajeEnriquecido.ventanas) {
    const esf = v.coords3DEsfera ?? [0, 0, 0];
    const logC = v.coordenadasTimbreLog ?? [0, 0, 0];
    const fila = [
      v.id,
      v.tInicio,
      v.tCentro,
      v.tFin,
      v.activa !== false ? 1 : 0,
      v.capa,
      esf[0],
      esf[1],
      esf[2],
      v.radioEsfera ?? 0,
      v.azimutGrados ?? 0,
      v.elevacionGrados ?? 0,
      v.coords[0],
      v.coords[1],
      v.coords[2],
      logC[0],
      logC[1],
      logC[2],
      v.centroideHz,
      v.dispersionHz ?? '',
      v.flujoEspectral ?? '',
      v.planitudEspectral ?? '',
      v.amplitud ?? '',
      v.energiaGraves,
      v.energiaMedios,
      v.energiaAgudos,
      v.actividadVocal,
      v.etiqueta ?? '',
      v.especieCientifica ?? '',
    ].map(escaparCeldaCsv);

    filas.push(fila.join(','));
  }

  return `\uFEFF${filas.join('\n')}`;
}
