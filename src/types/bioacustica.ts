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
  /** Coordenadas 3D exactas proyectadas en la bóveda esférica [x, y, z] */
  coords3DEsfera?: [number, number, number];
  /** Radio radial desde el centro (0, 0, 0) dentro de la bóveda 360° */
  radioEsfera?: number;
  /** Ángulo azimutal en grados [-180°, 180°] */
  azimutGrados?: number;
  /** Ángulo de elevación vertical en grados [-90°, 90°] */
  elevacionGrados?: number;
  /** Coordenadas logarítmicas crudas [log2(centroide), log2(dispersión), log1p(flujo)] */
  coordenadasTimbreLog?: [number, number, number];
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

export interface MatematicaEspacio3D {
  proyeccion: 'boveda-esferica-360';
  radioMinEsfera: number;
  radioMaxEsfera: number;
  centroideOrigen: [number, number, number];
  ejesTimbre: {
    x: string;
    y: string;
    z: string;
  };
  aislamientoPct: number;
  frecuenciaCorteHz: number;
  totalPuntos: number;
  puntosActivos: number;
  puntosSilenciados: number;
  estadisticasFrecuencia: {
    centroideMinHz: number;
    centroideMaxHz: number;
    centroidePromedioHz: number;
    dispersionPromedioHz: number;
    flujoPromedio: number;
  };
}

export type SeccionApp = 'paisajes' | 'estudio' | 'ultrasonico' | 'recorridos';

export type ModoEspectral = 'audible' | 'ultrasonico';

export type TipoRegistroPasaje = 'pasaje' | 'especie';

export type ContinenteBioacustico = 'global' | 'america-sur' | 'america-norte' | 'europa';

export interface FiltroGeografico {
  continente: ContinenteBioacustico;
  pais: string;
  region: string;
}

export interface FichaEspecie {
  id: string;
  nombreComun: string;
  nombreCientifico: string;
  habitat: string;
  rangoHz: [number, number];
  descripcionCanto: string;
  patron?: 'trino' | 'silbido' | 'pulso' | 'canto';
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
  modoEspectral?: ModoEspectral;
  tipoRegistro?: TipoRegistroPasaje;
  filtroGeografico?: FiltroGeografico;
  especiePrincipal?: FichaEspecie;
  fichasEspecies?: Record<string, FichaEspecie>;
  creadoEn: string;
  estadisticas: PasajeEstadisticas;
  matematica3D?: MatematicaEspacio3D;
  ventanas: VentanaAcustica[];
}

export interface EspecieTerritorial {
  nombreComun: string;
  nombreCientifico: string;
  frecuenciaBaseHz: number;
  patron: 'trino' | 'silbido' | 'pulso' | 'canto';
}

export type TipoContenidoD1 = 'paisaje' | 'ultrasonico' | 'recorrido_360';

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
  modoEspectral?: ModoEspectral;
  tipoContenido?: TipoContenidoD1;
  sampleRate?: number;
  tipoRegistro?: TipoRegistroPasaje;
  especieNombre?: string;
  especieCientifica?: string;
  fichaEspecie?: FichaEspecie;
}

export interface ProgresoProcesamiento {
  etapa: 'decodificando' | 'inferencia' | 'proyeccion' | 'listo';
  progreso: number; // 0..1
  detalle: string;
}

export interface HotspotRecorrido360 {
  id: string;
  titulo: string;
  subtitulo: string;
  descripcion: string;
  azimutGrados: number;
  elevacionGrados: number;
  especiesDestacadas?: string[];
  icono?: 'fauna' | 'flora' | 'agua' | 'geologia';
}

export interface RecorridoCloudflare {
  id: string;
  tipoContenido?: 'recorrido_360';
  titulo: string;
  localidad: string;
  subtitulo: string;
  ecosistema: string;
  coordenadasGeo: string;
  descripcion: string;
  camaraModelo?: string;
  grabadoraAudio?: string;
  yawInicial?: number;
  panoramaR2Key: string;
  panoramaTipo: 'imagen' | 'video';
  audioR2Key?: string;
  jsonR2Key?: string;
  hotspots?: HotspotRecorrido360[];
  creadoEn?: string;
}

