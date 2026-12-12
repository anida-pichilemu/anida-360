import React from 'react';
import type { SeccionApp } from '../types/bioacustica';
import { LogoAnida } from './LogoAnida';

interface HeaderEditorialProps {
  seccionActiva: SeccionApp;
  onCambiarSeccion: (seccion: SeccionApp) => void;
  onExplorarPrimero: () => void;
  onAbrirAdmin?: () => void;
}

const SECCIONES_NAV: Array<{ id: SeccionApp; label: string }> = [
  { id: 'paisajes', label: 'Paisajes Sonoros' },
  { id: 'estudio', label: 'Estudio Acústico' },
  { id: 'ultrasonico', label: 'Espectro Ultrasónico' },
  { id: 'recorridos', label: 'Recorridos 360°' },
];

export const HeaderEditorial: React.FC<HeaderEditorialProps> = ({
  seccionActiva,
  onCambiarSeccion,
  onExplorarPrimero,
  onAbrirAdmin,
}) => {
  return (
    <header className="w-full border-b border-[#1b362d]/12 bg-[#f7f4eb]">
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-6 px-6 py-4">
        {/* Zona 1: Marca editorial única (doble clic o mantener 3 s abre Modo Administrador) */}
        <LogoAnida
          className="h-10 sm:h-11 w-auto object-contain shrink-0"
          onAbrirAdmin={onAbrirAdmin}
        />

        {/* Zona 2: 4 apartados especializados en bioacústica e inmersión sonora */}
        <nav
          aria-label="Navegación principal"
          className="hidden lg:flex items-center gap-7 text-sm font-medium"
        >
          {SECCIONES_NAV.map((item) => {
            const activa = seccionActiva === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onCambiarSeccion(item.id)}
                className={`relative py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#c8a642] ${
                  activa
                    ? 'text-[#1b362d] font-semibold'
                    : 'text-[#1b362d]/68 hover:text-[#1b362d]'
                }`}
              >
                <span>{item.label}</span>
                {activa && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-0.5 h-[2px] bg-[#c8a642]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zona 3: Acción primaria */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={onExplorarPrimero}
            className="rounded-sm border border-[#1b362d] bg-[#1b362d] px-4 py-2 text-xs font-medium tracking-wide text-[#f7f4eb] transition-colors duration-150 hover:bg-[#142922] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c8a642]"
          >
            Explorar bóveda
          </button>
        </div>
      </div>

      {/* Navegación móvil / tablet */}
      <nav
        aria-label="Secciones bioacústicas"
        className="flex lg:hidden items-center gap-5 overflow-x-auto border-t border-[#1b362d]/10 px-6 py-2.5 text-xs font-medium"
      >
        {SECCIONES_NAV.map((item) => {
          const activa = seccionActiva === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onCambiarSeccion(item.id)}
              className={`relative py-1 whitespace-nowrap shrink-0 cursor-pointer ${
                activa ? 'text-[#1b362d] font-semibold' : 'text-[#1b362d]/68'
              }`}
            >
              <span>{item.label}</span>
              {activa && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 -bottom-0.5 h-[2px] bg-[#c8a642]"
                />
              )}
            </button>
          );
        })}
      </nav>
    </header>
  );
};
