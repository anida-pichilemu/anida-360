import type { ContinenteBioacustico, FiltroGeografico } from '../types/bioacustica';

export interface OpcionGeografica {
  id: string;
  label: string;
}

export type RegionChileId = 'norte' | 'centro' | 'secano' | 'sur';

export interface EspecieAvifaunaGeografica {
  cientifico: string;
  aliases?: string[];
  nombreComun: string;
  continentes: Array<Exclude<ContinenteBioacustico, 'global'>>;
  paises: string[];
  regionesChile?: RegionChileId[];
  regionesPorPais?: Record<string, string[]>;
}

export const FILTRO_GEOGRAFICO_DEFECTO: FiltroGeografico = {
  continente: 'america-sur',
  pais: 'chile',
  region: 'all',
};

export const CONTINENTES_AVIFAUNA: Array<{ id: ContinenteBioacustico; label: string }> = [
  { id: 'global', label: 'Global (Sin filtro)' },
  { id: 'america-sur', label: 'América del Sur' },
  { id: 'america-norte', label: 'América del Norte' },
  { id: 'europa', label: 'Europa' },
];

export const PAISES_POR_CONTINENTE: Record<ContinenteBioacustico, OpcionGeografica[]> = {
  global: [{ id: 'all', label: 'Todos los países (Sin filtro)' }],
  'america-sur': [
    { id: 'chile', label: 'Chile' },
    { id: 'argentina', label: 'Argentina' },
    { id: 'peru', label: 'Perú' },
    { id: 'all', label: 'Todos los países de Sudamérica' },
  ],
  'america-norte': [
    { id: 'all', label: 'Todos (EE.UU., Canadá y México)' },
    { id: 'usa-canada', label: 'Estados Unidos y Canadá' },
    { id: 'mexico', label: 'México' },
  ],
  europa: [
    { id: 'all', label: 'Toda Europa' },
    { id: 'iberia', label: 'España y Portugal' },
    { id: 'europa-occidental', label: 'Europa Occidental y Central' },
  ],
};

export const REGIONES_POR_PAIS: Record<string, OpcionGeografica[]> = {
  all: [{ id: 'all', label: 'Todas las regiones' }],
  chile: [
    { id: 'all', label: 'Todas las regiones de Chile' },
    { id: 'secano', label: "Secano Costero / O'Higgins" },
    { id: 'norte', label: 'Zona Norte' },
    { id: 'centro', label: 'Zona Central' },
    { id: 'sur', label: 'Zona Sur y Patagonia' },
  ],
  argentina: [
    { id: 'all', label: 'Todas las regiones de Argentina' },
    { id: 'patagonia', label: 'Patagonia y Cordillera' },
    { id: 'pampa-centro', label: 'Pampa y Centro' },
    { id: 'noroeste-litoral', label: 'Noroeste y Litoral' },
  ],
  peru: [
    { id: 'all', label: 'Todas las regiones de Perú' },
    { id: 'costa', label: 'Costa y Humedales' },
    { id: 'andes', label: 'Sierra Andina' },
    { id: 'amazonia', label: 'Amazonía' },
  ],
  'usa-canada': [
    { id: 'all', label: 'Todas las regiones (Norteamérica)' },
    { id: 'oeste', label: 'Costa Pacífica y Oeste' },
    { id: 'este', label: 'Bosques y Costas del Este' },
  ],
  mexico: [
    { id: 'all', label: 'Todas las regiones de México' },
    { id: 'altiplano', label: 'Altiplano y Sierra Madre' },
    { id: 'neotropico', label: 'Costas y Selvas Neotropicales' },
  ],
  iberia: [
    { id: 'all', label: 'Toda la Península Ibérica' },
    { id: 'mediterraneo', label: 'Bosque y Humedal Mediterráneo' },
    { id: 'atlantico', label: 'Cornisa Atlántica' },
  ],
  'europa-occidental': [
    { id: 'all', label: 'Todas las regiones de Europa Occidental' },
  ],
};

/**
 * Catálogo extenso de avifauna de Chile (>100 especies con taxonomía BirdNET V2.4 y sinónimos)
 * más especies representativas de Argentina, Perú, América del Norte y Europa.
 */
const REGISTRO_CHILE_BASE: Array<{
  cientifico: string;
  aliases?: string[];
  nombreComun: string;
  regionesChile: RegionChileId[];
  paisesExtra?: string[];
  continentesExtra?: Array<Exclude<ContinenteBioacustico, 'global'>>;
}> = [
  // Rapaces diurnas y nocturnas
  {
    cientifico: 'falco sparverius',
    nombreComun: 'Cernícalo',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru', 'usa-canada', 'mexico'],
    continentesExtra: ['america-norte'],
  },
  {
    cientifico: 'milvago chimango',
    aliases: ['daptrius chimango'],
    nombreComun: 'Tiuque',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'caracara plancus',
    aliases: ['polyborus plancus'],
    nombreComun: 'Traro',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'parabuteo unicinctus',
    nombreComun: 'Peuco',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru', 'usa-canada', 'mexico'],
    continentesExtra: ['america-norte'],
  },
  {
    cientifico: 'geranoaetus polyosoma',
    aliases: ['buteo polyosoma'],
    nombreComun: 'Aguilucho',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'geranoaetus melanoleucus',
    nombreComun: 'Águila',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'elanus leucurus',
    nombreComun: 'Bailarín',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'usa-canada', 'mexico'],
    continentesExtra: ['america-norte'],
  },
  {
    cientifico: 'accipiter chilensis',
    aliases: ['astur chilensis', 'accipiter bicolor'],
    nombreComun: 'Peuquito',
    regionesChile: ['centro', 'secano', 'sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'falco peregrinus',
    nombreComun: 'Halcón peregrino',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru', 'usa-canada', 'mexico', 'iberia', 'europa-occidental'],
    continentesExtra: ['america-norte', 'europa'],
  },
  {
    cientifico: 'falco femoralis',
    nombreComun: 'Halcón perdiguero',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'cathartes aura',
    nombreComun: 'Jote de cabeza colorada',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru', 'usa-canada', 'mexico'],
    continentesExtra: ['america-norte'],
  },
  {
    cientifico: 'coragyps atratus',
    nombreComun: 'Jote de cabeza negra',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru', 'usa-canada', 'mexico'],
    continentesExtra: ['america-norte'],
  },
  {
    cientifico: 'vultur gryphus',
    nombreComun: 'Cóndor',
    regionesChile: ['norte', 'centro', 'sur'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'tyto alba',
    aliases: ['tyto furcata'],
    nombreComun: 'Lechuza',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru', 'usa-canada', 'mexico', 'iberia', 'europa-occidental'],
    continentesExtra: ['america-norte', 'europa'],
  },
  {
    cientifico: 'glaucidium nanum',
    aliases: ['glaucidium nana'],
    nombreComun: 'Chuncho',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'athene cunicularia',
    nombreComun: 'Pequén',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru', 'usa-canada', 'mexico'],
    continentesExtra: ['america-norte'],
  },
  {
    cientifico: 'bubo magellanicus',
    aliases: ['bubo virginianus'],
    nombreComun: 'Tucúquere',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'asio flammeus',
    nombreComun: 'Nuco',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru', 'usa-canada', 'europa-occidental'],
    continentesExtra: ['america-norte', 'europa'],
  },
  {
    cientifico: 'strix rufipes',
    nombreComun: 'Concón',
    regionesChile: ['centro', 'secano', 'sur'],
    paisesExtra: ['argentina'],
  },

  // Paseriformes del Secano, Matorral y Bosque
  {
    cientifico: 'diuca diuca',
    nombreComun: 'Diuca',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'tachuris rubrigastra',
    nombreComun: 'Siete colores',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'phleocryptes melanops',
    nombreComun: 'Trabajador',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'troglodytes aedon',
    aliases: ['troglodytes musculus'],
    nombreComun: 'Chercán',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru', 'usa-canada', 'mexico'],
    continentesExtra: ['america-norte'],
  },
  {
    cientifico: 'cistothorus platensis',
    aliases: ['cistothorus hornensis'],
    nombreComun: 'Chercán de las vegas',
    regionesChile: ['centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'mimus thenca',
    nombreComun: 'Tenca',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'zonotrichia capensis',
    nombreComun: 'Chincol',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru', 'mexico'],
  },
  {
    cientifico: 'leistes loyca',
    aliases: ['sturnella loyca'],
    nombreComun: 'Loica',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'elaenia albiceps',
    nombreComun: 'Fío-fío',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'turdus falcklandii',
    nombreComun: 'Zorzal',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'curaeus curaeus',
    nombreComun: 'Tordo',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'agelasticus thilius',
    nombreComun: 'Trile',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'molothrus bonariensis',
    nombreComun: 'Mirlo',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'anairetes parulus',
    nombreComun: 'Cachudito',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'colorhamphus parvirostris',
    nombreComun: 'Viudita',
    regionesChile: ['centro', 'secano', 'sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'xolmis pyrope',
    aliases: ['pyrope pyrope'],
    nombreComun: 'Diucón',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'lessonia rufa',
    nombreComun: 'Colegial',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'hymenops perspicillatus',
    nombreComun: 'Run-run',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'agriornis lividus',
    nombreComun: 'Mero',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'muscisaxicola maclovianus',
    nombreComun: 'Dormilona tontita',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'phytotoma rara',
    nombreComun: 'Rara',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'sicalis luteola',
    nombreComun: 'Chirihue',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'spinus barbatus',
    aliases: ['carduelis barbata'],
    nombreComun: 'Jilguero',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'phrygilus gayi',
    nombreComun: 'Cometocino de Gay',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'phrygilus patagonicus',
    nombreComun: 'Cometocino patagónico',
    regionesChile: ['centro', 'secano', 'sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'rhopospina alaudina',
    aliases: ['phrygilus alaudinus', 'porphyrospiza alaudina'],
    nombreComun: 'Platero',
    regionesChile: ['norte', 'centro', 'secano'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'rhopospina fruticeti',
    aliases: ['phrygilus fruticeti'],
    nombreComun: 'Yal',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'tachycineta leucopyga',
    aliases: ['tachycineta meyeni'],
    nombreComun: 'Golondrina chilena',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'pygochelidon cyanoleuca',
    aliases: ['notiochelidon cyanoleuca'],
    nombreComun: 'Golondrina de dorso negro',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'anthus correndera',
    nombreComun: 'Bailarín chico',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'passer domesticus',
    nombreComun: 'Gorrión',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru', 'usa-canada', 'mexico', 'iberia', 'europa-occidental'],
    continentesExtra: ['america-norte', 'europa'],
  },

  // Furnáridos y Rinocríptidos (Tapaculos)
  {
    cientifico: 'cinclodes patagonicus',
    nombreComun: 'Churrete',
    regionesChile: ['centro', 'secano', 'sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'cinclodes nigrofumosus',
    nombreComun: 'Churrete costero',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
  },
  {
    cientifico: 'cinclodes fuscus',
    nombreComun: 'Churrete acanelado',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'cinclodes oustaleti',
    nombreComun: 'Churrete chico',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'aphrastura spinicauda',
    nombreComun: 'Rayadito',
    regionesChile: ['centro', 'secano', 'sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'leptasthenura aegithaloides',
    nombreComun: 'Tijeral',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'pseudasthenes humicola',
    aliases: ['asthenes humicola'],
    nombreComun: 'Canastero',
    regionesChile: ['norte', 'centro', 'secano'],
  },
  {
    cientifico: 'sylviorthorhynchus desmursii',
    aliases: ['sylviorthorhynchus desmurii'],
    nombreComun: 'Colilarga',
    regionesChile: ['centro', 'secano', 'sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'pygarrhichas albogularis',
    nombreComun: 'Comesebo grande',
    regionesChile: ['centro', 'secano', 'sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'scelorchilus rubecula',
    nombreComun: 'Chucao',
    regionesChile: ['sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'scelorchilus albicollis',
    nombreComun: 'Tapaculo',
    regionesChile: ['norte', 'centro', 'secano'],
  },
  {
    cientifico: 'pteroptochos megapodius',
    nombreComun: 'Turca',
    regionesChile: ['norte', 'centro', 'secano'],
  },
  {
    cientifico: 'pteroptochos castaneus',
    nombreComun: 'Hued-hued castaño',
    regionesChile: ['centro', 'secano', 'sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'pteroptochos tarnii',
    nombreComun: 'Hued-hued del sur',
    regionesChile: ['sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'eugralla paradoxa',
    nombreComun: 'Churrín de la mocha',
    regionesChile: ['centro', 'sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'scytalopus fuscus',
    nombreComun: 'Churrín del norte',
    regionesChile: ['norte', 'centro', 'secano'],
  },
  {
    cientifico: 'scytalopus magellanicus',
    nombreComun: 'Churrín del sur',
    regionesChile: ['centro', 'sur'],
    paisesExtra: ['argentina'],
  },

  // Picaflores, Carpinteros, Loros, Palomas, Perdices y Martín pescador
  {
    cientifico: 'sephanoides sephaniodes',
    nombreComun: 'Picaflor chico',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'patagona gigas',
    nombreComun: 'Picaflor gigante',
    regionesChile: ['norte', 'centro', 'secano'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'rhodopis vesper',
    nombreComun: 'Picaflor del norte',
    regionesChile: ['norte', 'centro'],
    paisesExtra: ['peru'],
  },
  {
    cientifico: 'colaptes pitius',
    nombreComun: 'Pitío',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'veniliornis lignarius',
    aliases: ['dryobates lignarius', 'picoides lignarius'],
    nombreComun: 'Carpinterito',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'campephilus magellanicus',
    nombreComun: 'Carpintero negro',
    regionesChile: ['centro', 'sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'megaceryle torquata',
    nombreComun: 'Martín pescador',
    regionesChile: ['centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru', 'mexico'],
  },
  {
    cientifico: 'enicognathus leptorhynchus',
    nombreComun: 'Choroy',
    regionesChile: ['centro', 'secano', 'sur'],
  },
  {
    cientifico: 'enicognathus ferrugineus',
    nombreComun: 'Cachaña',
    regionesChile: ['centro', 'sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'cyanoramphus patagonus',
    aliases: ['cyanoliseus patagonus'],
    nombreComun: 'Loro tricahue',
    regionesChile: ['norte', 'centro', 'secano'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'myiopsitta monachus',
    nombreComun: 'Cotorra argentina',
    regionesChile: ['norte', 'centro', 'secano'],
    paisesExtra: ['argentina', 'usa-canada', 'iberia'],
    continentesExtra: ['america-norte', 'europa'],
  },
  {
    cientifico: 'zenaida auriculata',
    nombreComun: 'Tórtola',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'patagioenas araucana',
    aliases: ['columba araucana'],
    nombreComun: 'Torcaza',
    regionesChile: ['centro', 'secano', 'sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'columbina picui',
    nombreComun: 'Tortolita cuyana',
    regionesChile: ['norte', 'centro', 'secano'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'metriopelia melanoptera',
    nombreComun: 'Tórtola cordillerana',
    regionesChile: ['norte', 'centro', 'sur'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'callipepla californica',
    nombreComun: 'Codorniz',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['usa-canada', 'mexico'],
    continentesExtra: ['america-norte'],
  },
  {
    cientifico: 'nothoprocta perdicaria',
    nombreComun: 'Perdiz chilena',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
  },

  // Aves costeras, playeras y de humedal
  {
    cientifico: 'vanellus chilensis',
    nombreComun: 'Queltehue',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'haematopus palliatus',
    nombreComun: 'Pilpilén',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru', 'usa-canada', 'mexico'],
    continentesExtra: ['america-norte'],
  },
  {
    cientifico: 'haematopus ater',
    nombreComun: 'Pilpilén negro',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'himantopus mexicanus',
    nombreComun: 'Perrito',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru', 'usa-canada', 'mexico'],
    continentesExtra: ['america-norte'],
  },
  {
    cientifico: 'charadrius collaris',
    nombreComun: 'Chorlo de collar',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru', 'mexico'],
  },
  {
    cientifico: 'charadrius nivosus',
    nombreComun: 'Chorlo nevado',
    regionesChile: ['norte', 'centro', 'secano'],
    paisesExtra: ['peru', 'usa-canada', 'mexico'],
    continentesExtra: ['america-norte'],
  },
  {
    cientifico: 'numenius phaeopus',
    aliases: ['numenius hudsonicus'],
    nombreComun: 'Zarapito',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru', 'usa-canada', 'mexico', 'iberia', 'europa-occidental'],
    continentesExtra: ['america-norte', 'europa'],
  },
  {
    cientifico: 'tringa melanoleuca',
    nombreComun: 'Pitotoy grande',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru', 'usa-canada', 'mexico'],
    continentesExtra: ['america-norte'],
  },
  {
    cientifico: 'tringa flavipes',
    nombreComun: 'Pitotoy chico',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru', 'usa-canada', 'mexico'],
    continentesExtra: ['america-norte'],
  },
  {
    cientifico: 'gallinago paraguaiae',
    aliases: ['gallinago magellanica'],
    nombreComun: 'Becacina',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'larus dominicanus',
    nombreComun: 'Gaviota dominicana',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'chroicocephalus maculipennis',
    aliases: ['larus maculipennis'],
    nombreComun: 'Gaviota cáhuil',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'leucophaeus pipixcan',
    aliases: ['larus pipixcan'],
    nombreComun: 'Gaviota de Franklin',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['peru', 'usa-canada', 'mexico'],
    continentesExtra: ['america-norte'],
  },
  {
    cientifico: 'sterna hirundinacea',
    nombreComun: 'Gaviotín sudamericano',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'thalasseus elegans',
    nombreComun: 'Gaviotín elegante',
    regionesChile: ['norte', 'centro', 'secano'],
    paisesExtra: ['peru', 'usa-canada', 'mexico'],
    continentesExtra: ['america-norte'],
  },
  {
    cientifico: 'rychops niger',
    aliases: ['rynchops niger'],
    nombreComun: 'Rayador',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru', 'usa-canada', 'mexico'],
    continentesExtra: ['america-norte'],
  },
  {
    cientifico: 'phalacrocorax brasilianus',
    aliases: ['nannopterum brasilianum'],
    nombreComun: 'Yeco',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru', 'usa-canada', 'mexico'],
    continentesExtra: ['america-norte'],
  },
  {
    cientifico: 'pelecanus thagus',
    nombreComun: 'Pelícano',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['peru'],
  },
  {
    cientifico: 'sula variegata',
    nombreComun: 'Piquero',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['peru'],
  },
  {
    cientifico: 'ardea alba',
    aliases: ['casmerodius albus'],
    nombreComun: 'Garza grande',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru', 'usa-canada', 'mexico', 'iberia', 'europa-occidental'],
    continentesExtra: ['america-norte', 'europa'],
  },
  {
    cientifico: 'egretta thula',
    nombreComun: 'Garza chica',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru', 'usa-canada', 'mexico'],
    continentesExtra: ['america-norte'],
  },
  {
    cientifico: 'ardea cocoi',
    nombreComun: 'Garza cuca',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'bubulcus ibis',
    nombreComun: 'Garza boyera',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru', 'usa-canada', 'mexico', 'iberia', 'europa-occidental'],
    continentesExtra: ['america-norte', 'europa'],
  },
  {
    cientifico: 'nycticorax nycticorax',
    nombreComun: 'Huairavo',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru', 'usa-canada', 'mexico', 'iberia', 'europa-occidental'],
    continentesExtra: ['america-norte', 'europa'],
  },
  {
    cientifico: 'theristicus melanopis',
    nombreComun: 'Bandurria',
    regionesChile: ['centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'plegadis chihi',
    nombreComun: 'Cuervo de pantano',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru', 'usa-canada', 'mexico'],
    continentesExtra: ['america-norte'],
  },
  {
    cientifico: 'phoenicopterus chilensis',
    nombreComun: 'Flamenco chileno',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'fulica armillata',
    nombreComun: 'Tagua',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'fulica rufifrons',
    nombreComun: 'Tagua de frente roja',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'fulica leucoptera',
    nombreComun: 'Tagua chica',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'pardirallus sanguinolentus',
    nombreComun: 'Pidén',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'pophyriops melanops',
    aliases: ['gallinula melanops'],
    nombreComun: 'Tagüita',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'anas georgica',
    nombreComun: 'Pato jergón grande',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'anas flavirostris',
    nombreComun: 'Pato jergón chico',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'mareca sibilatrix',
    aliases: ['anas sibilatrix'],
    nombreComun: 'Pato real',
    regionesChile: ['centro', 'secano', 'sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'spatula platalea',
    aliases: ['anas platalea'],
    nombreComun: 'Pato cuchara',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'cygnus melancoryphus',
    nombreComun: 'Cisne de cuello negro',
    regionesChile: ['centro', 'secano', 'sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'coscoroba coscoroba',
    nombreComun: 'Cisne coscoroba',
    regionesChile: ['centro', 'secano', 'sur'],
    paisesExtra: ['argentina'],
  },
  {
    cientifico: 'podilymbus podiceps',
    nombreComun: 'Picurio',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru', 'usa-canada', 'mexico'],
    continentesExtra: ['america-norte'],
  },
  {
    cientifico: 'rollandia rolland',
    nombreComun: 'Pimpollo',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'podiceps major',
    nombreComun: 'Huala',
    regionesChile: ['norte', 'centro', 'secano', 'sur'],
    paisesExtra: ['argentina', 'peru'],
  },
  {
    cientifico: 'chloephaga picta',
    nombreComun: 'Caiquén',
    regionesChile: ['sur'],
    paisesExtra: ['argentina'],
  },
];

const ESPECIES_OTROS_TERRITORIOS: EspecieAvifaunaGeografica[] = [
  // Sudamérica (Argentina / Perú adicionales)
  {
    cientifico: 'furnarius rufus',
    nombreComun: 'Hornero',
    continentes: ['america-sur'],
    paises: ['argentina'],
    regionesPorPais: { argentina: ['pampa-centro', 'noroeste-litoral'] },
  },
  {
    cientifico: 'pitangus sulphuratus',
    nombreComun: 'Benteveo',
    continentes: ['america-sur', 'america-norte'],
    paises: ['argentina', 'peru', 'mexico'],
    regionesPorPais: { argentina: ['pampa-centro', 'noroeste-litoral'] },
  },
  {
    cientifico: 'turdus rufiventris',
    nombreComun: 'Zorzal colorado',
    continentes: ['america-sur'],
    paises: ['argentina'],
    regionesPorPais: { argentina: ['pampa-centro', 'noroeste-litoral'] },
  },
  {
    cientifico: 'mimus saturninus',
    nombreComun: 'Calandria grande',
    continentes: ['america-sur'],
    paises: ['argentina'],
    regionesPorPais: { argentina: ['pampa-centro', 'noroeste-litoral'] },
  },
  {
    cientifico: 'paroaria coronata',
    nombreComun: 'Cardenal común',
    continentes: ['america-sur'],
    paises: ['argentina'],
    regionesPorPais: { argentina: ['pampa-centro', 'noroeste-litoral'] },
  },
  {
    cientifico: 'tyrannus melancholicus',
    nombreComun: 'Suirirí real / Pepite',
    continentes: ['america-sur', 'america-norte'],
    paises: ['argentina', 'peru', 'mexico'],
    regionesPorPais: { peru: ['costa', 'amazonia'], argentina: ['pampa-centro', 'noroeste-litoral'] },
  },
  {
    cientifico: 'rupicola peruvianus',
    nombreComun: 'Gallito de las rocas',
    continentes: ['america-sur'],
    paises: ['peru'],
    regionesPorPais: { peru: ['andes', 'amazonia'] },
  },
  {
    cientifico: 'pyrocephalus rubinus',
    aliases: ['pyrocephalus obscurus'],
    nombreComun: 'Turtupilín / Saca-tu-real',
    continentes: ['america-sur', 'america-norte'],
    paises: ['peru', 'argentina', 'usa-canada', 'mexico'],
    regionesPorPais: { peru: ['costa', 'andes'] },
  },
  {
    cientifico: 'turdus chiguanco',
    nombreComun: 'Chiguanco',
    continentes: ['america-sur'],
    paises: ['peru', 'argentina'],
    regionesPorPais: { peru: ['andes', 'costa'], argentina: ['noroeste-litoral'] },
  },
  {
    cientifico: 'mimus longicaudatus',
    nombreComun: 'Chisco',
    continentes: ['america-sur'],
    paises: ['peru'],
    regionesPorPais: { peru: ['costa'] },
  },

  // América del Norte
  {
    cientifico: 'turdus migratorius',
    nombreComun: 'Zorzal robín americano',
    continentes: ['america-norte'],
    paises: ['usa-canada', 'mexico'],
    regionesPorPais: { 'usa-canada': ['oeste', 'este'], mexico: ['altiplano'] },
  },
  {
    cientifico: 'cardinalis cardinalis',
    nombreComun: 'Cardenal rojo',
    continentes: ['america-norte'],
    paises: ['usa-canada', 'mexico'],
    regionesPorPais: { 'usa-canada': ['este'], mexico: ['altiplano', 'neotropico'] },
  },
  {
    cientifico: 'cyanocitta cristata',
    nombreComun: 'Arrendajo azul',
    continentes: ['america-norte'],
    paises: ['usa-canada'],
    regionesPorPais: { 'usa-canada': ['este'] },
  },
  {
    cientifico: 'cyanocitta stelleri',
    nombreComun: 'Chara de Steller',
    continentes: ['america-norte'],
    paises: ['usa-canada', 'mexico'],
    regionesPorPais: { 'usa-canada': ['oeste'], mexico: ['altiplano'] },
  },
  {
    cientifico: 'poecile atricapillus',
    nombreComun: 'Carbonero cabecinegro',
    continentes: ['america-norte'],
    paises: ['usa-canada'],
    regionesPorPais: { 'usa-canada': ['oeste', 'este'] },
  },
  {
    cientifico: 'agelaius phoeniceus',
    nombreComun: 'Tordo sargento',
    continentes: ['america-norte'],
    paises: ['usa-canada', 'mexico'],
    regionesPorPais: { 'usa-canada': ['oeste', 'este'], mexico: ['altiplano'] },
  },
  {
    cientifico: 'mimus polyglottos',
    nombreComun: 'Centzontle norteño',
    continentes: ['america-norte'],
    paises: ['usa-canada', 'mexico'],
    regionesPorPais: { 'usa-canada': ['oeste', 'este'], mexico: ['altiplano', 'neotropico'] },
  },
  {
    cientifico: 'buteo jamaicensis',
    nombreComun: 'Aguililla cola roja',
    continentes: ['america-norte'],
    paises: ['usa-canada', 'mexico'],
    regionesPorPais: { 'usa-canada': ['oeste', 'este'], mexico: ['altiplano'] },
  },
  {
    cientifico: 'haliaeetus leucocephalus',
    nombreComun: 'Águila calva',
    continentes: ['america-norte'],
    paises: ['usa-canada'],
    regionesPorPais: { 'usa-canada': ['oeste', 'este'] },
  },
  {
    cientifico: 'corvus brachyrhynchos',
    nombreComun: 'Cuervo americano',
    continentes: ['america-norte'],
    paises: ['usa-canada'],
    regionesPorPais: { 'usa-canada': ['oeste', 'este'] },
  },

  // Europa
  {
    cientifico: 'turdus merula',
    nombreComun: 'Mirlo común',
    continentes: ['europa'],
    paises: ['iberia', 'europa-occidental'],
    regionesPorPais: { iberia: ['mediterraneo', 'atlantico'] },
  },
  {
    cientifico: 'erithacus rubecula',
    nombreComun: 'Petirrojo europeo',
    continentes: ['europa'],
    paises: ['iberia', 'europa-occidental'],
    regionesPorPais: { iberia: ['mediterraneo', 'atlantico'] },
  },
  {
    cientifico: 'fringilla coelebs',
    nombreComun: 'Pinzón vulgar',
    continentes: ['europa'],
    paises: ['iberia', 'europa-occidental'],
    regionesPorPais: { iberia: ['mediterraneo', 'atlantico'] },
  },
  {
    cientifico: 'parus major',
    nombreComun: 'Carbonero común',
    continentes: ['europa'],
    paises: ['iberia', 'europa-occidental'],
    regionesPorPais: { iberia: ['mediterraneo', 'atlantico'] },
  },
  {
    cientifico: 'cyanistes caeruleus',
    nombreComun: 'Herrerillo común',
    continentes: ['europa'],
    paises: ['iberia', 'europa-occidental'],
    regionesPorPais: { iberia: ['mediterraneo', 'atlantico'] },
  },
  {
    cientifico: 'luscinia megarhynchos',
    nombreComun: 'Ruiseñor común',
    continentes: ['europa'],
    paises: ['iberia', 'europa-occidental'],
    regionesPorPais: { iberia: ['mediterraneo', 'atlantico'] },
  },
  {
    cientifico: 'sylvia atricapilla',
    nombreComun: 'Curruca capirotada',
    continentes: ['europa'],
    paises: ['iberia', 'europa-occidental'],
    regionesPorPais: { iberia: ['mediterraneo', 'atlantico'] },
  },
  {
    cientifico: 'upupa epops',
    nombreComun: 'Abubilla',
    continentes: ['europa'],
    paises: ['iberia', 'europa-occidental'],
    regionesPorPais: { iberia: ['mediterraneo'] },
  },
  {
    cientifico: 'falco tinnunculus',
    nombreComun: 'Cernícalo vulgar',
    continentes: ['europa'],
    paises: ['iberia', 'europa-occidental'],
    regionesPorPais: { iberia: ['mediterraneo', 'atlantico'] },
  },
  {
    cientifico: 'strix aluco',
    nombreComun: 'Cárabo común',
    continentes: ['europa'],
    paises: ['iberia', 'europa-occidental'],
    regionesPorPais: { iberia: ['mediterraneo', 'atlantico'] },
  },
  {
    cientifico: 'ciconia ciconia',
    nombreComun: 'Cigüeña blanca',
    continentes: ['europa'],
    paises: ['iberia', 'europa-occidental'],
    regionesPorPais: { iberia: ['mediterraneo', 'atlantico'] },
  },
  {
    cientifico: 'pica pica',
    nombreComun: 'Urraca',
    continentes: ['europa'],
    paises: ['iberia', 'europa-occidental'],
    regionesPorPais: { iberia: ['mediterraneo', 'atlantico'] },
  },
];

export const CATALOGO_AVIFAUNA_CHILE: EspecieAvifaunaGeografica[] = REGISTRO_CHILE_BASE.map((item) => ({
  cientifico: item.cientifico,
  aliases: item.aliases,
  nombreComun: item.nombreComun,
  continentes: ['america-sur', ...(item.continentesExtra ?? [])],
  paises: ['chile', ...(item.paisesExtra ?? [])],
  regionesChile: item.regionesChile,
}));

export const CATALOGO_AVIFAUNA_MUNDIAL: EspecieAvifaunaGeografica[] = [
  ...CATALOGO_AVIFAUNA_CHILE,
  ...ESPECIES_OTROS_TERRITORIOS,
];

/** Diccionario rápido científico (minúsculas) -> nombre común chileno / local */
export const MAPA_CIENTIFICO_CHILE: Record<string, string> = (() => {
  const mapa: Record<string, string> = {};
  for (const esp of CATALOGO_AVIFAUNA_CHILE) {
    mapa[esp.cientifico.toLowerCase()] = esp.nombreComun;
    if (esp.aliases) {
      for (const al of esp.aliases) {
        mapa[al.toLowerCase()] = esp.nombreComun;
      }
    }
  }
  return mapa;
})();

export function obtenerPaisesPorContinente(continente: ContinenteBioacustico): OpcionGeografica[] {
  return PAISES_POR_CONTINENTE[continente] ?? PAISES_POR_CONTINENTE.global;
}

export function obtenerRegionesPorPais(
  continente: ContinenteBioacustico,
  pais: string,
): OpcionGeografica[] {
  if (continente === 'global' || pais === 'all') {
    return REGIONES_POR_PAIS.all;
  }
  return REGIONES_POR_PAIS[pais] ?? REGIONES_POR_PAIS.all;
}

export function normalizarFiltroGeografico(filtro?: Partial<FiltroGeografico> | null): FiltroGeografico {
  const continente: ContinenteBioacustico =
    filtro?.continente && CONTINENTES_AVIFAUNA.some((c) => c.id === filtro.continente)
      ? filtro.continente
      : FILTRO_GEOGRAFICO_DEFECTO.continente;
  const paisesValidos = obtenerPaisesPorContinente(continente);
  const pais =
    filtro?.pais && paisesValidos.some((p) => p.id === filtro.pais)
      ? filtro.pais
      : paisesValidos[0].id;
  const regionesValidas = obtenerRegionesPorPais(continente, pais);
  const region =
    filtro?.region && regionesValidas.some((r) => r.id === filtro.region)
      ? filtro.region
      : regionesValidas[0].id;
  return { continente, pais, region };
}

/**
 * Devuelve un mapa `nombre_cientifico_lower -> nombreComunLocal` con las especies permitidas
 * para el filtro geográfico activo. Si `continente === 'global'`, devuelve `null` (sin restricción).
 */
export function obtenerEspeciesPermitidas(
  filtro?: Partial<FiltroGeografico> | null,
): Map<string, string> | null {
  const norm = normalizarFiltroGeografico(filtro);
  if (norm.continente === 'global') {
    return null;
  }

  const permitidas = new Map<string, string>();
  for (const esp of CATALOGO_AVIFAUNA_MUNDIAL) {
    if (!esp.continentes.includes(norm.continente)) continue;

    if (norm.pais !== 'all' && !esp.paises.includes(norm.pais)) {
      continue;
    }

    if (norm.pais === 'chile' && norm.region !== 'all') {
      if (!esp.regionesChile || !esp.regionesChile.includes(norm.region as RegionChileId)) {
        continue;
      }
    } else if (norm.pais !== 'all' && norm.region !== 'all' && esp.regionesPorPais) {
      const regs = esp.regionesPorPais[norm.pais];
      if (regs && !regs.includes(norm.region)) {
        continue;
      }
    }

    permitidas.set(esp.cientifico.toLowerCase(), esp.nombreComun);
    if (esp.aliases) {
      for (const al of esp.aliases) {
        permitidas.set(al.toLowerCase(), esp.nombreComun);
      }
    }
  }

  return permitidas;
}

export function traducirNombreEspeciePorFiltro(
  nombreCientifico: string | undefined,
  nombreFallback: string,
  filtro?: Partial<FiltroGeografico> | null,
): string {
  if (!nombreCientifico) return nombreFallback;
  const key = nombreCientifico.trim().toLowerCase();
  const norm = normalizarFiltroGeografico(filtro);

  if (norm.pais === 'chile' || norm.continente === 'america-sur') {
    if (MAPA_CIENTIFICO_CHILE[key]) return MAPA_CIENTIFICO_CHILE[key];
  }

  const permitidas = obtenerEspeciesPermitidas(norm);
  if (permitidas && permitidas.has(key)) {
    return permitidas.get(key)!;
  }

  if (norm.continente === 'global' && MAPA_CIENTIFICO_CHILE[key]) {
    return MAPA_CIENTIFICO_CHILE[key];
  }

  return nombreFallback || nombreCientifico;
}

export function describirFiltroGeografico(filtro?: Partial<FiltroGeografico> | null): string {
  const norm = normalizarFiltroGeografico(filtro);
  const contLabel =
    CONTINENTES_AVIFAUNA.find((c) => c.id === norm.continente)?.label ?? 'Global';
  if (norm.continente === 'global') return contLabel;

  const paisLabel =
    obtenerPaisesPorContinente(norm.continente).find((p) => p.id === norm.pais)?.label ?? norm.pais;
  if (norm.pais === 'all' || norm.region === 'all') {
    return `${contLabel} · ${paisLabel}`;
  }
  const regionLabel =
    obtenerRegionesPorPais(norm.continente, norm.pais).find((r) => r.id === norm.region)?.label ??
    norm.region;
  return `${paisLabel} · ${regionLabel}`;
}
