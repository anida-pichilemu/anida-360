import React from 'react';
import { AudioLines, Download, EyeOff, FileDown, Pause, Play, SlidersHorizontal } from 'lucide-react';
import type { FormatoAudioExport } from '../audio/audioExporter';
import type { CapaAcustica, PasajeJSON, TerritorioSecano } from '../types/bioacustica';

interface BarraFlotanteProps {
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
  onToggleContemplacion: () => void;
}

function formatearTiempo(seg: number): string {
  const s = Math.max(0, Math.floor(seg));
  const min = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(min).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

const CAPAS: Array<{ id: CapaAcustica; label: string; colorDot: string }> = [
  { id: 'todas', label: 'Todas', colorDot: '#c8a642' },
  { id: 'aves', label: 'Aves', colorDot: '#c8a642' },
  { id: 'bosque', label: 'Bosque', colorDot: '#8ba89c' },
  { id: 'atmosfera', label: 'Atmósfera', colorDot: '#f7f4eb' },
];

export const BarraFlotante: React.FC<BarraFlotanteProps> = ({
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
  onToggleContemplacion,
}) => {
  return (
    <div
      className={`fixed bottom-5 left-1/2 z-30 w-[min(1040px,95vw)] -translate-x-1/2 transition-all duration-300 ease-out ${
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
            step={0.1}
            value={Math.min(tiempoActual, pasaje.duracionSeg)}
            onChange={(e) => onSeek(parseFloat(e.target.value))}
            className="anida-slider w-full"
          />

          <span className="w-11 text-xs text-[#8ba89c] tabular-nums shrink-0">
            {formatearTiempo(pasaje.duracionSeg)}
          </span>
        </div>

        {/* Fila intermedia: Limpieza bioacústica (Aislamiento de Aves + A/B Audio filtrado) */}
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
              {aislamientoPct === 0
                ? '0% · Crudo'
                : `${aislamientoPct}% · ${cutoffHz} Hz`}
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

        {/* Fila inferior: Selector de territorio + Filtro por capas + Exportar + Contemplación */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-[#f7f4eb]/10">
          <div className="flex flex-wrap items-center gap-3">
            {/* Selector de territorio */}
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

            {/* Filtro visual por capas acústicas */}
            <div
              role="group"
              aria-label="Filtrar capas acústicas"
              className="flex items-center gap-1 border border-[#f7f4eb]/15 bg-[#1b362d]/60 p-0.5"
            >
              {CAPAS.map((c) => {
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

          {/* Acciones de exportación limpia, puente JSON y contemplación */}
          <div className="flex flex-wrap items-center gap-2">
            {puedeFiltrarAudio && (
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
                  title="Reconstruye el audio con el filtro Pasa-Altos y Sustracción Espectral actuales y lo descarga"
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

            <button
              type="button"
              onClick={onExportarJSON}
              className="inline-flex items-center gap-1.5 border border-[#c8a642]/45 px-3 py-1.5 text-xs font-medium text-[#f7f4eb] transition-colors duration-150 hover:border-[#c8a642] hover:bg-[#c8a642]/15 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-[#c8a642]" />
              <span>Exportar pasaje.json</span>
            </button>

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
