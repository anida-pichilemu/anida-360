import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  ArrowLeft,
  BookOpen,
  Compass,
  Crosshair,
  Droplets,
  Eye,
  Feather,
  FileAudio,
  FileJson,
  Image as ImageIcon,
  Leaf,
  MapPin,
  Mountain,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCw,
  Save,
  Sparkles,
  Tag,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { validarPasajeJSON } from '../audio/pipeline';
import type { EstacionRecorrido360, HotspotRecorrido } from '../data/recorridosData';
import type { PasajeJSON, VentanaAcustica } from '../types/bioacustica';
import { LogoAnida } from './LogoAnida';

export interface RecorridoVisualData {
  id: string;
  titulo: string;
  subtitulo: string;
  localidad: string;
  ecosistema: string;
  coordenadasGeo: string;
  descripcion: string;
  panoramaUrl: string | null;
  panoramaTipo: 'imagen' | 'video' | 'sintetico';
  panoramaColores?: EstacionRecorrido360['panoramaColores'];
  camaraModelo?: string;
  grabadoraAudio?: string;
  yawInicial?: number;
  hotspots: HotspotRecorrido[];
  audioUrl: string | null;
  pasaje: PasajeJSON | null;
}

export interface ArchivosEdicionRecorrido {
  panoramaFile?: File | null;
  audioFile?: File | null;
  pasajeFile?: File | null;
}

interface Recorrido360ViewerProps {
  recorrido: RecorridoVisualData;
  adminAutenticado?: boolean;
  abrirEditorInicial?: boolean;
  onGuardarEdicionRecorrido?: (
    recorridoActualizado: RecorridoVisualData,
    archivos?: ArchivosEdicionRecorrido,
  ) => Promise<string | void> | string | void;
  onVolver: () => void;
  onAbrirAdmin?: () => void;
  onAbrirBitacora?: () => void;
}

interface HotspotProyectado {
  hotspot: HotspotRecorrido;
  x: number;
  y: number;
  visible: boolean;
}

interface EtiquetaConstelacionProyectada {
  id: number;
  especie: string;
  especieCientifica?: string;
  x: number;
  y: number;
  esActiva: boolean;
  opacidad: number;
}

const COLOR_HZ_ESMERALDA = new THREE.Color('#2ecc71');
const COLOR_HZ_TURQUESA = new THREE.Color('#00d2d3');
const COLOR_HZ_DORADO = new THREE.Color('#feca57');
const COLOR_HZ_CORAL = new THREE.Color('#ff6b6b');
const COLOR_HZ_MAGENTA = new THREE.Color('#ff9ff3');
const COLOR_TENUE = new THREE.Color('#13251e');

function colorFrecuenciaConstelacion(hz: number, target: THREE.Color): THREE.Color {
  if (hz < 1500) {
    const t = THREE.MathUtils.clamp((hz - 180) / 1320, 0, 1);
    return target.copy(COLOR_HZ_ESMERALDA).lerp(COLOR_HZ_TURQUESA, t);
  }
  if (hz < 3000) {
    const t = (hz - 1500) / 1500;
    return target.copy(COLOR_HZ_TURQUESA).lerp(COLOR_HZ_DORADO, t);
  }
  if (hz < 5500) {
    const t = (hz - 3000) / 2500;
    return target.copy(COLOR_HZ_DORADO).lerp(COLOR_HZ_CORAL, t);
  }
  const t = THREE.MathUtils.clamp((hz - 5500) / 4500, 0, 1);
  return target.copy(COLOR_HZ_CORAL).lerp(COLOR_HZ_MAGENTA, t);
}

function esfericoACartesiano(azimutDeg: number, elevacionDeg: number, radio: number): THREE.Vector3 {
  const az = THREE.MathUtils.degToRad(azimutDeg);
  const el = THREE.MathUtils.degToRad(elevacionDeg);
  const cosEl = Math.cos(el);
  return new THREE.Vector3(
    radio * cosEl * Math.sin(az),
    radio * Math.sin(el),
    -radio * cosEl * Math.cos(az),
  );
}

function vectorAEsferico(vec: THREE.Vector3): { azimutGrados: number; elevacionGrados: number } {
  const len = vec.length() || 1;
  const az = THREE.MathUtils.radToDeg(Math.atan2(vec.x, -vec.z));
  const el = THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(vec.y / len, -1, 1)));
  return {
    azimutGrados: Math.round(az),
    elevacionGrados: Math.round(THREE.MathUtils.clamp(el, -85, 85)),
  };
}

function proyectarVentanaConstelacion(v: VentanaAcustica, index: number, total: number): THREE.Vector3 {
  if (v.coords3DEsfera && v.coords3DEsfera.length === 3) {
    return new THREE.Vector3(v.coords3DEsfera[0], v.coords3DEsfera[1], v.coords3DEsfera[2]).multiplyScalar(0.88);
  }
  const az = ((index / Math.max(1, total)) * Math.PI * 2 + v.coords[2] * 0.9) % (Math.PI * 2);
  const el = THREE.MathUtils.clamp(v.coords[1] * 0.85, -1.05, 1.15);
  const r = 18 + (v.amplitud ?? 0.5) * 10;
  return new THREE.Vector3(
    r * Math.cos(el) * Math.sin(az),
    r * Math.sin(el),
    r * Math.cos(el) * Math.cos(az),
  );
}

function crearPanoramaSinteticoCanvas(
  colores: NonNullable<EstacionRecorrido360['panoramaColores']>,
): HTMLCanvasElement {
  const w = 2048;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const horizonY = h * 0.52;

  // Cielo superior -> horizonte
  const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
  skyGrad.addColorStop(0, colores.cieloSuperior);
  skyGrad.addColorStop(0.68, colores.niebla);
  skyGrad.addColorStop(1, colores.cieloHorizonte);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, horizonY + 8);

  // Suelo horizonte -> nadir
  const groundGrad = ctx.createLinearGradient(0, horizonY, 0, h);
  groundGrad.addColorStop(0, colores.tierraHorizonte);
  groundGrad.addColorStop(0.45, colores.tierraBase);
  groundGrad.addColorStop(1, '#070f0c');
  ctx.fillStyle = groundGrad;
  ctx.fillRect(0, horizonY, w, h - horizonY);

  // Sol / resplandor atmosférico sin costura en los bordes
  const sunPx = colores.solX * w;
  const sunPy = colores.solY * h;
  for (const shiftX of [-w, 0, w]) {
    const sunGrad = ctx.createRadialGradient(sunPx + shiftX, sunPy, 8, sunPx + shiftX, sunPy, 360);
    sunGrad.addColorStop(0, 'rgba(255, 244, 214, 0.92)');
    sunGrad.addColorStop(0.18, 'rgba(232, 190, 130, 0.45)');
    sunGrad.addColorStop(0.55, 'rgba(200, 166, 66, 0.14)');
    sunGrad.addColorStop(1, 'rgba(200, 166, 66, 0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, w, h);
  }

  // Estrellas tenues en el cenit
  ctx.fillStyle = 'rgba(247, 244, 235, 0.35)';
  for (let i = 0; i < 140; i++) {
    const sx = (i * 7919) % w;
    const sy = (i * 3571) % Math.floor(h * 0.28);
    const sr = i % 5 === 0 ? 1.4 : 0.8;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Silueta montañosa / horizonte sin costura (periódica 2*PI)
  const dibujarCordillera = (amp: number, baseOffset: number, fill: string, freq1: number, freq2: number) => {
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 8) {
      const th = (x / w) * Math.PI * 2;
      const y =
        horizonY +
        baseOffset -
        (Math.sin(th * freq1) * amp +
          Math.cos(th * freq2 + 1.1) * (amp * 0.52) +
          Math.sin(th * (freq1 + freq2) + 2.3) * (amp * 0.24));
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };

  dibujarCordillera(42, 6, 'rgba(18, 36, 30, 0.55)', 2, 5);
  dibujarCordillera(24, 18, colores.tierraHorizonte, 3, 7);

  if (colores.elementos === 'acantilado-mar') {
    ctx.fillStyle = 'rgba(224, 180, 128, 0.16)';
    for (let i = 0; i < 18; i++) {
      const ry = horizonY + 28 + i * 14;
      const rw = 260 - i * 8;
      ctx.fillRect(sunPx - rw / 2, ry, rw, 2.5);
    }
  } else if (colores.elementos === 'humedal-salina') {
    ctx.strokeStyle = 'rgba(213, 196, 170, 0.28)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const rx = 180 + i * 310;
      const ry = horizonY + 46 + (i % 2) * 38;
      ctx.fillStyle = 'rgba(232, 190, 137, 0.12)';
      ctx.fillRect(rx, ry, 220, 48);
      ctx.strokeRect(rx, ry, 220, 48);
    }
  } else if (colores.elementos === 'espinal-bosque') {
    ctx.fillStyle = 'rgba(14, 26, 20, 0.78)';
    for (let i = 0; i < 36; i++) {
      const tx = (i / 36) * w;
      const ty = horizonY + 14 + (i % 3) * 6;
      const tr = 18 + (i % 5) * 6;
      ctx.beginPath();
      ctx.ellipse(tx, ty, tr * 1.4, tr * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const mistGrad = ctx.createLinearGradient(0, horizonY - 50, 0, horizonY + 70);
  mistGrad.addColorStop(0, 'rgba(215, 200, 175, 0)');
  mistGrad.addColorStop(0.5, 'rgba(215, 200, 175, 0.22)');
  mistGrad.addColorStop(1, 'rgba(12, 25, 20, 0)');
  ctx.fillStyle = mistGrad;
  ctx.fillRect(0, horizonY - 50, w, 120);

  return canvas;
}

function formatearTiempo(seg: number): string {
  const s = Math.max(0, Math.floor(seg));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

function renderHotspotIcon(icono?: HotspotRecorrido['icono']) {
  switch (icono) {
    case 'fauna':
      return <Feather className="h-3.5 w-3.5 text-[#c8a642] shrink-0" />;
    case 'flora':
      return <Leaf className="h-3.5 w-3.5 text-[#2ecc71] shrink-0" />;
    case 'agua':
      return <Droplets className="h-3.5 w-3.5 text-[#00d2d3] shrink-0" />;
    case 'geologia':
      return <Mountain className="h-3.5 w-3.5 text-[#e0b480] shrink-0" />;
    default:
      return <MapPin className="h-3.5 w-3.5 text-[#c8a642] shrink-0" />;
  }
}

export const Recorrido360Viewer: React.FC<Recorrido360ViewerProps> = ({
  recorrido,
  adminAutenticado = false,
  abrirEditorInicial = false,
  onGuardarEdicionRecorrido,
  onVolver,
  onAbrirAdmin,
  onAbrirBitacora,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);

  const panoramaSwapInputRef = useRef<HTMLInputElement>(null);
  const audioSwapInputRef = useRef<HTMLInputElement>(null);
  const pasajeSwapInputRef = useRef<HTMLInputElement>(null);

  const [reproduciendo, setReproduciendo] = useState(false);
  const [silenciado, setSilenciado] = useState(false);
  const [tiempoActual, setTiempoActual] = useState(0);
  const [duracionAudio, setDuracionAudio] = useState<number>(recorrido.pasaje?.duracionSeg ?? 24);
  const [constelacionActiva, setConstelacionActiva] = useState(false);
  const [mostrarNombres3D, setMostrarNombres3D] = useState(true);
  const [estelaLifetime, setEstelaLifetime] = useState(1.2);
  const [giroSuave, setGiroSuave] = useState(true);
  const [yawCalibrado, setYawCalibrado] = useState<number>(recorrido.yawInicial ?? 0);
  const [modoContemplacion, setModoContemplacion] = useState(false);
  const [hotspotActivo, setHotspotActivo] = useState<HotspotRecorrido | null>(null);
  const [hotspotsProyectados, setHotspotsProyectados] = useState<HotspotProyectado[]>([]);
  const [etiquetasConstelacion, setEtiquetasConstelacion] = useState<EtiquetaConstelacionProyectada[]>([]);
  const [cargandoPanorama, setCargandoPanorama] = useState(recorrido.panoramaTipo !== 'sintetico');
  const [errorPanorama, setErrorPanorama] = useState<string | null>(null);

  // Estado completo del Editor Interactivo 360°
  const [editorAbierto, setEditorAbierto] = useState(
    Boolean(adminAutenticado && abrirEditorInicial),
  );
  const [tabEditor, setTabEditor] = useState<'escena' | 'hotspots' | 'medios'>('hotspots');
  const [tituloEdit, setTituloEdit] = useState(recorrido.titulo);
  const [subtituloEdit, setSubtituloEdit] = useState(recorrido.subtitulo);
  const [localidadEdit, setLocalidadEdit] = useState(recorrido.localidad);
  const [ecosistemaEdit, setEcosistemaEdit] = useState(recorrido.ecosistema);
  const [coordenadasEdit, setCoordenadasEdit] = useState(recorrido.coordenadasGeo);
  const [descripcionEdit, setDescripcionEdit] = useState(recorrido.descripcion);
  const [camaraEdit, setCamaraEdit] = useState(recorrido.camaraModelo ?? '');
  const [grabadoraEdit, setGrabadoraEdit] = useState(recorrido.grabadoraAudio ?? '');
  const [hotspotsEdit, setHotspotsEdit] = useState<HotspotRecorrido[]>(recorrido.hotspots ?? []);
  const [hotspotEditandoId, setHotspotEditandoId] = useState<string | null>(
    recorrido.hotspots?.[0]?.id ?? null,
  );
  const [modoColocarHotspot, setModoColocarHotspot] = useState(false);

  // Reemplazo de medios locales (panorama, audio ambiental, pasaje.json)
  const [panoramaFileSwap, setPanoramaFileSwap] = useState<File | null>(null);
  const [panoramaPreviewUrl, setPanoramaPreviewUrl] = useState<string | null>(null);
  const [panoramaTipoOverride, setPanoramaTipoOverride] = useState<'imagen' | 'video' | null>(null);
  const [audioFileSwap, setAudioFileSwap] = useState<File | null>(null);
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null);
  const [pasajeFileSwap, setPasajeFileSwap] = useState<File | null>(null);
  const [pasajeEdit, setPasajeEdit] = useState<PasajeJSON | null>(recorrido.pasaje);

  const [guardandoEdicion, setGuardandoEdicion] = useState(false);
  const [mensajeGuardado, setMensajeGuardado] = useState<string | null>(null);

  const hotspotVectorsRef = useRef<Array<{ hotspot: HotspotRecorrido; pos: THREE.Vector3 }>>([]);
  const modoColocarRef = useRef(false);
  const onColocarHotspotRef = useRef<(az: number, el: number) => void>(() => {});
  const swapObjectUrlsRef = useRef<string[]>([]);

  const stateRef = useRef({
    constelacionActiva: false,
    mostrarNombres3D: true,
    estelaLifetime: 1.2,
    giroSuave: true,
    yawCalibrado: recorrido.yawInicial ?? 0,
    reproduciendo: false,
    tiempoActual: 0,
    duracion: recorrido.pasaje?.duracionSeg ?? 24,
  });

  // Limpiar object URLs creadas dentro del visor al desmontar
  useEffect(() => {
    return () => {
      for (const u of swapObjectUrlsRef.current) {
        URL.revokeObjectURL(u);
      }
      swapObjectUrlsRef.current = [];
    };
  }, []);

  // Sincronizar estado editable al cambiar de recorrido
  useEffect(() => {
    setTituloEdit(recorrido.titulo);
    setSubtituloEdit(recorrido.subtitulo);
    setLocalidadEdit(recorrido.localidad);
    setEcosistemaEdit(recorrido.ecosistema);
    setCoordenadasEdit(recorrido.coordenadasGeo);
    setDescripcionEdit(recorrido.descripcion);
    setCamaraEdit(recorrido.camaraModelo ?? '');
    setGrabadoraEdit(recorrido.grabadoraAudio ?? '');
    setYawCalibrado(recorrido.yawInicial ?? 0);
    setHotspotsEdit(recorrido.hotspots ?? []);
    setHotspotEditandoId(recorrido.hotspots?.[0]?.id ?? null);
    setHotspotActivo(null);
    setModoColocarHotspot(false);
    setEditorAbierto(Boolean(adminAutenticado && abrirEditorInicial));
    setPanoramaFileSwap(null);
    setPanoramaPreviewUrl(null);
    setPanoramaTipoOverride(null);
    setAudioFileSwap(null);
    setAudioPreviewUrl(null);
    setPasajeFileSwap(null);
    setPasajeEdit(recorrido.pasaje);
    setDuracionAudio(recorrido.pasaje?.duracionSeg ?? 24);
    setMensajeGuardado(null);
  }, [recorrido, abrirEditorInicial]);

  useEffect(() => {
    if (!adminAutenticado) {
      setEditorAbierto(false);
      setModoColocarHotspot(false);
    } else if (abrirEditorInicial) {
      setEditorAbierto(true);
    }
  }, [adminAutenticado, abrirEditorInicial]);

  useEffect(() => {
    hotspotVectorsRef.current = hotspotsEdit.map((hs) => ({
      hotspot: hs,
      pos: esfericoACartesiano(hs.azimutGrados, hs.elevacionGrados, 90),
    }));
  }, [hotspotsEdit]);

  useEffect(() => {
    modoColocarRef.current = Boolean(
      adminAutenticado && editorAbierto && modoColocarHotspot && !modoContemplacion,
    );
  }, [adminAutenticado, editorAbierto, modoColocarHotspot, modoContemplacion]);

  useEffect(() => {
    stateRef.current.constelacionActiva = constelacionActiva;
    stateRef.current.mostrarNombres3D = mostrarNombres3D;
    stateRef.current.estelaLifetime = estelaLifetime;
    stateRef.current.giroSuave = giroSuave && !modoColocarHotspot;
    stateRef.current.yawCalibrado = yawCalibrado;
    stateRef.current.reproduciendo = reproduciendo;
    stateRef.current.tiempoActual = tiempoActual;
    stateRef.current.duracion = duracionAudio;
    if (!constelacionActiva || !mostrarNombres3D) {
      setEtiquetasConstelacion([]);
    }
  }, [
    constelacionActiva,
    mostrarNombres3D,
    estelaLifetime,
    giroSuave,
    modoColocarHotspot,
    yawCalibrado,
    reproduciendo,
    tiempoActual,
    duracionAudio,
  ]);

  const agregarHotspotEnCoordenadas = (azimutGrados: number, elevacionGrados: number) => {
    const nuevoId = `hs-${Date.now().toString(36)}`;
    const nuevo: HotspotRecorrido = {
      id: nuevoId,
      titulo: `Punto ${hotspotsEdit.length + 1}`,
      subtitulo: 'Punto de observación bioacústica',
      descripcion: 'Describe aquí la especie, hábitat o fenómeno acústico observable en esta dirección.',
      azimutGrados,
      elevacionGrados,
      especiesDestacadas: [],
      icono: 'fauna',
    };
    setHotspotsEdit((prev) => [...prev, nuevo]);
    setHotspotEditandoId(nuevoId);
    setHotspotActivo(nuevo);
    setTabEditor('hotspots');
    setModoColocarHotspot(false);
    setMensajeGuardado(`Hotspot colocado en Az ${azimutGrados}° · El ${elevacionGrados}°.`);
  };

  onColocarHotspotRef.current = agregarHotspotEnCoordenadas;

  const handleAgregarHotspotEnVistaActual = () => {
    const cam = cameraRef.current;
    if (!cam) {
      agregarHotspotEnCoordenadas(0, 0);
      return;
    }
    const dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    const { azimutGrados, elevacionGrados } = vectorAEsferico(dir);
    agregarHotspotEnCoordenadas(azimutGrados, elevacionGrados);
  };

  const handleActualizarHotspot = (id: string, patch: Partial<HotspotRecorrido>) => {
    setHotspotsEdit((prev) =>
      prev.map((hs) => (hs.id === id ? { ...hs, ...patch } : hs)),
    );
    setHotspotActivo((prev) => (prev && prev.id === id ? { ...prev, ...patch } : prev));
  };

  const handleEliminarHotspot = (id: string) => {
    setHotspotsEdit((prev) => {
      const next = prev.filter((h) => h.id !== id);
      if (hotspotEditandoId === id) {
        setHotspotEditandoId(next[0]?.id ?? null);
      }
      return next;
    });
    if (hotspotActivo?.id === id) {
      setHotspotActivo(null);
    }
    setMensajeGuardado('Punto de observación eliminado.');
  };

  const handleSwapPanoramaFile = (file: File | null) => {
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const esVideo =
      ext === 'mp4' ||
      ext === 'webm' ||
      ext === 'mov' ||
      file.type.startsWith('video/');
    const objUrl = URL.createObjectURL(file);
    swapObjectUrlsRef.current.push(objUrl);
    setPanoramaFileSwap(file);
    setPanoramaPreviewUrl(objUrl);
    setPanoramaTipoOverride(esVideo ? 'video' : 'imagen');
    setMensajeGuardado(`Panorama listo para vista previa (${file.name}).`);
  };

  const handleSwapAudioFile = (file: File | null) => {
    if (!file) return;
    const objUrl = URL.createObjectURL(file);
    swapObjectUrlsRef.current.push(objUrl);
    setAudioFileSwap(file);
    setAudioPreviewUrl(objUrl);
    setReproduciendo(false);
    setTiempoActual(0);
    setMensajeGuardado(`Audio ambiental reemplazado (${file.name}).`);
  };

  const handleSwapPasajeJson = async (file: File | null) => {
    if (!file) return;
    try {
      const txt = await file.text();
      const parsed = validarPasajeJSON(JSON.parse(txt));
      setPasajeFileSwap(file);
      setPasajeEdit(parsed);
      setConstelacionActiva(true);
      setMensajeGuardado(`Constelación 3D cargada (${parsed.ventanas.length} nodos).`);
    } catch (err) {
      setMensajeGuardado(
        err instanceof Error ? err.message : 'El archivo pasaje.json seleccionado no es válido.',
      );
    }
  };

  const panoramaUrlEffective = panoramaPreviewUrl ?? recorrido.panoramaUrl;
  const panoramaTipoEffective = panoramaTipoOverride ?? recorrido.panoramaTipo;
  const audioUrlEffective = audioPreviewUrl ?? recorrido.audioUrl;

  const puntosConstelacion = useMemo(() => {
    if (!pasajeEdit) return [];
    const total = pasajeEdit.ventanas.length;
    return pasajeEdit.ventanas.map((v, i) => ({
      ventana: v,
      pos: proyectarVentanaConstelacion(v, i, total),
    }));
  }, [pasajeEdit]);

  // Escena Three.js 360° equirectangular + constelación sonora superpuesta + raycaster para hotspots
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    setErrorPanorama(null);
    setCargandoPanorama(panoramaTipoEffective !== 'sintetico');

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0c1914');

    const camera = new THREE.PerspectiveCamera(72, width / height, 0.1, 400);
    camera.position.set(0, 0, 0.15);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.rotateSpeed = -0.42;
    controls.target.set(0, 0, 0);
    controlsRef.current = controls;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const nextFov = THREE.MathUtils.clamp(camera.fov + e.deltaY * 0.04, 34, 98);
      camera.fov = nextFov;
      camera.updateProjectionMatrix();
    };
    renderer.domElement.addEventListener('wheel', handleWheel, { passive: false });

    const sphereGeo = new THREE.SphereGeometry(140, 64, 40);
    sphereGeo.scale(-1, 1, 1);

    let panoramaTexture: THREE.Texture | null = null;
    let videoEl: HTMLVideoElement | null = null;

    const sphereMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.FrontSide,
    });

    if (panoramaTipoEffective === 'video' && panoramaUrlEffective) {
      videoEl = document.createElement('video');
      videoEl.src = panoramaUrlEffective;
      videoEl.crossOrigin = 'anonymous';
      videoEl.loop = true;
      videoEl.muted = true;
      videoEl.playsInline = true;
      videoEl.autoplay = true;
      videoEl.addEventListener('canplay', () => setCargandoPanorama(false), { once: true });
      videoEl.addEventListener('error', () => {
        setCargandoPanorama(false);
        setErrorPanorama('No se pudo cargar el video 360°.');
      });
      void videoEl.play().catch(() => {});
      videoRef.current = videoEl;

      const vTex = new THREE.VideoTexture(videoEl);
      vTex.colorSpace = THREE.SRGBColorSpace;
      vTex.minFilter = THREE.LinearFilter;
      vTex.magFilter = THREE.LinearFilter;
      panoramaTexture = vTex;
      sphereMat.map = vTex;
      sphereMat.needsUpdate = true;
    } else if (panoramaTipoEffective === 'imagen' && panoramaUrlEffective) {
      const loader = new THREE.TextureLoader();
      loader.setCrossOrigin('anonymous');
      loader.load(
        panoramaUrlEffective,
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.minFilter = THREE.LinearFilter;
          tex.magFilter = THREE.LinearFilter;
          panoramaTexture = tex;
          sphereMat.map = tex;
          sphereMat.needsUpdate = true;
          setCargandoPanorama(false);
        },
        undefined,
        () => {
          setCargandoPanorama(false);
          setErrorPanorama('No se pudo cargar la fotografía equirectangular 360°.');
        },
      );
    } else {
      const canvas = crearPanoramaSinteticoCanvas(
        recorrido.panoramaColores ?? {
          cieloSuperior: '#1b3644',
          cieloHorizonte: '#e0b480',
          tierraHorizonte: '#1b2d28',
          tierraBase: '#0c1613',
          solX: 0.35,
          solY: 0.44,
          niebla: '#c7b299',
          elementos: 'acantilado-mar',
        },
      );
      const cTex = new THREE.CanvasTexture(canvas);
      cTex.colorSpace = THREE.SRGBColorSpace;
      panoramaTexture = cTex;
      sphereMat.map = cTex;
      sphereMat.needsUpdate = true;
      setCargandoPanorama(false);
    }

    const sphereMesh = new THREE.Mesh(sphereGeo, sphereMat);
    sphereMesh.rotation.y = THREE.MathUtils.degToRad(stateRef.current.yawCalibrado);
    scene.add(sphereMesh);

    // Raycasting en esfera 360° para colocar hotspots con clic
    const raycaster = new THREE.Raycaster();
    const mouseNdc = new THREE.Vector2();
    let pointerDownPos: { x: number; y: number } | null = null;

    const onPointerDown = (ev: PointerEvent) => {
      if (ev.button === 0) {
        pointerDownPos = { x: ev.clientX, y: ev.clientY };
      }
    };

    const onPointerUp = (ev: PointerEvent) => {
      if (ev.button !== 0 || !pointerDownPos) return;
      const dx = ev.clientX - pointerDownPos.x;
      const dy = ev.clientY - pointerDownPos.y;
      pointerDownPos = null;
      if (!modoColocarRef.current || dx * dx + dy * dy > 25) return;

      const rect = renderer.domElement.getBoundingClientRect();
      mouseNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      mouseNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouseNdc, camera);
      const hits = raycaster.intersectObject(sphereMesh, false);
      if (hits.length > 0) {
        const { azimutGrados, elevacionGrados } = vectorAEsferico(hits[0].point);
        onColocarHotspotRef.current(azimutGrados, elevacionGrados);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // Constelación Sonora 3D superpuesta (Toggle)
    const constelacionGroup = new THREE.Group();
    constelacionGroup.visible = stateRef.current.constelacionActiva;
    scene.add(constelacionGroup);

    const ringGeo = new THREE.RingGeometry(23.8, 24.0, 96);
    ringGeo.rotateX(Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xc8a642,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.35,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    constelacionGroup.add(ringMesh);

    let instMesh: THREE.InstancedMesh | null = null;
    let lineSegments: THREE.LineSegments | null = null;
    const dummy = new THREE.Object3D();
    const tmpCol = new THREE.Color();

    if (puntosConstelacion.length > 0) {
      const count = puntosConstelacion.length;
      const nodeGeo = new THREE.BoxGeometry(0.32, 0.32, 0.32);
      const nodeMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.92,
      });
      instMesh = new THREE.InstancedMesh(nodeGeo, nodeMat, count);
      instMesh.frustumCulled = false;

      for (let i = 0; i < count; i++) {
        const { ventana, pos } = puntosConstelacion[i];
        dummy.position.copy(pos);
        const s = 0.55 + (ventana.amplitud ?? 0.45) * 1.1;
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        instMesh.setMatrixAt(i, dummy.matrix);
        colorFrecuenciaConstelacion(ventana.centroideHz, tmpCol);
        instMesh.setColorAt(i, tmpCol);
      }
      instMesh.instanceMatrix.needsUpdate = true;
      if (instMesh.instanceColor) instMesh.instanceColor.needsUpdate = true;
      constelacionGroup.add(instMesh);

      const segsPerPoint = 2;
      const totalVerts = Math.max(2, count * segsPerPoint * 2);
      const posArr = new Float32Array(totalVerts * 3);
      const colArr = new Float32Array(totalVerts * 3);
      let vCursor = 0;
      const cA = new THREE.Color();
      const cB = new THREE.Color();

      for (let i = 0; i < count; i++) {
        const a = puntosConstelacion[i];
        colorFrecuenciaConstelacion(a.ventana.centroideHz, cA);
        for (const step of [1, 2]) {
          const j = i + step;
          if (j < count) {
            const b = puntosConstelacion[j];
            colorFrecuenciaConstelacion(b.ventana.centroideHz, cB);
            posArr[vCursor * 3] = a.pos.x;
            posArr[vCursor * 3 + 1] = a.pos.y;
            posArr[vCursor * 3 + 2] = a.pos.z;
            colArr[vCursor * 3] = cA.r;
            colArr[vCursor * 3 + 1] = cA.g;
            colArr[vCursor * 3 + 2] = cA.b;
            vCursor++;

            posArr[vCursor * 3] = b.pos.x;
            posArr[vCursor * 3 + 1] = b.pos.y;
            posArr[vCursor * 3 + 2] = b.pos.z;
            colArr[vCursor * 3] = cB.r;
            colArr[vCursor * 3 + 1] = cB.g;
            colArr[vCursor * 3 + 2] = cB.b;
            vCursor++;
          }
        }
      }

      const lineGeo = new THREE.BufferGeometry();
      lineGeo.setAttribute('position', new THREE.BufferAttribute(posArr.subarray(0, vCursor * 3), 3));
      lineGeo.setAttribute('color', new THREE.BufferAttribute(colArr.subarray(0, vCursor * 3), 3));
      const lineMat = new THREE.LineBasicMaterial({
        color: 0xffffff,
        vertexColors: true,
        transparent: true,
        opacity: 0.48,
        depthTest: false,
      });
      lineSegments = new THREE.LineSegments(lineGeo, lineMat);
      lineSegments.frustumCulled = false;
      constelacionGroup.add(lineSegments);
    }

    const camForward = new THREE.Vector3();
    const toHotspot = new THREE.Vector3();
    const proj = new THREE.Vector3();
    let lastTime = performance.now();
    let frameCount = 0;
    let lastEtiquetasSig = '';
    let lastHotspotsSig = '';
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const now = performance.now();
      const delta = Math.min(0.08, (now - lastTime) / 1000);
      lastTime = now;
      frameCount++;

      if (stateRef.current.reproduciendo) {
        if (audioRef.current && audioUrlEffective) {
          stateRef.current.tiempoActual = audioRef.current.currentTime;
        } else {
          stateRef.current.tiempoActual =
            (stateRef.current.tiempoActual + delta) % Math.max(1, stateRef.current.duracion);
        }
      }

      if (stateRef.current.giroSuave) {
        controls.autoRotate = true;
        controls.autoRotateSpeed = 0.35;
      } else {
        controls.autoRotate = false;
      }
      controls.update();
      sphereMesh.rotation.y = THREE.MathUtils.degToRad(stateRef.current.yawCalibrado);

      constelacionGroup.visible = stateRef.current.constelacionActiva;
      if (stateRef.current.constelacionActiva && instMesh && puntosConstelacion.length > 0) {
        const tNow = stateRef.current.tiempoActual;
        const winLife = stateRef.current.estelaLifetime;
        const count = puntosConstelacion.length;
        let firstActive = -1;
        let lastActive = -1;

        for (let i = 0; i < count; i++) {
          const { ventana, pos } = puntosConstelacion[i];
          const dt = tNow - ventana.tCentro;
          const isActive = dt >= -0.1 && dt <= winLife;
          if (isActive) {
            if (firstActive === -1) firstActive = i;
            lastActive = i;
          }
          const boost = isActive ? Math.max(0.2, 1 - Math.abs(dt) / Math.max(0.2, winLife)) : 0;
          const baseScale = 0.42 + (ventana.amplitud ?? 0.4) * 0.85;
          dummy.position.copy(pos);
          dummy.scale.setScalar(isActive ? baseScale * (1.25 + boost * 1.4) : baseScale * 0.65);
          dummy.updateMatrix();
          instMesh.setMatrixAt(i, dummy.matrix);

          if (isActive) {
            colorFrecuenciaConstelacion(ventana.centroideHz, tmpCol);
            tmpCol.lerp(new THREE.Color('#ffffff'), boost * 0.45);
          } else {
            colorFrecuenciaConstelacion(ventana.centroideHz, tmpCol);
            tmpCol.lerp(COLOR_TENUE, 0.72);
          }
          instMesh.setColorAt(i, tmpCol);
        }
        instMesh.instanceMatrix.needsUpdate = true;
        if (instMesh.instanceColor) instMesh.instanceColor.needsUpdate = true;

        if (lineSegments) {
          if (firstActive !== -1 && lastActive >= firstActive) {
            const startVert = firstActive * 4;
            const endVert = Math.min(lineSegments.geometry.attributes.position.count, (lastActive + 1) * 4);
            lineSegments.geometry.setDrawRange(startVert, Math.max(0, endVert - startVert));
          } else {
            lineSegments.geometry.setDrawRange(0, 0);
          }
        }
      }

      // Proyección de hotspots desde hotspotVectorsRef (reactivo en tiempo real sin reiniciar WebGL)
      if (frameCount % 2 === 0) {
        camera.getWorldDirection(camForward);
        const curW = container.clientWidth || width;
        const curH = container.clientHeight || height;
        const hsVecs = hotspotVectorsRef.current;

        if (hsVecs.length > 0) {
          let hsSig = '';
          const nextProjected: HotspotProyectado[] = hsVecs.map(({ hotspot, pos }) => {
            toHotspot.copy(pos).sub(camera.position).normalize();
            const dot = camForward.dot(toHotspot);
            if (dot < 0.08) {
              hsSig += `${hotspot.id}:0;`;
              return { hotspot, x: -999, y: -999, visible: false };
            }
            proj.copy(pos).project(camera);
            const x = Math.round((proj.x * 0.5 + 0.5) * curW);
            const y = Math.round((-proj.y * 0.5 + 0.5) * curH);
            const onScreen = x > 30 && x < curW - 30 && y > 60 && y < curH - 70;
            hsSig += `${hotspot.id}:${onScreen ? 1 : 0}:${x}:${y}:${hotspot.titulo}:${hotspot.icono ?? ''};`;
            return { hotspot, x, y, visible: onScreen };
          });
          if (hsSig !== lastHotspotsSig) {
            lastHotspotsSig = hsSig;
            setHotspotsProyectados(nextProjected);
          }
        } else if (lastHotspotsSig !== '') {
          lastHotspotsSig = '';
          setHotspotsProyectados([]);
        }

        if (
          stateRef.current.constelacionActiva &&
          stateRef.current.mostrarNombres3D &&
          puntosConstelacion.length > 0
        ) {
          const tNow = stateRef.current.tiempoActual;
          const candidatas: Array<{
            ventana: VentanaAcustica;
            pos: THREE.Vector3;
            esActiva: boolean;
            distT: number;
          }> = [];

          for (let i = 0; i < puntosConstelacion.length; i++) {
            const { ventana, pos } = puntosConstelacion[i];
            if (!ventana.etiqueta || ventana.activa === false) continue;
            const distT = Math.abs(ventana.tCentro - tNow);
            const esActiva = distT <= 0.45;
            if (esActiva || distT <= 2.0) {
              candidatas.push({ ventana, pos, esActiva, distT });
            }
          }

          candidatas.sort((a, b) => {
            if (a.esActiva !== b.esActiva) return a.esActiva ? -1 : 1;
            return a.distT - b.distT;
          });

          const vistas = new Set<string>();
          const nuevasEtiquetas: EtiquetaConstelacionProyectada[] = [];
          let sig = '';

          for (let i = 0; i < candidatas.length; i++) {
            const { ventana, pos, esActiva } = candidatas[i];
            const nombre = ventana.etiqueta!;
            if (vistas.has(nombre)) continue;

            toHotspot.copy(pos).sub(camera.position).normalize();
            const dot = camForward.dot(toHotspot);
            if (dot < 0.12) continue;

            proj.copy(pos).project(camera);
            const x = Math.round((proj.x * 0.5 + 0.5) * curW * 2) / 2;
            const y = Math.round((-proj.y * 0.5 + 0.5) * curH * 2) / 2;
            if (x < 50 || x > curW - 50 || y < 65 || y > curH - 100) continue;

            vistas.add(nombre);
            const op = esActiva ? 1 : 0.65;
            sig += `${ventana.id}:${esActiva ? 1 : 0}:${x}:${y}:${nombre};`;
            nuevasEtiquetas.push({
              id: ventana.id,
              especie: nombre,
              especieCientifica: ventana.especieCientifica,
              x,
              y,
              esActiva,
              opacidad: op,
            });
            if (nuevasEtiquetas.length >= 3) break;
          }

          if (sig !== lastEtiquetasSig) {
            lastEtiquetasSig = sig;
            setEtiquetasConstelacion(nuevasEtiquetas);
          }
        } else if (lastEtiquetasSig !== '') {
          lastEtiquetasSig = '';
          setEtiquetasConstelacion([]);
        }
      }

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('wheel', handleWheel);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      sphereGeo.dispose();
      sphereMat.dispose();
      panoramaTexture?.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      if (instMesh) {
        instMesh.geometry.dispose();
        (instMesh.material as THREE.Material).dispose();
      }
      if (lineSegments) {
        lineSegments.geometry.dispose();
        (lineSegments.material as THREE.Material).dispose();
      }
      if (videoEl) {
        videoEl.pause();
        videoEl.src = '';
      }
      videoRef.current = null;
      renderer.dispose();
    };
  }, [
    recorrido.id,
    recorrido.panoramaColores,
    panoramaUrlEffective,
    panoramaTipoEffective,
    audioUrlEffective,
    puntosConstelacion,
  ]);

  const togglePlay = async () => {
    const next = !reproduciendo;
    const audioEl = audioRef.current;
    if (audioEl && audioUrlEffective) {
      if (next) {
        await audioEl.play().catch(() => {});
      } else {
        audioEl.pause();
      }
    }
    setReproduciendo(next);
  };

  const toggleMute = () => {
    const next = !silenciado;
    if (audioRef.current) {
      audioRef.current.muted = next;
    }
    setSilenciado(next);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    if (audioRef.current && audioUrlEffective) {
      audioRef.current.currentTime = val;
    }
    stateRef.current.tiempoActual = val;
    setTiempoActual(val);
  };

  const handleGuardarEscena = async () => {
    if (!adminAutenticado || !onGuardarEdicionRecorrido || guardandoEdicion) return;
    setGuardandoEdicion(true);
    setMensajeGuardado(null);
    try {
      const actualizado: RecorridoVisualData = {
        ...recorrido,
        titulo: tituloEdit.trim() || recorrido.titulo,
        subtitulo: subtituloEdit.trim() || recorrido.subtitulo,
        localidad: localidadEdit.trim() || recorrido.localidad,
        ecosistema: ecosistemaEdit.trim() || recorrido.ecosistema,
        coordenadasGeo: coordenadasEdit.trim() || recorrido.coordenadasGeo,
        descripcion: descripcionEdit.trim() || recorrido.descripcion,
        camaraModelo: camaraEdit.trim() || undefined,
        grabadoraAudio: grabadoraEdit.trim() || undefined,
        yawInicial: yawCalibrado,
        hotspots: hotspotsEdit,
        panoramaUrl: panoramaUrlEffective,
        panoramaTipo: panoramaTipoEffective,
        audioUrl: audioUrlEffective,
        pasaje: pasajeEdit,
      };
      const msg = await onGuardarEdicionRecorrido(actualizado, {
        panoramaFile: panoramaFileSwap,
        audioFile: audioFileSwap,
        pasajeFile: pasajeFileSwap,
      });
      setMensajeGuardado(
        typeof msg === 'string' && msg ? msg : 'Cambios del Recorrido 360° guardados.',
      );
    } catch (err) {
      setMensajeGuardado(
        err instanceof Error ? err.message : 'No se pudieron guardar los cambios del recorrido 360°.',
      );
    } finally {
      setGuardandoEdicion(false);
    }
  };

  const hotspotEnEdicion = useMemo(
    () => hotspotsEdit.find((h) => h.id === hotspotEditandoId) ?? null,
    [hotspotsEdit, hotspotEditandoId],
  );

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0c1914] text-[#f7f4eb] select-none">
      {/* Canvas 360° */}
      <div
        ref={mountRef}
        className={`absolute inset-0 h-full w-full ${
          adminAutenticado && editorAbierto && modoColocarHotspot
            ? 'cursor-crosshair'
            : 'cursor-grab active:cursor-grabbing'
        }`}
      />

      {audioUrlEffective && (
        <audio
          ref={audioRef}
          src={audioUrlEffective}
          crossOrigin="anonymous"
          loop
          onLoadedMetadata={(e) => {
            const dur = e.currentTarget.duration;
            if (Number.isFinite(dur) && dur > 0) setDuracionAudio(dur);
          }}
          onTimeUpdate={(e) => setTiempoActual(e.currentTarget.currentTime)}
          onEnded={() => setReproduciendo(false)}
        />
      )}

      {/* Indicador carga / error del panorama */}
      {cargandoPanorama && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#0c1914]/70">
          <div className="border border-[#c8a642]/40 bg-[#1b362d]/90 px-6 py-4 text-center">
            <p className="font-editorial text-xl text-[#f7f4eb]">Cargando escena equirectangular 360°…</p>
          </div>
        </div>
      )}

      {errorPanorama && (
        <div className="absolute inset-x-0 top-24 z-20 mx-auto max-w-md border border-[#9a3412]/60 bg-[#0c1914]/95 px-5 py-3 text-center text-xs text-[#fca5a5]">
          {errorPanorama}
        </div>
      )}

      {/* Aviso superior de modo colocación de hotspot */}
      {adminAutenticado && editorAbierto && modoColocarHotspot && !modoContemplacion && (
        <div className="pointer-events-none fixed left-1/2 top-20 z-30 -translate-x-1/2 border border-[#c8a642] bg-[#0c1914]/95 px-4 py-2 text-xs text-[#feca57] shadow-xl flex items-center gap-2">
          <Crosshair className="h-3.5 w-3.5 text-[#c8a642]" />
          <span>Haz clic sobre cualquier punto del panorama 360° para fijar un nuevo hotspot.</span>
          <button
            type="button"
            onClick={() => setModoColocarHotspot(false)}
            className="pointer-events-auto ml-2 underline text-[#f7f4eb]/80 hover:text-[#f7f4eb] cursor-pointer"
          >
            Cancelar
          </button>
        </div>
      )}

      {/* Hotspots interactivos y etiquetas de especies de la constelación 3D */}
      {!modoContemplacion && (
        <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
          {hotspotsProyectados.map(
            ({ hotspot, x, y, visible }) =>
              visible && (
                <button
                  key={hotspot.id}
                  type="button"
                  onClick={() => {
                    setHotspotActivo(hotspot);
                    if (adminAutenticado && editorAbierto) {
                      setHotspotEditandoId(hotspot.id);
                      setTabEditor('hotspots');
                    }
                  }}
                  style={{ transform: `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)` }}
                  className={`pointer-events-auto absolute left-0 top-0 group flex items-center gap-2 border px-3 py-1.5 text-left transition-colors cursor-pointer ${
                    adminAutenticado && editorAbierto && hotspotEditandoId === hotspot.id
                      ? 'border-[#feca57] bg-[#1b362d]/95'
                      : 'border-[#c8a642]/70 bg-[#0c1914]/92 hover:border-[#f7f4eb] hover:bg-[#1b362d]/95'
                  }`}
                >
                  {renderHotspotIcon(hotspot.icono)}
                  <span className="font-editorial text-sm font-medium text-[#f7f4eb] whitespace-nowrap">
                    {hotspot.titulo}
                  </span>
                </button>
              ),
          )}

          {constelacionActiva &&
            mostrarNombres3D &&
            etiquetasConstelacion.map((et) => (
              <div
                key={`const-${et.id}-${et.especie}`}
                style={{
                  transform: `translate3d(${et.x}px, ${et.y}px, 0) translate(-50%, -120%)`,
                  opacity: et.opacidad,
                }}
                className="absolute left-0 top-0"
              >
                <div
                  className={`border px-2.5 py-1 ${
                    et.esActiva
                      ? 'border-[#c8a642]/85 bg-[#0c1914]/94'
                      : 'border-[#f7f4eb]/20 bg-[#0c1914]/84'
                  }`}
                >
                  <p className="font-editorial text-sm leading-tight text-[#f7f4eb] whitespace-nowrap">
                    {et.especie}
                  </p>
                  {et.especieCientifica && (
                    <p className="font-editorial italic text-[11px] text-[#c8a642] whitespace-nowrap">
                      {et.especieCientifica}
                    </p>
                  )}
                </div>
              </div>
            ))}
        </div>
      )}

      {/* Cabecera Superior */}
      {!modoContemplacion && (
        <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-start justify-between gap-4 px-5 py-4 bg-gradient-to-b from-[#0c1914]/90 via-[#0c1914]/50 to-transparent">
          <div className="pointer-events-auto flex items-center gap-4">
            <button
              type="button"
              onClick={onVolver}
              className="inline-flex items-center gap-2 border border-[#f7f4eb]/20 bg-[#0c1914]/90 px-3.5 py-2 text-xs text-[#f7f4eb] transition-colors hover:border-[#c8a642] cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-[#c8a642]" />
              <span>Volver a Recorridos 360°</span>
            </button>

            <div className="hidden sm:block">
              <p className="text-[11px] uppercase tracking-widest text-[#c8a642]">
                {localidadEdit} · {coordenadasEdit}
                {camaraEdit ? ` · ${camaraEdit}` : ''}
                {grabadoraEdit ? ` · ${grabadoraEdit}` : ''}
              </p>
              <h1 className="font-editorial text-2xl font-semibold text-[#f7f4eb] leading-tight">
                {tituloEdit}
              </h1>
            </div>
          </div>

          <div className="pointer-events-auto flex items-center gap-2.5">
            {adminAutenticado && (
              <button
                type="button"
                onClick={() => setEditorAbierto((prev) => !prev)}
                aria-expanded={editorAbierto}
                className={`inline-flex items-center gap-1.5 border px-3 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  editorAbierto
                    ? 'border-[#c8a642] bg-[#c8a642] text-[#0c1914]'
                    : 'border-[#c8a642]/55 bg-[#1b362d]/90 text-[#f7f4eb] hover:border-[#c8a642]'
                }`}
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>{editorAbierto ? 'Cerrar editor 360°' : 'Editar escena 360°'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setGiroSuave((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 border px-3 py-2 text-xs transition-colors cursor-pointer ${
                giroSuave
                  ? 'border-[#c8a642] bg-[#1b362d]/92 text-[#f7f4eb]'
                  : 'border-[#f7f4eb]/20 bg-[#0c1914]/90 text-[#f7f4eb]/75 hover:border-[#c8a642]/60'
              }`}
            >
              <RotateCw className="h-3.5 w-3.5 text-[#c8a642]" />
              <span className="hidden md:inline">Giro suave</span>
            </button>

            <button
              type="button"
              onClick={() => setModoContemplacion(true)}
              className="inline-flex items-center gap-1.5 border border-[#f7f4eb]/20 bg-[#0c1914]/90 px-3 py-2 text-xs text-[#f7f4eb]/85 transition-colors hover:border-[#c8a642] cursor-pointer"
            >
              <Eye className="h-3.5 w-3.5 text-[#c8a642]" />
              <span className="hidden md:inline">Contemplación</span>
            </button>

            {adminAutenticado && onAbrirBitacora && (
              <button
                type="button"
                onClick={onAbrirBitacora}
                className="inline-flex items-center gap-1.5 border border-[#c8a642] bg-[#1b362d]/95 px-3 py-2 text-xs font-medium text-[#f7f4eb] transition-colors hover:bg-[#c8a642] hover:text-[#0c1914] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <BookOpen className="h-3.5 w-3.5 text-[#c8a642]" />
                <span className="hidden lg:inline">Bitácora I+D</span>
              </button>
            )}

            <div className="inline-flex items-center rounded-sm bg-[#f7f4eb] px-2 py-0.5 shadow-sm">
              <LogoAnida
                className="h-7 w-auto object-contain shrink-0"
                onAbrirAdmin={onAbrirAdmin}
              />
            </div>
          </div>
        </header>
      )}

      {/* Panel lateral interactivo de Edición 360° */}
      {adminAutenticado && editorAbierto && !modoContemplacion && (
        <aside
          aria-label="Editor interactivo de recorrido 360 grados"
          className="fixed left-5 top-20 z-30 flex max-h-[calc(100vh-8.5rem)] w-[min(390px,calc(100vw-2.5rem))] flex-col border border-[#c8a642]/55 bg-[#0c1914]/96 text-xs text-[#f7f4eb] shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-[#f7f4eb]/12 px-4 py-3">
            <div>
              <p className="text-[10px] uppercase tracking-widest text-[#c8a642]">
                Estudio de Escena 360°
              </p>
              <h2 className="font-editorial text-xl font-semibold text-[#f7f4eb] leading-tight">
                Edición Completa del Recorrido
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setEditorAbierto(false)}
              aria-label="Cerrar editor 360°"
              className="p-1 text-[#8ba89c] hover:text-[#f7f4eb] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-3 border-b border-[#f7f4eb]/12 bg-[#1b362d]/45">
            {(
              [
                { id: 'hotspots', label: `Hotspots (${hotspotsEdit.length})` },
                { id: 'escena', label: 'Escena / Metadatos' },
                { id: 'medios', label: 'Medios 360°' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTabEditor(t.id)}
                className={`px-2 py-2 text-[11px] font-medium transition-colors cursor-pointer ${
                  tabEditor === t.id
                    ? 'border-b-2 border-[#c8a642] bg-[#1b362d]/80 text-[#feca57]'
                    : 'text-[#8ba89c] hover:text-[#f7f4eb]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {mensajeGuardado && (
            <div className="border-b border-[#c8a642]/35 bg-[#1b362d]/85 px-4 py-2 text-[11px] text-[#feca57]">
              {mensajeGuardado}
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {tabEditor === 'hotspots' && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setModoColocarHotspot((v) => !v)}
                    className={`inline-flex items-center justify-center gap-1.5 border px-2.5 py-2 text-[11px] font-medium transition-colors cursor-pointer ${
                      modoColocarHotspot
                        ? 'border-[#feca57] bg-[#c8a642] text-[#0c1914]'
                        : 'border-[#c8a642]/55 bg-[#1b362d]/70 text-[#f7f4eb] hover:border-[#c8a642]'
                    }`}
                  >
                    <Crosshair className="h-3.5 w-3.5" />
                    <span>{modoColocarHotspot ? 'Haz clic en escena…' : 'Clic en panorama'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleAgregarHotspotEnVistaActual}
                    className="inline-flex items-center justify-center gap-1.5 border border-[#f7f4eb]/20 bg-[#1b362d]/70 px-2.5 py-2 text-[11px] font-medium text-[#f7f4eb] hover:border-[#c8a642] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5 text-[#c8a642]" />
                    <span>En vista actual</span>
                  </button>
                </div>

                {hotspotsEdit.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[10px] uppercase tracking-widest text-[#8ba89c]">
                      Puntos de Observación
                    </p>
                    <div className="max-h-32 overflow-y-auto space-y-1 pr-1">
                      {hotspotsEdit.map((hs) => {
                        const sel = hotspotEditandoId === hs.id;
                        return (
                          <div
                            key={hs.id}
                            className={`flex items-center justify-between gap-2 border px-2.5 py-1.5 ${
                              sel
                                ? 'border-[#c8a642] bg-[#1b362d]/85'
                                : 'border-[#f7f4eb]/12 bg-[#1b362d]/30'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setHotspotEditandoId(hs.id);
                                setHotspotActivo(hs);
                              }}
                              className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                            >
                              {renderHotspotIcon(hs.icono)}
                              <span className="truncate font-medium text-[#f7f4eb]">{hs.titulo}</span>
                              <span className="ml-auto shrink-0 font-mono text-[10px] text-[#8ba89c] tabular-nums">
                                {hs.azimutGrados}°/{hs.elevacionGrados}°
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEliminarHotspot(hs.id)}
                              aria-label={`Eliminar ${hs.titulo}`}
                              className="p-1 text-[#fca5a5]/75 hover:text-[#fca5a5] cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {hotspotEnEdicion ? (
                  <div className="space-y-2.5 border-t border-[#f7f4eb]/12 pt-3">
                    <p className="text-[10px] uppercase tracking-widest text-[#c8a642]">
                      Editar Hotspot Seleccionado
                    </p>
                    <div>
                      <label className="block text-[10px] text-[#8ba89c] mb-1">Título</label>
                      <input
                        type="text"
                        value={hotspotEnEdicion.titulo}
                        onChange={(e) =>
                          handleActualizarHotspot(hotspotEnEdicion.id, { titulo: e.target.value })
                        }
                        className="w-full border border-[#f7f4eb]/20 bg-[#1b362d]/75 px-2.5 py-1.5 text-xs text-[#f7f4eb] focus:border-[#c8a642] focus:outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] text-[#8ba89c] mb-1">Subtítulo</label>
                        <input
                          type="text"
                          value={hotspotEnEdicion.subtitulo}
                          onChange={(e) =>
                            handleActualizarHotspot(hotspotEnEdicion.id, { subtitulo: e.target.value })
                          }
                          className="w-full border border-[#f7f4eb]/20 bg-[#1b362d]/75 px-2.5 py-1.5 text-xs text-[#f7f4eb] focus:border-[#c8a642] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-[#8ba89c] mb-1">Categoría</label>
                        <select
                          value={hotspotEnEdicion.icono ?? 'fauna'}
                          onChange={(e) =>
                            handleActualizarHotspot(hotspotEnEdicion.id, {
                              icono: e.target.value as HotspotRecorrido['icono'],
                            })
                          }
                          className="w-full border border-[#f7f4eb]/20 bg-[#1b362d] px-2 py-1.5 text-xs text-[#f7f4eb] focus:border-[#c8a642] focus:outline-none"
                        >
                          <option value="fauna">Fauna / Aves</option>
                          <option value="flora">Flora / Bosque</option>
                          <option value="agua">Agua / Humedal</option>
                          <option value="geologia">Geología / Paisaje</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 border border-[#f7f4eb]/12 bg-[#1b362d]/40 p-2">
                      <div>
                        <div className="flex justify-between text-[10px] text-[#8ba89c]">
                          <span>Azimut</span>
                          <span className="font-mono text-[#feca57]">
                            {hotspotEnEdicion.azimutGrados}°
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-180}
                          max={180}
                          step={1}
                          value={hotspotEnEdicion.azimutGrados}
                          onChange={(e) =>
                            handleActualizarHotspot(hotspotEnEdicion.id, {
                              azimutGrados: Number(e.target.value),
                            })
                          }
                          className="w-full accent-[#c8a642] cursor-pointer"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between text-[10px] text-[#8ba89c]">
                          <span>Elevación</span>
                          <span className="font-mono text-[#feca57]">
                            {hotspotEnEdicion.elevacionGrados}°
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-85}
                          max={85}
                          step={1}
                          value={hotspotEnEdicion.elevacionGrados}
                          onChange={(e) =>
                            handleActualizarHotspot(hotspotEnEdicion.id, {
                              elevacionGrados: Number(e.target.value),
                            })
                          }
                          className="w-full accent-[#c8a642] cursor-pointer"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] text-[#8ba89c] mb-1">
                        Especies o rasgos (separados por coma)
                      </label>
                      <input
                        type="text"
                        value={(hotspotEnEdicion.especiesDestacadas ?? []).join(', ')}
                        onChange={(e) =>
                          handleActualizarHotspot(hotspotEnEdicion.id, {
                            especiesDestacadas: e.target.value
                              .split(',')
                              .map((s) => s.trim())
                              .filter(Boolean),
                          })
                        }
                        placeholder="Ej. Chercán (Troglodytes aedon), Tenca"
                        className="w-full border border-[#f7f4eb]/20 bg-[#1b362d]/75 px-2.5 py-1.5 text-xs text-[#f7f4eb] focus:border-[#c8a642] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] text-[#8ba89c] mb-1">Descripción</label>
                      <textarea
                        rows={2}
                        value={hotspotEnEdicion.descripcion}
                        onChange={(e) =>
                          handleActualizarHotspot(hotspotEnEdicion.id, {
                            descripcion: e.target.value,
                          })
                        }
                        className="w-full border border-[#f7f4eb]/20 bg-[#1b362d]/75 px-2.5 py-1.5 text-xs text-[#f7f4eb] focus:border-[#c8a642] focus:outline-none"
                      />
                    </div>
                  </div>
                ) : (
                  <p className="border border-[#f7f4eb]/12 bg-[#1b362d]/30 p-3 text-[11px] text-[#8ba89c]">
                    Aún no hay puntos de observación. Pulsa «Clic en panorama» o «En vista actual»
                    para crear uno.
                  </p>
                )}
              </>
            )}

            {tabEditor === 'escena' && (
              <div className="space-y-2.5">
                <div>
                  <label className="block text-[10px] text-[#8ba89c] mb-1">Título de la escena</label>
                  <input
                    type="text"
                    value={tituloEdit}
                    onChange={(e) => setTituloEdit(e.target.value)}
                    className="w-full border border-[#f7f4eb]/20 bg-[#1b362d]/75 px-2.5 py-1.5 text-xs text-[#f7f4eb] focus:border-[#c8a642] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-[#8ba89c] mb-1">Subtítulo</label>
                  <input
                    type="text"
                    value={subtituloEdit}
                    onChange={(e) => setSubtituloEdit(e.target.value)}
                    className="w-full border border-[#f7f4eb]/20 bg-[#1b362d]/75 px-2.5 py-1.5 text-xs text-[#f7f4eb] focus:border-[#c8a642] focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-[#8ba89c] mb-1">Localidad</label>
                    <input
                      type="text"
                      value={localidadEdit}
                      onChange={(e) => setLocalidadEdit(e.target.value)}
                      className="w-full border border-[#f7f4eb]/20 bg-[#1b362d]/75 px-2.5 py-1.5 text-xs text-[#f7f4eb] focus:border-[#c8a642] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-[#8ba89c] mb-1">Coordenadas</label>
                    <input
                      type="text"
                      value={coordenadasEdit}
                      onChange={(e) => setCoordenadasEdit(e.target.value)}
                      className="w-full border border-[#f7f4eb]/20 bg-[#1b362d]/75 px-2.5 py-1.5 text-xs text-[#f7f4eb] focus:border-[#c8a642] focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] text-[#8ba89c] mb-1">Ecosistema</label>
                  <input
                    type="text"
                    value={ecosistemaEdit}
                    onChange={(e) => setEcosistemaEdit(e.target.value)}
                    className="w-full border border-[#f7f4eb]/20 bg-[#1b362d]/75 px-2.5 py-1.5 text-xs text-[#f7f4eb] focus:border-[#c8a642] focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-[#8ba89c] mb-1">Cámara / Rig 360°</label>
                    <input
                      type="text"
                      value={camaraEdit}
                      onChange={(e) => setCamaraEdit(e.target.value)}
                      placeholder="Insta360 X4…"
                      className="w-full border border-[#f7f4eb]/20 bg-[#1b362d]/75 px-2.5 py-1.5 text-xs text-[#f7f4eb] focus:border-[#c8a642] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-[#8ba89c] mb-1">Grabadora de audio</label>
                    <input
                      type="text"
                      value={grabadoraEdit}
                      onChange={(e) => setGrabadoraEdit(e.target.value)}
                      placeholder="Zoom H3-VR…"
                      className="w-full border border-[#f7f4eb]/20 bg-[#1b362d]/75 px-2.5 py-1.5 text-xs text-[#f7f4eb] focus:border-[#c8a642] focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] text-[#8ba89c] mb-1">Descripción</label>
                  <textarea
                    rows={3}
                    value={descripcionEdit}
                    onChange={(e) => setDescripcionEdit(e.target.value)}
                    className="w-full border border-[#f7f4eb]/20 bg-[#1b362d]/75 px-2.5 py-1.5 text-xs text-[#f7f4eb] focus:border-[#c8a642] focus:outline-none"
                  />
                </div>
                <p className="text-[11px] text-[#8ba89c]">
                  Horizonte inicial guardado al confirmar:{' '}
                  <span className="font-mono text-[#feca57]">
                    {yawCalibrado > 0 ? `+${yawCalibrado}°` : `${yawCalibrado}°`}
                  </span>
                </p>
              </div>
            )}

            {tabEditor === 'medios' && (
              <div className="space-y-3">
                <p className="text-[11px] leading-relaxed text-[#8ba89c]">
                  Puedes sustituir la fotografía/video equirectangular 360°, el audio ambiental o la
                  constelación sonora 3D de esta escena antes de guardar.
                </p>

                <input
                  ref={panoramaSwapInputRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,.mp4,.webm,.mov,image/*,video/*"
                  className="hidden"
                  onChange={(e) => handleSwapPanoramaFile(e.target.files?.[0] || null)}
                />
                <button
                  type="button"
                  onClick={() => panoramaSwapInputRef.current?.click()}
                  className="w-full border border-dashed border-[#c8a642]/45 bg-[#1b362d]/50 px-3 py-2.5 text-left hover:border-[#c8a642] cursor-pointer"
                >
                  <span className="flex items-center gap-2 font-medium text-[#f7f4eb]">
                    <ImageIcon className="h-4 w-4 text-[#c8a642]" />
                    <span>
                      {panoramaFileSwap
                        ? panoramaFileSwap.name
                        : 'Reemplazar Panorama 360° (foto o video)'}
                    </span>
                  </span>
                </button>

                <input
                  ref={audioSwapInputRef}
                  type="file"
                  accept=".wav,.mp3,.ogg,.webm,audio/*"
                  className="hidden"
                  onChange={(e) => handleSwapAudioFile(e.target.files?.[0] || null)}
                />
                <button
                  type="button"
                  onClick={() => audioSwapInputRef.current?.click()}
                  className="w-full border border-dashed border-[#f7f4eb]/25 bg-[#1b362d]/40 px-3 py-2.5 text-left hover:border-[#c8a642] cursor-pointer"
                >
                  <span className="flex items-center gap-2 font-medium text-[#f7f4eb]">
                    <FileAudio className="h-4 w-4 text-[#c8a642]" />
                    <span>
                      {audioFileSwap ? audioFileSwap.name : 'Reemplazar Audio ambiental'}
                    </span>
                  </span>
                </button>

                <input
                  ref={pasajeSwapInputRef}
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => void handleSwapPasajeJson(e.target.files?.[0] || null)}
                />
                <button
                  type="button"
                  onClick={() => pasajeSwapInputRef.current?.click()}
                  className="w-full border border-dashed border-[#f7f4eb]/25 bg-[#1b362d]/40 px-3 py-2.5 text-left hover:border-[#c8a642] cursor-pointer"
                >
                  <span className="flex items-center gap-2 font-medium text-[#f7f4eb]">
                    <FileJson className="h-4 w-4 text-[#c8a642]" />
                    <span>
                      {pasajeFileSwap
                        ? pasajeFileSwap.name
                        : 'Cargar / actualizar Constelación pasaje.json'}
                    </span>
                  </span>
                </button>
              </div>
            )}
          </div>

          {adminAutenticado && onGuardarEdicionRecorrido && (
            <div className="border-t border-[#f7f4eb]/12 bg-[#1b362d]/45 p-3">
              <button
                type="button"
                disabled={guardandoEdicion}
                onClick={() => void handleGuardarEscena()}
                className="inline-flex w-full items-center justify-center gap-2 border border-[#c8a642] bg-[#c8a642] px-3 py-2 text-xs font-medium text-[#0c1914] hover:bg-[#d8b85b] disabled:opacity-50 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                <span>
                  {guardandoEdicion ? 'Guardando escena 360°…' : 'Guardar Recorrido 360°'}
                </span>
              </button>
            </div>
          )}
        </aside>
      )}

      {/* Botón discreto para salir de Modo Contemplación */}
      {modoContemplacion && (
        <button
          type="button"
          onClick={() => setModoContemplacion(false)}
          className="fixed right-5 top-5 z-30 border border-[#f7f4eb]/25 bg-[#0c1914]/90 px-3.5 py-2 text-xs text-[#f7f4eb]/85 hover:border-[#c8a642] cursor-pointer"
        >
          Mostrar controles
        </button>
      )}

      {/* Tarjeta editorial del Hotspot seleccionado */}
      {hotspotActivo && !modoContemplacion && (
        <aside className="fixed right-5 top-24 z-30 w-[calc(100vw-2.5rem)] max-w-sm border border-[#c8a642]/55 bg-[#0c1914]/94 p-5 text-[#f7f4eb] shadow-2xl">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] uppercase tracking-widest text-[#c8a642]">
                Punto de Observación
              </p>
              <h2 className="mt-1 font-editorial text-2xl font-semibold text-[#f7f4eb]">
                {hotspotActivo.titulo}
              </h2>
              <p className="font-editorial italic text-sm text-[#f7f4eb]/75">
                {hotspotActivo.subtitulo}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setHotspotActivo(null)}
              aria-label="Cerrar punto de observación"
              className="p-1 text-[#f7f4eb]/70 hover:text-[#f7f4eb] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <p className="mt-3 text-xs leading-relaxed text-[#f7f4eb]/85">
            {hotspotActivo.descripcion}
          </p>

          {hotspotActivo.especiesDestacadas && hotspotActivo.especiesDestacadas.length > 0 && (
            <div className="mt-4 border-t border-[#f7f4eb]/12 pt-3">
              <p className="text-[11px] uppercase tracking-wider text-[#8ba89c]">
                Especies y rasgos bioacústicos
              </p>
              <ul className="mt-1.5 space-y-1">
                {hotspotActivo.especiesDestacadas.map((esp) => (
                  <li key={esp} className="font-editorial italic text-sm text-[#c8a642]">
                    {esp}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      )}

      {/* Consola inferior de audio y constelación 3D opcional */}
      {!modoContemplacion && (
        <footer className="fixed inset-x-0 bottom-0 z-20 border-t border-[#f7f4eb]/12 bg-[#0c1914]/94 px-5 py-3.5">
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4">
            <div className="flex flex-1 min-w-[260px] items-center gap-3">
              <button
                type="button"
                onClick={togglePlay}
                aria-label={reproduciendo ? 'Pausar sonido ambiental' : 'Reproducir sonido ambiental'}
                className="flex h-9 w-9 items-center justify-center border border-[#c8a642] bg-[#1b362d] text-[#f7f4eb] hover:bg-[#23473b] cursor-pointer shrink-0"
              >
                {reproduciendo ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={toggleMute}
                aria-label={silenciado ? 'Activar sonido' : 'Silenciar'}
                className="p-2 text-[#f7f4eb]/75 hover:text-[#c8a642] cursor-pointer shrink-0"
              >
                {silenciado ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>

              <div className="flex flex-1 items-center gap-2.5">
                <span className="text-[11px] tabular-nums text-[#8ba89c]">
                  {formatearTiempo(tiempoActual)}
                </span>
                <input
                  type="range"
                  min={0}
                  max={Math.max(1, duracionAudio)}
                  step={0.1}
                  value={Math.min(tiempoActual, duracionAudio)}
                  onChange={handleSeek}
                  aria-label="Posición del paisaje sonoro"
                  className="w-full accent-[#c8a642] cursor-pointer"
                />
                <span className="text-[11px] tabular-nums text-[#8ba89c]">
                  {formatearTiempo(duracionAudio)}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 border border-[#f7f4eb]/15 bg-[#1b362d]/55 px-3 py-1.5 text-[11px]">
                <span className="text-[#8ba89c] whitespace-nowrap">Horizonte (Yaw)</span>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  step={1}
                  value={yawCalibrado}
                  onChange={(e) => setYawCalibrado(Number(e.target.value))}
                  aria-label="Calibración de horizonte Yaw en grados"
                  className="w-20 accent-[#c8a642] cursor-pointer"
                />
                <span className="tabular-nums text-[#c8a642] w-9 text-right">
                  {yawCalibrado > 0 ? `+${yawCalibrado}°` : `${yawCalibrado}°`}
                </span>
                {yawCalibrado !== (recorrido.yawInicial ?? 0) && (
                  <button
                    type="button"
                    onClick={() => setYawCalibrado(recorrido.yawInicial ?? 0)}
                    title="Restablecer orientación inicial"
                    className="text-[10px] text-[#f7f4eb]/75 hover:text-[#c8a642] underline cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </div>

              {constelacionActiva && pasajeEdit && (
                <>
                  <button
                    type="button"
                    onClick={() => setMostrarNombres3D((prev) => !prev)}
                    aria-pressed={mostrarNombres3D}
                    className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      mostrarNombres3D
                        ? 'border-[#c8a642] bg-[#1b362d]/95 text-[#f7f4eb]'
                        : 'border-[#f7f4eb]/20 bg-[#0c1914]/85 text-[#8ba89c] hover:border-[#c8a642]/55'
                    }`}
                  >
                    <Tag className="h-3.5 w-3.5 text-[#c8a642]" />
                    <span>Nombres en 3D</span>
                  </button>

                  <div className="flex items-center gap-2 border border-[#f7f4eb]/15 bg-[#1b362d]/55 px-3 py-1.5 text-[11px]">
                    <span className="text-[#8ba89c]">Estela</span>
                    <input
                      type="range"
                      min={0.2}
                      max={4.0}
                      step={0.1}
                      value={estelaLifetime}
                      onChange={(e) => setEstelaLifetime(Number(e.target.value))}
                      className="w-20 accent-[#c8a642] cursor-pointer"
                    />
                    <span className="tabular-nums text-[#c8a642]">{estelaLifetime.toFixed(1)}s</span>
                  </div>
                </>
              )}

              <button
                type="button"
                disabled={!pasajeEdit}
                onClick={() => setConstelacionActiva((prev) => !prev)}
                className={`inline-flex items-center gap-2 border px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer disabled:opacity-45 ${
                  constelacionActiva
                    ? 'border-[#c8a642] bg-[#c8a642] text-[#0c1914]'
                    : 'border-[#c8a642]/55 bg-[#1b362d]/80 text-[#f7f4eb] hover:border-[#c8a642]'
                }`}
              >
                {constelacionActiva ? (
                  <Sparkles className="h-3.5 w-3.5" />
                ) : (
                  <Compass className="h-3.5 w-3.5 text-[#c8a642]" />
                )}
                <span>
                  Constelación Sonora 3D ({constelacionActiva ? 'Ocultar' : 'Activar'})
                </span>
              </button>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
};
