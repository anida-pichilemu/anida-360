import type { AnalisisEspectralVentana } from './spectralFallback';

function percentil(valoresOrdenados: number[], p: number): number {
  if (valoresOrdenados.length === 0) return 0;
  const idx = Math.min(
    valoresOrdenados.length - 1,
    Math.max(0, Math.floor((valoresOrdenados.length - 1) * p)),
  );
  return valoresOrdenados[idx];
}

function normalizarEjeMonotonico(valores: number[]): number[] {
  const n = valores.length;
  if (n === 0) return [];
  const ordenados = [...valores].sort((a, b) => a - b);
  const p05 = percentil(ordenados, 0.04);
  const p50 = percentil(ordenados, 0.5);
  const p95 = percentil(ordenados, 0.96);
  const span = Math.max(1e-5, (p95 - p05) * 0.5);

  return valores.map((v) => {
    // Escala monótona suave en [-1, 1] centrada en la mediana sin comprimir outliers extremos
    const z = (v - p50) / span;
    const mapped = Math.tanh(z * 0.85);
    return Number(mapped.toFixed(4));
  });
}

/**
 * Mapeo directo a Espacio de Timbre 3D (ejes matemáticos reales sin UMAP):
 * - Eje X: Centroide Espectral (escala logarítmica de brillo / frecuencia central)
 * - Eje Y: Dispersión Espectral (escala logarítmica de dispersión / ancho tonal)
 * - Eje Z: Flujo Espectral (cambio rápido de energía espectral entre micro-ventanas)
 * Además normaliza la amplitud instantánea en [0.06, 1.0] para escalar cada punto.
 */
export function proyectarEspacioTimbre3D(
  analisis: AnalisisEspectralVentana[],
): { coords3D: Array<[number, number, number]>; amplitudes: number[] } {
  const n = analisis.length;
  if (n === 0) return { coords3D: [], amplitudes: [] };

  const rawX = analisis.map((a) => Math.log2(Math.max(45, a.centroideHz)));
  const rawY = analisis.map((a) => Math.log2(Math.max(35, a.dispersionHz)));
  const rawZ = analisis.map((a) => Math.log1p(Math.max(0, a.flujoEspectral) * 24));

  const xs = normalizarEjeMonotonico(rawX);
  const ys = normalizarEjeMonotonico(rawY);
  const zs = normalizarEjeMonotonico(rawZ);

  // Normalizar amplitud instantánea respecto al percentil 98 del pasaje
  const ampsSorted = analisis.map((a) => a.amplitudRaw).sort((a, b) => a - b);
  const p98Amp = Math.max(1e-4, percentil(ampsSorted, 0.98));

  const coords3D: Array<[number, number, number]> = [];
  const amplitudes: number[] = [];

  for (let i = 0; i < n; i++) {
    coords3D.push([xs[i], ys[i], zs[i]]);
    const ampNorm = Math.min(1, Math.max(0.06, Math.pow(analisis[i].amplitudRaw / p98Amp, 0.78)));
    amplitudes.push(Number(ampNorm.toFixed(3)));
  }

  return { coords3D, amplitudes };
}
