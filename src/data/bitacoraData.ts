export interface ColumnaEsquemaCsv {
  columna: string;
  tipo: string;
  descripcion: string;
}

export const ESQUEMA_CSV_COLUMNAS: ColumnaEsquemaCsv[] = [
  { columna: 'id', tipo: 'int', descripcion: 'Índice correlativo de la micro-ventana (30 ms)' },
  {
    columna: 't_inicio_s / t_centro_s / t_fin_s',
    tipo: 'float (s)',
    descripcion: 'Límites y centro temporal exacto del segmento',
  },
  {
    columna: 'activa',
    tipo: '0 | 1',
    descripcion: 'Estado tras limpieza espectral, pincel o lazo (1 = activo)',
  },
  {
    columna: 'capa',
    tipo: 'enum',
    descripcion: 'aves · bosque · atmosfera (clasificación resultante)',
  },
  {
    columna: 'x_esfera / y_esfera / z_esfera',
    tipo: 'float (u)',
    descripcion: 'Coordenadas cartesianas en la bóveda (radio 15–32 u)',
  },
  {
    columna: 'radio_esfera',
    tipo: 'float (u)',
    descripcion: 'Distancia radial euclidiana desde el centro de escucha (0,0,0)',
  },
  {
    columna: 'azimut_deg / elevacion_deg',
    tipo: 'float (°)',
    descripcion: 'Ángulos esféricos para domos 360°, Unreal o Blender',
  },
  {
    columna: 'timbre_norm_x / y / z',
    tipo: '[-1, 1]',
    descripcion: 'Coordenadas normalizadas vía tanh en el espacio de timbre',
  },
  {
    columna: 'timbre_log_x / y / z',
    tipo: 'float',
    descripcion: 'Ejes logarítmicos crudos: log2(Centroide), log2(Disp), log1p(Flujo)',
  },
  {
    columna: 'centroide_hz / dispersion_hz',
    tipo: 'int (Hz)',
    descripcion: 'Centroide frecuencial y desviación estándar espectral',
  },
  {
    columna: 'flujo_espectral / planitud_espectral',
    tipo: 'float',
    descripcion: 'Cambio espectral cuadro a cuadro y cociente geométrico/aritmético',
  },
  {
    columna: 'amplitud / actividad_vocal',
    tipo: '[0, 1]',
    descripcion: 'Energía normalizada frente al percentil 98 del pasaje',
  },
  {
    columna: 'energia_graves / medios / agudos',
    tipo: '[0, 1]',
    descripcion: 'Distribución energética relativa por sub-bandas',
  },
  {
    columna: 'especie / especie_cientifica',
    tipo: 'string',
    descripcion: 'Taxón identificado por inferencia neuronal o cruce espectral',
  },
];
