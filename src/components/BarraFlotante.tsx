import React from 'react';
import {
  AudioLines,
  CloudUpload,
  Download,
  EyeOff,
  FileDown,
  FileSpreadsheet,
  Gauge,
  Pause,
  Play,
  Save,
  SlidersHorizontal,
} from 'lucide-react';
import type { FormatoAudioExport } from '../audio/audioExporter';
import type { CapaAcustica, PasajeJSON, TerritorioSecano } from '../types/bioacustica';

export type PerfilVistaBoveda = 'paisajes' | 'estudio' | 'ultrasonico';

interface BarraFlotanteProps {
  perfilVista: PerfilVistaBoveda;
  esUltrasonico: boolean;
  ralentizadoActivo?: boolean;
  onToggleRalentizado?: () => void;
  pasaje: PasajeJSON;
  territorios: TerritorioSecano[];
  reproduciendo: boolean;
  tieneAudio: boolean;
  puedeFiltrarAudio: boolean;
  tiempoActual: number;
  capaFiltro: CapaAcustica;
  aislamientoPct: number;
  cutoffHz: number;
  escucharFiltrado: boolean;
  procesandoAudioFiltro: boolean;
  formatoExport: FormatoAudioExport;
  exportandoAudio: boolean;
  progresoExportAudio: number;
  nodosActivosCount: number;
  modoContemplacion: boolean;
  onTogglePlay: () => void;
  onSeek: (tiempoSeg: number) => void;
  onCambiarTerritorio: (territorioId: string) => void;
  onCambiarCapa: (capa: CapaAcustica) => void;
  onCambiarAislamiento: (pct: number) => void;
  onToggleEscucharFiltrado: () => void;
  onCambiarFormatoExport: (formato: FormatoAudioExport) => void;
  onDescargarAudioLimpio: () => void;
  onExportarJSON: () => void;
  onExportarMatematicaCSV: () => void;
  onToggleContemplacion: () => void;
  adminAutenticado?: boolean;
  onGuardarEdicion?: () => void;
  guardandoEdicion?: boolean;
  onPublicarR2?: () => void;
}

function formatearTiempo(seg: number): string {
  const s = Math.max(0, Math.floor(seg));
  const min = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(min).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const BarraFlotante: React.FC<BarraFlotanteProps> = ({
  perfilVista,
  esUltrasonico,
  ralentizadoActivo = false,
  onToggleRalentizado,
  pasaje,
  territorios,
  reproduciendo,
  tieneAudio,
  puedeFiltrarAudio,
  tiempoActual,
  capaFiltro,
  aislamientoPct,
  cutoffHz,
  escucharFiltrado,
  procesandoAudioFiltro,
  formatoExport,
  exportandoAudio,
  progresoExportAudio,
  nodosActivosCount,
  modoContemplacion,
  onTogglePlay,
  onSeek,
  onCambiarTerritorio,
  onCambiarCapa,
  onCambiarAislamiento,
  onToggleEscucharFiltrado,
  onCambiarFormatoExport,
  onDescargarAudioLimpio,
  onExportarJSON,
  onExportarMatematicaCSV,
  onToggleContemplacion,
  adminAutenticado = false,
  onGuardarEdicion,
  guardandoEdicion = false,
  onPublicarR2,
}) => {
  const esEstudio = perfilVista === 'estudio';

  const capasVisibles: Array<{ id: CapaAcustica; label: string; colorDot: string }> = esUltrasonico
    ? [
        { id: 'todas', label: 'Todo el espectro', colorDot: '#d946ef' },
        { id: 'aves', label: 'Quirópteros', colorDot: '#f8fafc' },
        { id: 'bosque', label: 'Insectos', colorDot: '#8b5cf6' },
        { id: 'atmosfera', label: 'Nocturno', colorDot: '#6366f1' },
      ]
    : [
        { id: 'todas', label: 'Todas', colorDot: '#c8a642' },
        { id: 'aves', label: 'Aves', colorDot: '#c8a642' },
        { id: 'bosque', label: 'Bosque', colorDot: '#8ba89c' },
        { id: 'atmosfera', label: 'Atmósfera', colorDot: '#f7f4eb' },
      ];

  return (
    <div
      className={`fixed bottom-5 left-1/2 z-30 w-[min(1060px,95vw)] -translate-x-1/2 transition-all duration-300 ease-out ${
        modoContemplacion
          ? 'translate-y-24 opacity-0 pointer-events-none'
          : 'translate-y-0 opacity-100 pointer-events-auto'
      }`}
    >
      {/* Nota: Sin backdrop-filter para no degradar WebGL en software/GPU */}
      <div className="border border-[#c8a642]/30 bg-[#0c1914]/90 px-4 py-3.5 text-[#f7f4eb] shadow-2xl">
        {/* Fila superior: Play/Pausa + Timeline interactiva */}
        <div className="flex items-center gap-3.5">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={reproduciendo ? 'Pausar pasaje' : 'Reproducir pasaje'}
            title={
              tieneAudio
                ? reproduciendo
                  ? 'Pausar'
                  : 'Reproducir'
                : 'Recorrer línea temporal (sin audio adjunto)'
            }
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#c8a642]/60 bg-[#1b362d] text-[#c8a642] transition-colors duration-150 hover:bg-[#c8a642] hover:text-[#0c1914] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#c8a642]"
          >
            {reproduciendo ? (
              <Pause className="h-4 w-4" />
            ) : (
              <Play className="h-4 w-4 translate-x-[1px]" />
            )}
          </button>

          <span className="w-11 text-right text-xs text-[#f7f4eb]/80 tabular-nums shrink-0">
            {formatearTiempo(tiempoActual)}
          </span>

          <input
            type="range"
            aria-label="Línea de tiempo del pasaje"
            min={0}
            max={Math.max(0.1, pasaje.duracionSeg)}
            step={0.05}
            value={Math.min(tiempoActual, pasaje.duracionSeg)}
            onChange={(e) => onSeek(parseFloat(e.target.value))}
            className="anida-slider w-full"
          />

          <span className="w-11 text-xs text-[#8ba89c] tabular-nums shrink-0">
            {formatearTiempo(pasaje.duracionSeg)}
          </span>
        </div>

        {/* Fila intermedia: Limpieza bioacústica (exclusivo del Estudio Acústico) */}
        {esEstudio && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-[#f7f4eb]/10">
            <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
              <label
                htmlFor="slider-aislamiento-aves"
                className="inline-flex items-center gap-1.5 text-xs text-[#f7f4eb]/85 whitespace-nowrap"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-[#c8a642]" />
                <span>Aislamiento de Aves (Filtro Ruido)</span>
              </label>

              <input
                id="slider-aislamiento-aves"
                type="range"
                min={0}
                max={100}
                step={1}
                value={aislamientoPct}
                onChange={(e) => onCambiarAislamiento(parseInt(e.target.value, 10))}
                className="anida-slider w-32 sm:w-44"
              />

              <span className="text-[11px] text-[#c8a642] tabular-nums whitespace-nowrap">
                {aislamientoPct === 0 ? '0% · Crudo' : `${aislamientoPct}% · ${cutoffHz} Hz`}
              </span>

              <span className="hidden md:inline text-[11px] text-[#8ba89c] tabular-nums whitespace-nowrap">
                ({nodosActivosCount}/{pasaje.ventanas.length} nodos)
              </span>
            </div>

            {puedeFiltrarAudio && (
              <button
                type="button"
                onClick={onToggleEscucharFiltrado}
                disabled={procesandoAudioFiltro}
                title="Alternar entre paisaje sonoro original y audio filtrado (Pasa-Altos + Sustracción Espectral)"
                className={`inline-flex items-center gap-1.5 border px-3 py-1 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                  escucharFiltrado
                    ? 'border-[#c8a642] bg-[#c8a642] text-[#0c1914]'
                    : 'border-[#c8a642]/45 bg-[#1b362d]/70 text-[#f7f4eb] hover:border-[#c8a642]'
                } disabled:opacity-60`}
              >
                <AudioLines className="h-3.5 w-3.5" />
                <span>
                  {procesandoAudioFiltro
                    ? 'Filtrando audio…'
                    : escucharFiltrado
                      ? 'Escuchando: Audio filtrado'
                      : 'Escuchar audio filtrado'}
                </span>
              </button>
            )}
          </div>
        )}

        {/* Fila inferior: Selector territorial / Escucha 0.15x + Filtro por capas + Acciones según perfil */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-[#f7f4eb]/10">
          <div className="flex flex-wrap items-center gap-3">
            {!esUltrasonico && territorios.length > 0 && (
              <>
                <label htmlFor="selector-territorio-boveda" className="sr-only">
                  Seleccionar territorio
                </label>
                <select
                  id="selector-territorio-boveda"
                  value={territorios.some((t) => t.id === pasaje.id) ? pasaje.id : ''}
                  onChange={(e) => {
                    if (e.target.value) onCambiarTerritorio(e.target.value);
                  }}
                  className="border border-[#f7f4eb]/18 bg-[#1b362d]/90 px-2.5 py-1.5 text-xs text-[#f7f4eb] focus:border-[#c8a642] focus:outline-none cursor-pointer"
                >
                  {!territorios.some((t) => t.id === pasaje.id) && (
                    <option value="">{pasaje.localidad} (Archivo local)</option>
                  )}
                  {territorios.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.localidad} · {t.titulo}
                    </option>
                  ))}
                </select>
              </>
            )}

            {esUltrasonico && onToggleRalentizado && (
              <button
                type="button"
                onClick={onToggleRalentizado}
                title="Reduce la velocidad y el tono a 0.15x para convertir ultrasonidos (35–96 kHz) al rango audible humano"
                className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                  ralentizadoActivo
                    ? 'border-[#d946ef] bg-[#d946ef]/20 text-[#f8fafc]'
                    : 'border-[#8b5cf6]/45 bg-[#1b362d]/70 text-[#f7f4eb]/85 hover:border-[#d946ef]'
                }`}
              >
                <Gauge className="h-3.5 w-3.5 text-[#d946ef]" />
                <span>Escucha Ralentizada (0.15x){ralentizadoActivo ? ' · Activa' : ''}</span>
              </button>
            )}

            {/* Filtro visual por capas acústicas */}
            <div
              role="group"
              aria-label="Filtrar capas acústicas"
              className="flex items-center gap-1 border border-[#f7f4eb]/15 bg-[#1b362d]/60 p-0.5"
            >
              {capasVisibles.map((c) => {
                const activo = capaFiltro === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onCambiarCapa(c.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                      activo
                        ? 'bg-[#c8a642] text-[#0c1914] font-medium'
                        : 'text-[#f7f4eb]/75 hover:text-[#f7f4eb]'
                    }`}
                  >
                    {c.id !== 'todas' && (
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{
                          backgroundColor: activo ? '#0c1914' : c.colorDot,
                        }}
                        aria-hidden="true"
                      />
                    )}
                    <span>{c.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {esEstudio && puedeFiltrarAudio && (
              <div className="flex items-center border border-[#c8a642]/45 bg-[#1b362d]/70">
                <label htmlFor="formato-audio-export" className="sr-only">
                  Formato de exportación de audio limpio
                </label>
                <select
                  id="formato-audio-export"
                  value={formatoExport}
                  disabled={exportandoAudio}
                  onChange={(e) => onCambiarFormatoExport(e.target.value as FormatoAudioExport)}
                  className="bg-transparent px-2 py-1.5 text-xs font-medium text-[#c8a642] focus:outline-none cursor-pointer disabled:opacity-60"
                >
                  <option value="wav" className="bg-[#0c1914] text-[#f7f4eb]">
                    WAV
                  </option>
                  <option value="mp3" className="bg-[#0c1914] text-[#f7f4eb]">
                    MP3
                  </option>
                  <option value="ogg" className="bg-[#0c1914] text-[#f7f4eb]">
                    OGG
                  </option>
                </select>

                <button
                  type="button"
                  onClick={onDescargarAudioLimpio}
                  disabled={exportandoAudio}
                  title="Reconstruye el audio con la limpieza y máscara actuales y lo descarga"
                  className="inline-flex items-center gap-1.5 border-l border-[#c8a642]/35 px-3 py-1.5 text-xs font-medium text-[#f7f4eb] transition-colors duration-150 hover:bg-[#c8a642] hover:text-[#0c1914] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  <span>
                    {exportandoAudio
                      ? progresoExportAudio > 0
                        ? `Exportando ${Math.round(progresoExportAudio * 100)}%…`
                        : 'Procesando audio…'
                      : 'Descargar Audio Limpio'}
                  </span>
                </button>
              </div>
            )}

            {(esEstudio || esUltrasonico) && (
              <button
                type="button"
                onClick={onExportarJSON}
                title="Exporta pasaje.json con coordenadas esféricas 3D, ángulos y métricas espectrales completas"
                className="inline-flex items-center gap-1.5 border border-[#c8a642]/45 px-3 py-1.5 text-xs font-medium text-[#f7f4eb] transition-colors duration-150 hover:border-[#c8a642] hover:bg-[#c8a642]/15 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-[#c8a642]" />
                <span>Exportar pasaje.json</span>
              </button>
            )}

            {esEstudio && (
              <button
                type="button"
                onClick={onExportarMatematicaCSV}
                title="Descarga tabla CSV completa con la matemática 3D, esférica y espectral de cada punto"
                className="inline-flex items-center gap-1.5 border border-[#c8a642]/45 px-3 py-1.5 text-xs font-medium text-[#f7f4eb] transition-colors duration-150 hover:border-[#c8a642] hover:bg-[#c8a642]/15 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-[#c8a642]" />
                <span>CSV Matemática</span>
              </button>
            )}

            {adminAutenticado && onGuardarEdicion && (
              <button
                type="button"
                disabled={guardandoEdicion}
                onClick={onGuardarEdicion}
                className="inline-flex items-center gap-1.5 border border-[#c8a642]/70 bg-[#1b362d] px-3 py-1.5 text-xs font-medium text-[#feca57] transition-colors duration-150 hover:border-[#c8a642] hover:bg-[#c8a642] hover:text-[#0c1914] disabled:opacity-55 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{guardandoEdicion ? 'Guardando…' : 'Guardar cambios'}</span>
              </button>
            )}

            {esEstudio && onPublicarR2 && (
              <button
                type="button"
                onClick={onPublicarR2}
                className="inline-flex items-center gap-1.5 border border-[#c8a642] bg-[#c8a642] px-3 py-1.5 text-xs font-medium text-[#0c1914] transition-colors duration-150 hover:bg-[#d8b85b] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <CloudUpload className="h-3.5 w-3.5" />
                <span>{adminAutenticado ? 'Publicar Pasaje Completo' : 'Publicar (Admin)'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleContemplacion}
              className="inline-flex items-center gap-1.5 border border-[#f7f4eb]/20 px-3 py-1.5 text-xs font-medium text-[#f7f4eb]/85 transition-colors duration-150 hover:border-[#f7f4eb]/50 hover:text-[#f7f4eb] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <EyeOff className="h-3.5 w-3.5 text-[#8ba89c]" />
              <span>Modo Contemplación</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
