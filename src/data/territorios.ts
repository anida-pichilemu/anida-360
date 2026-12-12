import type { TerritorioSecano } from '../types/bioacustica';

/**
 * Catálogo base de los 7 territorios del Secano Costero chileno (Región de O'Higgins).
 * Opera en modo local de inmediato y se enriquece automáticamente si Cloudflare D1 está activo.
 */
export const TERRITORIOS_SECANO: TerritorioSecano[] = [
  {
    id: 'pichilemu-humedal-petrel',
    localidad: 'Pichilemu',
    titulo: 'Alba en el Humedal Petrel',
    ecosistema: 'Humedal estuarino y totoral costero',
    coordenadasGeo: '34°23′S · 72°00′W',
    descripcion:
      'Coro matinal entre totorales y vegas salinas con murmullo lejano de marejada pacífica.',
    duracionDemoSeg: 25,
    perfilAcustico: { oleaje: 0.45, viento: 0.35, bosque: 0.4, aves: 0.9 },
    especies: [
      { nombreComun: 'Siete colores', nombreCientifico: 'Tachuris rubrigastra', frecuenciaBaseHz: 4200, patron: 'trino' },
      { nombreComun: 'Trile', nombreCientifico: 'Agelasticus thilius', frecuenciaBaseHz: 3150, patron: 'canto' },
      { nombreComun: 'Trabajador', nombreCientifico: 'Phleocryptes melanops', frecuenciaBaseHz: 3650, patron: 'pulso' },
    ],
  },
  {
    id: 'cahuil-salinas-estero',
    localidad: 'Cáhuil',
    titulo: 'Marea baja en las salinas',
    ecosistema: 'Estero salobre y terrazas de sal',
    coordenadasGeo: '34°29′S · 72°01′W',
    descripcion:
      'Brisa estuarial sobre cuarteles de sal con reclamos de aves playeras y taguas en el espejo de agua.',
    duracionDemoSeg: 25,
    perfilAcustico: { oleaje: 0.55, viento: 0.5, bosque: 0.25, aves: 0.85 },
    especies: [
      { nombreComun: 'Pilpilén', nombreCientifico: 'Haematopus palliatus', frecuenciaBaseHz: 2950, patron: 'silbido' },
      { nombreComun: 'Tagua común', nombreCientifico: 'Fulica armillata', frecuenciaBaseHz: 2400, patron: 'pulso' },
      { nombreComun: 'Perrito', nombreCientifico: 'Himantopus mexicanus', frecuenciaBaseHz: 3850, patron: 'canto' },
    ],
  },
  {
    id: 'punta-de-lobos-acantilado',
    localidad: 'Punta de Lobos',
    titulo: 'Rompiente y viento sur',
    ecosistema: 'Farellón oceánico y matorral halófilo',
    coordenadasGeo: '34°25′S · 72°02′W',
    descripcion:
      'Energía de baja frecuencia en la rompiente contra los morros, coronada por gaviotines y churretes.',
    duracionDemoSeg: 25,
    perfilAcustico: { oleaje: 0.95, viento: 0.78, bosque: 0.15, aves: 0.65 },
    especies: [
      { nombreComun: 'Churrete costero', nombreCientifico: 'Cinclodes nigrofumosus', frecuenciaBaseHz: 3450, patron: 'trino' },
      { nombreComun: 'Gaviotín sudamericano', nombreCientifico: 'Sterna hirundinacea', frecuenciaBaseHz: 4550, patron: 'silbido' },
      { nombreComun: 'Piquero', nombreCientifico: 'Sula variegata', frecuenciaBaseHz: 2250, patron: 'pulso' },
    ],
  },
  {
    id: 'ciruelos-quebrada-espinos',
    localidad: 'Ciruelos',
    titulo: 'Quebrada de espinos y loicas',
    ecosistema: 'Espinal de secano interior',
    coordenadasGeo: '34°27′S · 71°54′W',
    descripcion:
      'Cantos de mediodía sobre lomas de Acacia caven y ráfagas secas que recorren las quebradas.',
    duracionDemoSeg: 25,
    perfilAcustico: { oleaje: 0.12, viento: 0.48, bosque: 0.75, aves: 0.88 },
    especies: [
      { nombreComun: 'Loica', nombreCientifico: 'Leistes loyca', frecuenciaBaseHz: 3300, patron: 'canto' },
      { nombreComun: 'Diuca', nombreCientifico: 'Diuca diuca', frecuenciaBaseHz: 4100, patron: 'trino' },
      { nombreComun: 'Chincol', nombreCientifico: 'Zonotrichia capensis', frecuenciaBaseHz: 4650, patron: 'silbido' },
    ],
  },
  {
    id: 'panul-bosque-esclerofilo',
    localidad: 'Pañul',
    titulo: 'Dosel esclerófilo y arcilla',
    ecosistema: 'Bosque de boldo, quillay y litreral',
    coordenadasGeo: '34°20′S · 71°55′W',
    descripcion:
      'Follaje denso en sombra húmeda, crujir de hojarasca y vocalizaciones territoriales bajo copa cerrada.',
    duracionDemoSeg: 25,
    perfilAcustico: { oleaje: 0.1, viento: 0.42, bosque: 0.92, aves: 0.78 },
    especies: [
      { nombreComun: 'Turca', nombreCientifico: 'Pteroptochos megapodius', frecuenciaBaseHz: 1850, patron: 'pulso' },
      { nombreComun: 'Rayadito', nombreCientifico: 'Aphrastura spinicauda', frecuenciaBaseHz: 5100, patron: 'trino' },
      { nombreComun: 'Fío-fío', nombreCientifico: 'Elaenia albiceps', frecuenciaBaseHz: 3900, patron: 'silbido' },
    ],
  },
  {
    id: 'barrancas-pradera-secano',
    localidad: 'Barrancas',
    titulo: 'Vega alta y queltehues',
    ecosistema: 'Pradera costera y terrazas agrícolas',
    coordenadasGeo: '34°32′S · 71°52′W',
    descripcion:
      'Horizonte abierto con llamadas de alerta en vuelo y susurro constante del pastizal dorado.',
    duracionDemoSeg: 25,
    perfilAcustico: { oleaje: 0.18, viento: 0.65, bosque: 0.52, aves: 0.82 },
    especies: [
      { nombreComun: 'Queltehue', nombreCientifico: 'Vanellus chilensis', frecuenciaBaseHz: 2750, patron: 'pulso' },
      { nombreComun: 'Tiuque', nombreCientifico: 'Milvago chimango', frecuenciaBaseHz: 3500, patron: 'silbido' },
      { nombreComun: 'Bailarín', nombreCientifico: 'Elanus leucurus', frecuenciaBaseHz: 4350, patron: 'canto' },
    ],
  },
  {
    id: 'alto-ramirez-lomas-costa',
    localidad: 'Alto Ramírez',
    titulo: 'Cordillera de la costa al ocaso',
    ecosistema: 'Loma alta y quebrada húmeda',
    coordenadasGeo: '34°18′S · 71°50′W',
    descripcion:
      'Bruma ascendente entre robles y peumos relictos, con trinos finos de sotobosque en el crepúsculo.',
    duracionDemoSeg: 25,
    perfilAcustico: { oleaje: 0.15, viento: 0.55, bosque: 0.85, aves: 0.86 },
    especies: [
      { nombreComun: 'Chercán', nombreCientifico: 'Troglodytes aedon', frecuenciaBaseHz: 4850, patron: 'trino' },
      { nombreComun: 'Zorzal', nombreCientifico: 'Turdus falcklandii', frecuenciaBaseHz: 2650, patron: 'canto' },
      { nombreComun: 'Picaflor chico', nombreCientifico: 'Sephanoides sephaniodes', frecuenciaBaseHz: 5600, patron: 'trino' },
    ],
  },
];
