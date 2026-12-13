import type { EspecieTerritorial, FichaEspecie } from '../types/bioacustica';

export interface PerfilAcusticoEspecie extends FichaEspecie {
  frecuenciaTipicaHz: number;
  dispersionTipicaHz: number;
  flujoMin: number;
  esUltrasonico?: boolean;
}

/**
 * Fichas editoriales y firmas espectrales de las aves y quirópteros del Secano Costero chileno.
 * Utilizado tanto para reconocimiento instantáneo (cruce espectral + ONNX) como para la
 * "Ficha Característica" elegible dentro de la Bóveda 360°.
 */
export const CATALOGO_ESPECIES_SECANO: PerfilAcusticoEspecie[] = [
  {
    id: 'siete-colores',
    nombreComun: 'Siete colores',
    nombreCientifico: 'Tachuris rubrigastra',
    habitat: 'Totorales y juncales costeros (Humedal Petrel, Cáhuil)',
    rangoHz: [3400, 5600],
    frecuenciaTipicaHz: 4200,
    dispersionTipicaHz: 620,
    flujoMin: 0.08,
    patron: 'trino',
    descripcionCanto:
      'Sucesión veloz y cristalina de notas agudas encadenadas, emitida entre la espesura densa de totoras al amanecer.',
  },
  {
    id: 'trabajador',
    nombreComun: 'Trabajador',
    nombreCientifico: 'Phleocryptes melanops',
    habitat: 'Pajonales anegados y bordes de esteros salobres',
    rangoHz: [2900, 4700],
    frecuenciaTipicaHz: 3650,
    dispersionTipicaHz: 940,
    flujoMin: 0.12,
    patron: 'pulso',
    descripcionCanto:
      'Canto mecánico e inconfundible que recuerda el golpe rítmico de un pequeño martillo seco acelerando sobre el agua.',
  },
  {
    id: 'chercan',
    nombreComun: 'Chercán',
    nombreCientifico: 'Troglodytes aedon',
    habitat: 'Matorrales, quebradas húmedas y cercos rurales del secano',
    rangoHz: [3600, 7400],
    frecuenciaTipicaHz: 4850,
    dispersionTipicaHz: 1180,
    flujoMin: 0.14,
    patron: 'trino',
    descripcionCanto:
      'Cascada energética de trinos burbujeantes ascendentes y descendentes de gran complejidad armónica.',
  },
  {
    id: 'tenca',
    nombreComun: 'Tenca',
    nombreCientifico: 'Mimus thenca',
    habitat: 'Espinales abiertos, matorral costero y laderas soleadas',
    rangoHz: [1900, 4800],
    frecuenciaTipicaHz: 3050,
    dispersionTipicaHz: 1120,
    flujoMin: 0.1,
    patron: 'canto',
    descripcionCanto:
      'Repertorio amplio de frases imitativas variadas, alternando silbidos claros con notas ásperas en repeticiones de tres o cuatro tiempos.',
  },
  {
    id: 'chincol',
    nombreComun: 'Chincol',
    nombreCientifico: 'Zonotrichia capensis',
    habitat: 'Praderas, bordes de bosque esclerófilo y espinos (Ciruelos, Barrancas)',
    rangoHz: [3800, 5600],
    frecuenciaTipicaHz: 4650,
    dispersionTipicaHz: 480,
    flujoMin: 0.04,
    patron: 'silbido',
    descripcionCanto:
      'Tres o cuatro silbidos límpidos y ascendentes coronados por un trino fino descendente muy característico al mediodía.',
  },
  {
    id: 'loica',
    nombreComun: 'Loica',
    nombreCientifico: 'Leistes loyca',
    habitat: 'Lomas de espino, vegas abiertas y pastizales costeros',
    rangoHz: [2600, 4300],
    frecuenciaTipicaHz: 3300,
    dispersionTipicaHz: 710,
    flujoMin: 0.06,
    patron: 'canto',
    descripcionCanto:
      'Silbido aflautado y sostenido con inflexión terminal rasposa que proyecta sobre las lomas desde perchas altas.',
  },
  {
    id: 'fio-fio',
    nombreComun: 'Fío-fío',
    nombreCientifico: 'Elaenia albiceps',
    habitat: 'Dosel de bosque esclerófilo, peumos y boldos (Pañul, Alto Ramírez)',
    rangoHz: [3100, 5000],
    frecuenciaTipicaHz: 3900,
    dispersionTipicaHz: 520,
    flujoMin: 0.05,
    patron: 'silbido',
    descripcionCanto:
      'Llamado limpio bisilábico («fío-fío») ligeramente descendente repetido con pausas regulares bajo la copa húmeda.',
  },
  {
    id: 'trile',
    nombreComun: 'Trile',
    nombreCientifico: 'Agelasticus thilius',
    habitat: 'Humedales costeros y pajonales de Pichilemu y Cáhuil',
    rangoHz: [2300, 4100],
    frecuenciaTipicaHz: 3150,
    dispersionTipicaHz: 780,
    flujoMin: 0.07,
    patron: 'canto',
    descripcionCanto:
      'Canto líquido y campanilleante rematado en un zumbido nasal suave emitido desde las puntas de las totoras.',
  },
  {
    id: 'pilpilen',
    nombreComun: 'Pilpilén',
    nombreCientifico: 'Haematopus palliatus',
    habitat: 'Desembocaduras, playas arenosas y salinas de Cáhuil',
    rangoHz: [2200, 3900],
    frecuenciaTipicaHz: 2950,
    dispersionTipicaHz: 540,
    flujoMin: 0.05,
    patron: 'silbido',
    descripcionCanto:
      'Silbidos agudos y penetrantes («pii-pii-pii») que cortan la brisa marina al defender el territorio de nidificación.',
  },
  {
    id: 'tagua-comun',
    nombreComun: 'Tagua común',
    nombreCientifico: 'Fulica armillata',
    habitat: 'Espejos de agua dulce y salobre en lagunas estuarinas',
    rangoHz: [1600, 3200],
    frecuenciaTipicaHz: 2400,
    dispersionTipicaHz: 850,
    flujoMin: 0.09,
    patron: 'pulso',
    descripcionCanto:
      'Llamados breves, secos y resonantes sobre la lámina de agua acompañados de chapoteos territoriales.',
  },
  {
    id: 'perrito',
    nombreComun: 'Perrito',
    nombreCientifico: 'Himantopus mexicanus',
    habitat: 'Vegas someras y cuarteles de sal de Cáhuil',
    rangoHz: [3100, 4800],
    frecuenciaTipicaHz: 3850,
    dispersionTipicaHz: 680,
    flujoMin: 0.1,
    patron: 'canto',
    descripcionCanto:
      'Secuencia aguda y repetitiva similar a un ladrido agudo lanzado en vuelo sobre aguas poco profundas.',
  },
  {
    id: 'churrete-costero',
    nombreComun: 'Churrete costero',
    nombreCientifico: 'Cinclodes nigrofumosus',
    habitat: 'Roqueríos intermareales y farellones de Punta de Lobos',
    rangoHz: [2700, 4400],
    frecuenciaTipicaHz: 3450,
    dispersionTipicaHz: 890,
    flujoMin: 0.11,
    patron: 'trino',
    descripcionCanto:
      'Trino metálico vigoroso y vibrante emitido sobre rocas batidas por la espuma del Pacífico.',
  },
  {
    id: 'gaviotin-sudamericano',
    nombreComun: 'Gaviotín sudamericano',
    nombreCientifico: 'Sterna hirundinacea',
    habitat: 'Acantilados costeros y línea de rompiente oceánica',
    rangoHz: [3500, 5900],
    frecuenciaTipicaHz: 4550,
    dispersionTipicaHz: 950,
    flujoMin: 0.08,
    patron: 'silbido',
    descripcionCanto:
      'Grito estridente y descendente emitido en picada sobre cardúmenes costeros.',
  },
  {
    id: 'piquero',
    nombreComun: 'Piquero',
    nombreCientifico: 'Sula variegata',
    habitat: 'Farallones marinos y morros oceánicos',
    rangoHz: [1400, 3100],
    frecuenciaTipicaHz: 2250,
    dispersionTipicaHz: 920,
    flujoMin: 0.08,
    patron: 'pulso',
    descripcionCanto:
      'Vocalizaciones guturales graves y trompeteos breves entre colonias sobre los acantilados.',
  },
  {
    id: 'diuca',
    nombreComun: 'Diuca',
    nombreCientifico: 'Diuca diuca',
    habitat: 'Espinales luminosos y bordes de quebradas del secano',
    rangoHz: [3200, 5200],
    frecuenciaTipicaHz: 4100,
    dispersionTipicaHz: 670,
    flujoMin: 0.08,
    patron: 'trino',
    descripcionCanto:
      'Estrofa melodiosa y cadenciosa muy activa en las primeras horas de luz sobre ramas expuestas.',
  },
  {
    id: 'turca',
    nombreComun: 'Turca',
    nombreCientifico: 'Pteroptochos megapodius',
    habitat: 'Matorral denso, roqueríos interiores y quebradas de Pañul',
    rangoHz: [1100, 2600],
    frecuenciaTipicaHz: 1850,
    dispersionTipicaHz: 740,
    flujoMin: 0.07,
    patron: 'pulso',
    descripcionCanto:
      'Serie profunda y reverberante de notas huecas descendentes que resuenan entre quebradas.',
  },
  {
    id: 'rayadito',
    nombreComun: 'Rayadito',
    nombreCientifico: 'Aphrastura spinicauda',
    habitat: 'Sotobosque húmedo y copas de robles y boldos',
    rangoHz: [4200, 6800],
    frecuenciaTipicaHz: 5100,
    dispersionTipicaHz: 860,
    flujoMin: 0.13,
    patron: 'trino',
    descripcionCanto:
      'Trino eléctrico finísimo y agudo emitido en bandadas mixtas recorriendo troncos y lianas.',
  },
  {
    id: 'queltehue',
    nombreComun: 'Queltehue',
    nombreCientifico: 'Vanellus chilensis',
    habitat: 'Vegas abiertas, praderas costeras y terrazas de Barrancas',
    rangoHz: [2000, 3900],
    frecuenciaTipicaHz: 2750,
    dispersionTipicaHz: 920,
    flujoMin: 0.11,
    patron: 'pulso',
    descripcionCanto:
      'Llamado de alerta seco, metálico y repetido («teru-teru») en vuelos rasantes territoriales.',
  },
  {
    id: 'tiuque',
    nombreComun: 'Tiuque',
    nombreCientifico: 'Milvago chimango',
    habitat: 'Llanuras abiertas, dunas y bordes agrícolas costeros',
    rangoHz: [2600, 4400],
    frecuenciaTipicaHz: 3500,
    dispersionTipicaHz: 880,
    flujoMin: 0.07,
    patron: 'silbido',
    descripcionCanto:
      'Maullido áspero y descendente prolongado emitido desde postes o planeos a media altura.',
  },
  {
    id: 'bailarin',
    nombreComun: 'Bailarín',
    nombreCientifico: 'Elanus leucurus',
    habitat: 'Praderas y quebradas abiertas del secano',
    rangoHz: [3500, 5300],
    frecuenciaTipicaHz: 4350,
    dispersionTipicaHz: 560,
    flujoMin: 0.05,
    patron: 'canto',
    descripcionCanto:
      'Silbidos cortos, nítidos y aflautados intercambiados mientras se cierne frente al viento.',
  },
  {
    id: 'zorzal',
    nombreComun: 'Zorzal',
    nombreCientifico: 'Turdus falcklandii',
    habitat: 'Bosque de neblina, huertos y quebradas húmedas',
    rangoHz: [1800, 3500],
    frecuenciaTipicaHz: 2650,
    dispersionTipicaHz: 620,
    flujoMin: 0.06,
    patron: 'canto',
    descripcionCanto:
      'Frases musicales pausadas de timbre rico y líquido al amanecer y en el ocaso.',
  },
  {
    id: 'picaflor-chico',
    nombreComun: 'Picaflor chico',
    nombreCientifico: 'Sephanoides sephaniodes',
    habitat: 'Flores de quintral y bosque húmedo costero',
    rangoHz: [4600, 7800],
    frecuenciaTipicaHz: 5600,
    dispersionTipicaHz: 940,
    flujoMin: 0.14,
    patron: 'trino',
    descripcionCanto:
      'Chirridos agudísimos de alta velocidad combinados con el zumbido de aleteo territorial.',
  },
  // Quirópteros ultrasónicos
  {
    id: 'murcielago-cola-raton',
    nombreComun: 'Murciélago cola de ratón',
    nombreCientifico: 'Tadarida brasiliensis',
    habitat: 'Corredores nocturnos sobre humedales y quebradas del Secano',
    rangoHz: [25000, 42000],
    frecuenciaTipicaHz: 35000,
    dispersionTipicaHz: 4200,
    flujoMin: 0.05,
    patron: 'silbido',
    esUltrasonico: true,
    descripcionCanto:
      'Pulsos QCF (frecuencia casi constante) de largo alcance entre 25 y 38 kHz en vuelo abierto.',
  },
  {
    id: 'murcielago-orejudo',
    nombreComun: 'Murciélago orejudo chileno',
    nombreCientifico: 'Histiotus montanus',
    habitat: 'Bordes de bosque esclerófilo y quebradas costeras',
    rangoHz: [32000, 48000],
    frecuenciaTipicaHz: 38000,
    dispersionTipicaHz: 6500,
    flujoMin: 0.06,
    patron: 'pulso',
    esUltrasonico: true,
    descripcionCanto:
      'Barridos FM modulados de banda media con armónicos limpios alrededor de 38 kHz.',
  },
  {
    id: 'murcielago-colorado',
    nombreComun: 'Murciélago colorado',
    nombreCientifico: 'Lasiurus varius',
    habitat: 'Copas de árboles nativos y claros nocturnos',
    rangoHz: [44000, 62000],
    frecuenciaTipicaHz: 52000,
    dispersionTipicaHz: 5800,
    flujoMin: 0.06,
    patron: 'trino',
    esUltrasonico: true,
    descripcionCanto:
      'Barridos FM descendentes que terminan en una cola plana entre 48 y 55 kHz.',
  },
  {
    id: 'murcielago-orejas-raton',
    nombreComun: 'Murciélago orejas de ratón',
    nombreCientifico: 'Myotis chiloensis',
    habitat: 'Espejos de agua y follaje denso nocturno',
    rangoHz: [55000, 82000],
    frecuenciaTipicaHz: 65000,
    dispersionTipicaHz: 8200,
    flujoMin: 0.07,
    patron: 'pulso',
    esUltrasonico: true,
    descripcionCanto:
      'Barridos FM empinados y ultrarrápidos centrados sobre 60–70 kHz para cazar cerca de la vegetación.',
  },
];

export const ESPECIES_REFERENCIA_SECANO_GENERAL: EspecieTerritorial[] = CATALOGO_ESPECIES_SECANO.filter(
  (e) => !e.esUltrasonico,
).map((e) => ({
  nombreComun: e.nombreComun,
  nombreCientifico: e.nombreCientifico,
  frecuenciaBaseHz: e.frecuenciaTipicaHz,
  patron: e.patron ?? 'canto',
}));

export function buscarFichaEspecie(
  nombreComun?: string,
  overrides?: Record<string, FichaEspecie>,
  centroideFallbackHz = 3500,
  especieCientificaFallback?: string,
): FichaEspecie | null {
  if (!nombreComun) return null;
  const key = nombreComun.trim().toLowerCase();
  if (overrides) {
    for (const [k, ficha] of Object.entries(overrides)) {
      if (k.trim().toLowerCase() === key || ficha.nombreComun.trim().toLowerCase() === key) {
        return ficha;
      }
    }
  }
  const sciKey = especieCientificaFallback?.trim().toLowerCase();
  const encontrada =
    CATALOGO_ESPECIES_SECANO.find((e) => e.nombreComun.toLowerCase() === key) ??
    (sciKey
      ? CATALOGO_ESPECIES_SECANO.find((e) => e.nombreCientifico.toLowerCase() === sciKey)
      : undefined);
  if (encontrada) {
    return {
      id: encontrada.id,
      nombreComun: nombreComun.trim() || encontrada.nombreComun,
      nombreCientifico: encontrada.nombreCientifico,
      habitat: encontrada.habitat,
      rangoHz: encontrada.rangoHz,
      descripcionCanto: encontrada.descripcionCanto,
      patron: encontrada.patron,
    };
  }
  return {
    id: key.replace(/[^a-z0-9]+/g, '-') || 'especie-detectada',
    nombreComun,
    nombreCientifico: especieCientificaFallback || 'Especie del Secano Costero',
    habitat: 'Secano Costero · Región de O’Higgins',
    rangoHz: [
      Math.max(500, Math.round(centroideFallbackHz * 0.72)),
      Math.round(centroideFallbackHz * 1.32),
    ],
    descripcionCanto:
      'Vocalización identificada en las bandas tonales de alta definición del registro bioacústico.',
  };
}
