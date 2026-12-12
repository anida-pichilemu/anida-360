import { UMAP } from 'umap-js';
import type { AnalisisEspectralVentana } from './spectralFallback';

/**
 * Reduce los vectores de características (embeddings ONNX o descriptores espectrales 27D)
 * a coordenadas 3D normalizadas [x, y, z] mediante UMAP-js, proyectándolas hacia una
 * bóveda esférica naturalista donde la altura tonal ordena el horizonte y la cúpula.
 */
export function proyectarUMAP3D(
  vectores: number[][],
  analisis: AnalisisEspectralVentana[],
): Array<[number, number, number]> {
  const n = vectores.length;
  if (n === 0) return [];

  // Fallback determinista cuando el audio tiene muy pocas ventanas (< 4)
  if (n < 4) {
    return vectores.map((_, i) => {
      const angulo = (i / Math.max(1, n)) * Math.PI * 2;
      const altura = alturaTonalNormalizada(analisis[i]);
      const rHoriz = Math.sqrt(Math.max(0.15, 1 - altura * altura * 0.5));
      return [
        Number((Math.cos(angulo) * rHoriz).toFixed(4)),
        Number(altura.toFixed(4)),
        Number((Math.sin(angulo) * rHoriz).toFixed(4)),
      ];
    });
  }

  // Semilla pseudoaleatoria determinista para que el mismo pasaje produzca la misma constelación
  let seed = 42197;
  const prng = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const nNeighbors = Math.max(2, Math.min(12, Math.floor(n * 0.35)));
  const umap = new UMAP({
    nComponents: 3,
    nNeighbors,
    minDist: 0.32,
    spread: 1.1,
    nEpochs: Math.min(240, Math.max(90, n * 3)),
    random: prng,
  });

  const rawEmbedding = umap.fit(vectores);

  // Normalizar cada eje al rango [-1, 1] centrado en el origen (0, 0, 0)
  const mins = [Infinity, Infinity, Infinity];
  const maxs = [-Infinity, -Infinity, -Infinity];
  for (const p of rawEmbedding) {
    for (let d = 0; d < 3; d++) {
      if (p[d] < mins[d]) mins[d] = p[d];
      if (p[d] > maxs[d]) maxs[d] = p[d];
    }
  }

  return rawEmbedding.map((p, idx) => {
    const nx = normalizarEje(p[0], mins[0], maxs[0]);
    const nyUmap = normalizarEje(p[1], mins[1], maxs[1]);
    const nz = normalizarEje(p[2], mins[2], maxs[2]);

    // Combinar eje vertical UMAP con altura tonal bioacústica:
    // graves (viento/oleaje) -> horizonte inferior; aves/trinos -> cúpula superior
    const alturaTonal = alturaTonalNormalizada(analisis[idx]);
    const yCombinado = nyUmap * 0.35 + alturaTonal * 0.65;

    // Proyectar hacia cascarón esférico inmersivo (distancia radial ~0.68 a 1.0 desde el centro 0,0,0)
    const dirLen = Math.hypot(nx, yCombinado, nz) || 1;
    const ux = nx / dirLen;
    const uy = yCombinado / dirLen;
    const uz = nz / dirLen;

    // Radio ligeramente modulado por actividad vocal para dar profundidad tridimensional
    const radio = 0.72 + (analisis[idx]?.actividadVocal ?? 0.3) * 0.28;

    return [
      Number((ux * radio).toFixed(4)),
      Number((uy * radio).toFixed(4)),
      Number((uz * radio).toFixed(4)),
    ];
  });
}

function normalizarEje(val: number, min: number, max: number): number {
  const span = max - min;
  if (span < 1e-6) return 0;
  return ((val - min) / span) * 2 - 1;
}

function alturaTonalNormalizada(item?: AnalisisEspectralVentana): number {
  if (!item) return 0;
  if (item.capa === 'aves') {
    return 0.35 + item.energiaAgudos * 0.55;
  }
  if (item.capa === 'bosque') {
    return -0.1 + (item.energiaMedios - 0.4) * 0.45;
  }
  return -0.55 - item.energiaGraves * 0.35;
}
