import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  ArrowLeft,
  Eraser,
  Eye,
  Lasso,
  MousePointerClick,
  RotateCcw,
  SlidersHorizontal,
  Undo2,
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
import type { CapaAcustica, PasajeJSON, TerritorioSecano, VentanaAcustica } from '../types/bioacustica';
import { BarraFlotante } from './BarraFlotante';

export type ModoLimpieza = 'auto' | 'seleccion' | 'pincel' | 'lazo';

interface HistorialLimpiezaItem {
  activeMask: boolean[];
  aislamientoPct: number;
}

interface Boveda360Props {
  pasaje: PasajeJSON;
  audioUrl: string | null;
  audioBuffer?: AudioBuffer | null;
  territorios: TerritorioSecano[];
  onVolverCatalogo: () => void;
  onCambiarTerritorio: (territorioId: string) => void;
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

const COLOR_GRAVES = new THREE.Color('#8ba89c'); // Verde salvia (graves / bosque)
const COLOR_MEDIOS = new THREE.Color('#c8a642'); // Dorado luminoso (medios)
const COLOR_AGUDOS = new THREE.Color('#f7f4eb'); // Marfil / ámbar brillante (trinos agudos)
const COLOR_TENUE = new THREE.Color('#13251e');
const COLOR_SILENCIADO = new THREE.Color('#2c443b');
const COLOR_NODO_ACTIVO = new THREE.Color('#fff6d6');

const SPHERE_MIN_RADIUS = 15;
const SPHERE_MAX_RADIUS = 32;
const ASTROLABIO_RADIUS = 35;
const TRAIL_MAX_POINTS = 22;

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
 * Gradiente continuo según frecuencia dominante:
 * Verde salvia (#8ba89c) en graves -> Dorado (#c8a642) en medios -> Marfil brillante (#f7f4eb) en agudos.
 */
function colorGradienteFrecuencia(centroideHz: number, target = new THREE.Color()): THREE.Color {
  const minLog = Math.log2(120);
  const maxLog = Math.log2(6200);
  const currLog = Math.log2(THREE.MathUtils.clamp(centroideHz, 120, 6200));
  const u = THREE.MathUtils.clamp((currLog - minLog) / (maxLog - minLog), 0, 1);

  if (u <= 0.48) {
    target.copy(COLOR_GRAVES).lerp(COLOR_MEDIOS, u / 0.48);
  } else {
    target.copy(COLOR_MEDIOS).lerp(COLOR_AGUDOS, (u - 0.48) / 0.52);
  }
  return target;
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
  pasaje,
  audioUrl,
  audioBuffer = null,
  territorios,
  onVolverCatalogo,
  onCambiarTerritorio,
}) => {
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
  });
  const htmlClockRef = useRef({
    playing: false,
    ready: false,
    anchorAudioTime: 0,
    anchorPerfMs: 0,
  });

  const [reproduciendo, setReproduciendo] = useState(false);
  const [tiempoActual, setTiempoActual] = useState(0);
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

  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);

  const spectralBaseBufferRef = useRef<AudioBuffer | null>(null);
  const spectralBasePctRef = useRef<number>(-1);
  const filteredBufferRef = useRef<AudioBuffer | null>(null);
  const filterJobIdRef = useRef<number>(0);
  const sliderUndoSnapshotRef = useRef<HistorialLimpiezaItem | null>(null);
  const sliderUndoTimerRef = useRef<number | null>(null);

  const spectralCache = useMemo(
    () => (audioBuffer ? construirCacheEspectral(audioBuffer) : null),
    [audioBuffer],
  );

  const ventanasBaseLimpieza = useMemo(
    () => aplicarLimpiezaInstantanea(pasaje.ventanas, spectralCache, aislamientoPct),
    [pasaje.ventanas, spectralCache, aislamientoPct],
  );

  const ventanasActivas = useMemo(
    () =>
      ventanasBaseLimpieza.map((v, i) => ({
        ...v,
        activa: activeMask[i] !== undefined ? activeMask[i] : v.activa !== false,
      })),
    [ventanasBaseLimpieza, activeMask],
  );

  const nodosActivosCount = useMemo(
    () => ventanasActivas.reduce((acc, v) => acc + (v.activa === false ? 0 : 1), 0),
    [ventanasActivas],
  );

  const hayCambiosLimpieza = useMemo(
    () => aislamientoPct > 0 || activeMask.some((a) => !a),
    [aislamientoPct, activeMask],
  );

  const cutoffHz = useMemo(() => calcularFrecuenciaCorteHz(aislamientoPct), [aislamientoPct]);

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
    tiempoActual: 0,
    capaFiltro: 'todas' as CapaAcustica,
    ventanaActivaIdx: 0,
    hoveredNodeIdx: null as number | null,
    fov: FOV_DEFAULT,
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
    webAudioClockRef.current = {
      active: false,
      startCtxTime: 0,
      offsetSec: 0,
      pausedAt: 0,
      duracion: audioBuffer?.duration ?? pasaje.duracionSeg,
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
    estadoRef.current.hoveredNodeIdx = null;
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
  }, [pasaje, audioBuffer]);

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

    const nodeBaseRadii = new Float32Array(count);
    const nodeBaseColors: THREE.Color[] = [];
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

      // Color continuo según la frecuencia dominante (salvia -> dorado -> marfil)
      const col = colorGradienteFrecuencia(v.centroideHz);
      nodeBaseColors.push(col);
      nodeDimColors.push(col.clone().multiplyScalar(0.24));
      nodePlayedColors.push(col.clone().multiplyScalar(0.36));
    }

    // Totalidad de micro-puntos renderizados con THREE.InstancedMesh optimizado
    const nodeGeo = isSoftwareGl
      ? new THREE.SphereGeometry(1, 7, 5)
      : new THREE.SphereGeometry(1, 10, 8);
    const nodeMat = new THREE.MeshBasicMaterial({
      toneMapped: false,
      transparent: true,
      opacity: 0.94,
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

    // Estela vectorial recta/tensa SOLO para los últimos ~22 micro-puntos activos
    const maxTrailVerts = TRAIL_MAX_POINTS + 1;
    const trailLinePos = new Float32Array(maxTrailVerts * 3);
    const trailLineCol = new Float32Array(maxTrailVerts * 3);
    const trailLineGeo = new THREE.BufferGeometry();
    const trailLinePosAttr = new THREE.BufferAttribute(trailLinePos, 3);
    const trailLineColAttr = new THREE.BufferAttribute(trailLineCol, 3);
    trailLineGeo.setAttribute('position', trailLinePosAttr);
    trailLineGeo.setAttribute('color', trailLineColAttr);
    trailLineGeo.setDrawRange(0, 0);

    const trailLineMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const trailLineMesh = new THREE.Line(trailLineGeo, trailLineMat);
    trailLineMesh.frustumCulled = false;
    esculturaGroup.add(trailLineMesh);

    // Resplandor aditivo para los últimos ~22 micro-puntos activos
    const trailGlowPos = new Float32Array(TRAIL_MAX_POINTS * 3);
    const trailGlowCol = new Float32Array(TRAIL_MAX_POINTS * 3);
    const trailGlowGeo = new THREE.BufferGeometry();
    const trailGlowPosAttr = new THREE.BufferAttribute(trailGlowPos, 3);
    const trailGlowColAttr = new THREE.BufferAttribute(trailGlowCol, 3);
    trailGlowGeo.setAttribute('position', trailGlowPosAttr);
    trailGlowGeo.setAttribute('color', trailGlowColAttr);
    trailGlowGeo.setDrawRange(0, 0);

    const trailGlowMat = new THREE.PointsMaterial({
      size: 2.1,
      map: particulaTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    const trailGlowPoints = new THREE.Points(trailGlowGeo, trailGlowMat);
    trailGlowPoints.frustumCulled = false;
    esculturaGroup.add(trailGlowPoints);

    // Cabezal guía puntual en el instante exacto tNow
    const nodoGuia = new THREE.Group();
    const coreGeo = new THREE.SphereGeometry(0.32, 16, 14);
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xf7f4eb, toneMapped: false });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);

    const haloGeo = new THREE.SphereGeometry(0.78, 16, 14);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xc8a642,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);

    const ringGeo = new THREE.TorusGeometry(0.95, 0.028, 8, 36);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xc8a642,
      transparent: true,
      opacity: 0.82,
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
      for (let i = 0; i < count; i++) {
        const v = ventanasActuales[i];
        const amp = THREE.MathUtils.clamp(
          v.amplitud ??
            (v.energiaGraves + v.energiaMedios + v.energiaAgudos) * 0.35 + v.actividadVocal * 0.45,
          0.06,
          1.0,
        );
        nodeBaseRadii[i] = 0.1 + amp * 0.36;
        colorGradienteFrecuencia(v.centroideHz, nodeBaseColors[i]);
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

      const vis = filtro === 'todas' || v.capa === filtro;
      _dummyObj.position.copy(puntos3D[idx]);
      _dummyObj.scale.setScalar(vis ? nodeBaseRadii[idx] : nodeBaseRadii[idx] * 0.25);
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
    ) => {
      for (let i = 0; i < count; i++) {
        restaurarNodoBase(i, filtro, activeIdx, ventanasActuales, modo);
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
        duracionReal = Math.max(0.1, audioBuffer.duration);
        if (wa.active && audioCtxRef.current) {
          const ctx = audioCtxRef.current;
          const latency = (ctx.baseLatency || 0) + (ctx.outputLatency || 0);
          const elapsed = Math.max(0, ctx.currentTime - wa.startCtxTime - latency);
          t = THREE.MathUtils.clamp(wa.offsetSec + elapsed, 0, duracionReal);
        } else {
          t = THREE.MathUtils.clamp(wa.pausedAt, 0, duracionReal);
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
        t = estadoRef.current.tiempoActual + delta;
        if (t >= duracionReal) {
          t = 0;
          setReproduciendo(false);
        }
        estadoRef.current.tiempoActual = t;
      }

      const filtroActual = estadoRef.current.capaFiltro;
      const modoActual = estadoRef.current.modoLimpieza;
      const filtroCambio = filtroActual !== lastAppliedFilter || modoActual !== lastAppliedModo;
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

        // 1. Recalcular proyección esférica solo si cambió el filtro espectral Auto o se restauró todo
        if (estadoRef.current.needsSpatialRecalc) {
          estadoRef.current.needsSpatialRecalc = false;
          estadoRef.current.needsMaskVisualSync = false;
          sincronizarGeometriaDesdeVentanas(ventanasActuales);
          refrescarNubeCompleta(filtroActual, activeIdx, ventanasActuales, modoActual);
          nodesInstanced.computeBoundingSphere();
          prevTrailStart = -1;
          prevTrailEnd = -1;
        } else if (estadoRef.current.needsMaskVisualSync) {
          // 2. Edición espacial (Clic / Pincel / Lazo): actualiza visibilidad/colores sin mover coordenadas 3D
          estadoRef.current.needsMaskVisualSync = false;
          refrescarNubeCompleta(filtroActual, activeIdx, ventanasActuales, modoActual);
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
        const currActivo =
          curr.activa !== false && (filtroActual === 'todas' || curr.capa === filtroActual);
        nodoGuia.visible = currActivo;
        nodoGuia.position.copy(_vecTarget);

        const ampCurr = curr.amplitud ?? curr.actividadVocal;
        haloMesh.scale.setScalar(0.85 + ampCurr * 0.85);
        ringMesh.rotation.x += delta * 1.1;
        ringMesh.rotation.y += delta * 0.8;

        // Si cambió el filtro de capa/modo o hubo un salto/seek largo, actualizar toda la nube base una vez
        if (filtroCambio || (prevActiveIdx !== -1 && Math.abs(activeIdx - prevActiveIdx) > 25)) {
          lastAppliedFilter = filtroActual;
          lastAppliedModo = modoActual;
          refrescarNubeCompleta(filtroActual, activeIdx, ventanasActuales, modoActual);
          prevTrailStart = -1;
          prevTrailEnd = -1;
        }

        const trailStart = Math.max(0, activeIdx - (TRAIL_MAX_POINTS - 1));
        const trailEnd = activeIdx;
        const hoverIdx = estadoRef.current.hoveredNodeIdx;

        let touchedMatrices = false;
        let touchedColors = false;

        if (prevTrailStart !== -1 && prevTrailEnd !== -1) {
          for (let i = prevTrailStart; i <= prevTrailEnd; i++) {
            if ((i < trailStart || i > trailEnd) && i !== hoverIdx) {
              restaurarNodoBase(i, filtroActual, activeIdx, ventanasActuales, modoActual);
              touchedMatrices = true;
              touchedColors = true;
            }
          }
        }
        if (prevHoverIdx !== -1 && prevHoverIdx !== hoverIdx && (prevHoverIdx < trailStart || prevHoverIdx > trailEnd)) {
          restaurarNodoBase(prevHoverIdx, filtroActual, activeIdx, ventanasActuales, modoActual);
          touchedMatrices = true;
          touchedColors = true;
        }

        // Encender con brillo intenso, expansión y líneas vectoriales rectas/tensas solo los micro-puntos activos
        let trailVertCount = 0;
        let glowCount = 0;
        const trailSpan = Math.max(1, trailEnd - trailStart);

        for (let i = trailStart; i <= trailEnd; i++) {
          const v = ventanasActuales[i];
          const vis = v.activa !== false && (filtroActual === 'todas' || v.capa === filtroActual);
          const uTrail = trailSpan > 0 ? (i - trailStart) / trailSpan : 1;

          if (vis) {
            const boostEscala = 1.25 + uTrail * 1.55;
            _dummyObj.position.copy(puntos3D[i]);
            _dummyObj.scale.setScalar(nodeBaseRadii[i] * boostEscala);
            _dummyObj.updateMatrix();
            nodesInstanced.setMatrixAt(i, _dummyObj.matrix);

            _tmpColor.copy(nodeBaseColors[i]).lerp(COLOR_NODO_ACTIVO, 0.15 + uTrail * 0.72);
            nodesInstanced.setColorAt(i, _tmpColor);
            touchedMatrices = true;
            touchedColors = true;

            const pt = puntos3D[i];
            trailLinePos[trailVertCount * 3] = pt.x;
            trailLinePos[trailVertCount * 3 + 1] = pt.y;
            trailLinePos[trailVertCount * 3 + 2] = pt.z;

            const intensidadLinea = 0.12 + Math.pow(uTrail, 1.35) * 0.88;
            trailLineCol[trailVertCount * 3] = _tmpColor.r * intensidadLinea;
            trailLineCol[trailVertCount * 3 + 1] = _tmpColor.g * intensidadLinea;
            trailLineCol[trailVertCount * 3 + 2] = _tmpColor.b * intensidadLinea;
            trailVertCount++;

            trailGlowPos[glowCount * 3] = pt.x;
            trailGlowPos[glowCount * 3 + 1] = pt.y;
            trailGlowPos[glowCount * 3 + 2] = pt.z;
            trailGlowCol[glowCount * 3] = _tmpColor.r * (0.25 + uTrail * 0.75);
            trailGlowCol[glowCount * 3 + 1] = _tmpColor.g * (0.25 + uTrail * 0.75);
            trailGlowCol[glowCount * 3 + 2] = _tmpColor.b * (0.25 + uTrail * 0.75);
            glowCount++;
          } else {
            restaurarNodoBase(i, filtroActual, activeIdx, ventanasActuales, modoActual);
            touchedMatrices = true;
            touchedColors = true;
          }
        }

        // Punta exacta interpolada solo cuando el nodo actual está activo (evita líneas sobre ruido/silencio)
        if (trailVertCount > 0 && currActivo) {
          trailLinePos[trailVertCount * 3] = _vecTarget.x;
          trailLinePos[trailVertCount * 3 + 1] = _vecTarget.y;
          trailLinePos[trailVertCount * 3 + 2] = _vecTarget.z;
          trailLineCol[trailVertCount * 3] = COLOR_NODO_ACTIVO.r;
          trailLineCol[trailVertCount * 3 + 1] = COLOR_NODO_ACTIVO.g;
          trailLineCol[trailVertCount * 3 + 2] = COLOR_NODO_ACTIVO.b;
          trailVertCount++;
        }

        trailLineGeo.setDrawRange(0, trailVertCount >= 2 ? trailVertCount : 0);
        trailLinePosAttr.needsUpdate = true;
        trailLineColAttr.needsUpdate = true;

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

        // 3. Etiquetas de especies cercanas al instante exacto t
        const nuevasEtiquetas: EtiquetaProyectada[] = [];
        const especiesVistas = new Set<string>();
        const candidatas: Array<{ v: VentanaAcustica; pt: THREE.Vector3; esActiva: boolean; distT: number }> = [];

        for (let i = 0; i < count; i++) {
          if (i === targetIdx) continue;
          const v = ventanasActuales[i];
          if (!v.etiqueta || v.activa === false) continue;
          if (filtroActual !== 'todas' && v.capa !== filtroActual) continue;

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
          sigBuilder += `${v.id}:${esActiva ? 1 : 0}:${sx}:${sy};`;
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
        wa.offsetSec + Math.max(0, ctx.currentTime - wa.startCtxTime - latency),
        0,
        dur,
      );
    }
    return THREE.MathUtils.clamp(wa.pausedAt, 0, dur);
  };

  const iniciarWebAudioDesde = async (offsetSeg: number, bufferOverride?: AudioBuffer | null) => {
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

    const source = ctx.createBufferSource();
    source.buffer = bufferAUsar;
    source.connect(ctx.destination);
    const startAt = ctx.currentTime;

    webAudioClockRef.current = {
      active: true,
      startCtxTime: startAt,
      offsetSec: offset,
      pausedAt: offset,
      duracion: dur,
    };

    source.onended = () => {
      if (bufferSourceRef.current === source) {
        bufferSourceRef.current = null;
        webAudioClockRef.current.active = false;
        webAudioClockRef.current.pausedAt = 0;
        estadoRef.current.tiempoActual = 0;
        setReproduciendo(false);
        setTiempoActual(0);
      }
    };

    bufferSourceRef.current = source;
    source.start(startAt, offset);
    setReproduciendo(true);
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

    const nextVentanas = aplicarLimpiezaInstantanea(pasaje.ventanas, spectralCache, clamped);
    const nextMask = nextVentanas.map((v) => v.activa !== false);
    estadoRef.current.needsSpatialRecalc = true;
    setAislamientoPct(clamped);
    setActiveMask(nextMask);
    if (clamped > 0 && audioBuffer) {
      setEscucharFiltrado(true);
    }
  };

  const handleToggleNodoIndividual = (idx: number) => {
    if (idx < 0 || idx >= pasaje.ventanas.length) return;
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
    pushUndoSnapshot({ activeMask: [...activeMask], aislamientoPct });
    const fullMask = pasaje.ventanas.map(() => true);
    estadoRef.current.needsSpatialRecalc = true;
    setAislamientoPct(0);
    setActiveMask(fullMask);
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
      const nextVentanas = aplicarLimpiezaInstantanea(pasaje.ventanas, spectralCache, targetPct);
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
        ? aplicarLimpiezaInstantanea(pasaje.ventanas, spectralCache, targetPct).map(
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
        setTiempoActual(exactT);
        setReproduciendo(false);
      } else {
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

  const handleExportarJSON = () => {
    const jsonString = JSON.stringify({ ...pasaje, ventanas: ventanasActivas }, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${pasaje.id || 'pasaje'}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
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

  const ventanaActual = useMemo(() => {
    if (!ventanasActivas.length) return null;
    const idx = buscarIndiceMasCercano(ventanasActivas, tiempoActual);
    return ventanasActivas[idx];
  }, [ventanasActivas, tiempoActual]);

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

        {etiquetasVisibles.map((et) => (
          <div
            key={et.id}
            style={{
              transform: `translate3d(${et.x}px, ${et.y}px, 0) translate(-50%, -120%)`,
              opacity: et.opacidad,
            }}
            className="absolute left-0 top-0"
          >
            <div
              className={`border px-3 py-1.5 ${
                et.esActiva
                  ? 'border-[#c8a642]/85 bg-[#0c1914]/92'
                  : 'border-[#f7f4eb]/18 bg-[#0c1914]/75'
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
          </div>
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
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onVolverCatalogo}
              className="inline-flex items-center gap-1.5 text-xs text-[#8ba89c] transition-colors hover:text-[#f7f4eb] cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Catálogo</span>
            </button>
            <span className="text-[#f7f4eb]/25" aria-hidden="true">
              /
            </span>
            <span className="text-xs text-[#c8a642] whitespace-nowrap">{pasaje.localidad}</span>
          </div>

          <h1 className="mt-1 font-editorial text-2xl font-semibold text-[#f7f4eb] leading-tight">
            {pasaje.titulo}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#8ba89c] tabular-nums">
            <span>
              {nodosActivosCount}/{pasaje.ventanas.length} nodos activos
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {ventanaActual ? `${ventanaActual.centroideHz} Hz` : `${pasaje.sampleRate} Hz`}
            </span>
            {ventanaActual?.dispersionHz !== undefined && (
              <>
                <span aria-hidden="true">·</span>
                <span>σ {ventanaActual.dispersionHz} Hz</span>
              </>
            )}
          </div>
        </div>

        {/* Selector de 4 Modos de Limpieza Bioacústica + Historial */}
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

        {/* Leyenda de gradiente de frecuencia + controles sutiles de cámara (FOV y Zoom) */}
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          <div className="hidden sm:flex items-center gap-4 border border-[#f7f4eb]/14 bg-[#0c1914]/84 px-4 py-2 text-xs text-[#f7f4eb]/80">
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="h-2 w-2 rounded-full bg-[#8ba89c]" aria-hidden="true" />
              Graves · Bosque
            </span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="h-2 w-2 rounded-full bg-[#c8a642]" aria-hidden="true" />
              Medios
            </span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="h-2 w-2 rounded-full bg-[#f7f4eb]" aria-hidden="true" />
              Trinos agudos
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-4 border border-[#f7f4eb]/14 bg-[#0c1914]/84 px-4 py-2 text-xs text-[#f7f4eb]/80">
            <label className="flex items-center gap-2 whitespace-nowrap">
              <span className="text-[#8ba89c]">FOV</span>
              <input
                type="range"
                aria-label="Ángulo de visión (FOV)"
                min={55}
                max={120}
                step={1}
                value={fov}
                onChange={(e) => handleChangeFov(parseFloat(e.target.value))}
                className="anida-slider w-20 sm:w-24"
              />
              <span className="w-8 text-right tabular-nums text-[#f7f4eb]">{fov}°</span>
            </label>

            <span className="hidden sm:inline text-[#f7f4eb]/20" aria-hidden="true">
              |
            </span>

            <label className="flex items-center gap-2 whitespace-nowrap">
              <span className="text-[#8ba89c]">Zoom</span>
              <input
                type="range"
                aria-label="Zoom y perspectiva orbital"
                min={ZOOM_MIN}
                max={ZOOM_MAX}
                step={0.5}
                value={zoomDist}
                onChange={(e) => handleChangeZoom(parseFloat(e.target.value))}
                className="anida-slider w-20 sm:w-24"
              />
              <span className="w-14 text-right tabular-nums text-[#f7f4eb]">
                {zoomDist <= 4 ? 'Centro' : `${zoomDist.toFixed(0)} u`}
              </span>
            </label>
          </div>
        </div>
      </header>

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
        onToggleContemplacion={() => setModoContemplacion((v) => !v)}
      />
    </div>
  );
};
