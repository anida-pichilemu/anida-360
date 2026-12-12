export type CapaAcustica = 'todas' | 'aves' | 'bosque' | 'atmosfera';

export type CapaClasificada = Exclude<CapaAcustica, 'todas'>;

export type MotorInferencia =
  | 'onnx-webgpu'
  | 'onnx-wasm'
  | 'espectral-webaudio'
  | 'preprocesado';

export interface VentanaAcustica {
  id: number;
  tInicio: number;
  tFin: number;
  tCentro: number;
  /** Coordenadas 3D normalizadas en el espacio de timbre [-1, 1] (Centroide, Dispersión, Flujo) */
  coords: [number, number, number];
  capa: CapaClasificada;
  /** Energías normalizadas [0, 1] por banda */
  energiaGraves: number;
  energiaMedios: number;
  energiaAgudos: number;
  /** Centroide espectral en Hz (Eje X) */
  centroideHz: number;
  /** Dispersión espectral en Hz (Eje Y) */
  dispersionHz?: number;
  /** Flujo espectral normalizado (Eje Z) */
  flujoEspectral?: number;
  /** Amplitud / energía instantánea normalizada [0, 1] (escala del punto) */
  amplitud?: number;
  /** Planitud espectral (Spectral Flatness) [0, 1]; valores bajos = canto tonal, altos = ruido plano */
  planitudEspectral?: number;
  /** Indica si la micro-ventana supera el umbral de limpieza (dibuja punto y estela si true) */
  activa?: boolean;
  /** Índice de prominencia vocal / transiente [0, 1] */
  actividadVocal: number;
  /** Nombre común cuando existe actividad vocal destacada */
  etiqueta?: string;
  /** Nombre científico para tipografía editorial itálica */
  especieCientifica?: string;
  /** Confianza estimada [0, 1] */
  confianza?: number;
}

export interface PasajeEstadisticas {
  totalVentanas: number;
  eventosVocales: number;
  avesPct: number;
  bosquePct: number;
  atmosferaPct: number;
}

export interface PasajeJSON {
  version: string;
  id: string;
  titulo: string;
  localidad: string;
  descripcion: string;
  duracionSeg: number;
  sampleRate: number;
  ventanaSeg: number;
  saltoSeg: number;
  motor: MotorInferencia;
  creadoEn: string;
  estadisticas: PasajeEstadisticas;
  ventanas: VentanaAcustica[];
}

export interface EspecieTerritorial {
  nombreComun: string;
  nombreCientifico: string;
  frecuenciaBaseHz: number;
  patron: 'trino' | 'silbido' | 'pulso' | 'canto';
}

export interface TerritorioSecano {
  id: string;
  localidad: string;
  titulo: string;
  ecosistema: string;
  coordenadasGeo: string;
  descripcion: string;
  duracionDemoSeg: number;
  perfilAcustico: {
    oleaje: number;
    viento: number;
    bosque: number;
    aves: number;
  };
  especies: EspecieTerritorial[];
  audioR2Key?: string;
  jsonR2Key?: string;
}

export interface ProgresoProcesamiento {
  etapa: 'decodificando' | 'inferencia' | 'proyeccion' | 'listo';
  progreso: number; // 0..1
  detalle: string;
}
