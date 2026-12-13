import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Globe2, RefreshCw } from 'lucide-react';
import {
  CONTINENTES_AVIFAUNA,
  describirFiltroGeografico,
  normalizarFiltroGeografico,
  obtenerEspeciesPermitidas,
  obtenerPaisesPorContinente,
  obtenerRegionesPorPais,
} from '../data/avifaunaRegiones';
import type { ContinenteBioacustico, FiltroGeografico } from '../types/bioacustica';

interface FiltroGeograficoSelectorProps {
  valor: FiltroGeografico;
  onChange: (nuevo: FiltroGeografico) => void;
  tema?: 'claro' | 'oscuro';
  compacto?: boolean;
  deshabilitado?: boolean;
  onReanalizar?: () => void;
  reanalizando?: boolean;
  mensajeEstado?: string | null;
}

export const FiltroGeograficoSelector: React.FC<FiltroGeograficoSelectorProps> = ({
  valor,
  onChange,
  tema = 'claro',
  compacto = false,
  deshabilitado = false,
  onReanalizar,
  reanalizando = false,
  mensajeEstado = null,
}) => {
  const [abierto, setAbierto] = useState(false);

  const norm = useMemo(() => normalizarFiltroGeografico(valor), [valor]);
  const paises = useMemo(() => obtenerPaisesPorContinente(norm.continente), [norm.continente]);
  const regiones = useMemo(
    () => obtenerRegionesPorPais(norm.continente, norm.pais),
    [norm.continente, norm.pais],
  );
  const especiesCount = useMemo(() => {
    const mapa = obtenerEspeciesPermitidas(norm);
    return mapa ? mapa.size : null;
  }, [norm]);
  const resumen = useMemo(() => describirFiltroGeografico(norm), [norm]);

  const resumenCompacto = useMemo(() => {
    if (norm.continente === 'global') return 'Global · Sin filtro';
    const paisLabel = paises.find((p) => p.id === norm.pais)?.label;
    const regionLabel = regiones.find((r) => r.id === norm.region)?.label;
    if (norm.pais !== 'all' && paisLabel) {
      if (norm.region === 'all') {
        return `${paisLabel} · Todas las regiones`;
      }
      return `${paisLabel} · ${regionLabel ?? norm.region}`;
    }
    return resumen;
  }, [norm, paises, regiones, resumen]);

  const esOscuro = tema === 'oscuro';

  const handleContinenteChange = (continente: ContinenteBioacustico) => {
    const nextPaises = obtenerPaisesPorContinente(continente);
    const paisDefault = nextPaises[0]?.id ?? 'all';
    const nextRegiones = obtenerRegionesPorPais(continente, paisDefault);
    const regionDefault = nextRegiones[0]?.id ?? 'all';
    onChange({
      continente,
      pais: paisDefault,
      region: regionDefault,
    });
  };

  const handlePaisChange = (pais: string) => {
    const nextRegiones = obtenerRegionesPorPais(norm.continente, pais);
    const regionDefault = nextRegiones[0]?.id ?? 'all';
    onChange({
      continente: norm.continente,
      pais,
      region: regionDefault,
    });
  };

  const handleRegionChange = (region: string) => {
    onChange({
      continente: norm.continente,
      pais: norm.pais,
      region,
    });
  };

  const renderSelectores = () => (
    <>
      <div className={`grid gap-2 ${esOscuro ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-3'}`}>
        <div>
          <label
            className={`block text-[10px] uppercase tracking-wider mb-1 ${
              esOscuro ? 'text-[#8ba89c]' : 'text-[#1b362d]/70'
            }`}
          >
            Continente
          </label>
          <select
            aria-label="Continente de reconocimiento bioacústico"
            value={norm.continente}
            disabled={deshabilitado || reanalizando}
            onChange={(e) => handleContinenteChange(e.target.value as ContinenteBioacustico)}
            className={
              esOscuro
                ? 'w-full border border-[#f7f4eb]/20 bg-[#1b362d]/85 px-2.5 py-1.5 text-xs text-[#f7f4eb] focus:border-[#c8a642] focus:outline-none disabled:opacity-50'
                : 'w-full border border-[#1b362d]/20 bg-[#fbf9f3] px-2.5 py-1.5 text-xs text-[#1b362d] focus:border-[#c8a642] focus:outline-none disabled:opacity-50'
            }
          >
            {CONTINENTES_AVIFAUNA.map((c) => (
              <option key={c.id} value={c.id} className={esOscuro ? 'bg-[#0c1914] text-[#f7f4eb]' : ''}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            className={`block text-[10px] uppercase tracking-wider mb-1 ${
              esOscuro ? 'text-[#8ba89c]' : 'text-[#1b362d]/70'
            }`}
          >
            País
          </label>
          <select
            aria-label="País de reconocimiento bioacústico"
            value={norm.pais}
            disabled={deshabilitado || reanalizando || norm.continente === 'global'}
            onChange={(e) => handlePaisChange(e.target.value)}
            className={
              esOscuro
                ? 'w-full border border-[#f7f4eb]/20 bg-[#1b362d]/85 px-2.5 py-1.5 text-xs text-[#f7f4eb] focus:border-[#c8a642] focus:outline-none disabled:opacity-50'
                : 'w-full border border-[#1b362d]/20 bg-[#fbf9f3] px-2.5 py-1.5 text-xs text-[#1b362d] focus:border-[#c8a642] focus:outline-none disabled:opacity-50'
            }
          >
            {paises.map((p) => (
              <option key={p.id} value={p.id} className={esOscuro ? 'bg-[#0c1914] text-[#f7f4eb]' : ''}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            className={`block text-[10px] uppercase tracking-wider mb-1 ${
              esOscuro ? 'text-[#8ba89c]' : 'text-[#1b362d]/70'
            }`}
          >
            Región
          </label>
          <select
            aria-label="Región de reconocimiento bioacústico"
            value={norm.region}
            disabled={
              deshabilitado ||
              reanalizando ||
              norm.continente === 'global' ||
              norm.pais === 'all'
            }
            onChange={(e) => handleRegionChange(e.target.value)}
            className={
              esOscuro
                ? 'w-full border border-[#f7f4eb]/20 bg-[#1b362d]/85 px-2.5 py-1.5 text-xs text-[#f7f4eb] focus:border-[#c8a642] focus:outline-none disabled:opacity-50'
                : 'w-full border border-[#1b362d]/20 bg-[#fbf9f3] px-2.5 py-1.5 text-xs text-[#1b362d] focus:border-[#c8a642] focus:outline-none disabled:opacity-50'
            }
          >
            {regiones.map((r) => (
              <option key={r.id} value={r.id} className={esOscuro ? 'bg-[#0c1914] text-[#f7f4eb]' : ''}>
                {r.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {onReanalizar && (
        <div className="mt-2.5 flex items-center justify-between gap-2 pt-2 border-t border-[#f7f4eb]/10">
          <span className="text-[10px] text-[#8ba89c] truncate">
            {mensajeEstado || 'Re-clasificación instantánea al cambiar región'}
          </span>
          <button
            type="button"
            onClick={onReanalizar}
            disabled={deshabilitado || reanalizando}
            className="inline-flex items-center gap-1.5 border border-[#c8a642]/50 bg-[#1b362d]/80 px-2.5 py-1 text-[11px] font-medium text-[#f7f4eb] transition-colors hover:border-[#c8a642] hover:bg-[#1b362d] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`h-3 w-3 text-[#c8a642] ${reanalizando ? 'animate-spin' : ''}`} />
            <span>{reanalizando ? 'Analizando…' : 'Re-analizar etiquetas'}</span>
          </button>
        </div>
      )}
    </>
  );

  if (compacto) {
    return (
      <div
        className={
          esOscuro
            ? 'border border-[#c8a642]/35 bg-[#0c1914]/94 text-[#f7f4eb] shadow-2xl'
            : 'border border-[#1b362d]/15 bg-[#f7f4eb] text-[#1b362d]'
        }
      >
        <button
          type="button"
          onClick={() => setAbierto((prev) => !prev)}
          aria-expanded={abierto}
          className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
            esOscuro ? 'hover:bg-[#1b362d]/45' : 'hover:bg-[#ece7d7]/60'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Globe2
              className={`h-3.5 w-3.5 shrink-0 text-[#c8a642] ${reanalizando ? 'animate-spin' : ''}`}
            />
            <span className="truncate font-medium">{resumenCompacto}</span>
          </span>

          <span className="flex items-center gap-1.5 shrink-0">
            <span
              className={`font-mono text-[10px] tabular-nums ${
                esOscuro ? 'text-[#8ba89c]' : 'text-[#1b362d]/65'
              }`}
            >
              {especiesCount !== null ? `${especiesCount}` : 'Global'}
            </span>
            {abierto ? (
              <ChevronUp className="h-3.5 w-3.5 text-[#c8a642]" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 text-[#c8a642]" />
            )}
          </span>
        </button>

        {abierto && (
          <div
            className={`px-3 pb-3 pt-2 border-t ${
              esOscuro ? 'border-[#f7f4eb]/10' : 'border-[#1b362d]/10'
            }`}
          >
            {renderSelectores()}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={
        esOscuro
          ? 'border border-[#c8a642]/35 bg-[#0c1914]/94 p-3 text-[#f7f4eb] shadow-2xl'
          : 'border border-[#1b362d]/15 bg-[#f7f4eb] p-3.5 text-[#1b362d]'
      }
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Globe2 className="h-3.5 w-3.5 shrink-0 text-[#c8a642]" />
          <span
            className={`text-[11px] font-medium uppercase tracking-wider truncate ${
              esOscuro ? 'text-[#c8a642]' : 'text-[#1b362d]'
            }`}
          >
            Filtro Geográfico BirdNET V2.4
          </span>
        </div>

        <span
          className={`font-mono text-[10px] whitespace-nowrap shrink-0 ${
            esOscuro ? 'text-[#8ba89c]' : 'text-[#1b362d]/65'
          }`}
        >
          {especiesCount !== null ? `${especiesCount} taxones` : 'Catálogo global'}
        </span>
      </div>

      <p
        className={`mt-1 mb-2.5 text-[11px] truncate ${
          esOscuro ? 'text-[#f7f4eb]/75' : 'text-[#1b362d]/70'
        }`}
        title={resumen}
      >
        {resumen}
      </p>

      {renderSelectores()}
    </div>
  );
};
