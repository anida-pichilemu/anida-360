import React, { useRef, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  Compass,
  FileAudio,
  FileJson,
  Image as ImageIcon,
  MapPin,
  Pencil,
  Radio,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Upload,
} from 'lucide-react';
import { ESTACIONES_RECORRIDO_360, type EstacionRecorrido360 } from '../data/recorridosData';
import {
  aplicarEdicionesEstaciones,
  leerEdicionesPaisajesLocales,
  leerEdicionesRecorridosLocales,
} from '../services/localEditsStore';
import type {
  FiltroGeografico,
  ModoEspectral,
  ProgresoProcesamiento,
  RecorridoCloudflare,
  SeccionApp,
  TerritorioSecano,
} from '../types/bioacustica';
import { FiltroGeograficoSelector } from './FiltroGeograficoSelector';
import { HeaderEditorial } from './HeaderEditorial';

interface PortadaCatalogoProps {
  seccionActiva: SeccionApp;
  onCambiarSeccion: (seccion: SeccionApp) => void;
  territorios: TerritorioSecano[];
  recorridosD1: RecorridoCloudflare[];
  fuenteCatalogo: 'd1' | 'local';
  procesando: ProgresoProcesamiento | null;
  errorMensaje: string | null;
  filtroGeografico: FiltroGeografico;
  onCambiarFiltroGeografico: (filtro: FiltroGeografico) => void;
  onSeleccionarTerritorio: (territorio: TerritorioSecano, perfil?: 'paisajes' | 'estudio') => void;
  onProcesarAudioLocal: (opciones: {
    audioFile: File;
    titulo: string;
    localidad: string;
    descripcion: string;
    onnxFile: File | null;
    modoEspectral?: ModoEspectral;
    perfilDestino?: 'estudio' | 'ultrasonico';
    filtroGeografico?: FiltroGeografico;
  }) => void;
  onCargarPreprocesado: (
    jsonFile: File,
    audioFile: File | null,
    perfilDestino?: 'estudio' | 'ultrasonico',
  ) => void;
  onAbrirDemoUltrasonica: () => void;
  onAbrirEstacionRecorrido: (estacion: EstacionRecorrido360) => void;
  onAbrirRecorridoCloudflare: (recorrido: RecorridoCloudflare) => void;
  onEditarTerritorio?: (territorio: TerritorioSecano) => void;
  onEditarEstacionRecorrido?: (estacion: EstacionRecorrido360) => void;
  onEditarRecorridoCloudflare?: (recorrido: RecorridoCloudflare) => void;
  onRestablecerEdicionLocal?: (tipo: 'paisaje' | 'recorrido', id: string) => void;
  onAbrirRecorridoLocal: (opciones: {
    titulo: string;
    localidad: string;
    panoramaFile: File;
    audioFile: File | null;
    jsonFile: File | null;
    yawInicial?: number;
  }) => void;
  adminAutenticado?: boolean;
  onAbrirAdmin?: (modo?: 'pasaje' | 'recorrido') => void;
  onAbrirBitacora?: () => void;
}

export const PortadaCatalogo: React.FC<PortadaCatalogoProps> = ({
  seccionActiva,
  onCambiarSeccion,
  territorios,
  recorridosD1,
  fuenteCatalogo,
  procesando,
  errorMensaje,
  filtroGeografico,
  onCambiarFiltroGeografico,
  onSeleccionarTerritorio,
  onProcesarAudioLocal,
  onCargarPreprocesado,
  onAbrirDemoUltrasonica,
  onAbrirEstacionRecorrido,
  onAbrirRecorridoCloudflare,
  onEditarTerritorio,
  onEditarEstacionRecorrido,
  onEditarRecorridoCloudflare,
  onRestablecerEdicionLocal,
  onAbrirRecorridoLocal,
  adminAutenticado = false,
  onAbrirAdmin,
  onAbrirBitacora,
}) => {
  // Estudio Acústico state
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [onnxFile, setOnnxFile] = useState<File | null>(null);
  const [tituloLocal, setTituloLocal] = useState('');
  const [localidadLocal, setLocalidadLocal] = useState(territorios[0]?.localidad || 'Pichilemu');
  const [descripcionLocal, setDescripcionLocal] = useState('');

  const [jsonPreFile, setJsonPreFile] = useState<File | null>(null);
  const [audioPreFile, setAudioPreFile] = useState<File | null>(null);

  // Espectro Ultrasónico state
  const [ultraAudioFile, setUltraAudioFile] = useState<File | null>(null);
  const [ultraTitulo, setUltraTitulo] = useState('');
  const [ultraLocalidad, setUltraLocalidad] = useState(territorios[0]?.localidad || 'Ciruelos');

  // Recorridos 360° local state
  const [recTitulo, setRecTitulo] = useState('');
  const [recLocalidad, setRecLocalidad] = useState(territorios[0]?.localidad || 'Punta de Lobos');
  const [recPanoramaFile, setRecPanoramaFile] = useState<File | null>(null);
  const [recAudioFile, setRecAudioFile] = useState<File | null>(null);
  const [recJsonFile, setRecJsonFile] = useState<File | null>(null);
  const [recYawInicial, setRecYawInicial] = useState(0);

  const [filtroCatalogo, setFiltroCatalogo] = useState<'todos' | 'pasaje' | 'especie'>('todos');
  const [emblemaError, setEmblemaError] = useState(false);

  const countPasajes = territorios.filter((t) => t.tipoRegistro !== 'especie').length;
  const countEspecies = territorios.filter((t) => t.tipoRegistro === 'especie').length;
  const territoriosFiltrados = territorios.filter((t) => {
    if (filtroCatalogo === 'todos') return true;
    return (t.tipoRegistro ?? 'pasaje') === filtroCatalogo;
  });
  const edicionesPaisajes = leerEdicionesPaisajesLocales();
  const edicionesRecorridos = leerEdicionesRecorridosLocales();
  const estacionesCuradas = aplicarEdicionesEstaciones(ESTACIONES_RECORRIDO_360);

  const audioInputRef = useRef<HTMLInputElement>(null);
  const onnxInputRef = useRef<HTMLInputElement>(null);
  const jsonPreInputRef = useRef<HTMLInputElement>(null);
  const audioPreInputRef = useRef<HTMLInputElement>(null);
  const ultraAudioInputRef = useRef<HTMLInputElement>(null);
  const recPanoramaInputRef = useRef<HTMLInputElement>(null);
  const recAudioInputRef = useRef<HTMLInputElement>(null);
  const recJsonInputRef = useRef<HTMLInputElement>(null);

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
        `Grabación de campo procesada en el Estudio Acústico (${localidadLocal}).`,
      onnxFile,
      modoEspectral: 'audible',
      perfilDestino: 'estudio',
      filtroGeografico,
    });
  };

  const handleSubmitPreprocesado = (e: React.FormEvent) => {
    e.preventDefault();
    if (!jsonPreFile || estaOcupado) return;
    onCargarPreprocesado(jsonPreFile, audioPreFile, 'estudio');
  };

  const handleSubmitUltrasonico = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ultraAudioFile || estaOcupado) return;
    const baseName = ultraAudioFile.name.replace(/\.[^/.]+$/, '');
    onProcesarAudioLocal({
      audioFile: ultraAudioFile,
      titulo: ultraTitulo.trim() || baseName,
      localidad: ultraLocalidad,
      descripcion: `Registro ultrasónico de alta tasa de muestreo en ${ultraLocalidad} (20 kHz – 96 kHz).`,
      onnxFile: null,
      modoEspectral: 'ultrasonico',
      perfilDestino: 'ultrasonico',
    });
  };

  const handleSubmitRecorridoLocal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!recPanoramaFile || estaOcupado) return;
    const baseName = recPanoramaFile.name.replace(/\.[^/.]+$/, '');
    onAbrirRecorridoLocal({
      titulo: recTitulo.trim() || baseName,
      localidad: recLocalidad,
      panoramaFile: recPanoramaFile,
      audioFile: recAudioFile,
      jsonFile: recJsonFile,
      yawInicial: recYawInicial,
    });
  };

  return (
    <div id="top" className="min-h-screen bg-[#f7f4eb] text-[#1b362d]">
      <HeaderEditorial
        seccionActiva={seccionActiva}
        onCambiarSeccion={onCambiarSeccion}
        onExplorarPrimero={() => {
          if (territorios[0]) onSeleccionarTerritorio(territorios[0], 'paisajes');
        }}
        onAbrirAdmin={() => onAbrirAdmin?.('pasaje')}
      />

      {adminAutenticado && (
        <div className="border-b border-[#c8a642]/35 bg-[#f2eee1] text-[#1b362d]">
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3 px-6 py-2.5 text-xs">
            <div className="flex items-center gap-2.5">
              <span className="font-mono uppercase tracking-wider text-[#9a7b24] font-semibold">
                Visor del Administrador Activo
              </span>
              <span className="hidden sm:inline text-[#1b362d]/65">
                Edición de fichas, publicación R2/D1 y documentación técnica habilitadas
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onAbrirBitacora && (
                <button
                  type="button"
                  onClick={onAbrirBitacora}
                  className="inline-flex items-center gap-1.5 border border-[#c8a642] bg-[#1b362d] px-3.5 py-1.5 text-xs font-medium text-[#f7f4eb] transition-colors hover:bg-[#13261f] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <BookOpen className="h-3.5 w-3.5 text-[#c8a642]" />
                  <span>Bitácora I+D y Manuales</span>
                </button>
              )}
              {onAbrirAdmin && (
                <button
                  type="button"
                  onClick={() => onAbrirAdmin(seccionActiva === 'recorridos' ? 'recorrido' : 'pasaje')}
                  className="inline-flex items-center gap-1.5 border border-[#1b362d]/25 bg-[#fbf9f3] px-3 py-1.5 text-xs font-medium text-[#1b362d] transition-colors hover:border-[#1b362d] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5 text-[#c8a642]" />
                  <span>Archivo Cloudflare (R2 + D1)</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Superposición de progreso durante decodificación / análisis FFT */}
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
              <span>Micro-ventanas espectrales · Timbre 3D</span>
              <span>{Math.round(procesando.progreso * 100)}%</span>
            </div>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-[1200px] px-6">
        {errorMensaje && (
          <div
            role="alert"
            className="mt-6 border border-[#9a3412]/30 bg-[#9a3412]/8 px-4 py-3 text-sm text-[#7c2d12]"
          >
            {errorMensaje}
          </div>
        )}

        {/* ===================================================================== */}
        {/* 1. PAISAJES SONOROS (Catálogo & Contemplación 20 Hz – 20 kHz)        */}
        {/* ===================================================================== */}
        {seccionActiva === 'paisajes' && (
          <>
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 py-14 lg:py-20 border-b border-[#1b362d]/12 items-center">
              <div className="lg:col-span-7">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#1b362d]/65 tracking-wide">
                  <span>Paisajes Sonoros · 20 Hz – 20 kHz</span>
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
                  Explora en contemplación las constelaciones sonoras del Secano Costero dentro de
                  la bóveda 360°. Desde el oleaje grave hasta los trinos agudos, cada pasaje revela
                  la arquitectura viva del territorio en tiempo real.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    disabled={estaOcupado}
                    onClick={() =>
                      territorios[0] && onSeleccionarTerritorio(territorios[0], 'paisajes')
                    }
                    className="inline-flex items-center gap-2 rounded-sm bg-[#1b362d] px-6 py-3 text-sm font-medium text-[#f7f4eb] transition-colors duration-150 hover:bg-[#13261f] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c8a642]"
                  >
                    <Compass className="h-4 w-4 text-[#c8a642]" />
                    <span>Iniciar escucha en {territorios[0]?.localidad || 'Pichilemu'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onCambiarSeccion('estudio')}
                    className="inline-flex items-center gap-2 rounded-sm border border-[#1b362d]/30 px-5 py-3 text-sm font-medium text-[#1b362d] transition-colors duration-150 hover:border-[#1b362d] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <SlidersHorizontal className="h-4 w-4 text-[#1b362d]/70" />
                    <span>Ir al Estudio Acústico</span>
                  </button>
                </div>
              </div>

              {/* Emblema naturalista */}
              <div className="lg:col-span-5 flex justify-center">
                <div className="relative w-full max-w-[380px] aspect-square border border-[#1b362d]/15 bg-[#f2eee1] p-6 flex flex-col items-center justify-center">
                  <div className="flex flex-1 w-full items-center justify-center overflow-hidden">
                    {emblemaError ? (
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
                        <circle cx="160" cy="160" r="3.5" fill="#c8a642" />
                      </svg>
                    ) : (
                      <img
                        src="/emblema-observatorio.svg"
                        alt="Observatorio Bioacústico del Secano Costero"
                        referrerPolicy="no-referrer"
                        onError={() => setEmblemaError(true)}
                        className="h-full max-h-[304px] w-full max-w-[304px] object-contain"
                      />
                    )}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-center gap-3 text-xs text-[#1b362d]/65 font-editorial italic">
                    <span>Cúpula de trinos</span>
                    <span aria-hidden="true">·</span>
                    <span>Horizonte de marea</span>
                  </div>
                </div>
              </div>
            </section>

            {/* Catálogo Curatorial */}
            <section id="territorios" className="py-16 border-b border-[#1b362d]/12">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#1b362d]/10">
                <div>
                  <p className="text-xs tracking-widest uppercase text-[#1b362d]/60">
                    Catálogo Territorial · Contemplación
                  </p>
                  <h2 className="mt-1 font-editorial text-3xl sm:text-4xl font-semibold text-[#1b362d]">
                    Estaciones y Registros del Secano Costero
                  </h2>
                </div>
                <p className="max-w-md text-sm text-[#1b362d]/75">
                  Explora pasajes sonoros completos y registros individuales por especie guardados
                  en Cloudflare D1/R2 o de demostración dentro de la bóveda 360°.
                </p>
              </div>

              {/* Pestañas de filtro entre Pasajes Completos y Registros por Especie */}
              <div
                role="tablist"
                aria-label="Filtrar catálogo por tipo de registro"
                className="mt-6 flex flex-wrap items-center gap-2"
              >
                {(
                  [
                    { id: 'todos', label: `Todos (${territorios.length})` },
                    { id: 'pasaje', label: `Pasajes Completos (${countPasajes})` },
                    { id: 'especie', label: `Registros por Especie (${countEspecies})` },
                  ] as const
                ).map((item) => {
                  const activo = filtroCatalogo === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={activo}
                      onClick={() => setFiltroCatalogo(item.id)}
                      className={`border px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        activo
                          ? 'border-[#1b362d] bg-[#1b362d] text-[#f7f4eb]'
                          : 'border-[#1b362d]/20 bg-[#fbf9f3] text-[#1b362d]/75 hover:border-[#c8a642] hover:text-[#1b362d]'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              {territoriosFiltrados.length === 0 ? (
                <div className="mt-8 border border-[#1b362d]/15 bg-[#fbf9f3] p-8 text-center">
                  <p className="font-editorial text-2xl text-[#1b362d]">
                    Aún no hay registros individuales por especie publicados
                  </p>
                  <p className="mt-2 mx-auto max-w-lg text-sm text-[#1b362d]/75">
                    En el <span className="font-medium">Estudio Acústico</span> puedes aislar el
                    canto de un ave detectada y guardarlo directamente como registro individual en
                    Cloudflare R2 y D1 para contemplarlo aquí.
                  </p>
                </div>
              ) : (
                <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {territoriosFiltrados.map((t, index) => {
                    const esEspecie = t.tipoRegistro === 'especie';
                    const nombreCient =
                      t.especieCientifica || t.fichaEspecie?.nombreCientifico || '';

                    return (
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

                          <p className="mt-2.5 text-[11px] uppercase tracking-wider text-[#9a7b24]">
                            {esEspecie ? 'Registro por especie' : 'Paisaje completo'}
                          </p>

                          <h3 className="mt-1 font-editorial text-2xl font-semibold text-[#1b362d]">
                            {esEspecie && t.especieNombre ? t.especieNombre : t.localidad}
                          </h3>
                          <p className="font-editorial italic text-base text-[#c8a642]">
                            {esEspecie && nombreCient
                              ? `${nombreCient} · ${t.localidad}`
                              : t.titulo}
                          </p>

                          <p className="mt-3 text-sm leading-relaxed text-[#1b362d]/80">
                            {t.descripcion}
                          </p>

                          <div className="mt-4 pt-4 border-t border-[#1b362d]/10 text-xs text-[#1b362d]/70">
                            <span className="font-medium text-[#1b362d]">{t.ecosistema}</span>
                            {t.fichaEspecie ? (
                              <p className="mt-1.5 font-mono text-[11px] text-[#1b362d]/75 tabular-nums">
                                Banda vocal: {t.fichaEspecie.rangoHz[0]}–{t.fichaEspecie.rangoHz[1]} Hz
                              </p>
                            ) : (
                              t.especies.length > 0 && (
                                <p className="mt-1.5 font-editorial italic text-sm text-[#1b362d]/75">
                                  {t.especies.map((s) => s.nombreComun).join(' · ')}
                                </p>
                              )
                            )}
                          </div>
                        </div>

                        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#1b362d]/10">
                          <div className="flex items-center gap-2 text-xs text-[#1b362d]/55">
                            <span>
                              {t.audioR2Key ? 'Archivo D1 / R2' : 'Síntesis territorial'}
                            </span>
                            {adminAutenticado &&
                              !t.audioR2Key &&
                              edicionesPaisajes[t.id] &&
                              onRestablecerEdicionLocal && (
                                <button
                                  type="button"
                                  onClick={() => onRestablecerEdicionLocal('paisaje', t.id)}
                                  title="Restablecer valores originales"
                                  className="inline-flex items-center gap-1 text-[11px] text-[#9a7b24] hover:text-[#1b362d] cursor-pointer"
                                >
                                  <RotateCcw className="h-3 w-3" />
                                  <span>Restablecer</span>
                                </button>
                              )}
                          </div>
                          <div className="flex items-center gap-3">
                            {adminAutenticado && onEditarTerritorio && (
                              <button
                                type="button"
                                disabled={estaOcupado}
                                onClick={() => onEditarTerritorio(t)}
                                className="inline-flex items-center gap-1 border border-[#1b362d]/20 px-2.5 py-1 text-xs font-medium text-[#1b362d]/80 hover:border-[#c8a642] hover:text-[#1b362d] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                              >
                                <Pencil className="h-3 w-3 text-[#c8a642]" />
                                <span>Editar</span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={estaOcupado}
                              onClick={() => onSeleccionarTerritorio(t, 'paisajes')}
                              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1b362d] hover:text-[#9a7b24] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                            >
                              <span>Contemplar bóveda</span>
                              <ArrowUpRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}

        {/* ===================================================================== */}
        {/* 2. ESTUDIO ACÚSTICO (Taller de Nube de Puntos Sonora)                 */}
        {/* ===================================================================== */}
        {seccionActiva === 'estudio' && (
          <section className="py-12 lg:py-16 space-y-12">
            <div className="border-b border-[#1b362d]/12 pb-8">
              <p className="text-xs tracking-widest uppercase text-[#c8a642] font-medium">
                Apartado 02 · Estudio Acústico
              </p>
              <h1 className="mt-2 font-editorial text-4xl sm:text-5xl font-semibold text-[#1b362d]">
                Taller de Nube de Puntos Sonora
              </h1>
              <p className="mt-3 max-w-3xl text-base leading-relaxed text-[#1b362d]/78">
                Procesa grabaciones locales o edita nubes de puntos existentes con los cuatro modos
                de limpieza quirúrgica (Filtro Espectral, Selección por Clic, Pincel 3D y Lazo),
                aislamiento de aves y exportación a WAV, MP3, OGG, <span className="font-medium">pasaje.json</span> y CSV.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              {/* Subir audio local */}
              <form
                onSubmit={handleSubmitAudioLocal}
                className="flex flex-col justify-between border border-[#1b362d]/15 bg-[#fbf9f3] p-7"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs uppercase tracking-wider text-[#1b362d]/60">
                      Opción A · Análisis en navegador
                    </span>
                    <FileAudio className="h-4 w-4 text-[#c8a642]" />
                  </div>
                  <h2 className="mt-2 font-editorial text-2xl font-semibold text-[#1b362d]">
                    Subir archivo de audio local
                  </h2>
                  <p className="mt-2 text-sm text-[#1b362d]/75">
                    Segmenta archivos <span className="font-medium">.wav</span>,{' '}
                    <span className="font-medium">.mp3</span> u{' '}
                    <span className="font-medium">.ogg</span> en micro-ventanas de 30 ms y abre
                    el estudio completo de limpieza y exportación.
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

                    <FiltroGeograficoSelector
                      tema="claro"
                      valor={filtroGeografico}
                      onChange={onCambiarFiltroGeografico}
                      deshabilitado={estaOcupado}
                    />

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
                            {onnxFile ? onnxFile.name : 'BirdNET o análisis espectral'}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-[#1b362d]/10 flex items-center justify-between gap-4">
                  <span className="text-xs text-[#1b362d]/60">
                    Incluye limpieza 3D y exportación completa
                  </span>
                  <button
                    type="submit"
                    disabled={!audioFile || estaOcupado}
                    className="inline-flex items-center gap-2 rounded-sm bg-[#1b362d] px-5 py-2.5 text-xs font-medium text-[#f7f4eb] transition-colors hover:bg-[#13261f] disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#c8a642]" />
                    <span>Abrir en Estudio</span>
                  </button>
                </div>
              </form>

              {/* Cargar pasaje.json para editar */}
              <form
                onSubmit={handleSubmitPreprocesado}
                className="flex flex-col justify-between border border-[#1b362d]/15 bg-[#fbf9f3] p-7"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs uppercase tracking-wider text-[#1b362d]/60">
                      Opción B · Edición de cartografía
                    </span>
                    <FileJson className="h-4 w-4 text-[#c8a642]" />
                  </div>
                  <h2 className="mt-2 font-editorial text-2xl font-semibold text-[#1b362d]">
                    Cargar pasaje.json existente
                  </h2>
                  <p className="mt-2 text-sm text-[#1b362d]/75">
                    Importa un <span className="font-medium">pasaje.json</span> exportado
                    previamente junto a su pista de audio para depurar puntos con el pincel o lazo y
                    re-exportar la matemática y el audio limpio.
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
                          {jsonPreFile ? jsonPreFile.name : 'Seleccionar archivo .json'}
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
                            : 'Opcional: para escuchar A/B y exportar audio limpio'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-[#1b362d]/10 flex items-center justify-between gap-4">
                  <span className="text-xs text-[#1b362d]/60">
                    Carga inmediata sin recalcular FFT
                  </span>
                  <button
                    type="submit"
                    disabled={!jsonPreFile || estaOcupado}
                    className="inline-flex items-center gap-2 rounded-sm border border-[#1b362d] bg-transparent px-5 py-2.5 text-xs font-medium text-[#1b362d] transition-colors hover:bg-[#1b362d] hover:text-[#f7f4eb] disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Editar pasaje en Estudio</span>
                  </button>
                </div>
              </form>
            </div>

            {/* Acceso rápido a estaciones para limpiar y exportar en Estudio */}
            <div className="border-t border-[#1b362d]/12 pt-8">
              <h3 className="font-editorial text-2xl font-semibold text-[#1b362d]">
                Abrir una estación existente en el Estudio Acústico
              </h3>
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {territorios.slice(0, 8).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    disabled={estaOcupado}
                    onClick={() => onSeleccionarTerritorio(t, 'estudio')}
                    className="flex flex-col justify-between border border-[#1b362d]/15 bg-[#fbf9f3] p-4 text-left transition-colors hover:border-[#c8a642] cursor-pointer"
                  >
                    <div>
                      <p className="text-[11px] uppercase tracking-wider text-[#1b362d]/55">
                        {t.localidad}
                      </p>
                      <p className="mt-1 font-editorial text-lg font-semibold text-[#1b362d] leading-snug">
                        {t.titulo}
                      </p>
                    </div>
                    <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-[#c8a642]">
                      Limpiar y exportar <ArrowUpRight className="h-3.5 w-3.5" />
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* ===================================================================== */}
        {/* 3. ESPECTRO ULTRASÓNICO (Lo Invisible: 20 kHz – 96 kHz)               */}
        {/* ===================================================================== */}
        {seccionActiva === 'ultrasonico' && (
          <section className="py-12 lg:py-16 space-y-12">
            <div className="border-b border-[#1b362d]/12 pb-8">
              <p className="text-xs tracking-widest uppercase text-[#6366f1] font-semibold">
                Apartado 03 · Lo Invisible (20 kHz – 96 kHz)
              </p>
              <h1 className="mt-2 font-editorial text-4xl sm:text-5xl font-semibold text-[#1b362d]">
                Espectro Ultrasónico de Alta Frecuencia
              </h1>
              <p className="mt-3 max-w-3xl text-base leading-relaxed text-[#1b362d]/78">
                Cartografía especializada para señales bioacústicas más allá del oído humano:
                ecolocalización de murciélagos (<em>Tadarida brasiliensis</em>,{' '}
                <em>Myotis chiloensis</em>), insectos nocturnos y armónicos puros. Preserva el
                muestreo nativo a <span className="font-medium">96 kHz / 192 kHz</span> sin
                reducirlo a 48 kHz e incluye escucha ralentizada por expansión temporal (<span className="font-medium">0.15x</span>).
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              {/* Demo Ultrasónica Instantánea */}
              <div className="flex flex-col justify-between border border-[#6366f1]/30 bg-[#0c1914] p-7 text-[#f7f4eb]">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs uppercase tracking-wider text-[#d946ef]">
                      Síntesis Bioacústica · 192.000 Hz
                    </span>
                    <Radio className="h-4 w-4 text-[#8b5cf6]" />
                  </div>
                  <h2 className="mt-2 font-editorial text-3xl font-semibold text-[#f7f4eb]">
                    Noche de Quirópteros en el Secano
                  </h2>
                  <p className="mt-3 text-sm leading-relaxed text-[#f7f4eb]/80">
                    Genera en memoria 14 segundos de barridos FM ultrasónicos reales entre{' '}
                    <span className="font-medium text-[#d946ef]">35 kHz y 65 kHz</span> (con
                    armónicos hasta 82 kHz) muestreados a 192 kHz. Activa el botón{' '}
                    <span className="font-medium text-[#c8a642]">Escucha Ralentizada (0.15x)</span>{' '}
                    dentro de la bóveda para escuchar los pulsos desplazados al rango audible.
                  </p>

                  <div className="mt-6 grid grid-cols-2 gap-3 border-t border-[#f7f4eb]/12 pt-5 text-xs">
                    <div>
                      <p className="text-[#8ba89c]">Escala Cromática</p>
                      <p className="mt-1 font-medium text-[#f7f4eb]">
                        Índigo · Ultravioleta · Magenta · Estelar
                      </p>
                    </div>
                    <div>
                      <p className="text-[#8ba89c]">Rango Espectral</p>
                      <p className="mt-1 font-medium text-[#f7f4eb] tabular-nums">
                        20.000 Hz – 96.000 Hz
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-7 pt-4 border-t border-[#f7f4eb]/12 flex items-center justify-between gap-4">
                  <span className="text-xs text-[#8ba89c]">
                    Lista al instante sin archivo externo
                  </span>
                  <button
                    type="button"
                    disabled={estaOcupado}
                    onClick={onAbrirDemoUltrasonica}
                    className="inline-flex items-center gap-2 rounded-sm bg-[#8b5cf6] px-5 py-2.5 text-xs font-medium text-[#f8fafc] transition-colors hover:bg-[#7c3aed] disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Probar Demo Ultrasónica (35–65 kHz)</span>
                  </button>
                </div>
              </div>

              {/* Subir WAV Ultrasónico Nativo 96 kHz / 192 kHz */}
              <form
                onSubmit={handleSubmitUltrasonico}
                className="flex flex-col justify-between border border-[#1b362d]/15 bg-[#fbf9f3] p-7"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs uppercase tracking-wider text-[#1b362d]/60">
                      Grabadora Ultrasónica · WAV Nativo
                    </span>
                    <FileAudio className="h-4 w-4 text-[#6366f1]" />
                  </div>
                  <h2 className="mt-2 font-editorial text-2xl font-semibold text-[#1b362d]">
                    Cargar grabación a 96 kHz / 192 kHz
                  </h2>
                  <p className="mt-2 text-sm text-[#1b362d]/75">
                    Lee directamente la cabecera PCM/Float de archivos <span className="font-medium">.wav</span>{' '}
                    de detectores ultrasónicos conservando intacta su frecuencia de muestreo original.
                  </p>

                  <div className="mt-6 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="ultra-titulo"
                          className="block text-xs font-medium text-[#1b362d]/75 mb-1.5"
                        >
                          Título del registro
                        </label>
                        <input
                          id="ultra-titulo"
                          type="text"
                          value={ultraTitulo}
                          onChange={(e) => setUltraTitulo(e.target.value)}
                          placeholder="Ej. Esteros nocturnos 192 kHz"
                          className="w-full border border-[#1b362d]/20 bg-[#f7f4eb] px-3 py-2 text-sm text-[#1b362d] focus:border-[#6366f1] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="ultra-localidad"
                          className="block text-xs font-medium text-[#1b362d]/75 mb-1.5"
                        >
                          Localidad
                        </label>
                        <select
                          id="ultra-localidad"
                          value={ultraLocalidad}
                          onChange={(e) => setUltraLocalidad(e.target.value)}
                          className="w-full border border-[#1b362d]/20 bg-[#f7f4eb] px-3 py-2 text-sm text-[#1b362d] focus:border-[#6366f1] focus:outline-none"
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
                      <input
                        ref={ultraAudioInputRef}
                        type="file"
                        accept=".wav,audio/wav"
                        className="hidden"
                        onChange={(e) => setUltraAudioFile(e.target.files?.[0] || null)}
                      />
                      <button
                        type="button"
                        onClick={() => ultraAudioInputRef.current?.click()}
                        className="w-full border border-dashed border-[#6366f1]/45 bg-[#f7f4eb] px-4 py-4 text-left text-xs transition-colors hover:border-[#8b5cf6] cursor-pointer"
                      >
                        <span className="block font-medium text-[#1b362d]">
                          Seleccionar archivo WAV ultrasónico (96 kHz / 192 kHz / 384 kHz) *
                        </span>
                        <span className="mt-0.5 block truncate text-[#1b362d]/60">
                          {ultraAudioFile ? ultraAudioFile.name : 'Sin downsample a 48 kHz'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-[#1b362d]/10 flex items-center justify-between gap-4">
                  <span className="text-xs text-[#1b362d]/60">
                    FFT calibrada entre 20 kHz y Nyquist
                  </span>
                  <button
                    type="submit"
                    disabled={!ultraAudioFile || estaOcupado}
                    className="inline-flex items-center gap-2 rounded-sm bg-[#1b362d] px-5 py-2.5 text-xs font-medium text-[#f7f4eb] transition-colors hover:bg-[#13261f] disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Radio className="h-3.5 w-3.5 text-[#d946ef]" />
                    <span>Cartografiar ultrasonido</span>
                  </button>
                </div>
              </form>
            </div>
          </section>
        )}

        {/* ===================================================================== */}
        {/* 4. RECORRIDOS 360° (Inmersión Territorial)                            */}
        {/* ===================================================================== */}
        {seccionActiva === 'recorridos' && (
          <section className="py-12 lg:py-16 space-y-12">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#1b362d]/12 pb-8">
              <div>
                <p className="text-xs tracking-widest uppercase text-[#c8a642] font-medium">
                  Apartado 04 · Inmersión Territorial
                </p>
                <h1 className="mt-2 font-editorial text-4xl sm:text-5xl font-semibold text-[#1b362d]">
                  Recorridos 360° del Secano Costero
                </h1>
                <p className="mt-3 max-w-2xl text-base leading-relaxed text-[#1b362d]/78">
                  Camina visualmente por escenas esféricas 360° con sonido ambiental sincronizado,
                  puntos de observación interactivos y opción de encender sobre el paisaje la{' '}
                  <span className="font-medium">Constelación Sonora 3D</span>.
                </p>
              </div>
              {onAbrirAdmin && (
                <button
                  type="button"
                  onClick={() => onAbrirAdmin('recorrido')}
                  className="inline-flex items-center gap-2 rounded-sm border border-[#1b362d]/30 px-4 py-2.5 text-xs font-medium text-[#1b362d] hover:border-[#c8a642] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Upload className="h-3.5 w-3.5 text-[#c8a642]" />
                  <span>Publicar Recorrido 360° (Admin)</span>
                </button>
              )}
            </div>

            {/* Recorridos guardados en Cloudflare D1 + R2 */}
            {recorridosD1.length > 0 && (
              <div className="space-y-4">
                <p className="text-xs uppercase tracking-widest text-[#1b362d]/60">
                  Recorridos Publicados en Archivo Cloudflare (D1 + R2)
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {recorridosD1.map((rec) => (
                    <article
                      key={rec.id}
                      className="group flex flex-col justify-between border border-[#c8a642]/45 bg-[#fbf9f3] p-6"
                    >
                      <div>
                        <div className="flex items-center justify-between text-xs text-[#1b362d]/60">
                          <span>{rec.coordenadasGeo}</span>
                          <span className="uppercase">{rec.panoramaTipo} 360°</span>
                        </div>
                        <h2 className="mt-2 font-editorial text-2xl font-semibold text-[#1b362d]">
                          {rec.titulo}
                        </h2>
                        <p className="font-editorial italic text-sm text-[#c8a642]">
                          {rec.localidad} · {rec.ecosistema}
                        </p>
                        <p className="mt-3 text-sm leading-relaxed text-[#1b362d]/80">
                          {rec.descripcion}
                        </p>
                        {(rec.camaraModelo || rec.grabadoraAudio || (rec.yawInicial ?? 0) !== 0) && (
                          <p className="mt-2 text-[11px] font-mono text-[#1b362d]/60">
                            {[
                              rec.camaraModelo,
                              rec.grabadoraAudio,
                              (rec.yawInicial ?? 0) !== 0 ? `Yaw ${rec.yawInicial}°` : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        )}
                      </div>
                      <div className="mt-6 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#1b362d]/10">
                        <span className="text-xs text-[#1b362d]/55">
                          Almacenado en R2{rec.hotspots && rec.hotspots.length > 0 ? ` · ${rec.hotspots.length} hotspots` : ''}
                        </span>
                        <div className="flex items-center gap-3">
                          {adminAutenticado && onEditarRecorridoCloudflare && (
                            <button
                              type="button"
                              onClick={() => onEditarRecorridoCloudflare(rec)}
                              className="inline-flex items-center gap-1 border border-[#1b362d]/20 px-2.5 py-1 text-xs font-medium text-[#1b362d]/80 hover:border-[#c8a642] hover:text-[#1b362d] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <Pencil className="h-3 w-3 text-[#c8a642]" />
                              <span>Editar</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onAbrirRecorridoCloudflare(rec)}
                            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1b362d] hover:text-[#9a7b24] cursor-pointer"
                          >
                            <span>Entrar en escena 360°</span>
                            <ArrowUpRight className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            )}

            {/* Estaciones Territoriales Curadas */}
            <div>
              <p className="text-xs uppercase tracking-widest text-[#1b362d]/60 mb-4">
                Estaciones Territoriales con Hotspots Bioacústicos
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {estacionesCuradas.map((est) => (
                  <article
                    key={est.id}
                    className="group flex flex-col justify-between border border-[#1b362d]/15 bg-[#fbf9f3] p-6 transition-colors hover:border-[#c8a642]"
                  >
                    <div>
                      <div className="flex items-center justify-between text-xs text-[#1b362d]/60">
                        <span>{est.coordenadasGeo}</span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-[#c8a642]" />
                          {est.hotspots.length} puntos de observación
                        </span>
                      </div>
                      <h2 className="mt-3 font-editorial text-2xl font-semibold text-[#1b362d]">
                        {est.titulo}
                      </h2>
                      <p className="font-editorial italic text-sm text-[#c8a642]">
                        {est.subtitulo}
                      </p>
                      <p className="mt-3 text-sm leading-relaxed text-[#1b362d]/80">
                        {est.descripcion}
                      </p>
                      <p className="mt-3 text-xs text-[#1b362d]/65">
                        Ambiente: {est.sonidoAmbiente}
                      </p>
                    </div>

                    <div className="mt-6 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#1b362d]/10">
                      <div className="flex items-center gap-2 text-xs text-[#1b362d]/55">
                        <span>{est.ecosistema}</span>
                        {adminAutenticado &&
                          edicionesRecorridos[est.id] &&
                          onRestablecerEdicionLocal && (
                            <button
                              type="button"
                              onClick={() => onRestablecerEdicionLocal('recorrido', est.id)}
                              title="Restablecer estación original"
                              className="inline-flex items-center gap-1 text-[11px] text-[#9a7b24] hover:text-[#1b362d] cursor-pointer"
                            >
                              <RotateCcw className="h-3 w-3" />
                              <span>Restablecer</span>
                            </button>
                          )}
                      </div>
                      <div className="flex items-center gap-3">
                        {adminAutenticado && onEditarEstacionRecorrido && (
                          <button
                            type="button"
                            disabled={estaOcupado}
                            onClick={() => onEditarEstacionRecorrido(est)}
                            className="inline-flex items-center gap-1 border border-[#1b362d]/20 px-2.5 py-1 text-xs font-medium text-[#1b362d]/80 hover:border-[#c8a642] hover:text-[#1b362d] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                          >
                            <Pencil className="h-3 w-3 text-[#c8a642]" />
                            <span>Editar</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={estaOcupado}
                          onClick={() => onAbrirEstacionRecorrido(est)}
                          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1b362d] hover:text-[#9a7b24] transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <span>Explorar entorno 360°</span>
                          <ArrowUpRight className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </div>

            {/* Cargar panorama equirectangular local */}
            <form
              onSubmit={handleSubmitRecorridoLocal}
              className="border border-[#1b362d]/15 bg-[#fbf9f3] p-7"
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-[#1b362d]/10">
                <div>
                  <p className="text-xs uppercase tracking-wider text-[#1b362d]/60">
                    Visor Local · Equirectangular 2:1
                  </p>
                  <h2 className="mt-1 font-editorial text-2xl font-semibold text-[#1b362d]">
                    Cargar panorama 360° propio (foto o video)
                  </h2>
                  <p className="mt-1 text-xs text-[#1b362d]/65">
                    Se recomienda exportación equirectangular <span className="font-medium">2:1 (máx. 4K H.264)</span> para video 360°.
                  </p>
                </div>
                <ImageIcon className="h-5 w-5 text-[#c8a642] shrink-0" />
              </div>

              <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#1b362d]/75 mb-1.5">
                    Título de la escena
                  </label>
                  <input
                    type="text"
                    value={recTitulo}
                    onChange={(e) => setRecTitulo(e.target.value)}
                    placeholder="Ej. Mirador del Estero Nilahue"
                    className="w-full border border-[#1b362d]/20 bg-[#f7f4eb] px-3 py-2 text-sm text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1b362d]/75 mb-1.5">
                    Localidad
                  </label>
                  <select
                    value={recLocalidad}
                    onChange={(e) => setRecLocalidad(e.target.value)}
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

              <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <input
                    ref={recPanoramaInputRef}
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp,.mp4,.webm,.mov,image/*,video/*"
                    className="hidden"
                    onChange={(e) => setRecPanoramaFile(e.target.files?.[0] || null)}
                  />
                  <button
                    type="button"
                    onClick={() => recPanoramaInputRef.current?.click()}
                    className="w-full border border-dashed border-[#1b362d]/30 bg-[#f7f4eb] px-3 py-3 text-left text-xs hover:border-[#c8a642] cursor-pointer"
                  >
                    <span className="block font-medium text-[#1b362d]">
                      1. Panorama 360° *
                    </span>
                    <span className="mt-0.5 block truncate text-[#1b362d]/60">
                      {recPanoramaFile ? recPanoramaFile.name : 'JPG, PNG, WEBP, MP4, WEBM o MOV'}
                    </span>
                  </button>
                </div>

                <div>
                  <input
                    ref={recAudioInputRef}
                    type="file"
                    accept=".wav,.mp3,.ogg,audio/*"
                    className="hidden"
                    onChange={(e) => setRecAudioFile(e.target.files?.[0] || null)}
                  />
                  <button
                    type="button"
                    onClick={() => recAudioInputRef.current?.click()}
                    className="w-full border border-dashed border-[#1b362d]/25 bg-[#f7f4eb] px-3 py-3 text-left text-xs hover:border-[#c8a642] cursor-pointer"
                  >
                    <span className="block font-medium text-[#1b362d]">
                      2. Audio ambiental (opcional)
                    </span>
                    <span className="mt-0.5 block truncate text-[#1b362d]/60">
                      {recAudioFile ? recAudioFile.name : 'WAV, MP3 u OGG'}
                    </span>
                  </button>
                </div>

                <div>
                  <input
                    ref={recJsonInputRef}
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    onChange={(e) => setRecJsonFile(e.target.files?.[0] || null)}
                  />
                  <button
                    type="button"
                    onClick={() => recJsonInputRef.current?.click()}
                    className="w-full border border-dashed border-[#1b362d]/25 bg-[#f7f4eb] px-3 py-3 text-left text-xs hover:border-[#c8a642] cursor-pointer"
                  >
                    <span className="block font-medium text-[#1b362d]">
                      3. Constelación pasaje.json
                    </span>
                    <span className="mt-0.5 block truncate text-[#1b362d]/60">
                      {recJsonFile ? recJsonFile.name : 'Opcional: superposición 3D'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-[#1b362d]/10 pt-4">
                <div className="flex items-center gap-3 text-xs">
                  <label htmlFor="rec-local-yaw" className="font-medium text-[#1b362d]/80">
                    Calibración de Horizonte (Yaw inicial)
                  </label>
                  <input
                    id="rec-local-yaw"
                    type="range"
                    min={-180}
                    max={180}
                    step={1}
                    value={recYawInicial}
                    onChange={(e) => setRecYawInicial(Number(e.target.value))}
                    className="w-32 accent-[#c8a642] cursor-pointer"
                  />
                  <span className="font-mono tabular-nums text-[#9a7b24] w-11 text-right">
                    {recYawInicial > 0 ? `+${recYawInicial}°` : `${recYawInicial}°`}
                  </span>
                </div>
                <button
                  type="submit"
                  disabled={!recPanoramaFile || estaOcupado}
                  className="inline-flex items-center gap-2 rounded-sm bg-[#1b362d] px-5 py-2.5 text-xs font-medium text-[#f7f4eb] transition-colors hover:bg-[#13261f] disabled:opacity-40 cursor-pointer"
                >
                  <Compass className="h-3.5 w-3.5 text-[#c8a642]" />
                  <span>Abrir recorrido 360° local</span>
                </button>
              </div>
            </form>
          </section>
        )}
      </main>

      <footer className="border-t border-[#1b362d]/12 py-8 mt-12">
        <div className="mx-auto flex max-w-[1200px] flex-col sm:flex-row items-center justify-between gap-4 px-6 text-xs text-[#1b362d]/60">
          <span
            onClick={(e) => {
              if (e.detail >= 3 && onAbrirAdmin) {
                onAbrirAdmin('pasaje');
              }
            }}
            className="font-editorial text-base text-[#1b362d] select-none"
          >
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
