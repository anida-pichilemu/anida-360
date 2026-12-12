import React from 'react';

interface HeaderEditorialProps {
  onExplorarPrimero: () => void;
}

export const HeaderEditorial: React.FC<HeaderEditorialProps> = ({ onExplorarPrimero }) => {
  return (
    <header className="w-full border-b border-[#1b362d]/12 bg-[#f7f4eb]">
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-8 px-6 py-5">
        {/* Zona 1: Marca editorial única */}
        <a
          href="#top"
          className="font-editorial text-2xl font-semibold tracking-tight text-[#1b362d] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#c8a642]"
        >
          ANIDA 360°
        </a>

        {/* Zona 2: Enlaces de navegación en una sola línea */}
        <nav
          aria-label="Navegación principal"
          className="hidden md:flex items-center gap-8 text-sm font-medium text-[#1b362d]/75"
        >
          <a
            href="#territorios"
            className="hover:text-[#1b362d] hover:underline underline-offset-4 decoration-[#c8a642] transition-colors whitespace-nowrap shrink-0"
          >
            Territorios
          </a>
          <a
            href="#laboratorio"
            className="hover:text-[#1b362d] hover:underline underline-offset-4 decoration-[#c8a642] transition-colors whitespace-nowrap shrink-0"
          >
            Archivo Local
          </a>
          <a
            href="#metodologia"
            className="hover:text-[#1b362d] hover:underline underline-offset-4 decoration-[#c8a642] transition-colors whitespace-nowrap shrink-0"
          >
            Metodología
          </a>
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
    </header>
  );
};
