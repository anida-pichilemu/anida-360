import React, { useState } from 'react';
import {
  BookOpen,
  Compass,
  Cpu,
  Download,
  FileCode2,
  FileText,
  FlaskConical,
  Layers,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { ESQUEMA_CSV_COLUMNAS } from '../data/bitacoraData';
import { exportarManualCompletoPdf } from '../utils/pdfManualExporter';
import { LogoAnida } from './LogoAnida';

type TabBitacora = 'metodologia' | 'usuario' | 'admin' | 'utilidades';

interface BitacoraIDModalProps {
  abierto: boolean;
  onCerrar: () => void;
}

const GUIA_MARKDOWN_EXPORT = `# ANIDA 360° — Bitácora I+D, Metodología y Manuales Operativos

## 1. Metodología Científica y Matemática (I+D)
- **Captura y Segmentación:** Modo audible remuestreado a 48.000 Hz mono vía OfflineAudioContext en micro-ventanas continuas de 30 ms (1.440 muestras). Modo ultrasónico (20 kHz – 96 kHz) mediante lectura directa RIFF/WAV PCM/Float preservando 96 kHz o 192 kHz nativos.
- **Descriptores Físicos (FFT Radix-2 + Ventana Hann):**
  - Eje X — Centroide Espectral: baricentro frecuencial log₂(max(45, C)).
  - Eje Y — Dispersión Espectral: desviación estándar espectral log₂(max(35, σ)).
  - Eje Z — Flujo Espectral: variación positiva normalizada log₁ₚ(F · 24).
  - Escala de Nodo — Amplitud RMS normalizada al percentil P98 del pasaje ([0.06, 1.0]).
- **Proyección 360°:** Normalización robusta (P04–P96) proyectada sobre esfera de radio 15 u a 32 u dentro de astrolabio de 35 u.
- **Reconocimiento Paralelo:** ONNX Runtime Web (WebGPU -> WASM) sobre macro-ventanas de 3,0 s (salto 0,5 s) en paralelo con el análisis espectral de 30 ms y heurística territorial del Secano Costero.
- **Limpieza Espectral y Overlap-Add:** Filtro Pasa-Altos de 4º orden (2x BiquadFilterNode), piso de ruido P20 por bin, Sustracción Espectral Adaptativa, Puerta de Planitud Espectral, resíntesis STFT/ISTFT Hann (hop 512) y crossfade raised-cosine de 10 ms (máscara) / 15 ms (extracción de especie).

## 2. Manual de Uso — Visitante
- Arrastra para rotar 360°, usa la rueda para zoom/FOV, alterna Orbital / Predictivo / Inmersivo y calibra Estela/Lifetime (0.1s–5.0s).
- Activa/oculta «Mostrar Nombres en 3D» y «Ficha Característica» para entrenamiento auditivo.
- En Espectro Ultrasónico (20–96 kHz), activa «Escucha Ralentizada (0.15x)» para llevar ecolocalizaciones al rango audible.

## 3. Manual de Operación — Administrador
- Acceso por doble clic o pulsación continua (3s) en el logotipo ANIDA (o Ctrl+Shift+A), protegido por secreto ADMIN_PASSCODE en Worker.
- Flujo óptimo en Estudio Acústico: (1) Barrido con Filtro Espectral -> (2) Lazo de Aislamiento -> (3) Pincel 3D / Clic individual (Ctrl+Z para deshacer).
- Extrae especies individuales desde «Especies Detectadas en este Pasaje», edita la ficha inline y publica en Cloudflare R2 + D1 o exporta pasaje.json y CSV matemático para TouchDesigner, Blender o Unreal Engine.
`;

export const BitacoraIDModal: React.FC<BitacoraIDModalProps> = ({ abierto, onCerrar }) => {
  const [tab, setTab] = useState<TabBitacora>('metodologia');
  const [generandoPdf, setGenerandoPdf] = useState(false);

  if (!abierto) return null;

  const handleDescargarGuia = () => {
    const blob = new Blob([GUIA_MARKDOWN_EXPORT], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ANIDA360_Bitacora_ID_Manuales.md';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDescargarPdf = async () => {
    if (generandoPdf) return;
    setGenerandoPdf(true);
    try {
      await exportarManualCompletoPdf();
    } finally {
      setGenerandoPdf(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bitacora-id-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0c1914]/84 p-4 sm:p-6"
    >
      <div className="relative flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden border border-[#c8a642]/50 bg-[#f7f4eb] text-[#1b362d] shadow-2xl">
        {/* Cabecera Editorial */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1b362d]/15 bg-[#f2eee1] px-6 py-4">
          <div className="flex items-center gap-3.5">
            <LogoAnida className="h-9 w-auto object-contain shrink-0" />
            <div>
              <p className="text-[11px] uppercase tracking-widest text-[#9a7b24] font-medium">
                Visor del Administrador · Centro de Documentación Técnica
              </p>
              <h2
                id="bitacora-id-title"
                className="font-editorial text-2xl sm:text-3xl font-semibold text-[#1b362d] leading-tight"
              >
                Bitácora I+D, Metodología y Manuales
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={generandoPdf}
              onClick={() => void handleDescargarPdf()}
              className="inline-flex items-center gap-1.5 border border-[#1b362d] bg-[#1b362d] px-3.5 py-1.5 text-xs font-medium text-[#f7f4eb] transition-colors hover:bg-[#13261f] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText className="h-3.5 w-3.5 text-[#c8a642]" />
              <span>{generandoPdf ? 'Generando PDF…' : 'Descargar Manual Completo (PDF)'}</span>
            </button>
            <button
              type="button"
              onClick={handleDescargarGuia}
              className="inline-flex items-center gap-1.5 border border-[#1b362d]/25 bg-[#fbf9f3] px-3 py-1.5 text-xs font-medium text-[#1b362d] transition-colors hover:border-[#c8a642] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-[#c8a642]" />
              <span>Exportar Guía (.md)</span>
            </button>
            <button
              type="button"
              onClick={onCerrar}
              aria-label="Cerrar Bitácora I+D y Manuales"
              className="border border-transparent p-1.5 text-[#1b362d]/70 transition-colors hover:border-[#1b362d]/20 hover:text-[#1b362d] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Navegación por 4 pestañas documentales */}
        <div
          role="tablist"
          aria-label="Secciones de documentación técnica I+D"
          className="flex flex-wrap items-center gap-1.5 border-b border-[#1b362d]/15 bg-[#fbf9f3] px-6 py-3"
        >
          {(
            [
              {
                id: 'metodologia' as TabBitacora,
                label: '01 · Metodología I+D',
                Icon: FlaskConical,
              },
              {
                id: 'usuario' as TabBitacora,
                label: '02 · Manual de Usuario',
                Icon: UserCheck,
              },
              {
                id: 'admin' as TabBitacora,
                label: '03 · Manual de Operación (Admin)',
                Icon: ShieldCheck,
              },
              {
                id: 'utilidades' as TabBitacora,
                label: '04 · Utilidades Prácticas',
                Icon: Compass,
              },
            ] as const
          ).map(({ id, label, Icon }) => {
            const activo = tab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={activo}
                onClick={() => setTab(id)}
                className={`inline-flex items-center gap-1.5 border px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activo
                    ? 'border-[#1b362d] bg-[#1b362d] text-[#f7f4eb]'
                    : 'border-[#1b362d]/15 bg-[#f7f4eb] text-[#1b362d]/75 hover:border-[#c8a642] hover:text-[#1b362d]'
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${activo ? 'text-[#c8a642]' : 'text-[#1b362d]/60'}`} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Cuerpo editorial scrollable */}
        <div className="overflow-y-auto px-6 py-6 space-y-8">
          {/* ================================================================= */}
          {/* PESTAÑA 1: METODOLOGÍA CIENTÍFICA Y MATEMÁTICA (I+D)              */}
          {/* ================================================================= */}
          {tab === 'metodologia' && (
            <div className="space-y-8">
              <div className="border-b border-[#1b362d]/12 pb-5">
                <p className="text-xs uppercase tracking-widest text-[#9a7b24] font-medium">
                  Arquitectura de Señales · 100% En Navegador
                </p>
                <h3 className="mt-1 font-editorial text-3xl font-semibold text-[#1b362d]">
                  Del audio de campo a la cartografía esférica de timbre 3D
                </h3>
                <p className="mt-2.5 max-w-3xl text-sm leading-relaxed text-[#1b362d]/82">
                  ANIDA 360° transforma grabaciones bioacústicas en coordenadas espaciales sin
                  reducción dimensional estocástica (sin UMAP ni t-SNE): cada punto en la bóveda
                  corresponde a una micro-ventana determinista de <span className="font-mono font-medium">30 ms</span>{' '}
                  cuya posición <span className="font-mono">(X, Y, Z)</span> representa propiedades
                  físicas reproducibles del espectro.
                </p>
              </div>

              {/* Bloque 1: Captura y Segmentación */}
              <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <article className="border border-[#1b362d]/15 bg-[#fbf9f3] p-5">
                  <div className="flex items-center justify-between text-xs text-[#9a7b24] font-mono">
                    <span>FASE 01 · DECODIFICACIÓN</span>
                    <span>30 ms / ventana</span>
                  </div>
                  <h4 className="mt-2 font-editorial text-xl font-semibold text-[#1b362d]">
                    Segmentación y preservación de tasa de muestreo
                  </h4>
                  <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[#1b362d]/80">
                    <li>
                      <strong className="text-[#1b362d]">Modo Audible (20 Hz – 20 kHz):</strong>{' '}
                      remuestreo determinista a <span className="font-mono">48.000 Hz</span> mono
                      mediante <span className="font-mono">OfflineAudioContext</span>, segmentando en
                      ventanas contiguas de <span className="font-mono">1.440 muestras</span>{' '}
                      (<span className="font-mono">WINDOW_SECONDS = 0.03 s</span>).
                    </li>
                    <li>
                      <strong className="text-[#1b362d]">Modo Ultrasónico (20 kHz – 96 kHz):</strong>{' '}
                      decodificador RIFF/WAV nativo (PCM 8/16/24/32-bit y Float32) que lee la cabecera
                      sin pasar por el remuestreo del hardware, conservando{' '}
                      <span className="font-mono">96 kHz</span> o <span className="font-mono">192 kHz</span>{' '}
                      originales.
                    </li>
                  </ul>
                </article>

                <article className="border border-[#1b362d]/15 bg-[#fbf9f3] p-5">
                  <div className="flex items-center justify-between text-xs text-[#9a7b24] font-mono">
                    <span>FASE 02 · FFT RADIX-2</span>
                    <span>Hann · 2048 pts</span>
                  </div>
                  <h4 className="mt-2 font-editorial text-xl font-semibold text-[#1b362d]">
                    Resolución frecuencial y cálculo de bandas
                  </h4>
                  <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[#1b362d]/80">
                    <li>
                      Cada micro-ventana de 30 ms se pondera con una{' '}
                      <strong className="text-[#1b362d]">ventana de Hann</strong> y se transforma vía{' '}
                      <span className="font-mono">FFT Radix-2</span> de{' '}
                      <span className="font-mono">2.048</span> puntos (<span className="font-mono">23,44 Hz/bin</span>{' '}
                      a 48 kHz; escala dinámica hasta 16.384 pts en altas tasas).
                    </li>
                    <li>
                      Se integran energías normalizadas en tres bandas territoriales: Graves (oleaje y
                      viento), Medios (bosque y sotobosque) y Agudos (coro aviar o ecolocalización).
                    </li>
                  </ul>
                </article>
              </section>

              {/* Bloque 2: Descriptores Físicos 3D */}
              <section className="border border-[#1b362d]/15 bg-[#fbf9f3] p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#1b362d]/12">
                  <div>
                    <p className="text-xs font-mono uppercase tracking-wider text-[#9a7b24]">
                      Fase 03 · Proyección Cartesiana y Esférica
                    </p>
                    <h4 className="mt-1 font-editorial text-2xl font-semibold text-[#1b362d]">
                      Significado matemático de los ejes en la bóveda 360°
                    </h4>
                  </div>
                  <span className="font-mono text-xs text-[#1b362d]/70 tabular-nums">
                    Radio bóveda: 15.0 u – 32.0 u · Astrolabio: 35.0 u
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="border border-[#1b362d]/12 bg-[#f7f4eb] p-4">
                    <p className="font-mono text-[11px] text-[#9a7b24]">EJE X · BRILLO</p>
                    <p className="mt-1 font-editorial text-lg font-semibold">Centroide Espectral</p>
                    <p className="mt-1.5 font-mono text-[11px] text-[#1b362d]/80">
                      log₂(max(45, Σ f·|X(f)| / Σ|X(f)|))
                    </p>
                    <p className="mt-2 text-xs text-[#1b362d]/75 leading-relaxed">
                      Ubica el centro de gravedad en Hz. Separa oleaje grave de trinos agudos y
                      barridos FM ultrasónicos.
                    </p>
                  </div>

                  <div className="border border-[#1b362d]/12 bg-[#f7f4eb] p-4">
                    <p className="font-mono text-[11px] text-[#9a7b24]">EJE Y · PUREZA TONAL</p>
                    <p className="mt-1 font-editorial text-lg font-semibold">Dispersión Espectral</p>
                    <p className="mt-1.5 font-mono text-[11px] text-[#1b362d]/80">
                      log₂(max(35, √(Σ(f − C)²·|X(f)| / Σ|X(f)|)))
                    </p>
                    <p className="mt-2 text-xs text-[#1b362d]/75 leading-relaxed">
                      Mide el ancho de banda alrededor del centroide. Silbidos puros quedan abajo;
                      viento o chasquidos amplios suben.
                    </p>
                  </div>

                  <div className="border border-[#1b362d]/12 bg-[#f7f4eb] p-4">
                    <p className="font-mono text-[11px] text-[#9a7b24]">EJE Z · DINÁMICA</p>
                    <p className="mt-1 font-editorial text-lg font-semibold">Flujo Espectral</p>
                    <p className="mt-1.5 font-mono text-[11px] text-[#1b362d]/80">
                      log₁ₚ(√Σ max(0, |X̂ₜ(k)| − |X̂ₜ₋₁(k)|)² · 24)
                    </p>
                    <p className="mt-2 text-xs text-[#1b362d]/75 leading-relaxed">
                      Detecta cambios súbitos entre ventanas consecutivas de 30 ms (ataques de trinos,
                      castañeteos y modulaciones).
                    </p>
                  </div>

                  <div className="border border-[#1b362d]/12 bg-[#f7f4eb] p-4">
                    <p className="font-mono text-[11px] text-[#9a7b24]">ESCALA · ENERGÍA</p>
                    <p className="mt-1 font-editorial text-lg font-semibold">Amplitud RMS</p>
                    <p className="mt-1.5 font-mono text-[11px] text-[#1b362d]/80">
                      clamp((RMS / P₉₈)^0.78, 0.06, 1.0)
                    </p>
                    <p className="mt-2 text-xs text-[#1b362d]/75 leading-relaxed">
                      Modula el diámetro de cada nodo en el InstancedMesh y controla la intensidad de
                      su destello al paso del reloj.
                    </p>
                  </div>
                </div>

                <p className="mt-4 text-xs text-[#1b362d]/75 leading-relaxed">
                  Para evitar que valores extremos colapsen la nube, cada eje se centra en su mediana y
                  se normaliza suavemente con <span className="font-mono">tanh(0.85 · (v − P₅₀) / span)</span>{' '}
                  sobre percentiles <span className="font-mono">P₀₄–P₉₆</span> antes de proyectarse en la
                  bóveda esférica (donde el radio oscila según energía y dispersión entre 15 u y 32 u).
                </p>
              </section>

              {/* Bloque 3: Inferencia Neuronal + Limpieza Espectral */}
              <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <article className="border border-[#1b362d]/15 bg-[#fbf9f3] p-5">
                  <div className="flex items-center justify-between text-xs text-[#9a7b24] font-mono">
                    <span>FASE 04 · RECONOCIMIENTO</span>
                    <Cpu className="h-4 w-4 text-[#c8a642]" />
                  </div>
                  <h4 className="mt-2 font-editorial text-xl font-semibold text-[#1b362d]">
                    BirdNET ONNX (WebGPU/WASM) + Cruce Regional
                  </h4>
                  <p className="mt-2 text-xs leading-relaxed text-[#1b362d]/80">
                    En paralelo al análisis de 30 ms, el motor verifica la disponibilidad de un modelo{' '}
                    <span className="font-mono">.onnx</span> (cargado manualmente o en{' '}
                    <span className="font-mono">/api/media/birdnet.onnx</span>). Cuando existe, ejecuta
                    inferencia en lotes de macro-ventanas de <span className="font-mono">3,0 s</span>{' '}
                    (<span className="font-mono">144.000 muestras</span>, salto{' '}
                    <span className="font-mono">0,5 s</span>) priorizando{' '}
                    <span className="font-mono">WebGPU</span> con respaldo{' '}
                    <span className="font-mono">WASM</span>. De forma simultánea o autónoma opera el
                    cruce espectral calibrado para especies del Secano Costero.
                  </p>
                </article>

                <article className="border border-[#1b362d]/15 bg-[#fbf9f3] p-5">
                  <div className="flex items-center justify-between text-xs text-[#9a7b24] font-mono">
                    <span>FASE 05 · LIMPIEZA Y RESÍNTESIS</span>
                    <Layers className="h-4 w-4 text-[#c8a642]" />
                  </div>
                  <h4 className="mt-2 font-editorial text-xl font-semibold text-[#1b362d]">
                    Sustracción Espectral, Planitud y Overlap-Add
                  </h4>
                  <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-[#1b362d]/80">
                    <li>
                      • <strong className="text-[#1b362d]">Pasa-altos 4.º orden:</strong> dos nodos{' '}
                      <span className="font-mono">BiquadFilterNode</span> en cascada (800–2.200 Hz en
                      audible; 20–46 kHz en ultrasónico).
                    </li>
                    <li>
                      • <strong className="text-[#1b362d]">Piso de ruido P₂₀ y Planitud:</strong> estima
                      ruido estacionario por bin (percentil 20) y apaga ventanas con planitud espectral
                      alta (viento/estática).
                    </li>
                    <li>
                      • <strong className="text-[#1b362d]">Resíntesis Hann STFT/ISTFT:</strong> salto{' '}
                      <span className="font-mono">512 muestras</span>, suavizado de 5 bins y envolvente
                      sin cortes metálicos, más crossfades <span className="font-mono">raised-cosine</span>{' '}
                      de <span className="font-mono">10 ms</span> (máscara) y{' '}
                      <span className="font-mono">15 ms</span> (aislamiento de especie).
                    </li>
                  </ul>
                </article>
              </section>
            </div>
          )}

          {/* ================================================================= */}
          {/* PESTAÑA 2: MANUAL DE USO — MODO USUARIO / VISITANTE               */}
          {/* ================================================================= */}
          {tab === 'usuario' && (
            <div className="space-y-8">
              <div className="border-b border-[#1b362d]/12 pb-5">
                <p className="text-xs uppercase tracking-widest text-[#9a7b24] font-medium">
                  Guía de Campo · Visitantes e Investigadores
                </p>
                <h3 className="mt-1 font-editorial text-3xl font-semibold text-[#1b362d]">
                  Cómo navegar, leer frecuencias y entrenar el oído en ANIDA 360°
                </h3>
                <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#1b362d]/80">
                  La plataforma está organizada en cuatro apartados complementarios: contempla paisajes
                  sonoros del Secano Costero, experimenta con grabaciones propias en el Estudio
                  Acústico, escucha frecuencias ultrasónicas ralentizadas o recorre escenas reales 360°.
                </p>
              </div>

              {/* Navegación y Cámara */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <article className="border border-[#1b362d]/15 bg-[#fbf9f3] p-5">
                  <p className="text-xs font-mono text-[#9a7b24]">01 · BÓVEDA 360°</p>
                  <h4 className="mt-1.5 font-editorial text-xl font-semibold">
                    Navegación dentro del astrolabio
                  </h4>
                  <p className="mt-2 text-xs leading-relaxed text-[#1b362d]/80">
                    Haz clic y arrastra en cualquier dirección para girar la vista desde el centro de
                    escucha. Usa la rueda del ratón o pellizco para ajustar el acercamiento/FOV. En la
                    barra inferior puedes reproducir, pausar o saltar a cualquier segundo.
                  </p>
                </article>

                <article className="border border-[#1b362d]/15 bg-[#fbf9f3] p-5">
                  <p className="text-xs font-mono text-[#9a7b24]">02 · MODOS DE GIRO Y ESTELA</p>
                  <h4 className="mt-1.5 font-editorial text-xl font-semibold">
                    Orbital, Predictivo e Inmersivo
                  </h4>
                  <p className="mt-2 text-xs leading-relaxed text-[#1b362d]/80">
                    Con <strong>Auto-Rotar</strong> activo elige <em>Orbital</em> (giro constante),{' '}
                    <em>Predictivo</em> (sigue suavemente la dirección de los cantos activos) o{' '}
                    <em>Inmersivo</em> (deriva orgánica). El slider <strong>Estela / Lifetime</strong>{' '}
                    (<span className="font-mono">0.1s–5.0s</span>) define cuánto permanecen los hilos de
                    color tras cada nota.
                  </p>
                </article>

                <article className="border border-[#1b362d]/15 bg-[#fbf9f3] p-5">
                  <p className="text-xs font-mono text-[#9a7b24]">03 · ENTRENAMIENTO AUDITIVO</p>
                  <h4 className="mt-1.5 font-editorial text-xl font-semibold">
                    Nombres en 3D y Ficha Característica
                  </h4>
                  <p className="mt-2 text-xs leading-relaxed text-[#1b362d]/80">
                    En Paisajes Sonoros y Estudio puedes encender o apagar{' '}
                    <strong>Mostrar Nombres en 3D</strong> y <strong>Ficha Característica</strong>.
                    Apágalos para practicar reconocimiento a oído ciego y vuelve a encenderlos para
                    corroborar nombre científico, banda en Hz y rasgos del canto. Pulsa{' '}
                    <strong>Modo Contemplación</strong> para despejar la pantalla.
                  </p>
                </article>
              </div>

              {/* Leyenda Cromática */}
              <section className="border border-[#1b362d]/15 bg-[#fbf9f3] p-6">
                <h4 className="font-editorial text-2xl font-semibold text-[#1b362d]">
                  Lectura cromática por banda de frecuencia
                </h4>
                <div className="mt-4 grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div>
                    <p className="text-xs font-mono uppercase tracking-wider text-[#9a7b24] mb-3">
                      Espectro Audible (20 Hz – 20 kHz)
                    </p>
                    <div className="space-y-2 text-xs">
                      <div className="flex items-center justify-between border border-[#1b362d]/10 bg-[#f7f4eb] px-3 py-2">
                        <span className="inline-flex items-center gap-2 font-medium">
                          <span className="h-2.5 w-2.5 bg-[#2ecc71]" aria-hidden="true" />
                          Verde Esmeralda
                        </span>
                        <span className="font-mono text-[#1b362d]/75">&lt; 1.500 Hz · Oleaje, viento y voces graves</span>
                      </div>
                      <div className="flex items-center justify-between border border-[#1b362d]/10 bg-[#f7f4eb] px-3 py-2">
                        <span className="inline-flex items-center gap-2 font-medium">
                          <span className="h-2.5 w-2.5 bg-[#00d2d3]" aria-hidden="true" />
                          Turquesa
                        </span>
                        <span className="font-mono text-[#1b362d]/75">1.500 – 3.000 Hz · Sotobosque y reclamos</span>
                      </div>
                      <div className="flex items-center justify-between border border-[#1b362d]/10 bg-[#f7f4eb] px-3 py-2">
                        <span className="inline-flex items-center gap-2 font-medium">
                          <span className="h-2.5 w-2.5 bg-[#feca57]" aria-hidden="true" />
                          Dorado Luminoso
                        </span>
                        <span className="font-mono text-[#1b362d]/75">3.000 – 5.500 Hz · Paseriformes y cantos</span>
                      </div>
                      <div className="flex items-center justify-between border border-[#1b362d]/10 bg-[#f7f4eb] px-3 py-2">
                        <span className="inline-flex items-center gap-2 font-medium">
                          <span className="h-2.5 w-2.5 bg-[#ff6b6b]" aria-hidden="true" />
                          Coral
                        </span>
                        <span className="font-mono text-[#1b362d]/75">5.500 – 8.500 Hz · Trinos agudos y armónicos</span>
                      </div>
                      <div className="flex items-center justify-between border border-[#1b362d]/10 bg-[#f7f4eb] px-3 py-2">
                        <span className="inline-flex items-center gap-2 font-medium">
                          <span className="h-2.5 w-2.5 bg-[#ff9ff3]" aria-hidden="true" />
                          Magenta
                        </span>
                        <span className="font-mono text-[#1b362d]/75">&gt; 8.500 Hz · Sobretonos e insectos</span>
                      </div>
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-mono uppercase tracking-wider text-[#6366f1] mb-3">
                      Espectro Ultrasónico (20 kHz – 96 kHz)
                    </p>
                    <div className="space-y-2 text-xs">
                      <div className="flex items-center justify-between border border-[#1b362d]/10 bg-[#0c1914] text-[#f7f4eb] px-3 py-2">
                        <span className="inline-flex items-center gap-2 font-medium">
                          <span className="h-2.5 w-2.5 bg-[#6366f1]" aria-hidden="true" />
                          Índigo Profundo
                        </span>
                        <span className="font-mono text-[#8ba89c]">20 – 35 kHz · Insectos nocturnos y bajas FM</span>
                      </div>
                      <div className="flex items-center justify-between border border-[#1b362d]/10 bg-[#0c1914] text-[#f7f4eb] px-3 py-2">
                        <span className="inline-flex items-center gap-2 font-medium">
                          <span className="h-2.5 w-2.5 bg-[#8b5cf6]" aria-hidden="true" />
                          Ultravioleta
                        </span>
                        <span className="font-mono text-[#8ba89c]">35 – 55 kHz · Barridos FM de quirópteros</span>
                      </div>
                      <div className="flex items-center justify-between border border-[#1b362d]/10 bg-[#0c1914] text-[#f7f4eb] px-3 py-2">
                        <span className="inline-flex items-center gap-2 font-medium">
                          <span className="h-2.5 w-2.5 bg-[#d946ef]" aria-hidden="true" />
                          Magenta UV
                        </span>
                        <span className="font-mono text-[#8ba89c]">55 – 75 kHz · Pulsos de caza cercanos</span>
                      </div>
                      <div className="flex items-center justify-between border border-[#1b362d]/10 bg-[#0c1914] text-[#f7f4eb] px-3 py-2">
                        <span className="inline-flex items-center gap-2 font-medium">
                          <span className="h-2.5 w-2.5 bg-[#f8fafc]" aria-hidden="true" />
                          Blanco Estelar
                        </span>
                        <span className="font-mono text-[#8ba89c]">&gt; 75 kHz · Armónicos de alta frecuencia</span>
                      </div>
                    </div>
                    <p className="mt-3 text-xs text-[#1b362d]/75 leading-relaxed">
                      Pulsa <strong>Escucha Ralentizada (0.15x)</strong> en cualquier pasaje
                      ultrasónico para desacelerar la señal 6,6 veces y trasladar los pulsos de
                      murciélagos al rango audible humano.
                    </p>
                  </div>
                </div>
              </section>

              {/* Uso local en Estudio y Recorridos */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <article className="border border-[#1b362d]/15 bg-[#fbf9f3] p-5">
                  <h4 className="font-editorial text-xl font-semibold text-[#1b362d]">
                    Audio propio en Estudio Acústico
                  </h4>
                  <p className="mt-2 text-xs leading-relaxed text-[#1b362d]/80">
                    Carga archivos <span className="font-mono">.wav</span>,{' '}
                    <span className="font-mono">.mp3</span> o <span className="font-mono">.ogg</span>{' '}
                    (y opcionalmente un modelo <span className="font-mono">.onnx</span>) para procesar tu
                    grabación íntegramente en tu navegador. Puedes limpiar ruido de viento, aislar aves
                    y descargar el audio filtrado o el archivo <span className="font-mono">pasaje.json</span>{' '}
                    sin que tus grabaciones abandonen tu equipo.
                  </p>
                </article>
                <article className="border border-[#1b362d]/15 bg-[#fbf9f3] p-5">
                  <h4 className="font-editorial text-xl font-semibold text-[#1b362d]">
                    Recorridos 360° y Constelación superpuesta
                  </h4>
                  <p className="mt-2 text-xs leading-relaxed text-[#1b362d]/80">
                    Explora fotografías o videos equirectangulares 360°, pulsa los puntos de
                    observación del paisaje y activa{' '}
                    <strong>Constelación Sonora 3D</strong> para visualizar en tiempo real las aves
                    sobre la escena física del Secano Costero.
                  </p>
                </article>
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* PESTAÑA 3: MANUAL DE OPERACIÓN — MODO ADMINISTRADOR / CUIDADOR    */}
          {/* ================================================================= */}
          {tab === 'admin' && (
            <div className="space-y-8">
              <div className="border-b border-[#1b362d]/12 pb-5">
                <p className="text-xs uppercase tracking-widest text-[#9a7b24] font-medium">
                  Protocolo de Administración y Cuidado · Archivo R2 + D1
                </p>
                <h3 className="mt-1 font-editorial text-3xl font-semibold text-[#1b362d]">
                  Operación del Estudio, Publicación en la Nube y Exportación 3D
                </h3>
                <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#1b362d]/80">
                  El acceso de administrador se abre mediante doble clic o pulsación continua de{' '}
                  <strong>3 segundos</strong> sobre el logotipo <strong>ANIDA</strong> (o atajo{' '}
                  <span className="font-mono">Ctrl+Shift+A</span>). En producción, la autenticación
                  valida el secreto <span className="font-mono">ADMIN_PASSCODE</span> configurado en
                  Cloudflare Workers o la clave maestra protegida con PBKDF2 en D1.
                </p>
              </div>

              {/* Flujo de 3 pasos de limpieza quirúrgica */}
              <section className="border border-[#1b362d]/15 bg-[#fbf9f3] p-6">
                <h4 className="font-editorial text-2xl font-semibold text-[#1b362d]">
                  Flujo óptimo de limpieza quirúrgica en 3 pasos (Estudio Acústico)
                </h4>
                <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="border border-[#1b362d]/12 bg-[#f7f4eb] p-4">
                    <p className="font-mono text-xs text-[#9a7b24]">PASO 1 · BARRIDO ESPECTRAL</p>
                    <p className="mt-1 font-editorial text-lg font-semibold">
                      1. Filtro Espectral (25%–45%)
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#1b362d]/78">
                      Desliza <strong>Aislamiento de Aves</strong> en la barra inferior hasta silenciar
                      el fondo estacionario (oleaje, tráfico lejano, brisa bajo ~1.200 Hz) mientras
                      los nodos vocales permanecen encendidos.
                    </p>
                  </div>

                  <div className="border border-[#1b362d]/12 bg-[#f7f4eb] p-4">
                    <p className="font-mono text-xs text-[#9a7b24]">PASO 2 · AISLAMIENTO ESPACIAL</p>
                    <p className="mt-1 font-editorial text-lg font-semibold">
                      4. Lazo sobre el clúster
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#1b362d]/78">
                      Rota la cámara para separar visualmente el canto de interés y selecciona{' '}
                      <strong>4. Lazo</strong>. Traza un polígono cerrado alrededor del cúmulo: al
                      soltar, todo punto exterior quedará silenciado de golpe.
                    </p>
                  </div>

                  <div className="border border-[#1b362d]/12 bg-[#f7f4eb] p-4">
                    <p className="font-mono text-xs text-[#9a7b24]">PASO 3 · REFINAMIENTO FINO</p>
                    <p className="mt-1 font-editorial text-lg font-semibold">
                      3. Pincel 3D y 2. Selección (Clic)
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#1b362d]/78">
                      Borra ecos o chasquidos residuales con el <strong>Pincel 3D</strong> (radio
                      ajustable <span className="font-mono">1.0–12.0 u</span>) o alterna nodos
                      individuales por clic. Usa <strong>Deshacer (Ctrl+Z)</strong> (hasta 30 pasos)
                      si necesitas revertir.
                    </p>
                  </div>
                </div>
              </section>

              {/* Extracción de especies, Fichas y Recorridos 360 */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <article className="border border-[#1b362d]/15 bg-[#fbf9f3] p-5">
                  <div className="flex items-center gap-2 text-xs font-mono text-[#9a7b24]">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>CUIDADO DE ESPECIES E INDIVIDUALIZACIÓN</span>
                  </div>
                  <h4 className="mt-2 font-editorial text-xl font-semibold text-[#1b362d]">
                    Extraer registros y editar Fichas Características
                  </h4>
                  <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-[#1b362d]/80">
                    <li>
                      • En el panel <strong>Especies Detectadas en este Pasaje</strong>, pulsa{' '}
                      <strong>Aislar Especie</strong> o <strong>Escuchar solo esta ave</strong> para
                      auditar los tramos recortados con crossfade de <span className="font-mono">15 ms</span>.
                    </li>
                    <li>
                      • Con sesión de Administrador activa, abre la <strong>Ficha Característica</strong>{' '}
                      para editar nombre común, científico, hábitat, rango en Hz y notas vocales antes de
                      pulsar <strong>Guardar en Nube</strong> (se catalogará bajo{' '}
                      <em>Registros por Especie</em>).
                    </li>
                    <li>
                      • Para publicar el paisaje completo ya depurado, pulsa{' '}
                      <strong>Publicar Pasaje Completo</strong> en la barra inferior.
                    </li>
                  </ul>
                </article>

                <article className="border border-[#1b362d]/15 bg-[#fbf9f3] p-5">
                  <div className="flex items-center gap-2 text-xs font-mono text-[#9a7b24]">
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>CLOUDFLARE R2 + D1 Y RECORRIDOS 360°</span>
                  </div>
                  <h4 className="mt-2 font-editorial text-xl font-semibold text-[#1b362d]">
                    Publicación multimedia y límites de Worker
                  </h4>
                  <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-[#1b362d]/80">
                    <li>
                      • Sube panoramas equirectangulares <span className="font-mono">2:1</span>{' '}
                      (<span className="font-mono">.jpg, .png, .webp, .mp4, .webm</span>), audio ambiental
                      y opcionalmente el archivo <span className="font-mono">pasaje.json</span> para
                      activar la Constelación Sonora 3D sobre la escena.
                    </li>
                    <li>
                      • El tamaño máximo por petición al Worker es de{' '}
                      <span className="font-mono">~23 MiB</span>: si el audio limpio en WAV supera ese
                      límite, el Administrador lo comprime automáticamente a MP3 antes de enviarlo a R2.
                    </li>
                    <li>
                      • En la pestaña <strong>Archivo D1</strong> del panel Admin puedes inspeccionar y
                      eliminar registros antiguos de D1 y sus objetos asociados en R2.
                    </li>
                  </ul>
                </article>
              </div>

              {/* Esquema CSV y JSON para TouchDesigner / Blender / Unreal */}
              <section className="border border-[#1b362d]/15 bg-[#fbf9f3] p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#1b362d]/12">
                  <div>
                    <p className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-[#9a7b24]">
                      <FileCode2 className="h-3.5 w-3.5" />
                      <span>Interoperabilidad 3D · TouchDesigner / Blender / Unreal Engine</span>
                    </p>
                    <h4 className="mt-1 font-editorial text-2xl font-semibold text-[#1b362d]">
                      Esquema exacto de <span className="font-mono text-xl">_matematica_puntos.csv</span> y{' '}
                      <span className="font-mono text-xl">pasaje.json</span>
                    </h4>
                  </div>
                  <span className="font-mono text-xs text-[#1b362d]/70">
                    UTF-8 con BOM · Separador coma (,)
                  </span>
                </div>

                <p className="mt-3 text-xs leading-relaxed text-[#1b362d]/80">
                  En <strong>TouchDesigner</strong> importa el CSV vía <em>Table DAT → DAT to CHOP/SOP</em>{' '}
                  mapeando <span className="font-mono">x_esfera, y_esfera, z_esfera</span> para instancias
                  GEO y <span className="font-mono">centroide_hz / amplitud</span> para color y escala. El
                  archivo <span className="font-mono">pasaje.json</span> incluye además el bloque resumen{' '}
                  <span className="font-mono">matematica3D</span> (radios, ejes de timbre, frecuencias
                  mín/máx/promedio y conteo de nodos activos/silenciados).
                </p>

                <div className="mt-4 overflow-x-auto border border-[#1b362d]/12 bg-[#f7f4eb]">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-[#1b362d]/15 bg-[#f2eee1] text-[11px] uppercase tracking-wider text-[#1b362d]/70">
                        <th className="px-3 py-2.5 font-medium">Columna / Campo</th>
                        <th className="px-3 py-2.5 font-medium">Unidad / Tipo</th>
                        <th className="px-3 py-2.5 font-medium">Uso bioacústico y geométrico</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1b362d]/10">
                      {ESQUEMA_CSV_COLUMNAS.map((row) => (
                        <tr key={row.columna} className="hover:bg-[#fbf9f3]">
                          <td className="px-3 py-2 font-mono text-[11px] font-medium text-[#1b362d] whitespace-nowrap">
                            {row.columna}
                          </td>
                          <td className="px-3 py-2 font-mono text-[11px] text-[#9a7b24] whitespace-nowrap">
                            {row.tipo}
                          </td>
                          <td className="px-3 py-2 text-xs text-[#1b362d]/80">{row.descripcion}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {/* ================================================================= */}
          {/* PESTAÑA 4: UTILIDADES PRÁCTICAS Y APLICACIONES REALES             */}
          {/* ================================================================= */}
          {tab === 'utilidades' && (
            <div className="space-y-8">
              <div className="border-b border-[#1b362d]/12 pb-5">
                <p className="text-xs uppercase tracking-widest text-[#9a7b24] font-medium">
                  Impacto Territorial · Ciencia, Conservación y Arte Sonoro
                </p>
                <h3 className="mt-1 font-editorial text-3xl font-semibold text-[#1b362d]">
                  Aplicaciones reales en laboratorio, campo y espacios culturales
                </h3>
                <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#1b362d]/80">
                  Más allá de la visualización contemplativa, la geometría de timbre 3D convierte al
                  navegador en una estación portátil de bioacústica aplicada para el Secano Costero de
                  O&apos;Higgins y ecosistemas análogos.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <article className="flex flex-col justify-between border border-[#1b362d]/15 bg-[#fbf9f3] p-6">
                  <div>
                    <p className="font-mono text-xs text-[#9a7b24]">01 · CONSERVACIÓN TERRITORIAL</p>
                    <h4 className="mt-2 font-editorial text-2xl font-semibold text-[#1b362d]">
                      Monitoreo ecológico no invasivo
                    </h4>
                    <p className="mt-3 text-sm leading-relaxed text-[#1b362d]/80">
                      Evalúa la biodiversidad aviar en humedales salobres (<em>Cáhuil, Petrel</em>),
                      acantilados (<em>Punta de Lobos</em>) y quebradas de bosque esclerófilo (
                      <em>Pañul, Ciruelos, Alto Ramírez</em>) mediante grabadoras autónomas sin
                      interferir en rutas de migración ni nidificación.
                    </p>
                  </div>
                  <p className="mt-5 pt-3 border-t border-[#1b362d]/10 text-xs font-mono text-[#1b362d]/70">
                    Indicadores: % Aves / Bosque / Atmósfera · Riqueza de especies · Bandas en Hz
                  </p>
                </article>

                <article className="flex flex-col justify-between border border-[#1b362d]/15 bg-[#fbf9f3] p-6">
                  <div>
                    <p className="font-mono text-xs text-[#9a7b24]">02 · FOTOGRAMETRÍA SONORA</p>
                    <h4 className="mt-2 font-editorial text-2xl font-semibold text-[#1b362d]">
                      Rescate y limpieza intuitiva de grabaciones
                    </h4>
                    <p className="mt-3 text-sm leading-relaxed text-[#1b362d]/80">
                      Al proyectar cada evento sonoro según Centroide, Dispersión y Flujo, el viento
                      costero y la rompiente oceánica forman masas separadas de los cantos tonales. El
                      investigador puede «recortar» en el espacio 3D las vocalizaciones contaminadas y
                      exportar audio limpio en WAV, MP3 u OGG en segundos.
                    </p>
                  </div>
                  <p className="mt-5 pt-3 border-t border-[#1b362d]/10 text-xs font-mono text-[#1b362d]/70">
                    Flujo: Sustracción adaptativa + Lazo + Pincel 3D + Crossfade 10–15 ms
                  </p>
                </article>

                <article className="flex flex-col justify-between border border-[#1b362d]/15 bg-[#fbf9f3] p-6">
                  <div>
                    <p className="font-mono text-xs text-[#6366f1]">03 · BIOACÚSTICA NOCTURNA</p>
                    <h4 className="mt-2 font-editorial text-2xl font-semibold text-[#1b362d]">
                      Detección de fauna críptica y ultrasónica
                    </h4>
                    <p className="mt-3 text-sm leading-relaxed text-[#1b362d]/80">
                      Permite inspeccionar grabaciones de 96 kHz y 192 kHz de quirópteros (
                      <em>Tadarida brasiliensis</em>, <em>Myotis chiloensis</em>) e insectos
                      nocturnos sin submuestreo destructivo, midiendo armónicos hasta 96 kHz y
                      auditando los barridos FM con expansión temporal directa a <strong>0.15x</strong>.
                    </p>
                  </div>
                  <p className="mt-5 pt-3 border-t border-[#1b362d]/10 text-xs font-mono text-[#1b362d]/70">
                    Escala: 20 kHz – 96 kHz · Lectura RIFF/WAV PCM/Float nativa
                  </p>
                </article>

                <article className="flex flex-col justify-between border border-[#1b362d]/15 bg-[#fbf9f3] p-6">
                  <div>
                    <p className="font-mono text-xs text-[#9a7b24]">04 · MUSEOGRAFÍA Y EDUCACIÓN</p>
                    <h4 className="mt-2 font-editorial text-2xl font-semibold text-[#1b362d]">
                      Instalaciones inmersivas y ciencia ciudadana
                    </h4>
                    <p className="mt-3 text-sm leading-relaxed text-[#1b362d]/80">
                      Los archivos <span className="font-mono">pasaje.json</span> y{' '}
                      <span className="font-mono">CSV</span> alimentan directamente sistemas de
                      partículas en <strong>TouchDesigner</strong>, <strong>Blender</strong> o{' '}
                      <strong>Unreal Engine</strong> para domos 360° y exposiciones museográficas,
                      mientras las fichas editables y los recorridos 360° apoyan talleres escolares de
                      escucha territorial.
                    </p>
                  </div>
                  <p className="mt-5 pt-3 border-t border-[#1b362d]/10 text-xs font-mono text-[#1b362d]/70">
                    Salidas: Coordenadas esféricas [x,y,z] · Azimut/Elevación · Registros por especie
                  </p>
                </article>
              </div>
            </div>
          )}
        </div>

        {/* Pie del Modal */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#1b362d]/15 bg-[#f2eee1] px-6 py-3 text-xs text-[#1b362d]/75">
          <span>
            ANIDA 360° · Laboratorio Bioacústico y Cartografía del Secano Costero
          </span>
          <button
            type="button"
            onClick={onCerrar}
            className="border border-[#1b362d]/25 bg-[#fbf9f3] px-4 py-1.5 text-xs font-medium text-[#1b362d] hover:border-[#1b362d] cursor-pointer"
          >
            Cerrar documentación
          </button>
        </div>
      </div>
    </div>
  );
};
