import React, { useEffect, useState } from 'react';
import { Check, Feather, Pencil, X } from 'lucide-react';
import type { FichaEspecie } from '../types/bioacustica';

interface FichaEspecieCardProps {
  ficha: FichaEspecie;
  enCantoActivo?: boolean;
  aislada?: boolean;
  duracionDetectadaSeg?: number;
  ventanasCount?: number;
  editable?: boolean;
  adminAutenticado?: boolean;
  onGuardarFicha?: (nombreOriginal: string, fichaActualizada: FichaEspecie) => void;
  onCerrar: () => void;
}

function formatearBandaHz(rango: [number, number]): string {
  const [minHz, maxHz] = rango;
  if (maxHz >= 15000) {
    return `${(minHz / 1000).toFixed(1)} – ${(maxHz / 1000).toFixed(1)} kHz`;
  }
  return `${Math.round(minHz).toLocaleString('es-CL')} – ${Math.round(maxHz).toLocaleString('es-CL')} Hz`;
}

export const FichaEspecieCard: React.FC<FichaEspecieCardProps> = ({
  ficha,
  enCantoActivo = false,
  aislada = false,
  duracionDetectadaSeg,
  ventanasCount,
  editable = false,
  adminAutenticado = false,
  onGuardarFicha,
  onCerrar,
}) => {
  const [editando, setEditando] = useState(false);
  const [nombreComun, setNombreComun] = useState(ficha.nombreComun);
  const [nombreCientifico, setNombreCientifico] = useState(ficha.nombreCientifico);
  const [habitat, setHabitat] = useState(ficha.habitat);
  const [minHz, setMinHz] = useState(String(ficha.rangoHz[0]));
  const [maxHz, setMaxHz] = useState(String(ficha.rangoHz[1]));
  const [descripcionCanto, setDescripcionCanto] = useState(ficha.descripcionCanto);

  useEffect(() => {
    setEditando(false);
    setNombreComun(ficha.nombreComun);
    setNombreCientifico(ficha.nombreCientifico);
    setHabitat(ficha.habitat);
    setMinHz(String(ficha.rangoHz[0]));
    setMaxHz(String(ficha.rangoHz[1]));
    setDescripcionCanto(ficha.descripcionCanto);
  }, [ficha]);

  useEffect(() => {
    if (!adminAutenticado || !editable) {
      setEditando(false);
    }
  }, [adminAutenticado, editable]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminAutenticado || !editable || !onGuardarFicha) return;
    const minVal = Math.max(20, Number(minHz) || ficha.rangoHz[0]);
    const maxVal = Math.max(minVal + 50, Number(maxHz) || ficha.rangoHz[1]);
    onGuardarFicha(ficha.nombreComun, {
      ...ficha,
      nombreComun: nombreComun.trim() || ficha.nombreComun,
      nombreCientifico: nombreCientifico.trim() || ficha.nombreCientifico,
      habitat: habitat.trim() || ficha.habitat,
      rangoHz: [Math.round(minVal), Math.round(maxVal)],
      descripcionCanto: descripcionCanto.trim() || ficha.descripcionCanto,
    });
    setEditando(false);
  };

  return (
    <aside
      aria-label={`Ficha característica de ${ficha.nombreComun}`}
      className="pointer-events-auto w-full border border-[#c8a642]/45 bg-[#0c1914]/94 p-4 text-[#f7f4eb] shadow-2xl"
    >
      <div className="flex items-start justify-between gap-3 border-b border-[#f7f4eb]/12 pb-2.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[10px] uppercase tracking-widest text-[#8ba89c]">
            <span className="inline-flex items-center gap-1 text-[#c8a642]">
              <Feather className="h-3 w-3" />
              <span>Ficha Característica</span>
            </span>
            {aislada && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#feca57]">Aislada en 3D</span>
              </>
            )}
            {!aislada && enCantoActivo && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#2ecc71]">Vocalizando</span>
              </>
            )}
          </div>

          <h2 className="mt-1 font-editorial text-2xl font-semibold text-[#f7f4eb] leading-tight truncate">
            {ficha.nombreComun}
          </h2>
          <p className="font-editorial italic text-sm text-[#c8a642] leading-snug">
            {ficha.nombreCientifico}
          </p>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {editable && adminAutenticado && onGuardarFicha && !editando && (
            <button
              type="button"
              onClick={() => setEditando(true)}
              title="Editar ficha naturalista (Modo Administrador)"
              className="inline-flex items-center gap-1 border border-[#c8a642]/40 px-2 py-1 text-[11px] text-[#c8a642] transition-colors hover:border-[#c8a642] hover:bg-[#c8a642]/15 cursor-pointer whitespace-nowrap"
            >
              <Pencil className="h-3 w-3" />
              <span>Editar</span>
            </button>
          )}
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Ocultar ficha característica"
            className="p-1 text-[#8ba89c] transition-colors hover:text-[#f7f4eb] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {editando ? (
        <form onSubmit={handleSubmit} className="mt-3 space-y-2.5 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] uppercase tracking-wider text-[#8ba89c] mb-1">
                Nombre común
              </label>
              <input
                type="text"
                value={nombreComun}
                onChange={(e) => setNombreComun(e.target.value)}
                className="w-full border border-[#f7f4eb]/20 bg-[#1b362d]/80 px-2.5 py-1.5 text-xs text-[#f7f4eb] focus:border-[#c8a642] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-wider text-[#8ba89c] mb-1">
                Nombre científico
              </label>
              <input
                type="text"
                value={nombreCientifico}
                onChange={(e) => setNombreCientifico(e.target.value)}
                className="w-full border border-[#f7f4eb]/20 bg-[#1b362d]/80 px-2.5 py-1.5 text-xs italic text-[#f7f4eb] focus:border-[#c8a642] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] uppercase tracking-wider text-[#8ba89c] mb-1">
              Hábitat en el Secano
            </label>
            <input
              type="text"
              value={habitat}
              onChange={(e) => setHabitat(e.target.value)}
              className="w-full border border-[#f7f4eb]/20 bg-[#1b362d]/80 px-2.5 py-1.5 text-xs text-[#f7f4eb] focus:border-[#c8a642] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] uppercase tracking-wider text-[#8ba89c] mb-1">
                Frecuencia mín. (Hz)
              </label>
              <input
                type="number"
                value={minHz}
                onChange={(e) => setMinHz(e.target.value)}
                className="w-full border border-[#f7f4eb]/20 bg-[#1b362d]/80 px-2.5 py-1.5 text-xs text-[#f7f4eb] tabular-nums focus:border-[#c8a642] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-wider text-[#8ba89c] mb-1">
                Frecuencia máx. (Hz)
              </label>
              <input
                type="number"
                value={maxHz}
                onChange={(e) => setMaxHz(e.target.value)}
                className="w-full border border-[#f7f4eb]/20 bg-[#1b362d]/80 px-2.5 py-1.5 text-xs text-[#f7f4eb] tabular-nums focus:border-[#c8a642] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] uppercase tracking-wider text-[#8ba89c] mb-1">
              Descripción del canto
            </label>
            <textarea
              rows={2}
              value={descripcionCanto}
              onChange={(e) => setDescripcionCanto(e.target.value)}
              className="w-full border border-[#f7f4eb]/20 bg-[#1b362d]/80 px-2.5 py-1.5 text-xs text-[#f7f4eb] focus:border-[#c8a642] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setEditando(false)}
              className="border border-[#f7f4eb]/20 px-2.5 py-1 text-[11px] text-[#8ba89c] hover:text-[#f7f4eb] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1 border border-[#c8a642] bg-[#c8a642] px-3 py-1 text-[11px] font-medium text-[#0c1914] hover:bg-[#d8b85b] cursor-pointer"
            >
              <Check className="h-3 w-3" />
              <span>Guardar ficha</span>
            </button>
          </div>
        </form>
      ) : (
        <div className="mt-3 space-y-2.5 text-xs">
          <div className="grid grid-cols-1 gap-2 border-b border-[#f7f4eb]/10 pb-2.5">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-[#8ba89c]">
                Hábitat en el Secano
              </p>
              <p className="mt-0.5 text-[#f7f4eb]/90 leading-snug">{ficha.habitat}</p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#8ba89c]">
                  Banda de frecuencia vocal
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-[#feca57] tabular-nums">
                  {formatearBandaHz(ficha.rangoHz)}
                </p>
              </div>
              {duracionDetectadaSeg !== undefined && (
                <div className="text-right">
                  <p className="text-[10px] uppercase tracking-wider text-[#8ba89c]">
                    Presencia detectada
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-[#f7f4eb]/85 tabular-nums">
                    {duracionDetectadaSeg.toFixed(1)}s
                    {ventanasCount !== undefined ? ` · ${ventanasCount} nodos` : ''}
                  </p>
                </div>
              )}
            </div>
          </div>

          <div>
            <p className="text-[10px] uppercase tracking-wider text-[#8ba89c]">
              Descripción del canto
            </p>
            <p className="mt-1 leading-relaxed text-[#f7f4eb]/85">{ficha.descripcionCanto}</p>
          </div>
        </div>
      )}
    </aside>
  );
};
