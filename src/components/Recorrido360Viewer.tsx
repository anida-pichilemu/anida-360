import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  ArrowLeft,
  BookOpen,
  Compass,
  Eye,
  MapPin,
  Pause,
  Play,
  RotateCw,
  Sparkles,
  Tag,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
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

interface Recorrido360ViewerProps {
  recorrido: RecorridoVisualData;
  adminAutenticado?: boolean;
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
    const sx = ((i * 7919) % w);
    const sy = ((i * 3571) % Math.floor(h * 0.28));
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

  // Detalles propios de cada ecosistema
  if (colores.elementos === 'acantilado-mar') {
    // Reflejo marino bajo el sol y líneas de marejada
    ctx.fillStyle = 'rgba(224, 180, 128, 0.16)';
    for (let i = 0; i < 18; i++) {
      const ry = horizonY + 28 + i * 14;
      const rw = 260 - i * 8;
      ctx.fillRect(sunPx - rw / 2, ry, rw, 2.5);
    }
  } else if (colores.elementos === 'humedal-salina') {
    // Espejos geométricos de salina reflejando el cielo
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
    // Copas de espinos y boldos en el horizonte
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

  // Banda de bruma cálida sobre el horizonte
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

export const Recorrido360Viewer: React.FC<Recorrido360ViewerProps> = ({
  recorrido,
  adminAutenticado = false,
  onVolver,
  onAbrirAdmin,
  onAbrirBitacora,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);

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

  useEffect(() => {
    setYawCalibrado(recorrido.yawInicial ?? 0);
  }, [recorrido.id, recorrido.yawInicial]);

  useEffect(() => {
    stateRef.current.constelacionActiva = constelacionActiva;
    stateRef.current.mostrarNombres3D = mostrarNombres3D;
    stateRef.current.estelaLifetime = estelaLifetime;
    stateRef.current.giroSuave = giroSuave;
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
    yawCalibrado,
    reproduciendo,
    tiempoActual,
    duracionAudio,
  ]);

  const puntosConstelacion = useMemo(() => {
    if (!recorrido.pasaje) return [];
    const total = recorrido.pasaje.ventanas.length;
    return recorrido.pasaje.ventanas.map((v, i) => ({
      ventana: v,
      pos: proyectarVentanaConstelacion(v, i, total),
    }));
  }, [recorrido.pasaje]);

  // Escena Three.js 360° equirectangular + constelación sonora superpuesta opcional
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    setErrorPanorama(null);
    setCargandoPanorama(recorrido.panoramaTipo !== 'sintetico');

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

    // Esfera equirectangular 360°
    const sphereGeo = new THREE.SphereGeometry(140, 64, 40);
    sphereGeo.scale(-1, 1, 1);

    let panoramaTexture: THREE.Texture | null = null;
    let videoEl: HTMLVideoElement | null = null;

    const sphereMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.FrontSide,
    });

    if (recorrido.panoramaTipo === 'video' && recorrido.panoramaUrl) {
      videoEl = document.createElement('video');
      videoEl.src = recorrido.panoramaUrl;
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
    } else if (recorrido.panoramaTipo === 'imagen' && recorrido.panoramaUrl) {
      const loader = new THREE.TextureLoader();
      loader.setCrossOrigin('anonymous');
      loader.load(
        recorrido.panoramaUrl,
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

    // Constelación Sonora 3D superpuesta (Toggle)
    const constelacionGroup = new THREE.Group();
    constelacionGroup.visible = stateRef.current.constelacionActiva;
    scene.add(constelacionGroup);

    // Aro dorado astrolabio de horizonte alrededor del observador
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

      // Telaraña de 1px sincronizada con el tiempo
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

    const hotspotVectors = recorrido.hotspots.map((hs) => ({
      hotspot: hs,
      pos: esfericoACartesiano(hs.azimutGrados, hs.elevacionGrados, 90),
    }));

    const camForward = new THREE.Vector3();
    const toHotspot = new THREE.Vector3();
    const proj = new THREE.Vector3();
    let lastTime = performance.now();
    let frameCount = 0;
    let lastEtiquetasSig = '';
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const now = performance.now();
      const delta = Math.min(0.08, (now - lastTime) / 1000);
      lastTime = now;
      frameCount++;

      // Sincronía de reloj cuando el usuario reproduce sin audio externo o con audio
      if (stateRef.current.reproduciendo) {
        if (audioRef.current && recorrido.audioUrl) {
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

      // Visibilidad y estela de la constelación 3D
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

      // Proyección de hotspots y etiquetas de aves de la constelación sonora 3D
      if (frameCount % 2 === 0) {
        camera.getWorldDirection(camForward);
        const curW = container.clientWidth || width;
        const curH = container.clientHeight || height;

        if (hotspotVectors.length > 0) {
          const nextProjected: HotspotProyectado[] = hotspotVectors.map(({ hotspot, pos }) => {
            toHotspot.copy(pos).sub(camera.position).normalize();
            const dot = camForward.dot(toHotspot);
            if (dot < 0.08) {
              return { hotspot, x: -999, y: -999, visible: false };
            }
            proj.copy(pos).project(camera);
            const x = (proj.x * 0.5 + 0.5) * curW;
            const y = (-proj.y * 0.5 + 0.5) * curH;
            const onScreen = x > 30 && x < curW - 30 && y > 60 && y < curH - 70;
            return { hotspot, x, y, visible: onScreen };
          });
          setHotspotsProyectados(nextProjected);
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
            const x = Math.round(((proj.x * 0.5 + 0.5) * curW) * 2) / 2;
            const y = Math.round(((-proj.y * 0.5 + 0.5) * curH) * 2) / 2;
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
  }, [recorrido, puntosConstelacion]);

  const togglePlay = async () => {
    const next = !reproduciendo;
    const audioEl = audioRef.current;
    if (audioEl && recorrido.audioUrl) {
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
    if (audioRef.current && recorrido.audioUrl) {
      audioRef.current.currentTime = val;
    }
    stateRef.current.tiempoActual = val;
    setTiempoActual(val);
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0c1914] text-[#f7f4eb] select-none">
      {/* Canvas 360° */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full cursor-grab active:cursor-grabbing" />

      {recorrido.audioUrl && (
        <audio
          ref={audioRef}
          src={recorrido.audioUrl}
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

      {/* Hotspots interactivos y etiquetas de especies de la constelación 3D */}
      {!modoContemplacion && (
        <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
          {hotspotsProyectados.map(
            ({ hotspot, x, y, visible }) =>
              visible && (
                <button
                  key={hotspot.id}
                  type="button"
                  onClick={() => setHotspotActivo(hotspot)}
                  style={{ transform: `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)` }}
                  className="pointer-events-auto absolute left-0 top-0 group flex items-center gap-2 border border-[#c8a642]/70 bg-[#0c1914]/92 px-3 py-1.5 text-left transition-colors hover:border-[#f7f4eb] hover:bg-[#1b362d]/95 cursor-pointer"
                >
                  <MapPin className="h-3.5 w-3.5 text-[#c8a642] shrink-0" />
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
                {recorrido.localidad} · {recorrido.coordenadasGeo}
                {recorrido.camaraModelo ? ` · ${recorrido.camaraModelo}` : ''}
                {recorrido.grabadoraAudio ? ` · ${recorrido.grabadoraAudio}` : ''}
              </p>
              <h1 className="font-editorial text-2xl font-semibold text-[#f7f4eb] leading-tight">
                {recorrido.titulo}
              </h1>
            </div>
          </div>

          <div className="pointer-events-auto flex items-center gap-3">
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
                <span>Bitácora I+D y Manuales</span>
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
            {/* Reproducción del audio ambiental */}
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

            {/* Calibración de Horizonte (Yaw) + Toggle Constelación Sonora 3D + Estela */}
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

              {constelacionActiva && recorrido.pasaje && (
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
                disabled={!recorrido.pasaje}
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
