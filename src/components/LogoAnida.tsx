import React, { useCallback, useEffect, useRef, useState } from 'react';

interface LogoAnidaProps {
  className?: string;
  alt?: string;
  onAbrirAdmin?: () => void;
}

const LONG_PRESS_MS = 3000;

export const LogoAnida: React.FC<LogoAnidaProps> = ({
  className = 'h-10 w-auto object-contain',
  alt = 'ANIDA — Conocer, Amar, Proteger 360 Grados',
  onAbrirAdmin,
}) => {
  const [errorCarga, setErrorCarga] = useState(false);
  const timerRef = useRef<number | null>(null);

  const cancelarTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => cancelarTimer();
  }, [cancelarTimer]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!onAbrirAdmin) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    cancelarTimer();
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      onAbrirAdmin();
    }, LONG_PRESS_MS);
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    cancelarTimer();
    onAbrirAdmin?.();
  };

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="ANIDA 360°"
      onDoubleClick={handleDoubleClick}
      onPointerDown={handlePointerDown}
      onPointerUp={cancelarTimer}
      onPointerLeave={cancelarTimer}
      onPointerCancel={cancelarTimer}
      onContextMenu={(e) => e.preventDefault()}
      className="inline-flex items-center whitespace-nowrap shrink-0 select-none cursor-pointer touch-manipulation focus-visible:outline-2 focus-visible:outline-[#c8a642]"
    >
      {errorCarga ? (
        <span className="font-editorial text-2xl font-semibold tracking-tight text-[#1b362d] pointer-events-none select-none">
          ANIDA 360°
        </span>
      ) : (
        <img
          src="/logo-anida-360.webp"
          alt={alt}
          draggable={false}
          referrerPolicy="no-referrer"
          onError={(e) => {
            const img = e.currentTarget;
            if (!img.dataset.fallbackTried) {
              img.dataset.fallbackTried = '1';
              img.src = '/assets/aistudio/Logo-anida-360_b94e2737.webp';
            } else {
              setErrorCarga(true);
            }
          }}
          className={`${className} pointer-events-none select-none`}
        />
      )}
    </div>
  );
};
