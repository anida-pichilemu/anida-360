export interface HotspotRecorrido {
  id: string;
  titulo: string;
  subtitulo: string;
  descripcion: string;
  azimutGrados: number; // -180 a 180
  elevacionGrados: number; // -90 a 90
  especiesDestacadas?: string[];
  icono?: 'fauna' | 'flora' | 'agua' | 'geologia';
}

export interface EstacionRecorrido360 {
  id: string;
  localidad: string;
  titulo: string;
  subtitulo: string;
  ecosistema: string;
  coordenadasGeo: string;
  descripcion: string;
  sonidoAmbiente: string;
  panoramaColores: {
    cieloSuperior: string;
    cieloHorizonte: string;
    tierraHorizonte: string;
    tierraBase: string;
    solX: number;
    solY: number;
    niebla: string;
    elementos: 'acantilado-mar' | 'humedal-salina' | 'espinal-bosque' | 'quebrada-bruma';
  };
  camaraModelo?: string;
  grabadoraAudio?: string;
  yawInicial?: number;
  hotspots: HotspotRecorrido[];
}

export const ESTACIONES_RECORRIDO_360: EstacionRecorrido360[] = [
  {
    id: 'estacion-punta-de-lobos',
    localidad: 'Punta de Lobos',
    titulo: 'Punta de Lobos · Acantilados & Santuario Marino',
    subtitulo: 'Rocódromo de gaviotas, oleaje oceánico del Pacífico y acantilados de roca basal',
    ecosistema: 'Litoral rocoso marino y acantilados costeros',
    coordenadasGeo: '34°25′22″S 72°02′56″W',
    descripcion:
      'Santuario de la Naturaleza donde el viento sur y el rompiente del Pacífico esculpen columnas de piedra. Sobre las cornisas anidan gaviotas dominicanas, cormoranes y pilpilenes mientras el oleaje retumba en frecuencias subgraves.',
    sonidoAmbiente: 'Rompiente continuo, brisa marina y graznidos de gaviotas',
    panoramaColores: {
      cieloSuperior: '#1b3644',
      cieloHorizonte: '#e0b480',
      tierraHorizonte: '#1b2d28',
      tierraBase: '#0c1613',
      solX: 0.28,
      solY: 0.42,
      niebla: '#c7b299',
      elementos: 'acantilado-mar',
    },
    hotspots: [
      {
        id: 'hs-morros',
        titulo: 'Los Morros de Lobos',
        subtitulo: 'Farallones de anidación',
        descripcion:
          'Formaciones geológicas que emergen 40 metros sobre el mar. Refugio de colonias de lobos marinos y gaviotas cahuilenses.',
        azimutGrados: 25,
        elevacionGrados: -4,
        especiesDestacadas: ['Gaviota dominicana (Larus dominicanus)', 'Lobo marino común (Otaria flavescens)'],
        icono: 'fauna',
      },
      {
        id: 'hs-acantilado',
        titulo: 'Cornisa de la Quebrada',
        subtitulo: 'Matorral esclerófilo de borde',
        descripcion:
          'Zona de docas y quisco costero donde el viento marino modula microclimas protegidos para el chiricote y la tenca.',
        azimutGrados: -75,
        elevacionGrados: -12,
        especiesDestacadas: ['Tenca (Mimus thenca)', 'Quisco costero (Echinopsis chiloensis)'],
        icono: 'flora',
      },
      {
        id: 'hs-rompiente',
        titulo: 'Falla del Oleaje Grave',
        subtitulo: 'Cámara resonante subacuática',
        descripcion:
          'Infrasonidos y graves oceánicos entre 20 Hz y 120 Hz generados por el impacto de olas de hasta 6 metros en cavernas marinas.',
        azimutGrados: 140,
        elevacionGrados: -18,
        especiesDestacadas: ['Oleaje oceánico de baja frecuencia'],
        icono: 'agua',
      },
    ],
  },
  {
    id: 'estacion-cahuil',
    localidad: 'Cáhuil',
    titulo: 'Bofedal & Salinas Ancestrales de Cáhuil',
    subtitulo: 'Laguna costera, espejos de agua salada y cuarteles de evaporación',
    ecosistema: 'Humedal estuarino y salinas patrimoniales',
    coordenadasGeo: '34°29′11″S 72°01′02″W',
    descripcion:
      'Humedal de agua salobre donde se combinan las mareas del estero Nilahue y las napas subterráneas. Sitio RAMSAR de descanso para cisnes de cuello negro, taguas, garzas cuca y playeros migratorios.',
    sonidoAmbiente: 'Gorgoteo de estero, trinos de churrete y chapoteo de zampullines',
    panoramaColores: {
      cieloSuperior: '#1e3831',
      cieloHorizonte: '#e8be89',
      tierraHorizonte: '#3a4435',
      tierraBase: '#101c18',
      solX: 0.65,
      solY: 0.44,
      niebla: '#d5c4aa',
      elementos: 'humedal-salina',
    },
    hotspots: [
      {
        id: 'hs-salinas',
        titulo: 'Cuarteles de Sal',
        subtitulo: 'Arquitectura viva de evaporación',
        descripcion:
          'Piscinas rectangulares donde el cristal de sal marina refleja el cielo. Terreno de alimentación de pequeños chorlos y falaropos.',
        azimutGrados: -15,
        elevacionGrados: -8,
        especiesDestacadas: ['Perrito (Himantopus mexicanus)', 'Chorlo de collar (Charadrius collaris)'],
        icono: 'geologia',
      },
      {
        id: 'hs-pajonal',
        titulo: 'Pajonal de Totora y Junco',
        subtitulo: 'Nido y guardería de aves acuáticas',
        descripcion:
          'Masa densa de Schoenoplectus californicus donde el sietecolores y el trabajador construyen nidos flotantes entre los juncos.',
        azimutGrados: 85,
        elevacionGrados: -5,
        especiesDestacadas: ['Sietecolores (Tachuris rubrigastra)', 'Trabajador (Phleocryptes melanops)'],
        icono: 'fauna',
      },
      {
        id: 'hs-espejo',
        titulo: 'Boca de Marea Nilahue',
        subtitulo: 'Intercambio dulce y marino',
        descripcion:
          'Punto de ingreso de aguas oceánicas que nutre de plancton y peces pequeños a bandadas de gaviotines y cormoranes yecos.',
        azimutGrados: 160,
        elevacionGrados: -15,
        especiesDestacadas: ['Cisne de cuello negro (Cygnus melancoryphus)'],
        icono: 'agua',
      },
    ],
  },
  {
    id: 'estacion-ciruelos',
    localidad: 'Ciruelos',
    titulo: 'Espinal & Bosque Esclerófilo de Ciruelos',
    subtitulo: 'Colinas arcillosas, espinos añosos y sotobosque de peumos y boldos',
    ecosistema: 'Secano interior y espinal esclerófilo',
    coordenadasGeo: '34°28′44″S 71°57′20″W',
    descripcion:
      'Valle interior del secano protegido de los vientos salinos. Los espinos florecidos albergan complejas comunidades vocales de picaflores chicos, chercanes, diucones y chucaos del bosque costero.',
    sonidoAmbiente: 'Canto rítmico de chercanes, crujido de hojarasca y brisa seca en espinos',
    panoramaColores: {
      cieloSuperior: '#1a3328',
      cieloHorizonte: '#f0c78a',
      tierraHorizonte: '#544627',
      tierraBase: '#181f19',
      solX: 0.5,
      solY: 0.48,
      niebla: '#dfcca9',
      elementos: 'espinal-bosque',
    },
    hotspots: [
      {
        id: 'hs-espino',
        titulo: 'Espino Centenario (Acacia caven)',
        subtitulo: 'Cúpula vocal del secano',
        descripcion:
          'Estructura arbórea de ramas espinosas donde el chercán y el tijeral emiten trinos agudos de marcación territorial.',
        azimutGrados: 10,
        elevacionGrados: 4,
        especiesDestacadas: ['Chercán (Troglodytes aedon)', 'Tijeral (Sylviorthorhynchus desmursii)'],
        icono: 'flora',
      },
      {
        id: 'hs-quebrada',
        titulo: 'Quebrada Húmeda de Boldos',
        subtitulo: 'Reserva de sombra y humedad',
        descripcion:
          'Microhábitat umbroso con boldos y quillayes donde la turca y el tapaculo escarban la hojarasca seca en busca de artrópodos.',
        azimutGrados: -110,
        elevacionGrados: -10,
        especiesDestacadas: ['Turca (Pteroptochos megapodius)', 'Boldo (Peumus boldus)'],
        icono: 'fauna',
      },
    ],
  },
  {
    id: 'estacion-panul',
    localidad: 'Pañul',
    titulo: 'Bosque de Niebla & Cerros Arcillosos de Pañul',
    subtitulo: 'Camanchaca costera, canteras de greda y sotobosque de litre',
    ecosistema: 'Cordillera de la Costa y bosque de niebla',
    coordenadasGeo: '34°27′08″S 71°56′42″W',
    descripcion:
      'Altas colinas donde la niebla marina matutina (camanchaca) queda atrapada entre las copas de los árboles, condensando agua para un ecosistema húmedo relíctico donde cantan tordos, loicas y peuquitos.',
    sonidoAmbiente: 'Gotas de niebla condensada, silbido de loica y viento suave en laderas',
    panoramaColores: {
      cieloSuperior: '#1b2c28',
      cieloHorizonte: '#d8b990',
      tierraHorizonte: '#3a3222',
      tierraBase: '#0e1713',
      solX: 0.8,
      solY: 0.38,
      niebla: '#b8c5be',
      elementos: 'quebrada-bruma',
    },
    hotspots: [
      {
        id: 'hs-camanchaca',
        titulo: 'Frente de Camanchaca',
        subtitulo: 'Bruma marina condensada',
        descripcion:
          'Corredor de nubes bajas provenientes del océano que humedece líquenes y musgos sobre las cortezas de los árboles.',
        azimutGrados: -40,
        elevacionGrados: 12,
        especiesDestacadas: ['Líquen barba de viejo (Usnea)', 'Peuquito (Accipiter chilensis)'],
        icono: 'agua',
      },
      {
        id: 'hs-colina',
        titulo: 'Mirador de la Arcilla',
        subtitulo: 'Greda ancestral de Pañul',
        descripcion:
          'Suelos gredosos rojizos con los que las alfareras locales moldean vasijas tradicionales desde tiempos prehispánicos.',
        azimutGrados: 120,
        elevacionGrados: -6,
        especiesDestacadas: ['Loica (Leistes loyca)', 'Tordo (Curaeus curaeus)'],
        icono: 'geologia',
      },
    ],
  },
];
