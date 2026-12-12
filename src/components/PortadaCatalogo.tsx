import React, { useRef, useState } from 'react';
import { ArrowUpRight, Compass, FileAudio, FileJson, Sparkles, Upload } from 'lucide-react';
import type { ProgresoProcesamiento, TerritorioSecano } from '../types/bioacustica';
import { HeaderEditorial } from './HeaderEditorial';

interface PortadaCatalogoProps {
  territorios: TerritorioSecano[];
  fuenteCatalogo: 'd1' | 'local';
  procesando: ProgresoProcesamiento | null;
  errorMensaje: string | null;
  onSeleccionarTerritorio: (territorio: TerritorioSecano) => void;
  onProcesarAudioLocal: (opciones: {
    audioFile: File;
    titulo: string;
    localidad: string;
    descripcion: string;
    onnxFile: File | null;
  }) => void;
  onCargarPreprocesado: (jsonFile: File, audioFile: File | null) => void;
}

export const PortadaCatalogo: React.FC<PortadaCatalogoProps> = ({
  territorios,
  fuenteCatalogo,
  procesando,
  errorMensaje,
  onSeleccionarTerritorio,
  onProcesarAudioLocal,
  onCargarPreprocesado,
}) => {
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [onnxFile, setOnnxFile] = useState<File | null>(null);
  const [tituloLocal, setTituloLocal] = useState('');
  const [localidadLocal, setLocalidadLocal] = useState(territorios[0]?.localidad || 'Pichilemu');
  const [descripcionLocal, setDescripcionLocal] = useState('');

  const [jsonPreFile, setJsonPreFile] = useState<File | null>(null);
  const [audioPreFile, setAudioPreFile] = useState<File | null>(null);

  const audioInputRef = useRef<HTMLInputElement>(null);
  const onnxInputRef = useRef<HTMLInputElement>(null);
  const jsonPreInputRef = useRef<HTMLInputElement>(null);
  const audioPreInputRef = useRef<HTMLInputElement>(null);

  const estaOcupado = Boolean(procesando && procesando.etapa !== 'listo');

  const handleSubmitAudioLocal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!audioFile || estaOcupado) return;
    const baseName = audioFile.name.replace(/\.[^/.]+$/, '');
    onProcesarAudioLocal({
      audioFile,
      titulo: tituloLocal.trim() || baseName,
      localidad: localidadLocal,
      descripcion:
        descripcionLocal.trim() ||
        `Grabación de campo procesada localmente en navegador (${localidadLocal}).`,
      onnxFile,
    });
  };

  const handleSubmitPreprocesado = (e: React.FormEvent) => {
    e.preventDefault();
    if (!jsonPreFile || estaOcupado) return;
    onCargarPreprocesado(jsonPreFile, audioPreFile);
  };

  return (
    <div id="top" className="min-h-screen bg-[#f7f4eb] text-[#1b362d]">
      <HeaderEditorial
        onExplorarPrimero={() => {
          if (territorios[0]) onSeleccionarTerritorio(territorios[0]);
        }}
      />

      {/* Superposición discreta de progreso durante la decodificación/UMAP */}
      {procesando && procesando.etapa !== 'listo' && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0c1914]/90 px-6 text-[#f7f4eb] transition-opacity duration-300"
        >
          <div className="w-full max-w-md border border-[#c8a642]/35 bg-[#1b362d]/85 p-8">
            <p className="font-caligrafica text-3xl text-[#c8a642]">Cartografiando pasaje</p>
            <h2 className="mt-1 font-editorial text-2xl font-semibold text-[#f7f4eb]">
              Preparando bóveda sonora 360°
            </h2>
            <p className="mt-3 text-sm text-[#f7f4eb]/80">{procesando.detalle}</p>
            <div className="mt-6 h-[2px] w-full bg-[#f7f4eb]/15 overflow-hidden">
              <div
                className="h-full bg-[#c8a642] transition-all duration-300 ease-out"
                style={{ width: `${Math.round(procesando.progreso * 100)}%` }}
              />
            </div>
            <div className="mt-3 flex items-center justify-between text-xs text-[#8ba89c] tabular-nums">
              <span>48.000 Hz · Mono · Micro-ventanas 30 ms</span>
              <span>{Math.round(procesando.progreso * 100)}%</span>
            </div>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-[1200px] px-6">
        {/* Portada Editorial */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 py-14 lg:py-20 border-b border-[#1b362d]/12 items-center">
          <div className="lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#1b362d]/65 tracking-wide">
              <span>Atlas Bioacústico</span>
              <span aria-hidden="true">·</span>
              <span>Región de O&apos;Higgins, Chile</span>
              <span aria-hidden="true">·</span>
              <span>
                {fuenteCatalogo === 'd1' ? 'Archivo conectado (D1 + R2)' : 'Modo cliente autónomo'}
              </span>
            </div>

            <p className="mt-5 font-caligrafica text-4xl text-[#c8a642]">Secano Costero</p>
            <h1 className="mt-1 font-editorial text-4xl sm:text-5xl lg:text-[3.5rem] font-semibold leading-[1.08] tracking-tight text-[#1b362d] [text-wrap:balance]">
              Cartografía bioacústica de la costa, el espinal y la bruma
            </h1>

            <p className="mt-6 max-w-2xl text-base leading-relaxed text-[#1b362d]/80">
              Un observatorio sonoro que transforma grabaciones de campo en constelaciones
              tridimensionales dentro de una bóveda 360°. Desde el oleaje grave hasta los trinos
              de la cúpula, cada ventana acústica revela la arquitectura viva del territorio.
            </p>

            {errorMensaje && (
              <div
                role="alert"
                className="mt-5 border border-[#9a3412]/30 bg-[#9a3412]/8 px-4 py-3 text-sm text-[#7c2d12]"
              >
                {errorMensaje}
              </div>
            )}

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                disabled={estaOcupado}
                onClick={() => territorios[0] && onSeleccionarTerritorio(territorios[0])}
                className="inline-flex items-center gap-2 rounded-sm bg-[#1b362d] px-6 py-3 text-sm font-medium text-[#f7f4eb] transition-colors duration-150 hover:bg-[#13261f] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c8a642]"
              >
                <Compass className="h-4 w-4 text-[#c8a642]" />
                <span>Iniciar escucha en {territorios[0]?.localidad || 'Pichilemu'}</span>
              </button>
              <a
                href="#laboratorio"
                className="inline-flex items-center gap-2 rounded-sm border border-[#1b362d]/30 px-5 py-3 text-sm font-medium text-[#1b362d] transition-colors duration-150 hover:border-[#1b362d] whitespace-nowrap shrink-0"
              >
                <Upload className="h-4 w-4 text-[#1b362d]/70" />
                <span>Subir audio o pasaje.json</span>
              </a>
            </div>
          </div>

          {/* Grabado astrolabio naturalista SVG (sin dependencias externas) */}
          <div className="lg:col-span-5 flex justify-center">
            <div className="relative w-full max-w-[380px] aspect-square border border-[#1b362d]/15 bg-[#f2eee1] p-8 flex flex-col items-center justify-center">
              <svg
                viewBox="0 0 320 320"
                className="w-full h-full text-[#1b362d]"
                aria-hidden="true"
              >
                <circle
                  cx="160"
                  cy="160"
                  r="132"
                  fill="none"
                  stroke="#c8a642"
                  strokeWidth="0.9"
                  strokeOpacity="0.65"
                />
                <circle
                  cx="160"
                  cy="160"
                  r="98"
                  fill="none"
                  stroke="#1b362d"
                  strokeWidth="0.7"
                  strokeOpacity="0.25"
                  strokeDasharray="3 4"
                />
                <ellipse
                  cx="160"
                  cy="160"
                  rx="132"
                  ry="46"
                  fill="none"
                  stroke="#1b362d"
                  strokeWidth="0.75"
                  strokeOpacity="0.3"
                />
                <ellipse
                  cx="160"
                  cy="160"
                  rx="54"
                  ry="132"
                  fill="none"
                  stroke="#1b362d"
                  strokeWidth="0.75"
                  strokeOpacity="0.22"
                />
                <line
                  x1="28"
                  y1="160"
                  x2="292"
                  y2="160"
                  stroke="#c8a642"
                  strokeWidth="0.7"
                  strokeOpacity="0.5"
                />
                <line
                  x1="160"
                  y1="28"
                  x2="160"
                  y2="292"
                  stroke="#c8a642"
                  strokeWidth="0.7"
                  strokeOpacity="0.5"
                />
                {/* Constelación de muestra */}
                <polyline
                  points="86,192 114,174 142,126 176,102 214,118 238,148"
                  fill="none"
                  stroke="#1b362d"
                  strokeWidth="1.2"
                  strokeOpacity="0.55"
                />
                <circle cx="86" cy="192" r="3.5" fill="#1b362d" opacity="0.6" />
                <circle cx="114" cy="174" r="4" fill="#8ba89c" />
                <circle cx="142" cy="126" r="4.5" fill="#c8a642" />
                <circle cx="176" cy="102" r="5.5" fill="#c8a642" />
                <circle cx="214" cy="118" r="4" fill="#c8a642" />
                <circle cx="238" cy="148" r="3.5" fill="#8ba89c" />
                <circle cx="160" cy="160" r="3" fill="#1b362d" />
              </svg>
              <div className="mt-2 flex items-center gap-3 text-xs text-[#1b362d]/65 font-editorial italic">
                <span>Cúpula de trinos</span>
                <span aria-hidden="true">·</span>
                <span>Horizonte de marea</span>
              </div>
            </div>
          </div>
        </section>

        {/* Catálogo de los 7 Territorios del Secano Costero */}
        <section id="territorios" className="py-16 border-b border-[#1b362d]/12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-8 border-b border-[#1b362d]/10">
            <div>
              <p className="text-xs tracking-widest uppercase text-[#1b362d]/60">
                Catálogo Territorial
              </p>
              <h2 className="mt-1 font-editorial text-3xl sm:text-4xl font-semibold text-[#1b362d]">
                Siete estaciones del Secano Costero
              </h2>
            </div>
            <p className="max-w-md text-sm text-[#1b362d]/75">
              Selecciona una localidad para sintetizar su pasaje sonoro, procesarlo con el motor
              bioacústico en tiempo real y recorrer su escultura 360°.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {territorios.map((t, index) => (
              <article
                key={t.id}
                className="group flex flex-col justify-between border border-[#1b362d]/15 bg-[#fbf9f3] p-6 transition-colors duration-150 hover:border-[#c8a642]"
              >
                <div>
                  <div className="flex items-center justify-between text-xs text-[#1b362d]/60 tabular-nums">
                    <span>
                      {String(index + 1).padStart(2, '0')} · {t.coordenadasGeo}
                    </span>
                    <span>{t.duracionDemoSeg} s</span>
                  </div>

                  <h3 className="mt-3 font-editorial text-2xl font-semibold text-[#1b362d]">
                    {t.localidad}
                  </h3>
                  <p className="font-editorial italic text-base text-[#c8a642]">{t.titulo}</p>

                  <p className="mt-3 text-sm leading-relaxed text-[#1b362d]/80">
                    {t.descripcion}
                  </p>

                  <div className="mt-4 pt-4 border-t border-[#1b362d]/10 text-xs text-[#1b362d]/70">
                    <span className="font-medium text-[#1b362d]">{t.ecosistema}</span>
                    {t.especies.length > 0 && (
                      <p className="mt-1.5 font-editorial italic text-sm text-[#1b362d]/75">
                        {t.especies.map((s) => s.nombreComun).join(' · ')}
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-6 flex items-center justify-between pt-3 border-t border-[#1b362d]/10">
                  <span className="text-xs text-[#1b362d]/55">
                    {t.audioR2Key ? 'Archivo R2 disponible' : 'Síntesis territorial'}
                  </span>
                  <button
                    type="button"
                    disabled={estaOcupado}
                    onClick={() => onSeleccionarTerritorio(t)}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1b362d] hover:text-[#9a7b24] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#c8a642]"
                  >
                    <span>Abrir bóveda</span>
                    <ArrowUpRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Puente de Datos Locales: Audio en vivo (A) o pasaje.json preprocesado (B) */}
        <section id="laboratorio" className="py-16 border-b border-[#1b362d]/12">
          <div className="pb-8 border-b border-[#1b362d]/10">
            <p className="text-xs tracking-widest uppercase text-[#1b362d]/60">
              Puente de Datos Bioacústicos
            </p>
            <h2 className="mt-1 font-editorial text-3xl sm:text-4xl font-semibold text-[#1b362d]">
              Analiza una grabación propia o carga un pasaje preprocesado
            </h2>
          </div>

          <div className="mt-8 grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Opción A: Subir audio local */}
            <form
              onSubmit={handleSubmitAudioLocal}
              className="flex flex-col justify-between border border-[#1b362d]/15 bg-[#fbf9f3] p-7"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs uppercase tracking-wider text-[#1b362d]/60">
                    Opción A · Inferencia en navegador
                  </span>
                  <FileAudio className="h-4 w-4 text-[#c8a642]" />
                </div>
                <h3 className="mt-2 font-editorial text-2xl font-semibold text-[#1b362d]">
                  Procesar archivo de audio en vivo
                </h3>
                <p className="mt-2 text-sm text-[#1b362d]/75">
                  Decodifica archivos <span className="font-medium">.wav</span>,{' '}
                  <span className="font-medium">.mp3</span> u{' '}
                  <span className="font-medium">.ogg</span> a 48.000 Hz mono en micro-ventanas de
                  30 ms y proyecta su Espacio de Timbre 3D (Centroide, Dispersión y Flujo Espectral).
                </p>

                <div className="mt-6 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="titulo-local"
                        className="block text-xs font-medium text-[#1b362d]/75 mb-1.5"
                      >
                        Título del pasaje
                      </label>
                      <input
                        id="titulo-local"
                        type="text"
                        value={tituloLocal}
                        onChange={(e) => setTituloLocal(e.target.value)}
                        placeholder="Ej. Amanecer en quebrada"
                        className="w-full border border-[#1b362d]/20 bg-[#f7f4eb] px-3 py-2 text-sm text-[#1b362d] placeholder:text-[#1b362d]/40 focus:border-[#c8a642] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="localidad-local"
                        className="block text-xs font-medium text-[#1b362d]/75 mb-1.5"
                      >
                        Localidad
                      </label>
                      <select
                        id="localidad-local"
                        value={localidadLocal}
                        onChange={(e) => setLocalidadLocal(e.target.value)}
                        className="w-full border border-[#1b362d]/20 bg-[#f7f4eb] px-3 py-2 text-sm text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                      >
                        {territorios.map((t) => (
                          <option key={t.id} value={t.localidad}>
                            {t.localidad}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="desc-local"
                      className="block text-xs font-medium text-[#1b362d]/75 mb-1.5"
                    >
                      Notas de campo (opcional)
                    </label>
                    <input
                      id="desc-local"
                      type="text"
                      value={descripcionLocal}
                      onChange={(e) => setDescripcionLocal(e.target.value)}
                      placeholder="Viento costero moderado, presencia de loicas y chercanes…"
                      className="w-full border border-[#1b362d]/20 bg-[#f7f4eb] px-3 py-2 text-sm text-[#1b362d] placeholder:text-[#1b362d]/40 focus:border-[#c8a642] focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <input
                        ref={audioInputRef}
                        type="file"
                        accept=".wav,.mp3,.ogg,audio/*"
                        className="hidden"
                        onChange={(e) => setAudioFile(e.target.files?.[0] || null)}
                      />
                      <button
                        type="button"
                        onClick={() => audioInputRef.current?.click()}
                        className="w-full border border-dashed border-[#1b362d]/30 bg-[#f7f4eb] px-3 py-3 text-left text-xs transition-colors hover:border-[#c8a642] cursor-pointer"
                      >
                        <span className="block font-medium text-[#1b362d]">
                          1. Seleccionar audio *
                        </span>
                        <span className="mt-0.5 block truncate text-[#1b362d]/60">
                          {audioFile ? audioFile.name : 'WAV, MP3 u OGG'}
                        </span>
                      </button>
                    </div>

                    <div>
                      <input
                        ref={onnxInputRef}
                        type="file"
                        accept=".onnx"
                        className="hidden"
                        onChange={(e) => setOnnxFile(e.target.files?.[0] || null)}
                      />
                      <button
                        type="button"
                        onClick={() => onnxInputRef.current?.click()}
                        className="w-full border border-dashed border-[#1b362d]/25 bg-[#f7f4eb] px-3 py-3 text-left text-xs transition-colors hover:border-[#c8a642] cursor-pointer"
                      >
                        <span className="block font-medium text-[#1b362d]">
                          2. Modelo .onnx (opcional)
                        </span>
                        <span className="mt-0.5 block truncate text-[#1b362d]/60">
                          {onnxFile ? onnxFile.name : 'Por defecto: BirdNET o espectral'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-[#1b362d]/10 flex items-center justify-between gap-4">
                <span className="text-xs text-[#1b362d]/60">
                  Procesamiento íntegro en tu navegador
                </span>
                <button
                  type="submit"
                  disabled={!audioFile || estaOcupado}
                  className="inline-flex items-center gap-2 rounded-sm bg-[#1b362d] px-5 py-2.5 text-xs font-medium text-[#f7f4eb] transition-colors hover:bg-[#13261f] disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#c8a642]" />
                  <span>Procesar y cartografiar</span>
                </button>
              </div>
            </form>

            {/* Opción B: Cargar pasaje.json preprocesado */}
            <form
              onSubmit={handleSubmitPreprocesado}
              className="flex flex-col justify-between border border-[#1b362d]/15 bg-[#fbf9f3] p-7"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs uppercase tracking-wider text-[#1b362d]/60">
                    Opción B · Puente R2 / JSON
                  </span>
                  <FileJson className="h-4 w-4 text-[#c8a642]" />
                </div>
                <h3 className="mt-2 font-editorial text-2xl font-semibold text-[#1b362d]">
                  Cargar pasaje.json preprocesado
                </h3>
                <p className="mt-2 text-sm text-[#1b362d]/75">
                  Abre de forma instantánea un archivo <span className="font-medium">pasaje.json</span>{' '}
                  exportado previamente (con coordenadas de timbre 3D y metadatos bioacústicos) junto
                  a su pista de audio para exploración inmediata.
                </p>

                <div className="mt-6 space-y-3">
                  <div>
                    <input
                      ref={jsonPreInputRef}
                      type="file"
                      accept=".json,application/json"
                      className="hidden"
                      onChange={(e) => setJsonPreFile(e.target.files?.[0] || null)}
                    />
                    <button
                      type="button"
                      onClick={() => jsonPreInputRef.current?.click()}
                      className="w-full border border-dashed border-[#1b362d]/30 bg-[#f7f4eb] px-4 py-3.5 text-left text-xs transition-colors hover:border-[#c8a642] cursor-pointer"
                    >
                      <span className="block font-medium text-[#1b362d]">
                        1. Archivo de coordenadas pasaje.json *
                      </span>
                      <span className="mt-0.5 block truncate text-[#1b362d]/60">
                        {jsonPreFile ? jsonPreFile.name : 'Seleccionar archivo .json exportado'}
                      </span>
                    </button>
                  </div>

                  <div>
                    <input
                      ref={audioPreInputRef}
                      type="file"
                      accept=".wav,.mp3,.ogg,audio/*"
                      className="hidden"
                      onChange={(e) => setAudioPreFile(e.target.files?.[0] || null)}
                    />
                    <button
                      type="button"
                      onClick={() => audioPreInputRef.current?.click()}
                      className="w-full border border-dashed border-[#1b362d]/25 bg-[#f7f4eb] px-4 py-3.5 text-left text-xs transition-colors hover:border-[#c8a642] cursor-pointer"
                    >
                      <span className="block font-medium text-[#1b362d]">
                        2. Audio sincronizado (.wav / .mp3 / .ogg)
                      </span>
                      <span className="mt-0.5 block truncate text-[#1b362d]/60">
                        {audioPreFile
                          ? audioPreFile.name
                          : 'Opcional: si se omite, podrás explorar la constelación visualmente'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-[#1b362d]/10 flex items-center justify-between gap-4">
                <span className="text-xs text-[#1b362d]/60">
                  Visualización 360° sin espera de cómputo
                </span>
                <button
                  type="submit"
                  disabled={!jsonPreFile || estaOcupado}
                  className="inline-flex items-center gap-2 rounded-sm border border-[#1b362d] bg-transparent px-5 py-2.5 text-xs font-medium text-[#1b362d] transition-colors hover:bg-[#1b362d] hover:text-[#f7f4eb] disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Compass className="h-3.5 w-3.5" />
                  <span>Abrir pasaje instantáneo</span>
                </button>
              </div>
            </form>
          </div>
        </section>

        {/* Metodología Bioacústica */}
        <section id="metodologia" className="py-16">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
            <div>
              <span className="text-xs text-[#c8a642] font-medium tabular-nums">01</span>
              <h3 className="mt-2 font-editorial text-2xl font-semibold text-[#1b362d]">
                Micro-ventanas continuas a 48 kHz
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#1b362d]/75">
                Cada grabación se normaliza a mono 48.000 Hz mediante OfflineAudioContext y se
                segmenta en micro-ventanas continuas de 30 milisegundos (&gt;33 nodos por segundo)
                para capturar cada trino, inflexión y ataque en tiempo real.
              </p>
            </div>

            <div>
              <span className="text-xs text-[#c8a642] font-medium tabular-nums">02</span>
              <h3 className="mt-2 font-editorial text-2xl font-semibold text-[#1b362d]">
                Análisis FFT y respaldo ONNX
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#1b362d]/75">
                Calculamos en memoria el Centroide, la Dispersión y el Flujo Espectral de cada
                micro-ventana, enriqueciendo la detección de especies con BirdNET en WebGPU/WASM
                cuando el modelo está disponible.
              </p>
            </div>

            <div>
              <span className="text-xs text-[#c8a642] font-medium tabular-nums">03</span>
              <h3 className="mt-2 font-editorial text-2xl font-semibold text-[#1b362d]">
                Espacio de Timbre 3D
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#1b362d]/75">
                Las propiedades físicas se mapean directamente a ejes cartesianos (X: Centroide, Y:
                Dispersión, Z: Flujo Espectral) con escala proporcional a la amplitud y estela
                vectorial activa sincronizada al milisegundo.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#1b362d]/12 py-8">
        <div className="mx-auto flex max-w-[1200px] flex-col sm:flex-row items-center justify-between gap-4 px-6 text-xs text-[#1b362d]/60">
          <span className="font-editorial text-base text-[#1b362d]">
            ANIDA 360° · Cartografía Bioacústica del Secano Costero
          </span>
          <span>
            Pichilemu · Cáhuil · Punta de Lobos · Ciruelos · Pañul · Barrancas · Alto Ramírez
          </span>
        </div>
      </footer>
    </div>
  );
};
