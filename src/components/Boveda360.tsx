import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  CloudUpload,
  Download,
  Eraser,
  Eye,
  Feather,
  FileDown,
  Focus,
  Gauge,
  Lasso,
  MousePointerClick,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Save,
  Scissors,
  SlidersHorizontal,
  Tag,
  Undo2,
  X,
} from 'lucide-react';
import {
  codificarAudioBufferMp3,
  codificarAudioBufferOgg,
  codificarAudioBufferWav,
  dispararDescargaBlob,
  sanitizarNombreArchivo,
  type FormatoAudioExport,
} from '../audio/audioExporter';
import {
  aplicarLimpiezaInstantanea,
  aplicarMascaraVentanasAlBuffer,
  calcularFrecuenciaCorteHz,
  construirCacheEspectral,
  generarAudioLimpioBuffer,
} from '../audio/bioacousticCleaner';
import {
  construirMatematicaCompletaPasaje,
  generarCsvMatematicaPuntos,
} from '../audio/mathExporter';
import {
  construirPasajeIndividualEspecie,
  detectarEspeciesEnPasaje,
  extraerAudioEspecieBuffer,
  mapearTiempoEspecieAOriginal,
  type EspecieDetectadaResumen,
  type SegmentoTimelineMap,
} from '../audio/speciesExtractor';
import { reclasificarVentanasConFiltroGeografico } from '../audio/onnxEngine';
import {
  FILTRO_GEOGRAFICO_DEFECTO,
  normalizarFiltroGeografico,
} from '../data/avifaunaRegiones';
import { buscarFichaEspecie } from '../data/especiesCatalogo';
import type {
  CapaAcustica,
  FichaEspecie,
  FiltroGeografico,
  PasajeJSON,
  TerritorioSecano,
  TipoRegistroPasaje,
  VentanaAcustica,
} from '../types/bioacustica';
import { BarraFlotante, type PerfilVistaBoveda } from './BarraFlotante';
import { FichaEspecieCard } from './FichaEspecieCard';
import { FiltroGeograficoSelector } from './FiltroGeograficoSelector';
import { LogoAnida } from './LogoAnida';

export type ModoLimpieza = 'auto' | 'seleccion' | 'pincel' | 'lazo';

interface HistorialLimpiezaItem {
  activeMask: boolean[];
  aislamientoPct: number;
  ventanas?: VentanaAcustica[];
}

interface Boveda360Props {
  perfilVista?: PerfilVistaBoveda;
  pasaje: PasajeJSON;
  audioUrl: string | null;
  audioBuffer?: AudioBuffer | null;
  territorios: TerritorioSecano[];
  filtroGeograficoInicial?: FiltroGeografico;
  onCambiarFiltroGeografico?: (filtro: FiltroGeografico) => void;
  abrirEditorInicial?: boolean;
  onVolverCatalogo: () => void;
  onCambiarTerritorio: (territorioId: string) => void;
  adminAutenticado?: boolean;
  onGuardarEdicionPasaje?: (
    pasajeActualizado: PasajeJSON,
    bufferLimpio: AudioBuffer | null,
  ) => Promise<string | void> | string | void;
  onAbrirPublicarR2?: (
    pasajeLimpio: PasajeJSON,
    bufferLimpio: AudioBuffer | null,
    meta?: {
      tipoRegistro?: TipoRegistroPasaje;
      especieNombre?: string;
      especieCientifica?: string;
      fichaEspecie?: FichaEspecie;
    },
  ) => void;
  onAbrirAdmin?: () => void;
  onAbrirBitacora?: () => void;
}

interface EtiquetaProyectada {
  id: number;
  especie: string;
  especieCientifica?: string;
  capa: string;
  x: number;
  y: number;
  esActiva: boolean;
  opacidad: number;
}

interface EtiquetaEje {
  id: 'x' | 'y' | 'z';
  titulo: string;
  subtitulo: string;
  x: number;
  y: number;
  opacidad: number;
}

interface TooltipNodo {
  id: number;
  tCentro: number;
  centroideHz: number;
  dispersionHz: number;
  flujoEspectral: number;
  amplitud: number;
  coords: [number, number, number];
  capa: VentanaAcustica['capa'];
  especie?: string;
  especieCientifica?: string;
  x: number;
  y: number;
  origen: 'hover' | 'activo';
  activa: boolean;
}

const COLOR_MEDIOS = new THREE.Color('#c8a642'); // Dorado luminoso (medios / hover)
const COLOR_AGUDOS = new THREE.Color('#f7f4eb'); // Marfil (hover activo)
const COLOR_HZ_ESMERALDA = new THREE.Color('#2ecc71'); // < 1500 Hz
const COLOR_HZ_TURQUESA = new THREE.Color('#00d2d3'); // 1500 - 3000 Hz
const COLOR_HZ_DORADO = new THREE.Color('#feca57'); // 3000 - 5500 Hz
const COLOR_HZ_CORAL = new THREE.Color('#ff6b6b'); // 5500 - 8500 Hz
const COLOR_HZ_MAGENTA = new THREE.Color('#ff9ff3'); // > 8500 Hz

// Paleta Espectro Ultrasónico (20 kHz – 96 kHz): Índigo, Ultravioleta, Magenta y Blanco Estelar
const COLOR_ULTRA_INDIGO = new THREE.Color('#6366f1'); // 20 - 35 kHz
const COLOR_ULTRA_VIOLETA = new THREE.Color('#8b5cf6'); // 35 - 55 kHz
const COLOR_ULTRA_MAGENTA = new THREE.Color('#d946ef'); // 55 - 75 kHz
const COLOR_ULTRA_ESTELAR = new THREE.Color('#f8fafc'); // > 75 kHz

const COLOR_TENUE = new THREE.Color('#13251e');
const COLOR_SILENCIADO = new THREE.Color('#2c443b');
const _tmpSparkleColor = new THREE.Color();

const SPHERE_MIN_RADIUS = 15;
const SPHERE_MAX_RADIUS = 32;
const ASTROLABIO_RADIUS = 35;
const TRAIL_MAX_POINTS = 30;

const FOV_DEFAULT = 80;
const ZOOM_DEFAULT = 46;
const ZOOM_MIN = 1;
const ZOOM_MAX = 65;

const AXIS_ANCHORS: Array<{
  id: 'x' | 'y' | 'z';
  titulo: string;
  subtitulo: string;
  pos: THREE.Vector3;
}> = [
  {
    id: 'x',
    titulo: 'Eje X · Centroide Espectral',
    subtitulo: 'Graves → Brillo (Hz)',
    pos: new THREE.Vector3(ASTROLABIO_RADIUS + 1.8, 0, 0),
  },
  {
    id: 'y',
    titulo: 'Eje Y · Dispersión Espectral',
    subtitulo: 'Tonal ↔ Ancho de banda',
    pos: new THREE.Vector3(0, ASTROLABIO_RADIUS + 1.8, 0),
  },
  {
    id: 'z',
    titulo: 'Eje Z · Flujo Espectral',
    subtitulo: 'Ataques y modulación rápida',
    pos: new THREE.Vector3(0, 0, ASTROLABIO_RADIUS + 1.8),
  },
];

// Auxiliares preasignados fuera del bucle de render para evitar GC
const _vecTarget = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _camDir = new THREE.Vector3();
const _toPoint = new THREE.Vector3();
const _dummyObj = new THREE.Object3D();
const _tmpColor = new THREE.Color();
const _mouseNDC = new THREE.Vector2();
const _raycaster = new THREE.Raycaster();

function extraerRasgosTimbre(v: VentanaAcustica): [number, number, number] {
  if (v.dispersionHz !== undefined && v.flujoEspectral !== undefined) {
    return [
      Math.log2(Math.max(45, v.centroideHz)),
      Math.log2(Math.max(35, v.dispersionHz)),
      Math.log1p(Math.max(0, v.flujoEspectral) * 24),
    ];
  }
  return [v.coords[0], v.coords[1], v.coords[2]];
}

/**
 * Recalcula min/max exclusivamente sobre los puntos activos, los centra en (0, 0, 0)
 * y los proyecta equilibradamente dentro de la bóveda esférica 360° (radio 15..32 unidades).
 */
function proyectarPuntosEsfera360(
  ventanas: VentanaAcustica[],
  destino?: THREE.Vector3[],
): THREE.Vector3[] {
  const n = ventanas.length;
  const puntos =
    destino && destino.length === n
      ? destino
      : Array.from({ length: n }, () => new THREE.Vector3());
  if (n === 0) return puntos;

  const rawX = new Float64Array(n);
  const rawY = new Float64Array(n);
  const rawZ = new Float64Array(n);

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let activeCount = 0;

  for (let i = 0; i < n; i++) {
    const v = ventanas[i];
    const [rx, ry, rz] = extraerRasgosTimbre(v);
    rawX[i] = rx;
    rawY[i] = ry;
    rawZ[i] = rz;
    if (v.activa !== false) {
      if (rx < minX) minX = rx;
      if (rx > maxX) maxX = rx;
      if (ry < minY) minY = ry;
      if (ry > maxY) maxY = ry;
      if (rz < minZ) minZ = rz;
      if (rz > maxZ) maxZ = rz;
      activeCount++;
    }
  }

  // Respaldo si todos los nodos fueron filtrados
  if (activeCount === 0) {
    for (let i = 0; i < n; i++) {
      if (rawX[i] < minX) minX = rawX[i];
      if (rawX[i] > maxX) maxX = rawX[i];
      if (rawY[i] < minY) minY = rawY[i];
      if (rawY[i] > maxY) maxY = rawY[i];
      if (rawZ[i] < minZ) minZ = rawZ[i];
      if (rawZ[i] > maxZ) maxZ = rawZ[i];
    }
  }

  const midX = 0.5 * (minX + maxX);
  const midY = 0.5 * (minY + maxY);
  const midZ = 0.5 * (minZ + maxZ);
  const halfX = Math.max(1e-5, 0.5 * (maxX - minX));
  const halfY = Math.max(1e-5, 0.5 * (maxY - minY));
  const halfZ = Math.max(1e-5, 0.5 * (maxZ - minZ));

  const normX = new Float64Array(n);
  const normY = new Float64Array(n);
  const normZ = new Float64Array(n);
  let sumX = 0;
  let sumY = 0;
  let sumZ = 0;

  for (let i = 0; i < n; i++) {
    const nx = (rawX[i] - midX) / halfX;
    const ny = (rawY[i] - midY) / halfY;
    const nz = (rawZ[i] - midZ) / halfZ;
    normX[i] = nx;
    normY[i] = ny;
    normZ[i] = nz;
    if (activeCount === 0 || ventanas[i].activa !== false) {
      sumX += nx;
      sumY += ny;
      sumZ += nz;
    }
  }

  const denomCount = Math.max(1, activeCount > 0 ? activeCount : n);
  const meanX = sumX / denomCount;
  const meanY = sumY / denomCount;
  const meanZ = sumZ / denomCount;

  let maxLen = 1e-5;
  for (let i = 0; i < n; i++) {
    if (activeCount === 0 || ventanas[i].activa !== false) {
      const len = Math.hypot(normX[i] - meanX, normY[i] - meanY, normZ[i] - meanZ);
      if (len > maxLen) maxLen = len;
    }
  }

  const spanR = SPHERE_MAX_RADIUS - SPHERE_MIN_RADIUS;
  for (let i = 0; i < n; i++) {
    const v = ventanas[i];
    const dx = normX[i] - meanX;
    const dy = normY[i] - meanY;
    const dz = normZ[i] - meanZ;
    const len = Math.hypot(dx, dy, dz);

    let ux: number;
    let uy: number;
    let uz: number;
    if (len < 1e-5) {
      // Distribución áurea determinista si un único punto activo coincide con el centroide
      const phi = i * 2.399963229728653;
      const cosT = Math.sin(i * 0.6180339887) * 0.55;
      const sinT = Math.sqrt(Math.max(0, 1 - cosT * cosT));
      ux = Math.cos(phi) * sinT;
      uy = cosT;
      uz = Math.sin(phi) * sinT;
    } else {
      ux = dx / len;
      uy = dy / len;
      uz = dz / len;
    }

    const normDist = THREE.MathUtils.clamp(len / maxLen, 0, 1);
    const amp = THREE.MathUtils.clamp(
      v.amplitud ??
        (v.energiaGraves + v.energiaMedios + v.energiaAgudos) * 0.35 + v.actividadVocal * 0.45,
      0,
      1,
    );
    const radius = SPHERE_MIN_RADIUS + THREE.MathUtils.clamp(normDist * 0.68 + amp * 0.32, 0, 1) * spanR;
    puntos[i].set(ux * radius, uy * radius, uz * radius);
  }

  return puntos;
}

/**
 * Color cromático saturado por banda de frecuencia:
 * < 1500 Hz: Verde esmeralda (#2ecc71)
 * 1500 – 3000 Hz: Turquesa / Cian (#00d2d3)
 * 3000 – 5500 Hz: Dorado intenso (#feca57)
 * 5500 – 8500 Hz: Coral / Naranja luminoso (#ff6b6b)
 * > 8500 Hz: Violeta / Magenta estelar (#ff9ff3)
 */
function colorDestelloFrecuencia(
  centroideHz: number,
  target = new THREE.Color(),
  esUltrasonico = false,
): THREE.Color {
  if (esUltrasonico) {
    if (centroideHz < 35000) return target.copy(COLOR_ULTRA_INDIGO);
    if (centroideHz < 55000) return target.copy(COLOR_ULTRA_VIOLETA);
    if (centroideHz < 75000) return target.copy(COLOR_ULTRA_MAGENTA);
    return target.copy(COLOR_ULTRA_ESTELAR);
  }
  if (centroideHz < 1500) {
    return target.copy(COLOR_HZ_ESMERALDA);
  }
  if (centroideHz < 3000) {
    return target.copy(COLOR_HZ_TURQUESA);
  }
  if (centroideHz < 5500) {
    return target.copy(COLOR_HZ_DORADO);
  }
  if (centroideHz < 8500) {
    return target.copy(COLOR_HZ_CORAL);
  }
  return target.copy(COLOR_HZ_MAGENTA);
}

function colorGradienteFrecuencia(
  centroideHz: number,
  target = new THREE.Color(),
  esUltrasonico = false,
): THREE.Color {
  return colorDestelloFrecuencia(centroideHz, target, esUltrasonico);
}

function detectarSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function crearTexturaParticula(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.28, 'rgba(255, 255, 255, 0.85)');
  grad.addColorStop(0.65, 'rgba(255, 255, 255, 0.22)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function crearDomoAtmosfera(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(160, 32, 20);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uColorCenit: { value: new THREE.Color('#0c1914') },
      uColorHorizonte: { value: new THREE.Color('#1b362d') },
      uColorNadir: { value: new THREE.Color('#09130f') },
    },
    vertexShader: `
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColorCenit;
      uniform vec3 uColorHorizonte;
      uniform vec3 uColorNadir;
      varying vec3 vLocalPos;
      void main() {
        float y = vLocalPos.y;
        vec3 col = y >= 0.0
          ? mix(uColorHorizonte, uColorCenit, pow(y, 0.65))
          : mix(uColorHorizonte, uColorNadir, pow(-y, 0.75));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

/**
 * Retícula esférica minimalista tipo astrolabio naturalista en líneas doradas muy tenues (#c8a642).
 */
function crearAstrolabioNaturalista(radio = ASTROLABIO_RADIUS): THREE.Group {
  const group = new THREE.Group();
  const segs = 96;

  // Paralelos de elevación (-50°, -25°, 0° ecuador, +25°, +50°)
  const elevaciones = [-50, -25, 0, 25, 50];
  for (const deg of elevaciones) {
    const rad = THREE.MathUtils.degToRad(deg);
    const r = Math.cos(rad) * radio;
    const y = Math.sin(rad) * radio;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= segs; i++) {
      const theta = (i / segs) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: 0xc8a642,
      transparent: true,
      opacity: deg === 0 ? 0.16 : 0.075,
      depthWrite: false,
    });
    group.add(new THREE.Line(geo, mat));
  }

  // Meridianos cada 30° envolviendo la bóveda 360°
  const numMeridianos = 6;
  for (let m = 0; m < numMeridianos; m++) {
    const azimuth = (m / numMeridianos) * Math.PI;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= segs; i++) {
      const phi = (i / segs) * Math.PI * 2;
      const x = Math.cos(phi) * Math.cos(azimuth) * radio;
      const y = Math.sin(phi) * radio;
      const z = Math.cos(phi) * Math.sin(azimuth) * radio;
      pts.push(new THREE.Vector3(x, y, z));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: 0xc8a642,
      transparent: true,
      opacity: m === 0 || m === 3 ? 0.12 : 0.065,
      depthWrite: false,
    });
    group.add(new THREE.Line(geo, mat));
  }

  // Ejes cardinales muy sutiles que cruzan el origen (0, 0, 0) hasta el astrolabio
  const axisPos = [
    -radio, 0, 0, radio, 0, 0,
    0, -radio, 0, 0, radio, 0,
    0, 0, -radio, 0, 0, radio,
  ];
  const axesGeo = new THREE.BufferGeometry();
  axesGeo.setAttribute('position', new THREE.Float32BufferAttribute(axisPos, 3));
  const axesMat = new THREE.LineBasicMaterial({
    color: 0xc8a642,
    transparent: true,
    opacity: 0.1,
    depthWrite: false,
  });
  group.add(new THREE.LineSegments(axesGeo, axesMat));

  return group;
}

function buscarIndiceMasCercano(ventanas: VentanaAcustica[], t: number): number {
  const n = ventanas.length;
  if (n <= 1) return 0;
  if (t <= ventanas[0].tCentro) return 0;
  if (t >= ventanas[n - 1].tCentro) return n - 1;

  let lo = 0;
  let hi = n - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const tm = ventanas[mid].tCentro;
    if (tm === t) return mid;
    if (tm < t) lo = mid + 1;
    else hi = mid - 1;
  }
  const idxA = Math.max(0, hi);
  const idxB = Math.min(n - 1, lo);
  return Math.abs(ventanas[idxA].tCentro - t) <= Math.abs(ventanas[idxB].tCentro - t) ? idxA : idxB;
}

function puntoEnPoligono(x: number, y: number, poly: Array<{ x: number; y: number }>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;

    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi || 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function mascarasIguales(a: boolean[], b: boolean[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export const Boveda360: React.FC<Boveda360Props> = ({
  perfilVista = 'paisajes',
  pasaje,
  audioUrl,
  audioBuffer = null,
  territorios,
  filtroGeograficoInicial,
  onCambiarFiltroGeografico,
  abrirEditorInicial = false,
  onVolverCatalogo,
  onCambiarTerritorio,
  adminAutenticado = false,
  onGuardarEdicionPasaje,
  onAbrirPublicarR2,
  onAbrirAdmin,
  onAbrirBitacora,
}) => {
  const [modoEspectralLocal, setModoEspectralLocal] = useState<'audible' | 'ultrasonico'>(() =>
    perfilVista === 'ultrasonico' || pasaje.modoEspectral === 'ultrasonico'
      ? 'ultrasonico'
      : 'audible',
  );
  const esUltrasonico = modoEspectralLocal === 'ultrasonico';
  const esEstudio = perfilVista === 'estudio';
  const modoEspectralActivo: 'audible' | 'ultrasonico' = modoEspectralLocal;

  const mountRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const bufferSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const webAudioClockRef = useRef({
    active: false,
    startCtxTime: 0,
    offsetSec: 0,
    pausedAt: 0,
    duracion: pasaje.duracionSeg,
    playbackRate: 1.0,
  });
  const htmlClockRef = useRef({
    playing: false,
    ready: false,
    anchorAudioTime: 0,
    anchorPerfMs: 0,
  });

  const [tituloEditado, setTituloEditado] = useState(pasaje.titulo);
  const [localidadEditada, setLocalidadEditada] = useState(pasaje.localidad);
  const [descripcionEditada, setDescripcionEditada] = useState(pasaje.descripcion);
  const [editorAbierto, setEditorAbierto] = useState(
    Boolean(adminAutenticado && abrirEditorInicial),
  );
  const [nodoSeleccionadoIdx, setNodoSeleccionadoIdx] = useState<number | null>(null);
  const [objetivoEdicionNodos, setObjetivoEdicionNodos] = useState<'seleccionado' | 'activos'>('activos');
  const [capaEditNodos, setCapaEditNodos] = useState<VentanaAcustica['capa']>('aves');
  const [especieEditComun, setEspecieEditComun] = useState('');
  const [especieEditCientifica, setEspecieEditCientifica] = useState('');
  const [trimInicio, setTrimInicio] = useState(0);
  const [trimFin, setTrimFin] = useState(pasaje.duracionSeg);
  const [guardandoEdicion, setGuardandoEdicion] = useState(false);
  const [mensajeGuardado, setMensajeGuardado] = useState<string | null>(null);

  const [ventanasPasaje, setVentanasPasaje] = useState<VentanaAcustica[]>(() => pasaje.ventanas);
  const [fichasOverrides, setFichasOverrides] = useState<Record<string, FichaEspecie>>(
    () => pasaje.fichasEspecies ?? {},
  );
  const [filtroGeografico, setFiltroGeografico] = useState<FiltroGeografico>(() =>
    normalizarFiltroGeografico(
      pasaje.filtroGeografico ?? filtroGeograficoInicial ?? FILTRO_GEOGRAFICO_DEFECTO,
    ),
  );
  const [reanalizandoGeografia, setReanalizandoGeografia] = useState(false);
  const [estadoGeografiaMsg, setEstadoGeografiaMsg] = useState<string | null>(null);
  const [mostrarNombres3D, setMostrarNombres3D] = useState(true);
  const [mostrarFicha, setMostrarFicha] = useState(true);
  const [especieSeleccionadaNombre, setEspecieSeleccionadaNombre] = useState<string | null>(null);
  const [especieAislada, setEspecieAislada] = useState<string | null>(null);
  const [mostrarPanelEspecies, setMostrarPanelEspecies] = useState(true);
  const [reproduciendoAislada, setReproduciendoAislada] = useState(false);
  const [exportandoEspecie, setExportandoEspecie] = useState<string | null>(null);

  const [reproduciendo, setReproduciendo] = useState(false);
  const [tiempoActual, setTiempoActual] = useState(0);
  const [ralentizadoActivo, setRalentizadoActivo] = useState(false);
  const [capaFiltro, setCapaFiltro] = useState<CapaAcustica>('todas');
  const [modoLimpieza, setModoLimpieza] = useState<ModoLimpieza>('auto');
  const [brushRadius, setBrushRadius] = useState(4.0);
  const [aislamientoPct, setAislamientoPct] = useState(0);
  const [activeMask, setActiveMask] = useState<boolean[]>(() =>
    pasaje.ventanas.map((v) => v.activa !== false),
  );
  const [undoHistory, setUndoHistory] = useState<HistorialLimpiezaItem[]>([]);
  const [lassoPoints, setLassoPoints] = useState<Array<{ x: number; y: number }>>([]);
  const [escucharFiltrado, setEscucharFiltrado] = useState(false);
  const [procesandoAudioFiltro, setProcesandoAudioFiltro] = useState(false);
  const [formatoExport, setFormatoExport] = useState<FormatoAudioExport>('wav');
  const [exportandoAudio, setExportandoAudio] = useState(false);
  const [progresoExportAudio, setProgresoExportAudio] = useState(0);
  const [modoContemplacion, setModoContemplacion] = useState(false);
  const [webglError, setWebglError] = useState(false);
  const [etiquetasVisibles, setEtiquetasVisibles] = useState<EtiquetaProyectada[]>([]);
  const [ejesVisibles, setEjesVisibles] = useState<EtiquetaEje[]>([]);
  const [tooltipNodo, setTooltipNodo] = useState<TooltipNodo | null>(null);
  const [fov, setFov] = useState(FOV_DEFAULT);
  const [zoomDist, setZoomDist] = useState(ZOOM_DEFAULT);
  const [autoOrbitActivo, setAutoOrbitActivo] = useState(false);
  const [autoOrbitVelocidad, setAutoOrbitVelocidad] = useState(0.35);
  const [modoGiro, setModoGiro] = useState<'orbital' | 'predictivo' | 'inmersivo'>('orbital');
  const [estelaLifetime, setEstelaLifetime] = useState(0.8);

  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const puntos3DRef = useRef<THREE.Vector3[]>([]);
  const userInteractingRef = useRef(false);
  const targetRotationYRef = useRef(0);
  const currentRotationYRef = useRef(0);
  const immersiveAngleRef = useRef(0);
  const estelaLifetimeRef = useRef(0.8);
  const playbackRateRef = useRef(1.0);

  const spectralBaseBufferRef = useRef<AudioBuffer | null>(null);
  const spectralBasePctRef = useRef<number>(-1);
  const filteredBufferRef = useRef<AudioBuffer | null>(null);
  const filterJobIdRef = useRef<number>(0);
  const sliderUndoSnapshotRef = useRef<HistorialLimpiezaItem | null>(null);
  const sliderUndoTimerRef = useRef<number | null>(null);

  const spectralCache = useMemo(
    () => (!esUltrasonico && audioBuffer ? construirCacheEspectral(audioBuffer) : null),
    [esUltrasonico, audioBuffer],
  );

  const ventanasBaseLimpieza = useMemo(
    () =>
      aplicarLimpiezaInstantanea(
        ventanasPasaje,
        spectralCache,
        aislamientoPct,
        modoEspectralActivo,
      ),
    [ventanasPasaje, spectralCache, aislamientoPct, modoEspectralActivo],
  );

  const ventanasActivas = useMemo(
    () =>
      ventanasBaseLimpieza.map((v, i) => ({
        ...v,
        activa: activeMask[i] !== undefined ? activeMask[i] : v.activa !== false,
      })),
    [ventanasBaseLimpieza, activeMask],
  );

  const especiesDetectadas = useMemo(
    () => detectarEspeciesEnPasaje(ventanasActivas, pasaje.duracionSeg, fichasOverrides),
    [ventanasActivas, pasaje.duracionSeg, fichasOverrides],
  );

  const especieAisladaResumen = useMemo(
    () => especiesDetectadas.find((e) => e.nombreComun === especieAislada) ?? null,
    [especiesDetectadas, especieAislada],
  );

  const isolatedIndicesSet = useMemo(
    () => (especieAisladaResumen ? new Set(especieAisladaResumen.ventanaIndices) : null),
    [especieAisladaResumen],
  );

  const isolatedExtraction = useMemo(
    () =>
      especieAisladaResumen && audioBuffer
        ? extraerAudioEspecieBuffer(audioBuffer, especieAisladaResumen.segmentos, 0.015)
        : null,
    [especieAisladaResumen, audioBuffer],
  );

  const nodosActivosCount = useMemo(
    () =>
      ventanasActivas.reduce(
        (acc, v, idx) =>
          acc + (v.activa === false || (isolatedIndicesSet && !isolatedIndicesSet.has(idx)) ? 0 : 1),
        0,
      ),
    [ventanasActivas, isolatedIndicesSet],
  );

  const hayCambiosLimpieza = useMemo(
    () => aislamientoPct > 0 || activeMask.some((a) => !a),
    [aislamientoPct, activeMask],
  );

  const cutoffHz = useMemo(
    () => calcularFrecuenciaCorteHz(aislamientoPct, modoEspectralActivo),
    [aislamientoPct, modoEspectralActivo],
  );

  const estadoRef = useRef({
    pasaje,
    ventanasActivas,
    activeMask,
    aislamientoPct: 0,
    modoLimpieza: 'auto' as ModoLimpieza,
    brushRadius: 4.0,
    needsSpatialRecalc: false,
    needsMaskVisualSync: false,
    reproduciendo: false,
    reproduciendoAislada: false,
    isolatedTimelineMap: [] as SegmentoTimelineMap[],
    isolatedIndicesSet: null as Set<number> | null,
    mostrarNombres3D: true,
    tiempoActual: 0,
    capaFiltro: 'todas' as CapaAcustica,
    ventanaActivaIdx: 0,
    hoveredNodeIdx: null as number | null,
    fov: FOV_DEFAULT,
    autoOrbitActivo: false,
    autoOrbitVelocidad: 0.35,
    modoGiro: 'orbital' as 'orbital' | 'predictivo' | 'inmersivo',
    estelaLifetime: 0.8,
  });

  const callbacksEdicionRef = useRef<{
    onToggleNode: (idx: number) => void;
    onCommitMask: (preMask: boolean[], nextMask: boolean[]) => void;
    onCancelLasso: () => void;
  }>({
    onToggleNode: () => {},
    onCommitMask: () => {},
    onCancelLasso: () => {},
  });

  useEffect(() => {
    estadoRef.current.ventanasActivas = ventanasActivas;
    estadoRef.current.activeMask = activeMask;
    estadoRef.current.aislamientoPct = aislamientoPct;
    estadoRef.current.needsMaskVisualSync = true;
  }, [ventanasActivas, activeMask, aislamientoPct]);

  useEffect(() => {
    estadoRef.current.mostrarNombres3D = mostrarNombres3D;
    if (!mostrarNombres3D) {
      setEtiquetasVisibles([]);
    }
  }, [mostrarNombres3D]);

  useEffect(() => {
    estadoRef.current.isolatedIndicesSet = isolatedIndicesSet;
    estadoRef.current.isolatedTimelineMap = isolatedExtraction?.timelineMap ?? [];
    estadoRef.current.needsMaskVisualSync = true;
  }, [isolatedIndicesSet, isolatedExtraction]);

  useEffect(() => {
    estadoRef.current.reproduciendoAislada = reproduciendoAislada;
  }, [reproduciendoAislada]);

  useEffect(() => {
    estadoRef.current.modoLimpieza = modoLimpieza;
    estadoRef.current.hoveredNodeIdx = null;
    estadoRef.current.needsMaskVisualSync = true;
    if (modoLimpieza !== 'lazo') {
      callbacksEdicionRef.current.onCancelLasso();
    }
    if (modoLimpieza === 'pincel' || modoLimpieza === 'lazo') {
      setTooltipNodo(null);
    }
  }, [modoLimpieza]);

  useEffect(() => {
    estadoRef.current.brushRadius = brushRadius;
  }, [brushRadius]);

  useEffect(() => {
    estadoRef.current.autoOrbitActivo = autoOrbitActivo;
    estadoRef.current.autoOrbitVelocidad = autoOrbitVelocidad;
    estadoRef.current.modoGiro = modoGiro;
  }, [autoOrbitActivo, autoOrbitVelocidad, modoGiro]);

  useEffect(() => {
    estelaLifetimeRef.current = estelaLifetime;
    estadoRef.current.estelaLifetime = estelaLifetime;
  }, [estelaLifetime]);

  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    const onStart = () => {
      userInteractingRef.current = true;
    };
    const onEnd = () => {
      userInteractingRef.current = false;
    };
    controls.addEventListener('start', onStart);
    controls.addEventListener('end', onEnd);
    return () => {
      controls.removeEventListener('start', onStart);
      controls.removeEventListener('end', onEnd);
    };
  }, []);

  const detenerFuenteWebAudio = () => {
    const src = bufferSourceRef.current;
    if (src) {
      src.onended = null;
      try {
        src.stop();
      } catch {
        // Ignorar
      }
      try {
        src.disconnect();
      } catch {
        // Ignorar
      }
      bufferSourceRef.current = null;
    }
    webAudioClockRef.current.active = false;
  };

  useEffect(() => {
    detenerFuenteWebAudio();
    spectralBaseBufferRef.current = null;
    spectralBasePctRef.current = -1;
    filteredBufferRef.current = null;
    filterJobIdRef.current++;
    if (sliderUndoTimerRef.current !== null) {
      window.clearTimeout(sliderUndoTimerRef.current);
      sliderUndoTimerRef.current = null;
    }
    sliderUndoSnapshotRef.current = null;

    const initialMask = pasaje.ventanas.map((v) => v.activa !== false);
    playbackRateRef.current = 1.0;
    setRalentizadoActivo(false);
    webAudioClockRef.current = {
      active: false,
      startCtxTime: 0,
      offsetSec: 0,
      pausedAt: 0,
      duracion: audioBuffer?.duration ?? pasaje.duracionSeg,
      playbackRate: 1.0,
    };
    htmlClockRef.current = {
      playing: false,
      ready: false,
      anchorAudioTime: 0,
      anchorPerfMs: performance.now(),
    };

    estadoRef.current.pasaje = pasaje;
    estadoRef.current.activeMask = initialMask;
    estadoRef.current.aislamientoPct = 0;
    estadoRef.current.tiempoActual = 0;
    estadoRef.current.reproduciendo = false;
    estadoRef.current.reproduciendoAislada = false;
    estadoRef.current.isolatedIndicesSet = null;
    estadoRef.current.isolatedTimelineMap = [];
    estadoRef.current.hoveredNodeIdx = null;
    setModoEspectralLocal(
      perfilVista === 'ultrasonico' || pasaje.modoEspectral === 'ultrasonico'
        ? 'ultrasonico'
        : 'audible',
    );
    setTituloEditado(pasaje.titulo);
    setLocalidadEditada(pasaje.localidad);
    setDescripcionEditada(pasaje.descripcion);
    setEditorAbierto(Boolean(adminAutenticado && abrirEditorInicial));
    setNodoSeleccionadoIdx(null);
    setTrimInicio(0);
    setTrimFin(pasaje.duracionSeg);
    setMensajeGuardado(null);
    setVentanasPasaje(pasaje.ventanas);
    setFichasOverrides(pasaje.fichasEspecies ?? {});
    setFiltroGeografico(
      normalizarFiltroGeografico(
        pasaje.filtroGeografico ?? filtroGeograficoInicial ?? FILTRO_GEOGRAFICO_DEFECTO,
      ),
    );
    setReanalizandoGeografia(false);
    setEstadoGeografiaMsg(null);
    setEspecieAislada(null);
    setEspecieSeleccionadaNombre(pasaje.especiePrincipal?.nombreComun ?? null);
    setReproduciendoAislada(false);
    setActiveMask(initialMask);
    setUndoHistory([]);
    setLassoPoints([]);
    setAislamientoPct(0);
    setModoLimpieza('auto');
    setEscucharFiltrado(false);
    setProcesandoAudioFiltro(false);
    setTiempoActual(0);
    setReproduciendo(false);
    setTooltipNodo(null);
  }, [pasaje, audioBuffer, abrirEditorInicial, perfilVista, filtroGeograficoInicial]);

  useEffect(() => {
    if (!adminAutenticado) {
      setEditorAbierto(false);
    } else if (abrirEditorInicial) {
      setEditorAbierto(true);
    }
  }, [adminAutenticado, abrirEditorInicial]);

  useEffect(() => {
    return () => {
      detenerFuenteWebAudio();
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    estadoRef.current.reproduciendo = reproduciendo;
  }, [reproduciendo]);

  useEffect(() => {
    estadoRef.current.capaFiltro = capaFiltro;
  }, [capaFiltro]);

  // Atajos: Ctrl+Z (Deshacer), ESC (Cancelar lazo / salir de contemplación), Espacio (Play/Pausa)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
          e.preventDefault();
          handleDeshacer();
          return;
        }
      }
      if (e.key === 'Escape') {
        if (lassoPoints.length > 0) {
          callbacksEdicionRef.current.onCancelLasso();
        } else if (modoContemplacion) {
          setModoContemplacion(false);
        }
      } else if (e.key === ' ') {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag !== 'INPUT' && tag !== 'SELECT' && tag !== 'BUTTON') {
          e.preventDefault();
          togglePlay();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // Escena Three.js: Espacio de Timbre 3D denso + estela vectorial activa
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectarSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError(true);
    };
    const onContextRestored = () => {
      setWebglError(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0c1914');
    scene.fog = new THREE.FogExp2('#0c1914', 0.0022);

    const camera = new THREE.PerspectiveCamera(
      estadoRef.current.fov,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.2,
      280,
    );
    camera.position.set(24, 14, 37);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0, 0);
    controls.enableZoom = true;
    controls.zoomSpeed = 0.95;
    controls.minDistance = ZOOM_MIN;
    controls.maxDistance = ZOOM_MAX;
    controls.enablePan = false;
    controls.rotateSpeed = 0.55;
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.update();
    controlsRef.current = controls;

    const domo = crearDomoAtmosfera();
    scene.add(domo);

    const astrolabio = crearAstrolabioNaturalista(ASTROLABIO_RADIUS);
    scene.add(astrolabio);

    const esculturaGroup = new THREE.Group();
    scene.add(esculturaGroup);

    const particulaTex = crearTexturaParticula();

    const ventanas = pasaje.ventanas;
    const count = ventanas.length;
    const puntos3D = proyectarPuntosEsfera360(ventanas);
    puntos3DRef.current = puntos3D;

    const nodeBaseRadii = new Float32Array(count);
    const nodeBaseColors: THREE.Color[] = [];
    const nodeSparkleColors: THREE.Color[] = [];
    const nodeDimColors: THREE.Color[] = [];
    const nodePlayedColors: THREE.Color[] = [];

    for (let i = 0; i < count; i++) {
      const v = ventanas[i];
      const amp = THREE.MathUtils.clamp(
        v.amplitud ??
          (v.energiaGraves + v.energiaMedios + v.energiaAgudos) * 0.35 + v.actividadVocal * 0.45,
        0.06,
        1.0,
      );
      // Tamaño proporcional a la amplitud / energía instantánea (Point Scale = Amplitude)
      nodeBaseRadii[i] = 0.09 + amp * 0.34;

      // Color continuo según la frecuencia dominante (audible o ultrasónico 20-96 kHz)
      const col = colorGradienteFrecuencia(v.centroideHz, new THREE.Color(), esUltrasonico);
      nodeBaseColors.push(col);
      nodeSparkleColors.push(colorDestelloFrecuencia(v.centroideHz, new THREE.Color(), esUltrasonico));
      nodeDimColors.push(col.clone().multiplyScalar(0.24));
      nodePlayedColors.push(col.clone().multiplyScalar(0.36));
    }

    // Totalidad de micro-puntos renderizados con THREE.InstancedMesh optimizado
    const nodeGeo = isSoftwareGl
      ? new THREE.SphereGeometry(1, 7, 5)
      : new THREE.SphereGeometry(1, 10, 8);
    const nodeMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      toneMapped: false,
      transparent: true,
      opacity: 0.92,
    });
    const nodesInstanced = new THREE.InstancedMesh(nodeGeo, nodeMat, Math.max(1, count));
    for (let i = 0; i < count; i++) {
      _dummyObj.position.copy(puntos3D[i]);
      _dummyObj.scale.setScalar(nodeBaseRadii[i]);
      _dummyObj.updateMatrix();
      nodesInstanced.setMatrixAt(i, _dummyObj.matrix);
      nodesInstanced.setColorAt(i, nodeDimColors[i]);
    }
    nodesInstanced.instanceMatrix.needsUpdate = true;
    if (nodesInstanced.instanceColor) nodesInstanced.instanceColor.needsUpdate = true;
    nodesInstanced.computeBoundingSphere();
    esculturaGroup.add(nodesInstanced);

    // Reconstrucción directa y dinámica de la malla de líneas según frecuencia y tiempo (ANIDA 360°)
    let lineMesh: THREE.LineSegments | null = null;
    let actualizarDrawRangeLineas: ((tNow: number) => void) | null = null;

    const lineMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      vertexColors: true,
      transparent: true,
      opacity: 0.45,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });

    const esNodoVisible = (
      idx: number,
      v: VentanaAcustica,
      filtro: CapaAcustica,
      isoSet: Set<number> | null,
    ): boolean => {
      if (v.activa === false) return false;
      if (filtro !== 'todas' && v.capa !== filtro) return false;
      if (isoSet && !isoSet.has(idx)) return false;
      return true;
    };

    const reconstruirMallaLineas = (
      filtro: CapaAcustica,
      ventanasActuales: VentanaAcustica[],
      isoSet: Set<number> | null = estadoRef.current.isolatedIndicesSet,
    ) => {
      // 1. Construcción directa desde los puntos activos dibujados en pantalla con su color de frecuencia y tiempo
      const puntosActivos: Array<{
        pt: THREE.Vector3;
        col: THREE.Color;
        tCentro: number;
      }> = [];

      for (let i = 0; i < count; i++) {
        const v = ventanasActuales[i];
        if (!esNodoVisible(i, v, filtro, isoSet)) continue;
        puntosActivos.push({
          pt: puntos3D[i],
          col: nodeSparkleColors[i],
          tCentro: v.tCentro,
        });
      }

      // Limpiar malla previa si existe
      if (lineMesh) {
        esculturaGroup.remove(lineMesh);
        lineMesh.geometry.dispose();
        lineMesh = null;
      }
      actualizarDrawRangeLineas = null;

      const nAct = puntosActivos.length;
      if (nAct < 2) return;

      // 2. Conectar secuencialmente cada punto i con i+1 y con su vecino cercano i+2 con colores por frecuencia
      const linePositions: number[] = [];
      const lineColors: number[] = [];
      const pointStartVertex: number[] = new Array(nAct);
      const pointEndVertex: number[] = new Array(nAct);
      let currentVertex = 0;

      for (let i = 0; i < nAct; i++) {
        pointStartVertex[i] = currentVertex;
        const pA = puntosActivos[i].pt;
        const cA = puntosActivos[i].col;

        // Conexión i con i+1
        if (i + 1 < nAct) {
          const pB = puntosActivos[i + 1].pt;
          const cB = puntosActivos[i + 1].col;
          linePositions.push(pA.x, pA.y, pA.z, pB.x, pB.y, pB.z);
          lineColors.push(
            Math.max(0.18, cA.r), Math.max(0.18, cA.g), Math.max(0.18, cA.b),
            Math.max(0.18, cB.r), Math.max(0.18, cB.g), Math.max(0.18, cB.b),
          );
          currentVertex += 2;
        }

        // Conexión i con i+2 (vecino cercano)
        if (i + 2 < nAct) {
          const pC = puntosActivos[i + 2].pt;
          const cC = puntosActivos[i + 2].col;
          linePositions.push(pA.x, pA.y, pA.z, pC.x, pC.y, pC.z);
          lineColors.push(
            Math.max(0.18, cA.r), Math.max(0.18, cA.g), Math.max(0.18, cA.b),
            Math.max(0.18, cC.r), Math.max(0.18, cC.g), Math.max(0.18, cC.b),
          );
          currentVertex += 2;
        }

        pointEndVertex[i] = currentVertex;
      }

      if (linePositions.length === 0) return;

      const lineGeo = new THREE.BufferGeometry();
      lineGeo.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(new Float32Array(linePositions), 3),
      );
      lineGeo.setAttribute(
        'color',
        new THREE.Float32BufferAttribute(new Float32Array(lineColors), 3),
      );
      lineGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 1000);

      // 3. Crear lineMesh sin recorte de cámara y añadir directamente a esculturaGroup (sceneGroup)
      lineMesh = new THREE.LineSegments(lineGeo, lineMat);
      lineMesh.frustumCulled = false;
      lineMesh.renderOrder = 9;
      esculturaGroup.add(lineMesh);

      // 4. Controlador de rango de dibujado dinámico sincronizado con el tiempo (ventana de estela / lifetime)
      actualizarDrawRangeLineas = (tNow: number) => {
        if (!lineMesh || nAct < 2 || currentVertex === 0) return;

        const lifetime = estelaLifetimeRef.current;
        const tMin = Math.max(0, tNow - lifetime);
        const tMax = tNow + 0.08;

        const effectiveMin = tNow <= 0.05 ? 0 : tMin;
        const effectiveMax = tNow <= 0.05 ? lifetime : tMax;

        // Búsqueda binaria para encontrar el rango [iStart, iEnd] dentro de la ventana de lifetime
        let low = 0;
        let high = nAct - 1;
        let iStart = nAct;
        while (low <= high) {
          const mid = (low + high) >> 1;
          if (puntosActivos[mid].tCentro >= effectiveMin) {
            iStart = mid;
            high = mid - 1;
          } else {
            low = mid + 1;
          }
        }

        low = 0;
        high = nAct - 1;
        let iEnd = -1;
        while (low <= high) {
          const mid = (low + high) >> 1;
          if (puntosActivos[mid].tCentro <= effectiveMax) {
            iEnd = mid;
            low = mid + 1;
          } else {
            high = mid - 1;
          }
        }

        if (iEnd >= iStart && iStart < nAct && iEnd >= 0) {
          const startVert = pointStartVertex[iStart];
          const endVert = pointEndVertex[iEnd];
          const countVerts = Math.max(0, endVert - startVert);
          if (countVerts > 0) {
            lineGeo.setDrawRange(startVert, countVerts);
            lineMesh.visible = true;
            return;
          }
        }

        lineGeo.setDrawRange(0, 0);
        lineMesh.visible = false;
      };

      actualizarDrawRangeLineas(estadoRef.current.tiempoActual);
    };

    const refrescarFilamentoCompleto = reconstruirMallaLineas;
    reconstruirMallaLineas(estadoRef.current.capaFiltro, ventanas);

    // Estela activa luminosa con THREE.LineSegments nativo de 1px real (NormalBlending, opacidad 0.9, depthTest: false)
    const MAX_ACTIVE_LINE_VERTICES = 2400;
    const activeLinePos = new Float32Array(MAX_ACTIVE_LINE_VERTICES * 3);
    const activeLineCol = new Float32Array(MAX_ACTIVE_LINE_VERTICES * 3);

    const trailLineGeo = new THREE.BufferGeometry();
    const trailPosAttr = new THREE.Float32BufferAttribute(activeLinePos, 3);
    const trailColAttr = new THREE.Float32BufferAttribute(activeLineCol, 3);
    trailPosAttr.setUsage(THREE.DynamicDrawUsage);
    trailColAttr.setUsage(THREE.DynamicDrawUsage);
    trailLineGeo.setAttribute('position', trailPosAttr);
    trailLineGeo.setAttribute('color', trailColAttr);
    trailLineGeo.setDrawRange(0, 0);
    trailLineGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 1000);

    const trailLineMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    const trailLineMesh = new THREE.LineSegments(trailLineGeo, trailLineMat);
    const activeLinesMesh = trailLineMesh;
    activeLinesMesh.frustumCulled = false;
    activeLinesMesh.renderOrder = 10;
    esculturaGroup.add(activeLinesMesh);

    // Resplandor aditivo para los últimos ~22 micro-puntos activos
    const trailGlowPos = new Float32Array(TRAIL_MAX_POINTS * 3);
    const trailGlowCol = new Float32Array(TRAIL_MAX_POINTS * 3);
    const trailGlowGeo = new THREE.BufferGeometry();
    const trailGlowPosAttr = new THREE.Float32BufferAttribute(trailGlowPos, 3);
    const trailGlowColAttr = new THREE.Float32BufferAttribute(trailGlowCol, 3);
    trailGlowGeo.setAttribute('position', trailGlowPosAttr);
    trailGlowGeo.setAttribute('color', trailGlowColAttr);
    trailGlowGeo.setDrawRange(0, 0);

    const trailGlowMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 2.75,
      map: particulaTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
      toneMapped: false,
    });
    const trailGlowPoints = new THREE.Points(trailGlowGeo, trailGlowMat);
    trailGlowPoints.frustumCulled = false;
    esculturaGroup.add(trailGlowPoints);

    // Cabezal guía puntual en el instante exacto tNow
    const nodoGuia = new THREE.Group();
    const coreGeo = new THREE.SphereGeometry(0.32, 16, 14);
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xfeca57, toneMapped: false });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);

    const haloGeo = new THREE.SphereGeometry(0.76, 16, 14);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xfeca57,
      transparent: true,
      opacity: 0.38,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);

    const ringGeo = new THREE.TorusGeometry(0.95, 0.028, 8, 36);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xfeca57,
      transparent: true,
      opacity: 0.82,
      toneMapped: false,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);

    nodoGuia.add(coreMesh, haloMesh, ringMesh);
    if (puntos3D.length > 0) {
      nodoGuia.position.copy(puntos3D[0]);
    }
    scene.add(nodoGuia);

    // Cursor esférico translúcido para el Pincel Borrador 3D
    const brushCursorGroup = new THREE.Group();
    const brushSphereGeo = new THREE.SphereGeometry(1, 24, 18);
    const brushSphereMat = new THREE.MeshBasicMaterial({
      color: 0xc8a642,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const brushSphereMesh = new THREE.Mesh(brushSphereGeo, brushSphereMat);

    const brushRingGeo = new THREE.TorusGeometry(1, 0.022, 8, 48);
    const brushRingMat = new THREE.MeshBasicMaterial({
      color: 0xf7f4eb,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    const brushRingCamera = new THREE.Mesh(brushRingGeo, brushRingMat);

    const brushMeridianGeo = new THREE.TorusGeometry(1, 0.015, 8, 48);
    const brushMeridianMat = new THREE.MeshBasicMaterial({
      color: 0xc8a642,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const brushMeridian = new THREE.Mesh(brushMeridianGeo, brushMeridianMat);
    brushMeridian.rotation.y = Math.PI / 2;

    brushCursorGroup.add(brushSphereMesh, brushRingCamera, brushMeridian);
    brushCursorGroup.visible = false;
    scene.add(brushCursorGroup);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let lastTime = performance.now();
    let lastUiSync = 0;
    let lastRaycast = 0;
    let lastZoomSynced = ZOOM_DEFAULT;
    let lastAppliedFilter: CapaAcustica = 'todas';
    let lastAppliedModo: ModoLimpieza = estadoRef.current.modoLimpieza;
    let lastAppliedIsolated: Set<number> | null = estadoRef.current.isolatedIndicesSet;
    let prevActiveIdx = -1;
    let prevTrailStart = -1;
    let prevTrailEnd = -1;
    let prevHoverIdx = -1;
    let lastTooltipSig = '';
    let lastEtiquetasSig = '';
    let lastEjesSig = '';

    const _brushPlane = new THREE.Plane();
    const _brushHitPos = new THREE.Vector3();
    const _originZero = new THREE.Vector3(0, 0, 0);
    const _tempVec = new THREE.Vector3();

    let isBrushing = false;
    let brushModified = false;
    let brushPreStrokeMask: boolean[] = [];
    let brushDraftMask: boolean[] = [];

    let isDrawingLasso = false;
    let lassoScreenPts: Array<{ x: number; y: number }> = [];

    let clickDownPos: { x: number; y: number } | null = null;

    const pickNodoConRaycaster = (
      clientX: number,
      clientY: number,
      allowSilenced: boolean,
    ): number | null => {
      if (count === 0) return null;
      const rect = renderer.domElement.getBoundingClientRect();
      _mouseNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _mouseNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;

      _raycaster.setFromCamera(_mouseNDC, camera);
      const currVentanas = estadoRef.current.ventanasActivas;

      const intersects = _raycaster.intersectObject(nodesInstanced, false);
      for (let i = 0; i < intersects.length; i++) {
        const hitId = intersects[i].instanceId;
        if (
          hitId !== undefined &&
          hitId < count &&
          (allowSilenced || currVentanas[hitId]?.activa !== false)
        ) {
          return hitId;
        }
      }

      // Umbral de precisión angular/espacial alrededor del rayo para micro-nodos pequeños
      camera.getWorldDirection(_camDir);
      const camDist = camera.position.length();
      const baseThresh = THREE.MathUtils.clamp(camDist * 0.018, 0.42, 1.15);

      let bestIdx: number | null = null;
      let bestScore = Infinity;

      for (let i = 0; i < count; i++) {
        if (!allowSilenced && currVentanas[i]?.activa === false) continue;
        const pt = puntos3D[i];
        _tempVec.copy(pt).sub(camera.position);
        const depth = _tempVec.dot(_camDir);
        if (depth <= 0.2) continue;

        const distSq = _raycaster.ray.distanceSqToPoint(pt);
        const thresh = Math.max(baseThresh, nodeBaseRadii[i] * 2.6);
        if (distSq <= thresh * thresh) {
          const score = Math.sqrt(distSq) / thresh + depth * 0.002;
          if (score < bestScore) {
            bestScore = score;
            bestIdx = i;
          }
        }
      }

      return bestIdx;
    };

    const actualizarPosicionPincel = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _mouseNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _mouseNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;

      _raycaster.setFromCamera(_mouseNDC, camera);
      camera.getWorldDirection(_camDir);

      const radius = estadoRef.current.brushRadius;
      const snapMaxDist = Math.max(1.8, radius * 0.9);
      const snapMaxDistSq = snapMaxDist * snapMaxDist;
      const currVentanas = estadoRef.current.ventanasActivas;

      let bestDepth = Infinity;
      let foundPoint = false;

      for (let i = 0; i < count; i++) {
        if (currVentanas[i]?.activa === false) continue;
        const pt = puntos3D[i];
        const tRay = _tempVec.copy(pt).sub(_raycaster.ray.origin).dot(_raycaster.ray.direction);
        if (tRay <= 0.5 || tRay >= bestDepth) continue;
        const distSq = _raycaster.ray.distanceSqToPoint(pt);
        if (distSq <= snapMaxDistSq) {
          bestDepth = tRay;
          foundPoint = true;
        }
      }

      if (foundPoint) {
        _brushHitPos.copy(_raycaster.ray.origin).addScaledVector(_raycaster.ray.direction, bestDepth);
      } else {
        _brushPlane.setFromNormalAndCoplanarPoint(_camDir, _originZero);
        const hit = _raycaster.ray.intersectPlane(_brushPlane, _brushHitPos);
        if (!hit) {
          _brushHitPos.copy(_raycaster.ray.origin).addScaledVector(_raycaster.ray.direction, 26);
        }
      }

      brushCursorGroup.position.copy(_brushHitPos);
      brushCursorGroup.scale.setScalar(radius);
      brushCursorGroup.visible = true;
    };

    const aplicarBorradorEnPosicion = () => {
      const r = estadoRef.current.brushRadius;
      const rSq = r * r;
      const filtro = estadoRef.current.capaFiltro;
      const currVentanas = estadoRef.current.ventanasActivas;
      let changedAny = false;

      for (let i = 0; i < count; i++) {
        if (!brushDraftMask[i]) continue;
        const v = currVentanas[i];
        if (filtro !== 'todas' && v.capa !== filtro) continue;
        if (puntos3D[i].distanceToSquared(brushCursorGroup.position) <= rSq) {
          brushDraftMask[i] = false;
          v.activa = false;
          _dummyObj.position.copy(puntos3D[i]);
          _dummyObj.scale.setScalar(0);
          _dummyObj.updateMatrix();
          nodesInstanced.setMatrixAt(i, _dummyObj.matrix);
          changedAny = true;
          brushModified = true;
        }
      }

      if (changedAny) {
        nodesInstanced.instanceMatrix.needsUpdate = true;
        refrescarFilamentoCompleto(filtro, currVentanas);
        prevTrailStart = -1;
        prevTrailEnd = -1;
      }
    };

    callbacksEdicionRef.current.onCancelLasso = () => {
      isDrawingLasso = false;
      lassoScreenPts = [];
      setLassoPoints([]);
      controls.enabled = true;
    };

    const onPointerDownCapture = (event: PointerEvent) => {
      const modo = estadoRef.current.modoLimpieza;
      if (event.button !== 0) return;

      if (modo === 'pincel') {
        event.stopPropagation();
        controls.enabled = false;
        isBrushing = true;
        brushModified = false;
        brushPreStrokeMask = [...estadoRef.current.activeMask];
        brushDraftMask = [...brushPreStrokeMask];
        actualizarPosicionPincel(event.clientX, event.clientY);
        aplicarBorradorEnPosicion();
        renderer.domElement.style.cursor = 'crosshair';
      } else if (modo === 'lazo') {
        event.stopPropagation();
        controls.enabled = false;
        isDrawingLasso = true;
        lassoScreenPts = [{ x: event.clientX, y: event.clientY }];
        setLassoPoints([...lassoScreenPts]);
        renderer.domElement.style.cursor = 'crosshair';
      } else if (modo === 'seleccion') {
        clickDownPos = { x: event.clientX, y: event.clientY };
      }
    };

    const onPointerMove = (event: PointerEvent) => {
      const modo = estadoRef.current.modoLimpieza;

      if (modo === 'pincel') {
        actualizarPosicionPincel(event.clientX, event.clientY);
        if (isBrushing) {
          aplicarBorradorEnPosicion();
        }
        renderer.domElement.style.cursor = 'crosshair';
        return;
      }

      if (modo === 'lazo') {
        brushCursorGroup.visible = false;
        renderer.domElement.style.cursor = 'crosshair';
        return;
      }

      brushCursorGroup.visible = false;
      const now = performance.now();
      if (now - lastRaycast < 24 || count === 0) return;
      lastRaycast = now;

      const allowSilenced = modo === 'seleccion';
      const hitId = pickNodoConRaycaster(event.clientX, event.clientY, allowSilenced);
      if (hitId !== null) {
        estadoRef.current.hoveredNodeIdx = hitId;
        renderer.domElement.style.cursor = 'pointer';
        return;
      }

      estadoRef.current.hoveredNodeIdx = null;
      renderer.domElement.style.cursor = modo === 'seleccion' ? 'crosshair' : 'grab';
    };

    const onPointerMoveWindow = (event: PointerEvent) => {
      if (isBrushing) {
        actualizarPosicionPincel(event.clientX, event.clientY);
        aplicarBorradorEnPosicion();
      } else if (isDrawingLasso && lassoScreenPts.length > 0) {
        const last = lassoScreenPts[lassoScreenPts.length - 1];
        const dx = event.clientX - last.x;
        const dy = event.clientY - last.y;
        if (dx * dx + dy * dy >= 25) {
          lassoScreenPts.push({ x: event.clientX, y: event.clientY });
          setLassoPoints([...lassoScreenPts]);
        }
      }
    };

    const onPointerUpWindow = (event: PointerEvent) => {
      if (isBrushing) {
        isBrushing = false;
        controls.enabled = true;
        if (brushModified) {
          callbacksEdicionRef.current.onCommitMask(brushPreStrokeMask, brushDraftMask);
        }
        return;
      }

      if (isDrawingLasso) {
        isDrawingLasso = false;
        controls.enabled = true;
        const poly = lassoScreenPts;
        lassoScreenPts = [];
        setLassoPoints([]);

        if (poly.length >= 3 && count > 0) {
          let minPx = Infinity;
          let maxPx = -Infinity;
          let minPy = Infinity;
          let maxPy = -Infinity;
          for (const p of poly) {
            if (p.x < minPx) minPx = p.x;
            if (p.x > maxPx) maxPx = p.x;
            if (p.y < minPy) minPy = p.y;
            if (p.y > maxPy) maxPy = p.y;
          }

          if (maxPx - minPx >= 12 || maxPy - minPy >= 12) {
            const rect = renderer.domElement.getBoundingClientRect();
            const w = rect.width;
            const h = rect.height;
            camera.getWorldDirection(_camDir);

            const currMask = estadoRef.current.activeMask;
            const nextMask = new Array<boolean>(count);
            let changed = false;

            for (let i = 0; i < count; i++) {
              if (!currMask[i]) {
                nextMask[i] = false;
                continue;
              }
              const pt = puntos3D[i];
              const dot = _tempVec.copy(pt).sub(camera.position).dot(_camDir);
              if (dot <= 0) {
                nextMask[i] = false;
                changed = true;
                continue;
              }
              _projVec.copy(pt).project(camera);
              const sx = rect.left + ((_projVec.x + 1) / 2) * w;
              const sy = rect.top + ((-_projVec.y + 1) / 2) * h;
              const inside = _projVec.z <= 1 && puntoEnPoligono(sx, sy, poly);
              nextMask[i] = inside;
              if (!inside) changed = true;
            }

            if (changed) {
              callbacksEdicionRef.current.onCommitMask([...currMask], nextMask);
            }
          }
        }
        return;
      }

      if (
        clickDownPos &&
        estadoRef.current.modoLimpieza === 'seleccion' &&
        event.button === 0 &&
        event.target === renderer.domElement
      ) {
        const dx = event.clientX - clickDownPos.x;
        const dy = event.clientY - clickDownPos.y;
        clickDownPos = null;
        if (dx * dx + dy * dy <= 25) {
          const hitId = pickNodoConRaycaster(event.clientX, event.clientY, true);
          if (hitId !== null) {
            callbacksEdicionRef.current.onToggleNode(hitId);
          }
        }
      } else {
        clickDownPos = null;
      }
    };

    const onPointerLeave = () => {
      estadoRef.current.hoveredNodeIdx = null;
      brushCursorGroup.visible = false;
      renderer.domElement.style.cursor = 'grab';
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDownCapture, { capture: true });
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);
    window.addEventListener('pointermove', onPointerMoveWindow);
    window.addEventListener('pointerup', onPointerUpWindow);

    const sincronizarGeometriaDesdeVentanas = (ventanasActuales: VentanaAcustica[]) => {
      proyectarPuntosEsfera360(ventanasActuales, puntos3D);
      puntos3DRef.current = puntos3D;
      for (let i = 0; i < count; i++) {
        const v = ventanasActuales[i];
        const amp = THREE.MathUtils.clamp(
          v.amplitud ??
            (v.energiaGraves + v.energiaMedios + v.energiaAgudos) * 0.35 + v.actividadVocal * 0.45,
          0.06,
          1.0,
        );
        nodeBaseRadii[i] = 0.1 + amp * 0.36;
        colorGradienteFrecuencia(v.centroideHz, nodeBaseColors[i], esUltrasonico);
        colorDestelloFrecuencia(v.centroideHz, nodeSparkleColors[i], esUltrasonico);
        nodeDimColors[i].copy(nodeBaseColors[i]).multiplyScalar(0.24);
        nodePlayedColors[i].copy(nodeBaseColors[i]).multiplyScalar(0.36);
      }
    };

    const restaurarNodoBase = (
      idx: number,
      filtro: CapaAcustica,
      activeIdx: number,
      ventanasActuales: VentanaAcustica[],
      modo: ModoLimpieza,
      isoSet: Set<number> | null = estadoRef.current.isolatedIndicesSet,
    ) => {
      if (idx < 0 || idx >= count) return;
      const v = ventanasActuales[idx];
      if (v.activa === false) {
        _dummyObj.position.copy(puntos3D[idx]);
        if (modo === 'seleccion') {
          _dummyObj.scale.setScalar(nodeBaseRadii[idx] * 0.52);
          _dummyObj.updateMatrix();
          nodesInstanced.setMatrixAt(idx, _dummyObj.matrix);
          nodesInstanced.setColorAt(idx, COLOR_SILENCIADO);
        } else {
          _dummyObj.scale.setScalar(0);
          _dummyObj.updateMatrix();
          nodesInstanced.setMatrixAt(idx, _dummyObj.matrix);
        }
        return;
      }

      const vis = esNodoVisible(idx, v, filtro, isoSet);
      _dummyObj.position.copy(puntos3D[idx]);
      _dummyObj.scale.setScalar(vis ? nodeBaseRadii[idx] : nodeBaseRadii[idx] * 0.24);
      _dummyObj.updateMatrix();
      nodesInstanced.setMatrixAt(idx, _dummyObj.matrix);
      if (!vis) {
        nodesInstanced.setColorAt(idx, COLOR_TENUE);
      } else {
        nodesInstanced.setColorAt(idx, idx <= activeIdx ? nodePlayedColors[idx] : nodeDimColors[idx]);
      }
    };

    const refrescarNubeCompleta = (
      filtro: CapaAcustica,
      activeIdx: number,
      ventanasActuales: VentanaAcustica[],
      modo: ModoLimpieza,
      isoSet: Set<number> | null = estadoRef.current.isolatedIndicesSet,
    ) => {
      for (let i = 0; i < count; i++) {
        restaurarNodoBase(i, filtro, activeIdx, ventanasActuales, modo, isoSet);
      }
      nodesInstanced.instanceMatrix.needsUpdate = true;
      if (nodesInstanced.instanceColor) nodesInstanced.instanceColor.needsUpdate = true;
    };

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      const now = performance.now();
      const delta = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      // Reloj de audio de alta precisión (AudioContext o performance.now() anclado a eventos)
      const audioEl = audioRef.current;
      let t = estadoRef.current.tiempoActual;
      let duracionReal = Math.max(0.1, pasaje.duracionSeg);

      if (audioBuffer) {
        const wa = webAudioClockRef.current;
        duracionReal = Math.max(0.1, wa.duracion || audioBuffer.duration);
        if (wa.active && audioCtxRef.current) {
          const ctx = audioCtxRef.current;
          const latency = (ctx.baseLatency || 0) + (ctx.outputLatency || 0);
          const elapsed = Math.max(0, ctx.currentTime - wa.startCtxTime - latency) * wa.playbackRate;
          const rawT = THREE.MathUtils.clamp(wa.offsetSec + elapsed, 0, duracionReal);
          if (estadoRef.current.reproduciendoAislada && estadoRef.current.isolatedTimelineMap.length > 0) {
            t = mapearTiempoEspecieAOriginal(rawT, estadoRef.current.isolatedTimelineMap);
          } else {
            t = rawT;
          }
        } else {
          t = THREE.MathUtils.clamp(wa.pausedAt, 0, Math.max(0.1, pasaje.duracionSeg));
        }
        estadoRef.current.tiempoActual = t;
      } else if (audioEl && audioUrl) {
        if (Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
          duracionReal = audioEl.duration;
        }
        const hc = htmlClockRef.current;
        if (!audioEl.paused && !audioEl.ended && hc.playing && hc.ready) {
          const perfElapsed =
            ((performance.now() - hc.anchorPerfMs) / 1000) * (audioEl.playbackRate || 1);
          const tPerf = hc.anchorAudioTime + perfElapsed;
          if (Math.abs(audioEl.currentTime - tPerf) > 0.26) {
            hc.anchorAudioTime = audioEl.currentTime;
            hc.anchorPerfMs = performance.now();
            t = audioEl.currentTime;
          } else {
            t = THREE.MathUtils.clamp(tPerf, 0, duracionReal);
          }
        } else {
          t = audioEl.currentTime;
        }
        estadoRef.current.tiempoActual = t;
      } else if (!audioUrl && estadoRef.current.reproduciendo) {
        t = estadoRef.current.tiempoActual + delta * playbackRateRef.current;
        if (t >= duracionReal) {
          t = 0;
          setReproduciendo(false);
        }
        estadoRef.current.tiempoActual = t;
      }

      const filtroActual = estadoRef.current.capaFiltro;
      const modoActual = estadoRef.current.modoLimpieza;
      const isoActual = estadoRef.current.isolatedIndicesSet;
      const filtroCambio =
        filtroActual !== lastAppliedFilter ||
        modoActual !== lastAppliedModo ||
        isoActual !== lastAppliedIsolated;
      const ventanasActuales = estadoRef.current.ventanasActivas;

      if (modoActual !== 'pincel' && brushCursorGroup.visible) {
        brushCursorGroup.visible = false;
      }
      if (brushCursorGroup.visible) {
        brushRingCamera.quaternion.copy(camera.quaternion);
      }

      if (count > 0) {
        const activeIdx = buscarIndiceMasCercano(ventanasActuales, t);
        estadoRef.current.ventanaActivaIdx = activeIdx;
        if (actualizarDrawRangeLineas) {
          actualizarDrawRangeLineas(t);
        }

        // 1. Recalcular proyección esférica solo si cambió el filtro espectral Auto o se restauró todo
        if (estadoRef.current.needsSpatialRecalc) {
          estadoRef.current.needsSpatialRecalc = false;
          estadoRef.current.needsMaskVisualSync = false;
          lastAppliedIsolated = isoActual;
          sincronizarGeometriaDesdeVentanas(ventanasActuales);
          refrescarNubeCompleta(filtroActual, activeIdx, ventanasActuales, modoActual, isoActual);
          refrescarFilamentoCompleto(filtroActual, ventanasActuales, isoActual);
          nodesInstanced.computeBoundingSphere();
          prevTrailStart = -1;
          prevTrailEnd = -1;
        } else if (estadoRef.current.needsMaskVisualSync) {
          // 2. Edición espacial (Clic / Pincel / Lazo / Aislamiento): actualiza visibilidad/colores sin mover coordenadas 3D
          estadoRef.current.needsMaskVisualSync = false;
          lastAppliedIsolated = isoActual;
          refrescarNubeCompleta(filtroActual, activeIdx, ventanasActuales, modoActual, isoActual);
          refrescarFilamentoCompleto(filtroActual, ventanasActuales, isoActual);
          prevTrailStart = -1;
          prevTrailEnd = -1;
        }

        // Interpolación estricta por tiempo directamente sobre el segmento recto [i, i + 1]
        if (count === 1 || t <= ventanasActuales[0].tCentro) {
          _vecTarget.copy(puntos3D[0]);
        } else if (t >= ventanasActuales[count - 1].tCentro) {
          _vecTarget.copy(puntos3D[count - 1]);
        } else {
          let segIdx = Math.min(count - 2, activeIdx);
          if (ventanasActuales[segIdx].tCentro > t && segIdx > 0) segIdx--;
          while (segIdx < count - 2 && ventanasActuales[segIdx + 1].tCentro < t) segIdx++;
          while (segIdx > 0 && ventanasActuales[segIdx].tCentro > t) segIdx--;

          const t0 = ventanasActuales[segIdx].tCentro;
          const t1 = ventanasActuales[segIdx + 1].tCentro;
          const dt = t1 - t0;
          const alpha = dt > 1e-6 ? THREE.MathUtils.clamp((t - t0) / dt, 0, 1) : 0;
          _vecTarget.lerpVectors(puntos3D[segIdx], puntos3D[segIdx + 1], alpha);
        }

        const curr = ventanasActuales[activeIdx];
        const currActivo = esNodoVisible(activeIdx, curr, filtroActual, isoActual);
        nodoGuia.visible = currActivo;
        nodoGuia.position.copy(_vecTarget);

        const ampCurr = curr.amplitud ?? curr.actividadVocal;
        colorDestelloFrecuencia(curr.centroideHz, _tmpSparkleColor, esUltrasonico);
        coreMat.color.copy(_tmpSparkleColor);
        haloMat.color.copy(_tmpSparkleColor);
        ringMat.color.copy(_tmpSparkleColor);
        haloMesh.scale.setScalar(0.95 + ampCurr * 0.95);
        ringMesh.rotation.x += delta * 1.1;
        ringMesh.rotation.y += delta * 0.8;

        // Si cambió el filtro de capa/modo/aislamiento o hubo un salto/seek largo, actualizar toda la nube base una vez
        if (filtroCambio || (prevActiveIdx !== -1 && Math.abs(activeIdx - prevActiveIdx) > 25)) {
          lastAppliedFilter = filtroActual;
          lastAppliedModo = modoActual;
          lastAppliedIsolated = isoActual;
          refrescarNubeCompleta(filtroActual, activeIdx, ventanasActuales, modoActual, isoActual);
          refrescarFilamentoCompleto(filtroActual, ventanasActuales, isoActual);
          prevTrailStart = -1;
          prevTrailEnd = -1;
        }

        const lifetime = estelaLifetimeRef.current;
        let trailStart = activeIdx;
        while (trailStart > 0 && ventanasActuales[trailStart - 1].tCentro >= t - lifetime) {
          trailStart--;
        }
        let trailEnd = activeIdx;
        if (t <= 0.05) {
          while (trailEnd < count - 1 && ventanasActuales[trailEnd + 1].tCentro <= lifetime) {
            trailEnd++;
          }
        }
        if (trailEnd - trailStart < 4 && count > 1) {
          trailEnd = Math.min(count - 1, trailStart + Math.min(8, count - 1));
        }
        const hoverIdx = estadoRef.current.hoveredNodeIdx;

        let touchedMatrices = false;
        let touchedColors = false;

        if (prevTrailStart !== -1 && prevTrailEnd !== -1) {
          for (let i = prevTrailStart; i <= prevTrailEnd; i++) {
            if ((i < trailStart || i > trailEnd) && i !== hoverIdx) {
              restaurarNodoBase(i, filtroActual, activeIdx, ventanasActuales, modoActual, isoActual);
              touchedMatrices = true;
              touchedColors = true;
            }
          }
        }
        if (prevHoverIdx !== -1 && prevHoverIdx !== hoverIdx && (prevHoverIdx < trailStart || prevHoverIdx > trailEnd)) {
          restaurarNodoBase(prevHoverIdx, filtroActual, activeIdx, ventanasActuales, modoActual, isoActual);
          touchedMatrices = true;
          touchedColors = true;
        }

        // Encender con decaimiento temporal (lifetime): al pasar el nodo brilla en blanco puro con escala expansiva y va perdiendo brillo y tamaño durante lifetime revelando su color espectral real
        const activeTrailIndices: number[] = [];
        let glowCount = 0;

        for (let i = trailStart; i <= trailEnd; i++) {
          const v = ventanasActuales[i];
          const vis = esNodoVisible(i, v, filtroActual, isoActual);

          if (vis) {
            activeTrailIndices.push(i);
            const ampNode = v.amplitud ?? v.actividadVocal;
            // Decaimiento temporal basado en la diferencia temporal exacta al instante actual t
            const tDiff = Math.abs(t - v.tCentro);
            const uTrail = Math.max(0, 1.0 - tDiff / Math.max(0.08, lifetime));
            const recency = Math.pow(uTrail, 1.8);
            const boostEscala = 1.0 + recency * 1.85 + ampNode * 0.4;
            _dummyObj.position.copy(puntos3D[i]);
            _dummyObj.scale.setScalar(nodeBaseRadii[i] * boostEscala);
            _dummyObj.updateMatrix();
            nodesInstanced.setMatrixAt(i, _dummyObj.matrix);

            // Transición desde blanco puro (al emitir) hacia el color espectral real de frecuencia según decae la estela
            _tmpColor.set(0xffffff).lerp(nodeSparkleColors[i], Math.min(1, 1.2 - recency));
            nodesInstanced.setColorAt(i, _tmpColor);
            touchedMatrices = true;
            touchedColors = true;

            const glowBoost = THREE.MathUtils.clamp(0.3 + recency * 0.65, 0.3, 0.95);
            if (glowCount < TRAIL_MAX_POINTS) {
              const pt = puntos3D[i];
              trailGlowPos[glowCount * 3] = pt.x;
              trailGlowPos[glowCount * 3 + 1] = pt.y;
              trailGlowPos[glowCount * 3 + 2] = pt.z;
              trailGlowCol[glowCount * 3] = Math.max(0.15, nodeSparkleColors[i].r * glowBoost);
              trailGlowCol[glowCount * 3 + 1] = Math.max(0.15, nodeSparkleColors[i].g * glowBoost);
              trailGlowCol[glowCount * 3 + 2] = Math.max(0.15, nodeSparkleColors[i].b * glowBoost);
              glowCount++;
            }
          } else {
            restaurarNodoBase(i, filtroActual, activeIdx, ventanasActuales, modoActual, isoActual);
            touchedMatrices = true;
            touchedColors = true;
          }
        }

        // Construir pares de vértices de 1px real para activeLinesMesh (LineSegments)
        let activeVertCount = 0;
        const pushActiveSeg = (
          pA: THREE.Vector3,
          colA: THREE.Color,
          pB: THREE.Vector3,
          colB: THREE.Color,
          factorA = 1.0,
          factorB = 1.0,
        ) => {
          if (activeVertCount + 2 > MAX_ACTIVE_LINE_VERTICES) return;

          const baseA = activeVertCount * 3;
          activeLinePos[baseA] = pA.x;
          activeLinePos[baseA + 1] = pA.y;
          activeLinePos[baseA + 2] = pA.z;
          activeLineCol[baseA] = Math.max(0.15, Math.min(1.0, colA.r * factorA));
          activeLineCol[baseA + 1] = Math.max(0.15, Math.min(1.0, colA.g * factorA));
          activeLineCol[baseA + 2] = Math.max(0.15, Math.min(1.0, colA.b * factorA));

          const baseB = (activeVertCount + 1) * 3;
          activeLinePos[baseB] = pB.x;
          activeLinePos[baseB + 1] = pB.y;
          activeLinePos[baseB + 2] = pB.z;
          activeLineCol[baseB] = Math.max(0.15, Math.min(1.0, colB.r * factorB));
          activeLineCol[baseB + 1] = Math.max(0.15, Math.min(1.0, colB.g * factorB));
          activeLineCol[baseB + 2] = Math.max(0.15, Math.min(1.0, colB.b * factorB));

          activeVertCount += 2;
        };

        // 1. Conexión secuencial entre los hasta 30 puntos activos
        const nActive = activeTrailIndices.length;
        if (nActive >= 2) {
          for (let k = 0; k < nActive - 1; k++) {
            const idxA = activeTrailIndices[k];
            const idxB = activeTrailIndices[k + 1];
            const uA = k / (nActive - 1);
            const uB = (k + 1) / (nActive - 1);
            const intA = 0.65 + 0.35 * uA;
            const intB = 0.65 + 0.35 * uB;
            pushActiveSeg(
              puntos3D[idxA],
              nodeSparkleColors[idxA],
              puntos3D[idxB],
              nodeSparkleColors[idxB],
              intA,
              intB,
            );
          }
        }

        // Conexión con la punta exacta del cabezal guía si el nodo actual está activo
        if (nActive > 0 && currActivo) {
          const lastIdx = activeTrailIndices[nActive - 1];
          pushActiveSeg(
            puntos3D[lastIdx],
            nodeSparkleColors[lastIdx],
            _vecTarget,
            _tmpSparkleColor,
            0.85,
            1.0,
          );
        }

        // 2. Conexiones dinámicas cruzadas entre nodos activos recientes y sus vecinos espaciales (< 9.0u)
        const maxActiveDistSq = 9.0 * 9.0;
        for (let a = 0; a < nActive && activeVertCount + 6 <= MAX_ACTIVE_LINE_VERTICES; a++) {
          const idxA = activeTrailIndices[a];
          const pA = puntos3D[idxA];
          const colA = nodeSparkleColors[idxA];
          let conns = 0;

          for (let b = a + 2; b < nActive && conns < 3 && activeVertCount + 2 <= MAX_ACTIVE_LINE_VERTICES; b++) {
            const idxB = activeTrailIndices[b];
            const pB = puntos3D[idxB];
            const dSq = pA.distanceToSquared(pB);
            if (dSq <= maxActiveDistSq) {
              const colB = nodeSparkleColors[idxB];
              pushActiveSeg(pA, colA, pB, colB, 0.8, 0.8);
              conns++;
            }
          }
        }

        // Actualizar geometría y rangos de dibujado
        trailLineGeo.setDrawRange(0, activeVertCount);
        trailPosAttr.needsUpdate = true;
        trailColAttr.needsUpdate = true;
        trailLineGeo.attributes.position.needsUpdate = true;
        trailLineGeo.attributes.color.needsUpdate = true;
        activeLinesMesh.visible = activeVertCount > 0;

        trailGlowGeo.setDrawRange(0, glowCount);
        trailGlowPosAttr.needsUpdate = true;
        trailGlowColAttr.needsUpdate = true;

        if (
          hoverIdx !== null &&
          hoverIdx >= 0 &&
          hoverIdx < count &&
          (modoActual === 'seleccion' || ventanasActuales[hoverIdx]?.activa !== false)
        ) {
          const isHoverActive = ventanasActuales[hoverIdx]?.activa !== false;
          _dummyObj.position.copy(puntos3D[hoverIdx]);
          _dummyObj.scale.setScalar(nodeBaseRadii[hoverIdx] * (isHoverActive ? 2.5 : 1.7));
          _dummyObj.updateMatrix();
          nodesInstanced.setMatrixAt(hoverIdx, _dummyObj.matrix);
          nodesInstanced.setColorAt(hoverIdx, isHoverActive ? COLOR_AGUDOS : COLOR_MEDIOS);
          touchedMatrices = true;
          touchedColors = true;
        }

        if (touchedMatrices) nodesInstanced.instanceMatrix.needsUpdate = true;
        if (touchedColors && nodesInstanced.instanceColor) nodesInstanced.instanceColor.needsUpdate = true;

        prevActiveIdx = activeIdx;
        prevTrailStart = trailStart;
        prevTrailEnd = trailEnd;
        prevHoverIdx = hoverIdx ?? -1;
      }

      // Rotación automática cinematográfica (Orbital, Predictivo, Inmersivo) con useRef en tiempo real
      if (estadoRef.current.autoOrbitActivo && controlsRef.current) {
        const vel = estadoRef.current.autoOrbitVelocidad;
        const modo = estadoRef.current.modoGiro;

        if (userInteractingRef.current) {
          currentRotationYRef.current = esculturaGroup.rotation.y;
          astrolabio.rotation.y = esculturaGroup.rotation.y * 0.5;
        } else {
          const lerpFactor = 0.04 * vel;

          if (modo === 'orbital') {
            currentRotationYRef.current += delta * vel * 0.4;
            esculturaGroup.rotation.y = THREE.MathUtils.lerp(
              esculturaGroup.rotation.y,
              currentRotationYRef.current,
              0.08,
            );
            astrolabio.rotation.y = esculturaGroup.rotation.y * 0.5;
            esculturaGroup.rotation.x = THREE.MathUtils.lerp(esculturaGroup.rotation.x, 0, 0.08);
          } else if (modo === 'predictivo') {
            // Inspeccionar ventana anticipada de 0.8s en busca de enjambres energéticos
            let sumX = 0;
            let sumY = 0;
            let sumZ = 0;
            let totalAmp = 0;
            const tLookAhead = t + 0.8;

            for (let i = 0; i < count; i++) {
              const v = ventanasActuales[i];
              if (v.activa === false) continue;
              if (v.tCentro >= t && v.tCentro <= tLookAhead) {
                const pt = puntos3D[i];
                const amp = v.amplitud ?? v.actividadVocal ?? 0.25;
                sumX += pt.x * amp;
                sumY += pt.y * amp;
                sumZ += pt.z * amp;
                totalAmp += amp;
              }
            }

            if (totalAmp > 1e-4) {
              const cx = sumX / totalAmp;
              const cy = sumY / totalAmp;
              const cz = sumZ / totalAmp;
              const distXZ = Math.hypot(cx, cz) || 1;

              targetRotationYRef.current = -Math.atan2(cx, cz);
              targetRotationYRef.current += Math.atan2(cx, cz) * 0.15; // Ajuste lateral sutil
            } else {
              targetRotationYRef.current += delta * vel * 0.25;
            }

            currentRotationYRef.current = THREE.MathUtils.lerp(
              currentRotationYRef.current,
              targetRotationYRef.current,
              0.05,
            );
            esculturaGroup.rotation.y = THREE.MathUtils.lerp(
              esculturaGroup.rotation.y,
              currentRotationYRef.current,
              0.07,
            );
            astrolabio.rotation.y = esculturaGroup.rotation.y * 0.5;
            esculturaGroup.rotation.x = THREE.MathUtils.lerp(esculturaGroup.rotation.x, 0, 0.08);
          } else if (modo === 'inmersivo') {
            currentRotationYRef.current += delta * vel * 0.3;
            esculturaGroup.rotation.y = THREE.MathUtils.lerp(
              esculturaGroup.rotation.y,
              currentRotationYRef.current,
              0.08,
            );
            astrolabio.rotation.y = esculturaGroup.rotation.y * 0.5;

            // Inclinación vertical amplia y notoria (-20° a +25°) revelando cúpula y base
            immersiveAngleRef.current += delta * vel * 0.4;
            const targetTilt = Math.sin(immersiveAngleRef.current) * THREE.MathUtils.degToRad(25);
            esculturaGroup.rotation.x = THREE.MathUtils.lerp(
              esculturaGroup.rotation.x,
              targetTilt,
              0.05,
            );
          }
        }
      }

      const camDist = camera.position.length();
      controls.rotateSpeed = camDist < 14 ? -0.45 : 0.55;
      controls.update();
      renderer.render(scene, camera);

      if (now - lastUiSync > 32) {
        lastUiSync = now;
        if (estadoRef.current.reproduciendo) {
          setTiempoActual(t);
        }
        if (Math.abs(camDist - lastZoomSynced) > 0.35) {
          lastZoomSynced = camDist;
          setZoomDist(Number(camDist.toFixed(1)));
        }
      }

      // Proyección instantánea por frame de ejes matemáticos, tooltip y etiquetas de especies
      if (count > 0) {
        camera.getWorldDirection(_camDir);
        const w = container.clientWidth;
        const h = container.clientHeight;
        const activeIdx = estadoRef.current.ventanaActivaIdx;
        const hoverIdx = estadoRef.current.hoveredNodeIdx;

        // 1. Etiquetas de ejes 3D (Centroide, Dispersión, Flujo Espectral)
        const nuevosEjes: EtiquetaEje[] = [];
        let ejesSig = '';
        for (let a = 0; a < AXIS_ANCHORS.length; a++) {
          const ax = AXIS_ANCHORS[a];
          _toPoint.copy(ax.pos);
          const dotAx = _projVec.copy(_toPoint).sub(camera.position).normalize().dot(_camDir);
          if (dotAx <= 0.08) continue;
          _projVec.copy(_toPoint).project(camera);
          const ex = Math.round((((_projVec.x + 1) / 2) * w) * 2) / 2;
          const ey = Math.round((((-_projVec.y + 1) / 2) * h) * 2) / 2;
          if (ex < 40 || ex > w - 40 || ey < 40 || ey > h - 90) continue;
          const op = Number(THREE.MathUtils.clamp(dotAx * 0.9, 0.35, 0.88).toFixed(2));
          ejesSig += `${ax.id}:${ex}:${ey};`;
          nuevosEjes.push({
            id: ax.id,
            titulo: ax.titulo,
            subtitulo: ax.subtitulo,
            x: ex,
            y: ey,
            opacidad: op,
          });
        }
        if (ejesSig !== lastEjesSig) {
          lastEjesSig = ejesSig;
          setEjesVisibles(nuevosEjes);
        }

        // 2. Tooltip minimalista del nodo (hover prioritario, o nodo guía activo)
        const targetIdx =
          hoverIdx !== null
            ? hoverIdx
            : estadoRef.current.reproduciendo || t > 0.02
              ? activeIdx
              : null;

        let nextTooltip: TooltipNodo | null = null;
        let nextTooltipSig = 'none';
        const allowSilencedTooltip = modoActual === 'seleccion' && hoverIdx !== null;

        if (
          targetIdx !== null &&
          targetIdx >= 0 &&
          targetIdx < count &&
          (allowSilencedTooltip || ventanasActuales[targetIdx]?.activa !== false)
        ) {
          const vNode = ventanasActuales[targetIdx];
          const ptNode = puntos3D[targetIdx];
          _toPoint.copy(ptNode);
          const dotNode = _projVec.copy(_toPoint).sub(camera.position).normalize().dot(_camDir);
          if (dotNode > 0.05) {
            _projVec.copy(_toPoint).project(camera);
            const tx = ((_projVec.x + 1) / 2) * w;
            const ty = ((-_projVec.y + 1) / 2) * h;
            if (tx >= 20 && tx <= w - 20 && ty >= 20 && ty <= h - 40) {
              const rx = Math.round(tx * 2) / 2;
              const ry = Math.round(ty * 2) / 2;
              const esAct = vNode.activa !== false;
              nextTooltipSig = `${targetIdx}|${hoverIdx !== null ? 'h' : 'a'}|${esAct ? 1 : 0}|${rx}|${ry}`;
              nextTooltip = {
                id: vNode.id,
                tCentro: vNode.tCentro,
                centroideHz: vNode.centroideHz,
                dispersionHz: vNode.dispersionHz ?? Math.round(vNode.centroideHz * 0.35),
                flujoEspectral: Number((vNode.flujoEspectral ?? 0).toFixed(3)),
                amplitud: Number((vNode.amplitud ?? vNode.actividadVocal).toFixed(2)),
                coords: [
                  Number(ptNode.x.toFixed(1)),
                  Number(ptNode.y.toFixed(1)),
                  Number(ptNode.z.toFixed(1)),
                ],
                capa: vNode.capa,
                especie: vNode.etiqueta,
                especieCientifica: vNode.especieCientifica,
                x: rx,
                y: ry,
                origen: hoverIdx !== null ? 'hover' : 'activo',
                activa: esAct,
              };
            }
          }
        }

        if (nextTooltipSig !== lastTooltipSig) {
          lastTooltipSig = nextTooltipSig;
          setTooltipNodo(nextTooltip);
        }

        // 3. Etiquetas de especies cercanas al instante exacto t (controladas por toggle "Mostrar Nombres en 3D")
        if (!estadoRef.current.mostrarNombres3D) {
          if (lastEtiquetasSig !== 'off') {
            lastEtiquetasSig = 'off';
            setEtiquetasVisibles([]);
          }
        } else {
          const nuevasEtiquetas: EtiquetaProyectada[] = [];
          const especiesVistas = new Set<string>();
          const candidatas: Array<{ v: VentanaAcustica; pt: THREE.Vector3; esActiva: boolean; distT: number }> = [];

          for (let i = 0; i < count; i++) {
            if (i === targetIdx) continue;
            const v = ventanasActuales[i];
            if (!v.etiqueta || !esNodoVisible(i, v, filtroActual, isoActual)) continue;

            const distT = Math.abs(v.tCentro - t);
            const esActiva = distT <= 0.35;
            if (esActiva || distT <= 1.6) {
              candidatas.push({
                v,
                pt: puntos3D[i],
                esActiva,
                distT,
              });
            }
          }

          candidatas.sort((a, b) => {
            if (a.esActiva !== b.esActiva) return a.esActiva ? -1 : 1;
            return a.distT - b.distT;
          });

          let sigBuilder = '';
          for (let i = 0; i < candidatas.length; i++) {
            const { v, pt, esActiva } = candidatas[i];
            const claveEspecie = v.etiqueta!;
            if (especiesVistas.has(claveEspecie)) continue;

            _toPoint.copy(pt);
            const dot = _projVec.copy(_toPoint).sub(camera.position).normalize().dot(_camDir);
            if (dot < 0.12) continue;

            _projVec.copy(_toPoint).project(camera);
            const sx = Math.round((((_projVec.x + 1) / 2) * w) * 2) / 2;
            const sy = Math.round((((-_projVec.y + 1) / 2) * h) * 2) / 2;

            if (sx < 60 || sx > w - 60 || sy < 70 || sy > h - 130) continue;

            especiesVistas.add(claveEspecie);
            const op = esActiva ? 1 : Math.min(0.45, Number((dot * 0.55).toFixed(2)));
            sigBuilder += `${v.id}:${esActiva ? 1 : 0}:${sx}:${sy}:${claveEspecie};`;
            nuevasEtiquetas.push({
              id: v.id,
              especie: claveEspecie,
              especieCientifica: v.especieCientifica,
              capa: v.capa,
              x: sx,
              y: sy,
              esActiva,
              opacidad: op,
            });

            if (nuevasEtiquetas.length >= 3) break;
          }

          if (sigBuilder !== lastEtiquetasSig) {
            lastEtiquetasSig = sigBuilder;
            setEtiquetasVisibles(nuevasEtiquetas);
          }
        }
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onPointerMoveWindow);
      window.removeEventListener('pointerup', onPointerUpWindow);
      renderer.domElement.removeEventListener('pointerdown', onPointerDownCapture, { capture: true });
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      controls.dispose();
      particulaTex.dispose();
      nodeGeo.dispose();
      nodeMat.dispose();
      nodesInstanced.dispose();
      if (lineMesh) {
        esculturaGroup.remove(lineMesh);
        lineMesh.geometry.dispose();
        lineMesh = null;
      }
      lineMat.dispose();
      trailLineGeo.dispose();
      trailLineMat.dispose();
      trailGlowGeo.dispose();
      trailGlowMat.dispose();
      coreGeo.dispose();
      coreMat.dispose();
      haloGeo.dispose();
      haloMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      brushSphereGeo.dispose();
      brushSphereMat.dispose();
      brushRingGeo.dispose();
      brushRingMat.dispose();
      brushMeridianGeo.dispose();
      brushMeridianMat.dispose();

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });

      cameraRef.current = null;
      controlsRef.current = null;
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [pasaje, audioUrl, audioBuffer]);

  const handleChangeFov = (nuevoFov: number) => {
    const clamped = THREE.MathUtils.clamp(nuevoFov, 55, 120);
    setFov(clamped);
    estadoRef.current.fov = clamped;
    if (cameraRef.current) {
      cameraRef.current.fov = clamped;
      cameraRef.current.updateProjectionMatrix();
    }
  };

  const handleChangeZoom = (nuevaDist: number) => {
    const clamped = THREE.MathUtils.clamp(nuevaDist, ZOOM_MIN, ZOOM_MAX);
    setZoomDist(clamped);
    if (cameraRef.current) {
      if (cameraRef.current.position.lengthSq() < 1e-6) {
        cameraRef.current.position.set(0, 0, clamped);
      } else {
        cameraRef.current.position.setLength(clamped);
      }
      controlsRef.current?.update();
    }
  };

  const obtenerTiempoActualExacto = () => {
    if (!audioBuffer) return estadoRef.current.tiempoActual;
    const wa = webAudioClockRef.current;
    const dur = Math.max(0.1, audioBuffer.duration);
    if (wa.active && audioCtxRef.current) {
      const ctx = audioCtxRef.current;
      const latency = (ctx.baseLatency || 0) + (ctx.outputLatency || 0);
      return THREE.MathUtils.clamp(
        wa.offsetSec + Math.max(0, ctx.currentTime - wa.startCtxTime - latency) * wa.playbackRate,
        0,
        dur,
      );
    }
    return THREE.MathUtils.clamp(wa.pausedAt, 0, dur);
  };

  const iniciarWebAudioDesde = async (
    offsetSeg: number,
    bufferOverride?: AudioBuffer | null,
    rateOverride?: number,
  ) => {
    const bufferAUsar =
      bufferOverride ??
      (escucharFiltrado && filteredBufferRef.current ? filteredBufferRef.current : audioBuffer);
    if (!bufferAUsar) return;
    if (!audioCtxRef.current) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtxRef.current = new AudioCtx();
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    detenerFuenteWebAudio();

    const dur = Math.max(0.1, bufferAUsar.duration);
    const offset = offsetSeg >= dur - 0.03 ? 0 : THREE.MathUtils.clamp(offsetSeg, 0, dur);
    const rate = rateOverride ?? playbackRateRef.current;

    const source = ctx.createBufferSource();
    source.buffer = bufferAUsar;
    source.playbackRate.value = rate;
    source.connect(ctx.destination);
    const startAt = ctx.currentTime;

    webAudioClockRef.current = {
      active: true,
      startCtxTime: startAt,
      offsetSec: offset,
      pausedAt: offset,
      duracion: dur,
      playbackRate: rate,
    };

    source.onended = () => {
      if (bufferSourceRef.current === source) {
        bufferSourceRef.current = null;
        webAudioClockRef.current.active = false;
        webAudioClockRef.current.pausedAt = 0;
        estadoRef.current.tiempoActual = 0;
        estadoRef.current.reproduciendoAislada = false;
        setReproduciendoAislada(false);
        setReproduciendo(false);
        setTiempoActual(0);
      }
    };

    bufferSourceRef.current = source;
    source.start(startAt, offset);
    setReproduciendo(true);
  };

  const handleToggleRalentizado = async () => {
    const nextSlow = !ralentizadoActivo;
    const nextRate = nextSlow ? 0.15 : 1.0;
    const exactT = obtenerTiempoActualExacto();
    playbackRateRef.current = nextRate;
    setRalentizadoActivo(nextSlow);

    if (audioBuffer) {
      if (webAudioClockRef.current.active) {
        await iniciarWebAudioDesde(exactT, undefined, nextRate);
      } else {
        webAudioClockRef.current.playbackRate = nextRate;
      }
      return;
    }

    const audioEl = audioRef.current;
    if (audioEl) {
      audioEl.playbackRate = nextRate;
      const elAny = audioEl as HTMLAudioElement & {
        preservesPitch?: boolean;
        webkitPreservesPitch?: boolean;
        mozPreservesPitch?: boolean;
      };
      elAny.preservesPitch = false;
      elAny.webkitPreservesPitch = false;
      elAny.mozPreservesPitch = false;
      htmlClockRef.current.anchorAudioTime = audioEl.currentTime;
      htmlClockRef.current.anchorPerfMs = performance.now();
    }
  };

  // Sincronización unificada del AudioBuffer limpio cuando cambia el filtro espectral o la máscara espacial
  useEffect(() => {
    if (!audioBuffer) return;

    const jobId = ++filterJobIdRef.current;
    const tieneSilenciados = activeMask.some((a) => !a);

    // Sin filtro espectral ni puntos silenciados: el audio limpio coincide con el original
    if (aislamientoPct === 0 && !tieneSilenciados) {
      spectralBaseBufferRef.current = audioBuffer;
      spectralBasePctRef.current = 0;
      filteredBufferRef.current = audioBuffer;
      if (escucharFiltrado && webAudioClockRef.current.active) {
        void iniciarWebAudioDesde(obtenerTiempoActualExacto(), audioBuffer);
      }
      return;
    }

    const aplicarMascaraYActualizar = (baseBuf: AudioBuffer) => {
      const masked = tieneSilenciados
        ? aplicarMascaraVentanasAlBuffer(baseBuf, ventanasBaseLimpieza, activeMask)
        : baseBuf;
      filteredBufferRef.current = masked;
      if (escucharFiltrado && webAudioClockRef.current.active) {
        void iniciarWebAudioDesde(obtenerTiempoActualExacto(), masked);
      }
    };

    // Caso instantáneo: la base espectral actual ya está cacheada (ej. ediciones de Clic, Pincel, Lazo o Pct=0)
    if (aislamientoPct === 0) {
      spectralBaseBufferRef.current = audioBuffer;
      spectralBasePctRef.current = 0;
      aplicarMascaraYActualizar(audioBuffer);
      return;
    }

    if (spectralBasePctRef.current === aislamientoPct && spectralBaseBufferRef.current) {
      aplicarMascaraYActualizar(spectralBaseBufferRef.current);
      return;
    }

    // Recálculo espectral con debounce de 90 ms para no saturar al deslizar el slider
    const timer = window.setTimeout(async () => {
      setProcesandoAudioFiltro(true);
      try {
        const cleanSpectral = await generarAudioLimpioBuffer(audioBuffer, aislamientoPct);
        if (filterJobIdRef.current !== jobId) return;
        spectralBaseBufferRef.current = cleanSpectral;
        spectralBasePctRef.current = aislamientoPct;
        aplicarMascaraYActualizar(cleanSpectral);
      } finally {
        if (filterJobIdRef.current === jobId) {
          setProcesandoAudioFiltro(false);
        }
      }
    }, 90);

    return () => window.clearTimeout(timer);
  }, [aislamientoPct, activeMask, escucharFiltrado, audioBuffer, ventanasBaseLimpieza]);

  const pushUndoSnapshot = (snapshot: HistorialLimpiezaItem) => {
    setUndoHistory((prev) => [...prev.slice(-29), snapshot]);
  };

  const handleCambiarAislamiento = (pct: number) => {
    const clamped = THREE.MathUtils.clamp(pct, 0, 100);
    if (clamped === aislamientoPct) return;

    if (!sliderUndoSnapshotRef.current) {
      sliderUndoSnapshotRef.current = {
        activeMask: [...activeMask],
        aislamientoPct,
      };
    }
    if (sliderUndoTimerRef.current !== null) {
      window.clearTimeout(sliderUndoTimerRef.current);
    }
    sliderUndoTimerRef.current = window.setTimeout(() => {
      if (sliderUndoSnapshotRef.current) {
        const snap = sliderUndoSnapshotRef.current;
        sliderUndoSnapshotRef.current = null;
        if (snap.aislamientoPct !== clamped) {
          pushUndoSnapshot(snap);
        }
      }
      sliderUndoTimerRef.current = null;
    }, 350);

    const nextVentanas = aplicarLimpiezaInstantanea(
      ventanasPasaje,
      spectralCache,
      clamped,
      modoEspectralActivo,
    );
    const nextMask = nextVentanas.map((v) => v.activa !== false);
    estadoRef.current.needsSpatialRecalc = true;
    setAislamientoPct(clamped);
    setActiveMask(nextMask);
    if (clamped > 0 && audioBuffer) {
      setEscucharFiltrado(true);
    }
  };

  const handleToggleNodoIndividual = (idx: number) => {
    if (idx < 0 || idx >= ventanasPasaje.length) return;
    setNodoSeleccionadoIdx(idx);
    const vSel = ventanasPasaje[idx];
    if (vSel) {
      setCapaEditNodos(vSel.capa);
      setEspecieEditComun(vSel.etiqueta ?? '');
      setEspecieEditCientifica(vSel.especieCientifica ?? '');
      setObjetivoEdicionNodos('seleccionado');
    }
    const prevMask = [...activeMask];
    const nextMask = [...activeMask];
    nextMask[idx] = !prevMask[idx];
    pushUndoSnapshot({ activeMask: prevMask, aislamientoPct });
    setActiveMask(nextMask);
    if (audioBuffer && (nextMask.some((a) => !a) || aislamientoPct > 0)) {
      setEscucharFiltrado(true);
    }
  };

  const handleCommitMascaraEspacial = (preMask: boolean[], nextMask: boolean[]) => {
    if (mascarasIguales(preMask, nextMask)) return;
    pushUndoSnapshot({ activeMask: preMask, aislamientoPct });
    setActiveMask(nextMask);
    if (audioBuffer && (nextMask.some((a) => !a) || aislamientoPct > 0)) {
      setEscucharFiltrado(true);
    }
  };

  callbacksEdicionRef.current.onToggleNode = handleToggleNodoIndividual;
  callbacksEdicionRef.current.onCommitMask = handleCommitMascaraEspacial;

  const handleDeshacer = () => {
    if (undoHistory.length === 0) return;
    const prev = undoHistory[undoHistory.length - 1];
    setUndoHistory((h) => h.slice(0, -1));
    if (prev.ventanas) {
      setVentanasPasaje(prev.ventanas);
      estadoRef.current.needsSpatialRecalc = true;
    }
    if (prev.aislamientoPct !== aislamientoPct) {
      estadoRef.current.needsSpatialRecalc = true;
    }
    setAislamientoPct(prev.aislamientoPct);
    setActiveMask(prev.activeMask);
    if (prev.aislamientoPct === 0 && prev.activeMask.every(Boolean)) {
      setEscucharFiltrado(false);
    } else if (audioBuffer) {
      setEscucharFiltrado(true);
    }
  };

  const handleRestaurarTodo = () => {
    if (!hayCambiosLimpieza) return;
    pushUndoSnapshot({ activeMask: [...activeMask], aislamientoPct, ventanas: [...ventanasPasaje] });
    const fullMask = ventanasPasaje.map(() => true);
    estadoRef.current.needsSpatialRecalc = true;
    setAislamientoPct(0);
    setActiveMask(fullMask);
    setTrimInicio(0);
    setTrimFin(pasaje.duracionSeg);
    setEscucharFiltrado(false);
    if (audioBuffer) {
      spectralBaseBufferRef.current = audioBuffer;
      spectralBasePctRef.current = 0;
      filteredBufferRef.current = audioBuffer;
      if (webAudioClockRef.current.active) {
        void iniciarWebAudioDesde(obtenerTiempoActualExacto(), audioBuffer);
      }
    }
  };

  const handleAplicarRecorteTemporal = () => {
    if (!adminAutenticado) return;
    const ini = THREE.MathUtils.clamp(trimInicio, 0, pasaje.duracionSeg);
    const fin = THREE.MathUtils.clamp(trimFin, Math.min(pasaje.duracionSeg, ini + 0.2), pasaje.duracionSeg);
    pushUndoSnapshot({ activeMask: [...activeMask], aislamientoPct });
    const nextMask = ventanasPasaje.map((v, i) =>
      activeMask[i] !== false && v.tCentro >= ini && v.tCentro <= fin,
    );
    estadoRef.current.needsSpatialRecalc = true;
    setActiveMask(nextMask);
    if (audioBuffer) {
      setEscucharFiltrado(true);
    }
    setMensajeGuardado(`Recorte temporal aplicado (${ini.toFixed(1)}s – ${fin.toFixed(1)}s).`);
  };

  const handleAplicarEdicionNodos = () => {
    if (!adminAutenticado) return;
    pushUndoSnapshot({
      activeMask: [...activeMask],
      aislamientoPct,
      ventanas: ventanasPasaje.map((v) => ({ ...v })),
    });
    const etiquetaTrim = especieEditComun.trim();
    const cientificaTrim = especieEditCientifica.trim();
    const nextVentanas = ventanasPasaje.map((v, idx) => {
      const aplica =
        objetivoEdicionNodos === 'seleccionado'
          ? nodoSeleccionadoIdx !== null && idx === nodoSeleccionadoIdx
          : activeMask[idx] !== false && (capaFiltro === 'todas' || v.capa === capaFiltro);
      if (!aplica) return v;
      return {
        ...v,
        capa: capaEditNodos,
        etiqueta: etiquetaTrim ? etiquetaTrim : undefined,
        especieCientifica: etiquetaTrim && cientificaTrim ? cientificaTrim : undefined,
      };
    });
    setVentanasPasaje(nextVentanas);
    estadoRef.current.needsMaskVisualSync = true;
    setMensajeGuardado(
      objetivoEdicionNodos === 'seleccionado' && nodoSeleccionadoIdx !== null
        ? `Nodo #${nodoSeleccionadoIdx + 1} actualizado.`
        : 'Nodos activos actualizados.',
    );
  };

  const handleToggleEscucharFiltrado = async () => {
    if (!audioBuffer) return;
    if (escucharFiltrado) {
      setEscucharFiltrado(false);
      if (webAudioClockRef.current.active) {
        await iniciarWebAudioDesde(obtenerTiempoActualExacto(), audioBuffer);
      }
      return;
    }

    const tieneSilenciados = activeMask.some((a) => !a);
    const targetPct = aislamientoPct === 0 && !tieneSilenciados ? 30 : aislamientoPct;
    if (aislamientoPct === 0 && !tieneSilenciados) {
      const nextVentanas = aplicarLimpiezaInstantanea(ventanasPasaje, spectralCache, targetPct);
      estadoRef.current.needsSpatialRecalc = true;
      setAislamientoPct(targetPct);
      setActiveMask(nextVentanas.map((v) => v.activa !== false));
    }
    setEscucharFiltrado(true);

    let baseBuf = audioBuffer;
    if (targetPct > 0) {
      if (spectralBasePctRef.current === targetPct && spectralBaseBufferRef.current) {
        baseBuf = spectralBaseBufferRef.current;
      } else {
        const jobId = ++filterJobIdRef.current;
        setProcesandoAudioFiltro(true);
        try {
          baseBuf = await generarAudioLimpioBuffer(audioBuffer, targetPct);
          if (filterJobIdRef.current !== jobId) return;
          spectralBaseBufferRef.current = baseBuf;
          spectralBasePctRef.current = targetPct;
        } finally {
          if (filterJobIdRef.current === jobId) {
            setProcesandoAudioFiltro(false);
          }
        }
      }
    }

    const maskToApply =
      aislamientoPct === 0 && !tieneSilenciados
        ? aplicarLimpiezaInstantanea(ventanasPasaje, spectralCache, targetPct).map(
            (v) => v.activa !== false,
          )
        : activeMask;
    const masked = maskToApply.some((a) => !a)
      ? aplicarMascaraVentanasAlBuffer(baseBuf, ventanasBaseLimpieza, maskToApply)
      : baseBuf;
    filteredBufferRef.current = masked;
    if (webAudioClockRef.current.active) {
      await iniciarWebAudioDesde(obtenerTiempoActualExacto(), masked);
    }
  };

  const togglePlay = () => {
    if (audioBuffer) {
      const wa = webAudioClockRef.current;
      if (wa.active && audioCtxRef.current) {
        const exactT = obtenerTiempoActualExacto();
        detenerFuenteWebAudio();
        wa.pausedAt = exactT;
        estadoRef.current.tiempoActual = exactT;
        estadoRef.current.reproduciendoAislada = false;
        setReproduciendoAislada(false);
        setTiempoActual(exactT);
        setReproduciendo(false);
      } else {
        estadoRef.current.reproduciendoAislada = false;
        setReproduciendoAislada(false);
        void iniciarWebAudioDesde(wa.pausedAt);
      }
      return;
    }

    const audioEl = audioRef.current;
    if (audioEl && audioUrl) {
      if (audioEl.paused) {
        audioEl.play().catch(() => {});
        setReproduciendo(true);
      } else {
        audioEl.pause();
        setReproduciendo(false);
      }
    } else {
      setReproduciendo((prev) => !prev);
    }
  };

  const handleSeek = (t: number) => {
    estadoRef.current.reproduciendoAislada = false;
    setReproduciendoAislada(false);
    if (audioBuffer) {
      const dur = Math.max(0.1, audioBuffer.duration);
      const clamped = THREE.MathUtils.clamp(t, 0, dur);
      webAudioClockRef.current.pausedAt = clamped;
      estadoRef.current.tiempoActual = clamped;
      setTiempoActual(clamped);
      if (webAudioClockRef.current.active) {
        void iniciarWebAudioDesde(clamped);
      }
      return;
    }

    const audioEl = audioRef.current;
    if (audioEl && audioUrl) {
      audioEl.currentTime = t;
      htmlClockRef.current.anchorAudioTime = t;
      htmlClockRef.current.anchorPerfMs = performance.now();
    }
    estadoRef.current.tiempoActual = t;
    setTiempoActual(t);
  };

  const construirPasajeMatematicoActual = (): PasajeJSON => {
    const puntosActuales =
      puntos3DRef.current.length === ventanasActivas.length
        ? puntos3DRef.current
        : proyectarPuntosEsfera360(ventanasActivas);
    const pasajeConMeta: PasajeJSON = {
      ...pasaje,
      titulo: tituloEditado.trim() || pasaje.titulo,
      localidad: localidadEditada.trim() || pasaje.localidad,
      descripcion: descripcionEditada.trim() || pasaje.descripcion,
      modoEspectral: modoEspectralLocal,
      filtroGeografico,
    };
    const mat = construirMatematicaCompletaPasaje(pasajeConMeta, ventanasActivas, puntosActuales, {
      aislamientoPct,
      frecuenciaCorteHz: cutoffHz,
      radioMinEsfera: SPHERE_MIN_RADIUS,
      radioMaxEsfera: SPHERE_MAX_RADIUS,
    });
    return {
      ...mat,
      filtroGeografico,
      fichasEspecies: {
        ...pasaje.fichasEspecies,
        ...fichasOverrides,
      },
    };
  };

  const handleCambiarFiltroGeografico = async (nuevoFiltro: FiltroGeografico) => {
    const filtroNorm = normalizarFiltroGeografico(nuevoFiltro);
    setFiltroGeografico(filtroNorm);
    onCambiarFiltroGeografico?.(filtroNorm);
    if (esUltrasonico) return;

    setReanalizandoGeografia(true);
    setEstadoGeografiaMsg('Actualizando especies según región…');
    try {
      const territorioRef = territorios.find(
        (t) =>
          t.localidad.toLowerCase() === (localidadEditada || pasaje.localidad).toLowerCase(),
      );
      const res = await reclasificarVentanasConFiltroGeografico({
        pasajeId: pasaje.id,
        ventanas: ventanasPasaje,
        filtroGeografico: filtroNorm,
        audioBuffer,
        especiesReferencia: territorioRef?.especies ?? territorios[0]?.especies ?? [],
      });
      setVentanasPasaje(res.ventanas);
      const fichasMerged = { ...fichasOverrides, ...res.fichasEspecies };
      setFichasOverrides(fichasMerged);
      const nuevasDetectadas = detectarEspeciesEnPasaje(
        res.ventanas,
        pasaje.duracionSeg,
        fichasMerged,
      );
      if (especieAislada && !nuevasDetectadas.some((e) => e.nombreComun === especieAislada)) {
        setEspecieAislada(null);
        setReproduciendoAislada(false);
      }
      if (
        !especieSeleccionadaNombre ||
        !nuevasDetectadas.some((e) => e.nombreComun === especieSeleccionadaNombre)
      ) {
        setEspecieSeleccionadaNombre(nuevasDetectadas[0]?.nombreComun ?? null);
      }
      setEstadoGeografiaMsg(
        nuevasDetectadas.length > 0
          ? `${nuevasDetectadas.length} ${
              nuevasDetectadas.length === 1 ? 'especie detectada' : 'especies detectadas'
            } en esta región`
          : 'Sin coincidencias en la región elegida',
      );
    } catch (err) {
      setEstadoGeografiaMsg(
        err instanceof Error ? err.message : 'No se pudo re-clasificar la región.',
      );
    } finally {
      setReanalizandoGeografia(false);
    }
  };

  const obtenerBufferLimpioActual = async (): Promise<AudioBuffer | null> => {
    if (!audioBuffer) return null;
    let baseBuf: AudioBuffer;
    if (aislamientoPct <= 0) {
      baseBuf = audioBuffer;
    } else if (spectralBasePctRef.current === aislamientoPct && spectralBaseBufferRef.current) {
      baseBuf = spectralBaseBufferRef.current;
    } else {
      baseBuf = await generarAudioLimpioBuffer(audioBuffer, aislamientoPct);
      spectralBaseBufferRef.current = baseBuf;
      spectralBasePctRef.current = aislamientoPct;
    }

    return activeMask.some((a) => !a)
      ? aplicarMascaraVentanasAlBuffer(baseBuf, ventanasBaseLimpieza, activeMask)
      : baseBuf;
  };

  const handleGuardarCambiosPasaje = async () => {
    if (!adminAutenticado || !onGuardarEdicionPasaje || guardandoEdicion) return;
    setGuardandoEdicion(true);
    setMensajeGuardado(null);
    try {
      const pasajeEditado = construirPasajeMatematicoActual();
      const bufferLimpio = await obtenerBufferLimpioActual();
      const msg = await onGuardarEdicionPasaje(pasajeEditado, bufferLimpio);
      setMensajeGuardado(typeof msg === 'string' && msg ? msg : 'Cambios guardados en el catálogo.');
    } catch (err) {
      setMensajeGuardado(
        err instanceof Error ? err.message : 'No se pudieron guardar los cambios del pasaje.',
      );
    } finally {
      setGuardandoEdicion(false);
    }
  };

  const handleToggleAislarEspecie = (nombreComun: string) => {
    if (especieAislada === nombreComun) {
      if (reproduciendoAislada) {
        detenerFuenteWebAudio();
        estadoRef.current.reproduciendoAislada = false;
        setReproduciendoAislada(false);
        setReproduciendo(false);
      }
      setEspecieAislada(null);
      return;
    }
    setEspecieAislada(nombreComun);
    setEspecieSeleccionadaNombre(nombreComun);
  };

  const handleEscucharSoloEspecie = async (resumen: EspecieDetectadaResumen) => {
    setEspecieAislada(resumen.nombreComun);
    setEspecieSeleccionadaNombre(resumen.nombreComun);

    if (
      reproduciendoAislada &&
      especieAislada === resumen.nombreComun &&
      webAudioClockRef.current.active
    ) {
      detenerFuenteWebAudio();
      estadoRef.current.reproduciendoAislada = false;
      setReproduciendoAislada(false);
      setReproduciendo(false);
      return;
    }

    if (!audioBuffer) {
      const inicio = resumen.segmentos[0]?.tInicio ?? 0;
      handleSeek(inicio);
      setReproduciendo(true);
      return;
    }

    const { audioBuffer: extractedBuf, timelineMap } = extraerAudioEspecieBuffer(
      audioBuffer,
      resumen.segmentos,
      0.015,
    );
    estadoRef.current.isolatedTimelineMap = timelineMap;
    estadoRef.current.reproduciendoAislada = true;
    setReproduciendoAislada(true);
    await iniciarWebAudioDesde(0, extractedBuf);
  };

  const handleDescargarAudioEspecie = async (resumen: EspecieDetectadaResumen) => {
    if (!audioBuffer || exportandoEspecie) return;
    setExportandoEspecie(resumen.nombreComun);
    try {
      const { audioBuffer: extractedBuf } = extraerAudioEspecieBuffer(
        audioBuffer,
        resumen.segmentos,
        0.015,
      );
      const baseName = `${sanitizarNombreArchivo(resumen.ficha.nombreComun)}_limpio`;
      if (formatoExport === 'wav') {
        dispararDescargaBlob(codificarAudioBufferWav(extractedBuf), `${baseName}.wav`);
      } else if (formatoExport === 'mp3') {
        dispararDescargaBlob(await codificarAudioBufferMp3(extractedBuf), `${baseName}.mp3`);
      } else {
        const { blob, extension } = await codificarAudioBufferOgg(extractedBuf);
        dispararDescargaBlob(blob, `${baseName}.${extension}`);
      }
    } finally {
      setExportandoEspecie(null);
    }
  };

  const handleExportarNubeEspecie = (resumen: EspecieDetectadaResumen) => {
    const timelineMap = audioBuffer
      ? extraerAudioEspecieBuffer(audioBuffer, resumen.segmentos, 0.015).timelineMap
      : undefined;
    const especiePasajeBase = construirPasajeIndividualEspecie(pasaje, resumen, timelineMap);
    const ptsEspecie = proyectarPuntosEsfera360(especiePasajeBase.ventanas);
    const especieMat = construirMatematicaCompletaPasaje(
      especiePasajeBase,
      especiePasajeBase.ventanas,
      ptsEspecie,
      {
        aislamientoPct,
        frecuenciaCorteHz: cutoffHz,
        radioMinEsfera: SPHERE_MIN_RADIUS,
        radioMaxEsfera: SPHERE_MAX_RADIUS,
      },
    );
    const slug = sanitizarNombreArchivo(resumen.ficha.nombreComun);
    const jsonBlob = new Blob([JSON.stringify(especieMat, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    dispararDescargaBlob(jsonBlob, `${slug}_puntos.json`);

    const csv = generarCsvMatematicaPuntos(especieMat);
    const csvBlob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    dispararDescargaBlob(csvBlob, `${slug}_puntos.csv`);
  };

  const handleGuardarEspecieEnNube = (resumen: EspecieDetectadaResumen) => {
    if (!onAbrirPublicarR2) return;
    const extracted = audioBuffer
      ? extraerAudioEspecieBuffer(audioBuffer, resumen.segmentos, 0.015)
      : null;
    const especiePasajeBase = construirPasajeIndividualEspecie(
      pasaje,
      resumen,
      extracted?.timelineMap,
    );
    const ptsEspecie = proyectarPuntosEsfera360(especiePasajeBase.ventanas);
    const especieMat = construirMatematicaCompletaPasaje(
      especiePasajeBase,
      especiePasajeBase.ventanas,
      ptsEspecie,
      {
        aislamientoPct,
        frecuenciaCorteHz: cutoffHz,
        radioMinEsfera: SPHERE_MIN_RADIUS,
        radioMaxEsfera: SPHERE_MAX_RADIUS,
      },
    );
    onAbrirPublicarR2(especieMat, extracted?.audioBuffer ?? null, {
      tipoRegistro: 'especie',
      especieNombre: resumen.ficha.nombreComun,
      especieCientifica: resumen.ficha.nombreCientifico,
      fichaEspecie: resumen.ficha,
    });
  };

  const handleGuardarEdicionFicha = (nombreOriginal: string, fichaActualizada: FichaEspecie) => {
    if (!adminAutenticado) return;
    setFichasOverrides((prev) => ({
      ...prev,
      [nombreOriginal]: fichaActualizada,
      [fichaActualizada.nombreComun]: fichaActualizada,
    }));
    setVentanasPasaje((prev) =>
      prev.map((v) =>
        v.etiqueta?.trim() === nombreOriginal
          ? {
              ...v,
              etiqueta: fichaActualizada.nombreComun,
              especieCientifica: fichaActualizada.nombreCientifico,
            }
          : v,
      ),
    );
    if (especieSeleccionadaNombre === nombreOriginal) {
      setEspecieSeleccionadaNombre(fichaActualizada.nombreComun);
    }
    if (especieAislada === nombreOriginal) {
      setEspecieAislada(fichaActualizada.nombreComun);
    }
  };

  const handleExportarJSON = () => {
    const pasajeCompleto = construirPasajeMatematicoActual();
    const jsonString = JSON.stringify(pasajeCompleto, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8' });
    dispararDescargaBlob(blob, `${pasaje.id || 'pasaje'}.json`);
  };

  const handleExportarMatematicaCSV = () => {
    const pasajeCompleto = construirPasajeMatematicoActual();
    const csv = generarCsvMatematicaPuntos(pasajeCompleto);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const nombreBase = sanitizarNombreArchivo(pasaje.titulo || pasaje.id);
    dispararDescargaBlob(blob, `${nombreBase}_matematica_puntos.csv`);
  };

  const handleDescargarAudioLimpio = async () => {
    if (!audioBuffer || exportandoAudio) return;
    setExportandoAudio(true);
    setProgresoExportAudio(0);

    try {
      let baseBuf: AudioBuffer;
      if (aislamientoPct <= 0) {
        baseBuf = audioBuffer;
      } else if (spectralBasePctRef.current === aislamientoPct && spectralBaseBufferRef.current) {
        baseBuf = spectralBaseBufferRef.current;
      } else {
        baseBuf = await generarAudioLimpioBuffer(audioBuffer, aislamientoPct);
        spectralBaseBufferRef.current = baseBuf;
        spectralBasePctRef.current = aislamientoPct;
      }

      const bufferLimpio = activeMask.some((a) => !a)
        ? aplicarMascaraVentanasAlBuffer(baseBuf, ventanasBaseLimpieza, activeMask)
        : baseBuf;
      filteredBufferRef.current = bufferLimpio;

      const nombreBase = `anida_limpio_${sanitizarNombreArchivo(pasaje.titulo || pasaje.id)}`;
      if (formatoExport === 'wav') {
        const blob = codificarAudioBufferWav(bufferLimpio);
        dispararDescargaBlob(blob, `${nombreBase}.wav`);
      } else if (formatoExport === 'mp3') {
        const blob = await codificarAudioBufferMp3(bufferLimpio, setProgresoExportAudio);
        dispararDescargaBlob(blob, `${nombreBase}.mp3`);
      } else {
        const { blob, extension } = await codificarAudioBufferOgg(bufferLimpio, setProgresoExportAudio);
        dispararDescargaBlob(blob, `${nombreBase}.${extension}`);
      }
    } finally {
      setExportandoAudio(false);
      setProgresoExportAudio(0);
    }
  };

  const handlePrepararPublicacionR2 = async () => {
    if (!onAbrirPublicarR2) return;
    const pasajeEditado = construirPasajeMatematicoActual();
    const bufferLimpio = await obtenerBufferLimpioActual();
    onAbrirPublicarR2(pasajeEditado, bufferLimpio);
  };

  const ventanaActual = useMemo(() => {
    if (!ventanasActivas.length) return null;
    const idx = buscarIndiceMasCercano(ventanasActivas, tiempoActual);
    return ventanasActivas[idx];
  }, [ventanasActivas, tiempoActual]);

  const especieEnCantoActivo = useMemo(() => {
    const etActiva = etiquetasVisibles.find((e) => e.esActiva)?.especie;
    return etActiva || ventanaActual?.etiqueta || null;
  }, [etiquetasVisibles, ventanaActual]);

  const resumenFichaActiva = useMemo(() => {
    if (especieAisladaResumen) return especieAisladaResumen;
    if (especieSeleccionadaNombre) {
      return especiesDetectadas.find((e) => e.nombreComun === especieSeleccionadaNombre) ?? null;
    }
    if (especieEnCantoActivo) {
      return especiesDetectadas.find((e) => e.nombreComun === especieEnCantoActivo) ?? null;
    }
    return especiesDetectadas[0] ?? null;
  }, [especieAisladaResumen, especieSeleccionadaNombre, especieEnCantoActivo, especiesDetectadas]);

  const fichaActiva = useMemo(() => {
    if (resumenFichaActiva) return resumenFichaActiva.ficha;
    if (especieSeleccionadaNombre) {
      return buscarFichaEspecie(especieSeleccionadaNombre, fichasOverrides, ventanaActual?.centroideHz);
    }
    if (especieEnCantoActivo) {
      return buscarFichaEspecie(
        especieEnCantoActivo,
        fichasOverrides,
        ventanaActual?.centroideHz,
        ventanaActual?.especieCientifica,
      );
    }
    return pasaje.especiePrincipal ?? null;
  }, [
    resumenFichaActiva,
    especieSeleccionadaNombre,
    especieEnCantoActivo,
    fichasOverrides,
    ventanaActual,
    pasaje.especiePrincipal,
  ]);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-gradient-to-b from-[#1b362d] to-[#0c1914] text-[#f7f4eb]">
      {/* Respaldo <audio> con reloj de alta precisión solo cuando no hay AudioBuffer directo */}
      {!audioBuffer && audioUrl && (
        <audio
          ref={audioRef}
          src={audioUrl}
          onPlay={(e) => {
            const el = e.currentTarget;
            htmlClockRef.current.playing = true;
            htmlClockRef.current.ready = el.readyState >= 3;
            htmlClockRef.current.anchorAudioTime = el.currentTime;
            htmlClockRef.current.anchorPerfMs = performance.now();
            setReproduciendo(true);
          }}
          onPlaying={(e) => {
            const el = e.currentTarget;
            htmlClockRef.current.playing = true;
            htmlClockRef.current.ready = true;
            htmlClockRef.current.anchorAudioTime = el.currentTime;
            htmlClockRef.current.anchorPerfMs = performance.now();
            setReproduciendo(true);
          }}
          onSeeked={(e) => {
            htmlClockRef.current.anchorAudioTime = e.currentTarget.currentTime;
            htmlClockRef.current.anchorPerfMs = performance.now();
          }}
          onEnded={() => {
            htmlClockRef.current.playing = false;
            htmlClockRef.current.ready = false;
            setReproduciendo(false);
          }}
          onPause={() => {
            htmlClockRef.current.playing = false;
            htmlClockRef.current.ready = false;
            setReproduciendo(false);
          }}
        />
      )}

      {/* Lienzo WebGL del Espacio de Timbre 3D */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full cursor-grab active:cursor-grabbing" />

      {/* Superposición SVG de Lazo de Aislamiento a mano alzada */}
      {lassoPoints.length >= 2 && (
        <svg className="pointer-events-none fixed inset-0 z-10 h-full w-full" aria-hidden="true">
          <polygon
            points={lassoPoints.map((p) => `${p.x},${p.y}`).join(' ')}
            fill="rgba(200, 166, 66, 0.12)"
            stroke="#c8a642"
            strokeWidth="1.75"
            strokeDasharray="6 4"
          />
          <line
            x1={lassoPoints[lassoPoints.length - 1].x}
            y1={lassoPoints[lassoPoints.length - 1].y}
            x2={lassoPoints[0].x}
            y2={lassoPoints[0].y}
            stroke="#f7f4eb"
            strokeOpacity="0.65"
            strokeWidth="1.25"
            strokeDasharray="4 4"
          />
        </svg>
      )}

      {/* Respaldo elegante si WebGL se suspende */}
      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0c1914] p-8 text-center">
          <div className="max-w-md border border-[#c8a642]/35 bg-[#1b362d]/80 p-6">
            <h2 className="font-editorial text-2xl text-[#f7f4eb]">
              Contexto gráfico 3D en pausa
            </h2>
            <p className="mt-2 text-sm text-[#8ba89c]">
              El navegador suspendió temporalmente WebGL. Puedes continuar escuchando el pasaje o
              regresar al catálogo.
            </p>
          </div>
        </div>
      )}

      {/* Etiquetas de ejes matemáticos, especies y tooltip de micro-punto */}
      <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
        {!modoContemplacion &&
          ejesVisibles.map((ej) => (
            <div
              key={ej.id}
              style={{
                transform: `translate3d(${ej.x}px, ${ej.y}px, 0) translate(-50%, -50%)`,
                opacity: ej.opacidad,
              }}
              className="absolute left-0 top-0"
            >
              <div className="border-l-2 border-[#c8a642]/70 bg-[#0c1914]/72 px-2.5 py-1">
                <p className="text-[11px] font-medium tracking-wide text-[#f7f4eb] whitespace-nowrap">
                  {ej.titulo}
                </p>
                <p className="text-[10px] text-[#8ba89c] whitespace-nowrap">{ej.subtitulo}</p>
              </div>
            </div>
          ))}

        {mostrarNombres3D &&
          etiquetasVisibles.map((et) => (
            <button
              key={et.id}
              type="button"
              onClick={() => {
                setEspecieSeleccionadaNombre(et.especie);
                setMostrarFicha(true);
              }}
              style={{
                transform: `translate3d(${et.x}px, ${et.y}px, 0) translate(-50%, -120%)`,
                opacity: et.opacidad,
              }}
              className="pointer-events-auto absolute left-0 top-0 text-left cursor-pointer"
            >
              <div
                className={`border px-3 py-1.5 transition-colors hover:border-[#c8a642] ${
                  et.esActiva
                    ? 'border-[#c8a642]/85 bg-[#0c1914]/94'
                    : 'border-[#f7f4eb]/18 bg-[#0c1914]/82'
                }`}
              >
                <p className="font-editorial text-base leading-tight text-[#f7f4eb] whitespace-nowrap">
                  {et.especie}
                </p>
                {et.especieCientifica && (
                  <p className="font-editorial italic text-xs text-[#c8a642] whitespace-nowrap">
                    {et.especieCientifica}
                  </p>
                )}
              </div>
            </button>
          ))}

        {tooltipNodo && (
          <div
            style={{
              transform: `translate3d(${tooltipNodo.x}px, ${tooltipNodo.y}px, 0) translate(-50%, -125%)`,
            }}
            className="absolute left-0 top-0"
          >
            <div className="border border-[#c8a642]/85 bg-[#0c1914]/94 px-3.5 py-2 shadow-xl">
              {tooltipNodo.especie && (
                <div className="mb-1">
                  <p className="font-editorial text-base leading-tight text-[#f7f4eb] whitespace-nowrap">
                    {tooltipNodo.especie}
                  </p>
                  {tooltipNodo.especieCientifica && (
                    <p className="font-editorial italic text-xs text-[#c8a642] whitespace-nowrap">
                      {tooltipNodo.especieCientifica}
                    </p>
                  )}
                </div>
              )}
              <div className="flex items-center gap-2 text-[11px] text-[#f7f4eb]/90 tabular-nums whitespace-nowrap">
                <span className="text-[#c8a642]">t = {tooltipNodo.tCentro.toFixed(2)} s</span>
                <span aria-hidden="true">·</span>
                <span>{tooltipNodo.centroideHz} Hz</span>
                <span aria-hidden="true">·</span>
                <span className={tooltipNodo.activa ? 'text-[#f7f4eb]' : 'text-[#8ba89c]'}>
                  {tooltipNodo.activa ? 'Activo' : 'Silenciado'}
                </span>
              </div>
              <div className="mt-0.5 text-[10px] text-[#8ba89c] tabular-nums whitespace-nowrap">
                Amp {tooltipNodo.amplitud.toFixed(2)} · Disp {tooltipNodo.dispersionHz} Hz · Flujo{' '}
                {tooltipNodo.flujoEspectral}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Cabecera flotante superior con Selector de Modos de Limpieza Bioacústica */}
      <header
        className={`fixed left-5 top-5 right-5 z-20 flex flex-wrap items-start justify-between gap-3 pointer-events-none transition-all duration-300 ${
          modoContemplacion ? '-translate-y-8 opacity-0' : 'translate-y-0 opacity-100'
        }`}
      >
        <div className="pointer-events-auto border border-[#f7f4eb]/14 bg-[#0c1914]/86 px-4 py-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center rounded-sm bg-[#f7f4eb] px-2 py-0.5 shadow-sm">
              <LogoAnida
                className="h-6 w-auto object-contain"
                onAbrirAdmin={onAbrirAdmin}
              />
            </div>
              <button
                type="button"
                onClick={onVolverCatalogo}
                className="inline-flex items-center gap-1.5 text-xs text-[#8ba89c] transition-colors hover:text-[#f7f4eb] cursor-pointer whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>
                  {esEstudio
                    ? 'Estudio Acústico'
                    : esUltrasonico
                      ? 'Espectro Ultrasónico'
                      : 'Paisajes Sonoros'}
                </span>
              </button>
              <span className="text-[#f7f4eb]/25" aria-hidden="true">
                /
              </span>
              <span className="text-xs text-[#c8a642] whitespace-nowrap">{localidadEditada}</span>
            </div>

            <h1 className="mt-1 font-editorial text-2xl font-semibold text-[#f7f4eb] leading-tight">
              {tituloEditado}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#8ba89c] tabular-nums">
              <span>
                {nodosActivosCount}/{ventanasPasaje.length} nodos activos
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {ventanaActual
                  ? esUltrasonico
                    ? `${(ventanaActual.centroideHz / 1000).toFixed(1)} kHz`
                    : `${ventanaActual.centroideHz} Hz`
                  : `${(pasaje.sampleRate / 1000).toFixed(0)} kHz`}
              </span>
              {ventanaActual?.dispersionHz !== undefined && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>σ {ventanaActual.dispersionHz} Hz</span>
                </>
              )}
            </div>

            {adminAutenticado && (
              <div className="mt-2.5 pt-2 border-t border-[#f7f4eb]/12 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditorAbierto((prev) => !prev)}
                  aria-expanded={editorAbierto}
                  className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    editorAbierto
                      ? 'border-[#c8a642] bg-[#c8a642] text-[#0c1914]'
                      : 'border-[#c8a642]/55 bg-[#1b362d]/85 text-[#f7f4eb] hover:border-[#c8a642]'
                  }`}
                >
                  <Pencil className="h-3 w-3" />
                  <span>{editorAbierto ? 'Cerrar editor' : 'Editar paisaje'}</span>
                </button>

                {onAbrirBitacora && (
                  <button
                    type="button"
                    onClick={onAbrirBitacora}
                    className="inline-flex items-center gap-1.5 border border-[#c8a642]/70 bg-[#1b362d]/90 px-2.5 py-1 text-[11px] font-medium text-[#f7f4eb] transition-colors hover:bg-[#c8a642] hover:text-[#0c1914] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <BookOpen className="h-3 w-3 text-[#c8a642]" />
                    <span>Bitácora I+D y Manuales</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {adminAutenticado && editorAbierto && !modoContemplacion && (
            <aside
              aria-label="Editor completo del pasaje sonoro"
              className="pointer-events-auto fixed left-5 top-44 z-30 max-h-[calc(100vh-18rem)] w-[min(370px,calc(100vw-2.5rem))] overflow-y-auto border border-[#c8a642]/55 bg-[#0c1914]/96 p-4 text-xs text-[#f7f4eb] shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-[#f7f4eb]/12 pb-2">
                <span className="font-editorial text-lg font-semibold text-[#c8a642]">
                  Edición Completa del Pasaje
                </span>
                <button
                  type="button"
                  onClick={() => setEditorAbierto(false)}
                  aria-label="Cerrar editor del pasaje"
                  className="p-1 text-[#8ba89c] hover:text-[#f7f4eb] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {mensajeGuardado && (
                <div className="border border-[#c8a642]/50 bg-[#1b362d]/80 px-3 py-2 text-[11px] text-[#feca57]">
                  {mensajeGuardado}
                </div>
              )}

              {/* Metadatos del Pasaje */}
              <div className="space-y-2.5">
                <p className="text-[10px] uppercase tracking-widest text-[#8ba89c]">
                  Metadatos y Espectro
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-[#8ba89c] mb-1">Título</label>
                    <input
                      type="text"
                      value={tituloEditado}
                      onChange={(e) => setTituloEditado(e.target.value)}
                      className="w-full border border-[#f7f4eb]/20 bg-[#1b362d]/75 px-2.5 py-1.5 text-xs text-[#f7f4eb] focus:border-[#c8a642] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-[#8ba89c] mb-1">Localidad</label>
                    <input
                      type="text"
                      list="boveda-localidades-edit"
                      value={localidadEditada}
                      onChange={(e) => setLocalidadEditada(e.target.value)}
                      className="w-full border border-[#f7f4eb]/20 bg-[#1b362d]/75 px-2.5 py-1.5 text-xs text-[#f7f4eb] focus:border-[#c8a642] focus:outline-none"
                    />
                    <datalist id="boveda-localidades-edit">
                      {territorios.map((t) => (
                        <option key={t.id} value={t.localidad} />
                      ))}
                    </datalist>
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] text-[#8ba89c] mb-1">
                    Descripción territorial y bioacústica
                  </label>
                  <textarea
                    rows={2}
                    value={descripcionEditada}
                    onChange={(e) => setDescripcionEditada(e.target.value)}
                    className="w-full border border-[#f7f4eb]/20 bg-[#1b362d]/75 px-2.5 py-1.5 text-xs text-[#f7f4eb] focus:border-[#c8a642] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'audible', label: 'Audible (20Hz–20kHz)' },
                      { id: 'ultrasonico', label: 'Ultrasónico (20–96kHz)' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setModoEspectralLocal(opt.id)}
                      className={`border px-2 py-1.5 text-[11px] transition-colors cursor-pointer ${
                        modoEspectralLocal === opt.id
                          ? 'border-[#c8a642] bg-[#c8a642] text-[#0c1914] font-medium'
                          : 'border-[#f7f4eb]/20 bg-[#1b362d]/50 text-[#f7f4eb]/80'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Recorte temporal */}
              <div className="space-y-2 border-t border-[#f7f4eb]/12 pt-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-widest text-[#8ba89c]">
                    <Scissors className="h-3 w-3 text-[#c8a642]" />
                    <span>Recorte temporal (s)</span>
                  </span>
                  <span className="font-mono text-[10px] text-[#feca57] tabular-nums">
                    {trimInicio.toFixed(1)}s – {trimFin.toFixed(1)}s
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-[#8ba89c] mb-0.5">Inicio (s)</label>
                    <input
                      type="number"
                      min={0}
                      max={Math.max(0, trimFin - 0.2)}
                      step={0.1}
                      value={Number(trimInicio.toFixed(1))}
                      onChange={(e) => setTrimInicio(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full border border-[#f7f4eb]/20 bg-[#1b362d]/75 px-2 py-1 text-xs tabular-nums focus:border-[#c8a642] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-[#8ba89c] mb-0.5">Fin (s)</label>
                    <input
                      type="number"
                      min={Math.min(pasaje.duracionSeg, trimInicio + 0.2)}
                      max={pasaje.duracionSeg}
                      step={0.1}
                      value={Number(trimFin.toFixed(1))}
                      onChange={(e) =>
                        setTrimFin(Math.min(pasaje.duracionSeg, Number(e.target.value) || pasaje.duracionSeg))
                      }
                      className="w-full border border-[#f7f4eb]/20 bg-[#1b362d]/75 px-2 py-1 text-xs tabular-nums focus:border-[#c8a642] focus:outline-none"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleAplicarRecorteTemporal}
                  className="w-full border border-[#c8a642]/50 bg-[#1b362d]/70 px-3 py-1.5 text-[11px] font-medium text-[#f7f4eb] hover:border-[#c8a642] cursor-pointer"
                >
                  Silenciar fuera del rango temporal
                </button>
              </div>

              {/* Edición de Capas y Especies en Nodos */}
              <div className="space-y-2 border-t border-[#f7f4eb]/12 pt-3">
                <p className="text-[10px] uppercase tracking-widest text-[#8ba89c]">
                  Clasificación de Nodos 3D
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setObjetivoEdicionNodos('activos')}
                    className={`border px-2 py-1 text-[11px] cursor-pointer ${
                      objetivoEdicionNodos === 'activos'
                        ? 'border-[#c8a642] bg-[#1b362d] text-[#feca57]'
                        : 'border-[#f7f4eb]/15 text-[#8ba89c]'
                    }`}
                  >
                    Nodos activos ({nodosActivosCount})
                  </button>
                  <button
                    type="button"
                    disabled={nodoSeleccionadoIdx === null}
                    onClick={() => setObjetivoEdicionNodos('seleccionado')}
                    className={`border px-2 py-1 text-[11px] cursor-pointer disabled:opacity-40 ${
                      objetivoEdicionNodos === 'seleccionado'
                        ? 'border-[#c8a642] bg-[#1b362d] text-[#feca57]'
                        : 'border-[#f7f4eb]/15 text-[#8ba89c]'
                    }`}
                  >
                    {nodoSeleccionadoIdx !== null
                      ? `Nodo #${nodoSeleccionadoIdx + 1}`
                      : 'Clic en nodo'}
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {(['aves', 'bosque', 'atmosfera'] as const).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCapaEditNodos(c)}
                      className={`border px-2 py-1 text-[11px] capitalize cursor-pointer ${
                        capaEditNodos === c
                          ? 'border-[#c8a642] bg-[#c8a642] text-[#0c1914] font-medium'
                          : 'border-[#f7f4eb]/15 bg-[#1b362d]/50 text-[#f7f4eb]/80'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-[#8ba89c] mb-0.5">Especie común</label>
                    <input
                      type="text"
                      value={especieEditComun}
                      onChange={(e) => setEspecieEditComun(e.target.value)}
                      placeholder="Ej. Chercán"
                      className="w-full border border-[#f7f4eb]/20 bg-[#1b362d]/75 px-2 py-1 text-xs text-[#f7f4eb] focus:border-[#c8a642] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-[#8ba89c] mb-0.5">Nombre científico</label>
                    <input
                      type="text"
                      value={especieEditCientifica}
                      onChange={(e) => setEspecieEditCientifica(e.target.value)}
                      placeholder="Troglodytes aedon"
                      className="w-full border border-[#f7f4eb]/20 bg-[#1b362d]/75 px-2 py-1 text-xs italic text-[#f7f4eb] focus:border-[#c8a642] focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleAplicarEdicionNodos}
                  className="inline-flex w-full items-center justify-center gap-1.5 border border-[#c8a642]/50 bg-[#1b362d]/70 px-3 py-1.5 text-[11px] font-medium text-[#f7f4eb] hover:border-[#c8a642] cursor-pointer"
                >
                  <Check className="h-3 w-3 text-[#c8a642]" />
                  <span>Aplicar capa / etiqueta a nodos</span>
                </button>
              </div>

              {/* Guardado persistente */}
              {adminAutenticado && onGuardarEdicionPasaje && (
                <div className="border-t border-[#f7f4eb]/12 pt-3">
                  <button
                    type="button"
                    disabled={guardandoEdicion}
                    onClick={() => void handleGuardarCambiosPasaje()}
                    className="inline-flex w-full items-center justify-center gap-2 border border-[#c8a642] bg-[#c8a642] px-3 py-2 text-xs font-medium text-[#0c1914] hover:bg-[#d8b85b] disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>
                      {guardandoEdicion ? 'Guardando cambios…' : 'Guardar cambios del paisaje'}
                    </span>
                  </button>
                </div>
              )}
            </aside>
          )}

          {/* Selector de 4 Modos de Limpieza Bioacústica + Historial (Exclusivo de Estudio Acústico) */}
          {esEstudio && (
            <div className="pointer-events-auto flex flex-col items-center gap-1.5 border border-[#c8a642]/30 bg-[#0c1914]/88 px-3 py-2.5 shadow-xl">
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                <div
                  role="tablist"
                  aria-label="Modos de Limpieza Bioacústica"
                  className="flex flex-wrap items-center gap-1 border border-[#f7f4eb]/14 bg-[#1b362d]/60 p-0.5"
                >
                  {(
                    [
                      {
                        id: 'auto' as ModoLimpieza,
                        label: '1. Filtro Espectral',
                        Icon: SlidersHorizontal,
                        title: 'Ajuste automático con filtro pasa-altos y sustracción espectral',
                      },
                      {
                        id: 'seleccion' as ModoLimpieza,
                        label: '2. Selección (Clic)',
                        Icon: MousePointerClick,
                        title: 'Haz clic sobre cualquier nodo 3D para activar o silenciar',
                      },
                      {
                        id: 'pincel' as ModoLimpieza,
                        label: '3. Pincel 3D',
                        Icon: Eraser,
                        title: 'Arrastra el cursor esférico 3D para borrar puntos tocados',
                      },
                      {
                        id: 'lazo' as ModoLimpieza,
                        label: '4. Lazo',
                        Icon: Lasso,
                        title: 'Dibuja un polígono en pantalla para conservar solo su interior',
                      },
                    ] as const
                  ).map(({ id, label, Icon, title }) => {
                    const activo = modoLimpieza === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={activo}
                        title={title}
                        onClick={() => setModoLimpieza(id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                          activo
                            ? 'bg-[#c8a642] text-[#0c1914] font-medium'
                            : 'text-[#f7f4eb]/80 hover:bg-[#1b362d] hover:text-[#f7f4eb]'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleDeshacer}
                    disabled={undoHistory.length === 0}
                    title="Deshacer último cambio de limpieza (Ctrl+Z)"
                    className="inline-flex items-center gap-1 border border-[#f7f4eb]/20 bg-[#1b362d]/70 px-2.5 py-1.5 text-xs text-[#f7f4eb] transition-colors hover:border-[#c8a642] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                  >
                    <Undo2 className="h-3.5 w-3.5 text-[#c8a642]" />
                    <span>Deshacer (Ctrl+Z)</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleRestaurarTodo}
                    disabled={!hayCambiosLimpieza}
                    title="Reactivar todos los micro-nodos y restablecer el audio original"
                    className="inline-flex items-center gap-1 border border-[#f7f4eb]/20 bg-[#1b362d]/70 px-2.5 py-1.5 text-xs text-[#f7f4eb] transition-colors hover:border-[#c8a642] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="h-3.5 w-3.5 text-[#8ba89c]" />
                    <span>Restaurar Todo</span>
                  </button>
                </div>
              </div>

              {/* Sub-barra contextual del modo activo */}
              <div className="flex flex-wrap items-center justify-center gap-3 text-[11px] text-[#8ba89c]">
                {modoLimpieza === 'auto' && (
                  <span>
                    Usa el deslizador inferior «Aislamiento de Aves» como base espectral rápida.
                  </span>
                )}
                {modoLimpieza === 'seleccion' && (
                  <span>
                    Pasa el cursor para ver tiempo/Hz/estado · Clic izquierdo alterna nodo activo o
                    silenciado.
                  </span>
                )}
                {modoLimpieza === 'pincel' && (
                  <div className="flex flex-wrap items-center gap-3 text-[#f7f4eb]/85">
                    <label className="flex items-center gap-2 whitespace-nowrap">
                      <span className="text-[#c8a642]">Radio Pincel</span>
                      <input
                        type="range"
                        aria-label="Tamaño del pincel borrador 3D"
                        min={1.0}
                        max={12.0}
                        step={0.5}
                        value={brushRadius}
                        onChange={(e) => setBrushRadius(parseFloat(e.target.value))}
                        className="anida-slider w-28"
                      />
                      <span className="w-10 text-right tabular-nums text-[#f7f4eb]">
                        {brushRadius.toFixed(1)} u
                      </span>
                    </label>
                    <span className="text-[#8ba89c]">
                      Arrastra para apagar puntos · Clic derecho o rueda para orbitar/zoom.
                    </span>
                  </div>
                )}
                {modoLimpieza === 'lazo' && (
                  <span>
                    Traza un lazo cerrado alrededor del canto de interés; al soltar se silenciará el
                    exterior.
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Telemetría en tiempo real, controles orbitales y especies detectadas en columna lateral derecha con scroll fluido */}
          <div className="pointer-events-auto flex flex-col items-end gap-2 max-h-[calc(100vh-2rem)] overflow-y-auto overscroll-contain pr-1 pb-24 anida-scroll-dorado">
            <div className="flex shrink-0 items-stretch gap-3">
              <div className="flex flex-col items-end justify-between border border-[#c8a642]/30 bg-[#0c1914]/90 px-4 py-2.5 shadow-xl font-mono text-xs tabular-nums">
                <div className="flex items-center gap-2 text-[#8ba89c]">
                  <span className="text-[10px] uppercase tracking-wider text-[#c8a642]">
                    {esUltrasonico ? 'Espectro Ultrasónico' : 'Telemetría en Vivo'}
                  </span>
                </div>
                <div className="mt-1 flex flex-col items-end gap-0.5 text-[#f7f4eb]">
                  <div>
                    <span className="text-[#8ba89c]">Amplitud: </span>
                    <span className="text-[#feca57] font-semibold">
                      {(ventanaActual?.amplitud ?? ventanaActual?.actividadVocal ?? 0).toFixed(4)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#8ba89c]">Tiempo: </span>
                    <span className="text-[#f7f4eb]">{tiempoActual.toFixed(2)}s</span>
                  </div>
                  <div>
                    <span className="text-[#8ba89c]">Frec: </span>
                    <span className={esUltrasonico ? 'text-[#d946ef]' : 'text-[#00d2d3]'}>
                      {esUltrasonico
                        ? `${((ventanaActual?.centroideHz ?? 0) / 1000).toFixed(1)} kHz`
                        : `${ventanaActual?.centroideHz ?? 0} Hz`}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-col items-center justify-between border border-[#c8a642]/30 bg-[#0c1914]/90 px-2 py-2 shadow-xl">
                {esUltrasonico ? (
                  <>
                    <span className="text-[9px] font-mono text-[#f8fafc]">96k</span>
                    <div className="my-1 h-24 w-2.5 rounded-full bg-gradient-to-b from-[#f8fafc] via-[#d946ef] via-[#8b5cf6] to-[#6366f1] shadow-inner" />
                    <span className="text-[9px] font-mono text-[#6366f1]">20k</span>
                  </>
                ) : (
                  <>
                    <span className="text-[9px] font-mono text-[#feca57]">20k</span>
                    <div className="my-1 h-24 w-2.5 rounded-full bg-gradient-to-b from-[#ff9ff3] via-[#ff6b6b] via-[#feca57] via-[#00d2d3] to-[#2ecc71] shadow-inner" />
                    <span className="text-[9px] font-mono text-[#2ecc71]">20Hz</span>
                  </>
                )}
              </div>
            </div>

            {esUltrasonico && (
              <button
                type="button"
                onClick={() => void handleToggleRalentizado()}
                className={`flex shrink-0 items-center justify-between gap-3 border px-4 py-2 shadow-xl text-xs transition-colors cursor-pointer ${
                  ralentizadoActivo
                    ? 'border-[#d946ef] bg-[#2a1538]/95 text-[#f8fafc]'
                    : 'border-[#8b5cf6]/45 bg-[#0c1914]/94 text-[#f7f4eb] hover:border-[#d946ef]'
                }`}
              >
                <span className="inline-flex items-center gap-2 font-editorial font-medium">
                  <Gauge className="h-3.5 w-3.5 text-[#d946ef]" />
                  <span>Escucha Ralentizada (0.15x)</span>
                </span>
                <span className="font-mono text-[11px] text-[#d946ef]">
                  {ralentizadoActivo ? 'ACTIVA' : '1.0x'}
                </span>
              </button>
            )}

            {/* Pill flotante compacta de Rotación Orbital y Selector de Modos de Giro */}
            <div className="flex shrink-0 flex-wrap items-center gap-3 border border-[#c8a642]/35 bg-[#0c1914]/94 px-4 py-2.5 shadow-xl text-xs text-[#f7f4eb]">
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoOrbitActivo}
                    onChange={(e) => setAutoOrbitActivo(e.target.checked)}
                    className="rounded border-[#c8a642] bg-[#1b362d] text-[#c8a642] focus:ring-[#c8a642]"
                  />
                  <span className="font-editorial font-medium text-[#c8a642] whitespace-nowrap">Auto-Rotar</span>
                </label>

                {autoOrbitActivo && (
                  <div className="flex items-center gap-1.5 pl-2 border-l border-[#f7f4eb]/15">
                    <input
                      type="range"
                      aria-label="Velocidad de rotación orbital"
                      min={0.1}
                      max={10.0}
                      step={0.1}
                      value={autoOrbitVelocidad}
                      onChange={(e) => setAutoOrbitVelocidad(parseFloat(e.target.value))}
                      className="anida-slider w-16 sm:w-20"
                    />
                    <span className="w-7 text-right font-mono text-[11px] text-[#feca57] tabular-nums">
                      {autoOrbitVelocidad.toFixed(1)}
                    </span>
                  </div>
                )}
              </div>

              {autoOrbitActivo && (
                <div className="flex items-center gap-1 pl-2 border-l border-[#f7f4eb]/15">
                  {(
                    [
                      { id: 'orbital', label: 'Orbital' },
                      { id: 'predictivo', label: 'Predictivo' },
                      { id: 'inmersivo', label: 'Inmersivo' },
                    ] as const
                  ).map(({ id, label }) => {
                    const activo = modoGiro === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setModoGiro(id)}
                        className={`px-2 py-1 text-[11px] transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                          activo
                            ? 'bg-[#c8a642] text-[#0c1914] font-medium'
                            : 'text-[#f7f4eb]/75 hover:bg-[#1b362d] hover:text-[#f7f4eb]'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Slider minimalista de Estela / Lifetime */}
            <div className="flex shrink-0 items-center justify-between gap-3 border border-[#c8a642]/35 bg-[#0c1914]/94 px-4 py-2 shadow-xl text-xs text-[#f7f4eb]">
              <span className="font-editorial font-medium text-[#c8a642] whitespace-nowrap">Estela / Lifetime</span>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  aria-label="Duración de estela y decaimiento"
                  min={0.1}
                  max={5.0}
                  step={0.1}
                  value={estelaLifetime}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    setEstelaLifetime(val);
                    estelaLifetimeRef.current = val;
                    estadoRef.current.estelaLifetime = val;
                  }}
                  className="anida-slider w-20 sm:w-24"
                />
                <span className="w-8 text-right font-mono text-[11px] text-[#feca57] tabular-nums">
                  {estelaLifetime.toFixed(1)}s
                </span>
              </div>
            </div>

            {/* Controles elegibles de Visualización: Nombres en 3D y Ficha Característica */}
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setMostrarNombres3D((prev) => !prev)}
                aria-pressed={mostrarNombres3D}
                className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mostrarNombres3D
                    ? 'border-[#c8a642] bg-[#1b362d]/95 text-[#f7f4eb]'
                    : 'border-[#f7f4eb]/20 bg-[#0c1914]/94 text-[#8ba89c] hover:border-[#c8a642]/50 hover:text-[#f7f4eb]'
                }`}
              >
                <Tag className="h-3.5 w-3.5 text-[#c8a642]" />
                <span>Mostrar Nombres en 3D</span>
              </button>

              <button
                type="button"
                onClick={() => setMostrarFicha((prev) => !prev)}
                aria-pressed={mostrarFicha}
                className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mostrarFicha
                    ? 'border-[#c8a642] bg-[#1b362d]/95 text-[#f7f4eb]'
                    : 'border-[#f7f4eb]/20 bg-[#0c1914]/94 text-[#8ba89c] hover:border-[#c8a642]/50 hover:text-[#f7f4eb]'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5 text-[#c8a642]" />
                <span>Ficha Característica</span>
              </button>
            </div>

            {/* Selector Geográfico compacto (acordeón de una línea) para re-clasificación BirdNET V2.4 en vivo */}
            {esEstudio && !esUltrasonico && (
              <div className="w-[min(360px,calc(100vw-2.5rem))] shrink-0">
                <FiltroGeograficoSelector
                  tema="oscuro"
                  compacto
                  valor={filtroGeografico}
                  onChange={(nuevo) => void handleCambiarFiltroGeografico(nuevo)}
                  reanalizando={reanalizandoGeografia}
                  mensajeEstado={estadoGeografiaMsg}
                  onReanalizar={() => void handleCambiarFiltroGeografico(filtroGeografico)}
                />
              </div>
            )}

            {/* Panel lateral de Estudio: Especies Detectadas y Extracción Individual */}
            {esEstudio && especiesDetectadas.length > 0 && (
              <div className="w-[min(360px,calc(100vw-2.5rem))] shrink-0 border border-[#c8a642]/35 bg-[#0c1914]/94 text-[#f7f4eb] shadow-2xl">
                <button
                  type="button"
                  onClick={() => setMostrarPanelEspecies((prev) => !prev)}
                  className="flex w-full items-center justify-between gap-2 border-b border-[#f7f4eb]/10 px-3.5 py-2.5 text-left text-xs cursor-pointer hover:bg-[#1b362d]/45"
                >
                  <span className="inline-flex items-center gap-2 font-medium text-[#c8a642]">
                    <Feather className="h-3.5 w-3.5" />
                    <span>Especies Detectadas en este Pasaje ({especiesDetectadas.length})</span>
                  </span>
                  {mostrarPanelEspecies ? (
                    <ChevronUp className="h-4 w-4 text-[#8ba89c]" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-[#8ba89c]" />
                  )}
                </button>

                {mostrarPanelEspecies && (
                  <div className="divide-y divide-[#f7f4eb]/10">
                    {especiesDetectadas.map((esp) => {
                      const estaAislada = especieAislada === esp.nombreComun;
                      const sonandoEsta = estaAislada && reproduciendoAislada;
                      const descargandoEsta = exportandoEspecie === esp.nombreComun;

                      return (
                        <div
                          key={esp.nombreComun}
                          className={`p-3 text-xs transition-colors ${
                            estaAislada ? 'bg-[#1b362d]/70' : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEspecieSeleccionadaNombre(esp.nombreComun);
                                setMostrarFicha(true);
                              }}
                              className="min-w-0 text-left cursor-pointer group"
                            >
                              <p className="font-editorial text-lg font-semibold text-[#f7f4eb] leading-tight group-hover:text-[#c8a642] truncate">
                                {esp.nombreComun}
                              </p>
                              <p className="font-editorial italic text-xs text-[#c8a642] truncate">
                                {esp.nombreCientifico}
                              </p>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleToggleAislarEspecie(esp.nombreComun)}
                              className={`inline-flex items-center gap-1 border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                estaAislada
                                  ? 'border-[#c8a642] bg-[#c8a642] text-[#0c1914]'
                                  : 'border-[#c8a642]/45 bg-[#1b362d]/60 text-[#f7f4eb] hover:border-[#c8a642]'
                              }`}
                            >
                              <Focus className="h-3 w-3" />
                              <span>{estaAislada ? 'Ver todas' : 'Aislar Especie'}</span>
                            </button>
                          </div>

                          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] font-mono text-[#8ba89c] tabular-nums">
                            <span>{esp.duracionTotalSeg.toFixed(1)}s</span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {esp.minHz}–{esp.maxHz} Hz
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{esp.ventanasCount} nodos</span>
                          </div>

                          <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleEscucharSoloEspecie(esp)}
                              className={`inline-flex items-center justify-center gap-1.5 border px-2 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                                sonandoEsta
                                  ? 'border-[#2ecc71] bg-[#2ecc71]/20 text-[#f7f4eb]'
                                  : 'border-[#f7f4eb]/18 bg-[#1b362d]/50 text-[#f7f4eb] hover:border-[#c8a642]'
                              }`}
                            >
                              {sonandoEsta ? (
                                <Pause className="h-3 w-3 text-[#2ecc71]" />
                              ) : (
                                <Play className="h-3 w-3 text-[#c8a642]" />
                              )}
                              <span>{sonandoEsta ? 'Pausar ave' : 'Escuchar solo esta ave'}</span>
                            </button>

                            <button
                              type="button"
                              disabled={!audioBuffer || descargandoEsta}
                              onClick={() => void handleDescargarAudioEspecie(esp)}
                              className="inline-flex items-center justify-center gap-1.5 border border-[#f7f4eb]/18 bg-[#1b362d]/50 px-2 py-1.5 text-[11px] text-[#f7f4eb] transition-colors hover:border-[#c8a642] disabled:opacity-40 whitespace-nowrap cursor-pointer"
                            >
                              <FileDown className="h-3 w-3 text-[#c8a642]" />
                              <span>
                                {descargandoEsta
                                  ? 'Extrayendo…'
                                  : `Audio (${formatoExport.toUpperCase()})`}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleExportarNubeEspecie(esp)}
                              className="inline-flex items-center justify-center gap-1.5 border border-[#f7f4eb]/18 bg-[#1b362d]/50 px-2 py-1.5 text-[11px] text-[#f7f4eb] transition-colors hover:border-[#c8a642] whitespace-nowrap cursor-pointer"
                            >
                              <Download className="h-3 w-3 text-[#c8a642]" />
                              <span>Nube JSON + CSV</span>
                            </button>

                            {onAbrirPublicarR2 && (
                              <button
                                type="button"
                                onClick={() => handleGuardarEspecieEnNube(esp)}
                                className="inline-flex items-center justify-center gap-1.5 border border-[#c8a642]/55 bg-[#c8a642]/18 px-2 py-1.5 text-[11px] font-medium text-[#feca57] transition-colors hover:bg-[#c8a642] hover:text-[#0c1914] whitespace-nowrap cursor-pointer"
                              >
                                <CloudUpload className="h-3 w-3" />
                                <span>
                                  {adminAutenticado ? 'Guardar en Nube' : 'Nube (Admin)'}
                                </span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </header>

        {/* Ficha Característica Naturalista (elegible en Paisajes Sonoros y Estudio Acústico) */}
        {mostrarFicha && !modoContemplacion && fichaActiva && (
          <div className="pointer-events-none fixed left-5 bottom-36 z-20 w-[min(360px,calc(100vw-2.5rem))]">
            <FichaEspecieCard
              ficha={fichaActiva}
              enCantoActivo={especieEnCantoActivo === fichaActiva.nombreComun}
              aislada={especieAislada === fichaActiva.nombreComun}
              duracionDetectadaSeg={resumenFichaActiva?.duracionTotalSeg}
              ventanasCount={resumenFichaActiva?.ventanasCount}
              editable={adminAutenticado}
              adminAutenticado={adminAutenticado}
              onGuardarFicha={handleGuardarEdicionFicha}
              onCerrar={() => setMostrarFicha(false)}
            />
          </div>
        )}

        {/* Botón para salir de Modo Contemplación */}
        {modoContemplacion && (
          <button
            type="button"
            onClick={() => setModoContemplacion(false)}
            className="fixed bottom-5 right-5 z-30 inline-flex items-center gap-2 border border-[#c8a642]/45 bg-[#0c1914]/80 px-3.5 py-2 text-xs text-[#f7f4eb] transition-opacity duration-200 hover:border-[#c8a642] cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5 text-[#c8a642]" />
            <span>Mostrar controles</span>
          </button>
        )}

        {/* Barra inferior flotante */}
        <BarraFlotante
          perfilVista={perfilVista}
          esUltrasonico={esUltrasonico}
          ralentizadoActivo={ralentizadoActivo}
          onToggleRalentizado={() => void handleToggleRalentizado()}
          pasaje={pasaje}
          territorios={territorios}
          reproduciendo={reproduciendo}
          tieneAudio={Boolean(audioBuffer || audioUrl)}
          puedeFiltrarAudio={Boolean(audioBuffer)}
          tiempoActual={tiempoActual}
          capaFiltro={capaFiltro}
          aislamientoPct={aislamientoPct}
          cutoffHz={cutoffHz}
          escucharFiltrado={escucharFiltrado}
          procesandoAudioFiltro={procesandoAudioFiltro}
          formatoExport={formatoExport}
          exportandoAudio={exportandoAudio}
          progresoExportAudio={progresoExportAudio}
          nodosActivosCount={nodosActivosCount}
          modoContemplacion={modoContemplacion}
          onTogglePlay={togglePlay}
          onSeek={handleSeek}
          onCambiarTerritorio={onCambiarTerritorio}
          onCambiarCapa={setCapaFiltro}
          onCambiarAislamiento={handleCambiarAislamiento}
          onToggleEscucharFiltrado={handleToggleEscucharFiltrado}
          onCambiarFormatoExport={setFormatoExport}
          onDescargarAudioLimpio={handleDescargarAudioLimpio}
          onExportarJSON={handleExportarJSON}
          onExportarMatematicaCSV={handleExportarMatematicaCSV}
          onToggleContemplacion={() => setModoContemplacion((v) => !v)}
          adminAutenticado={adminAutenticado}
          onGuardarEdicion={
            adminAutenticado && onGuardarEdicionPasaje && (esEstudio || editorAbierto)
              ? () => void handleGuardarCambiosPasaje()
              : undefined
          }
          guardandoEdicion={guardandoEdicion}
          onPublicarR2={handlePrepararPublicacionR2}
        />
    </div>
  );
};
