import { TERRITORIOS_SECANO } from '../data/territorios';
import type { TerritorioSecano } from '../types/bioacustica';

interface ApiPasajeRow {
  id: string;
  titulo: string;
  localidad: string;
  descripcion: string;
  audio_r2_key: string;
  json_r2_key: string;
  duracion_seg: number;
}

interface ApiPasajesResponse {
  mode: 'd1' | 'local';
  configured: boolean;
  pasajes: ApiPasajeRow[];
}

export interface CatalogoResultado {
  fuente: 'd1' | 'local';
  territorios: TerritorioSecano[];
}

/**
 * Consulta /api/pasajes (Cloudflare D1). Si D1 aún no está enlazado o estamos
 * en Vite local, cae silenciosamente al catálogo curado del Secano Costero.
 */
export async function cargarCatalogoTerritorial(): Promise<CatalogoResultado> {
  try {
    const res = await fetch('/api/pasajes', { headers: { Accept: 'application/json' } });
    if (!res.ok) {
      return { fuente: 'local', territorios: TERRITORIOS_SECANO };
    }
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return { fuente: 'local', territorios: TERRITORIOS_SECANO };
    }

    const data = (await res.json()) as ApiPasajesResponse;
    if (data.mode === 'd1' && Array.isArray(data.pasajes) && data.pasajes.length > 0) {
      const desdeD1: TerritorioSecano[] = data.pasajes.map((row) => {
        const matchBase = TERRITORIOS_SECANO.find(
          (t) => t.localidad.toLowerCase() === row.localidad.toLowerCase(),
        );
        return {
          id: row.id,
          localidad: row.localidad,
          titulo: row.titulo,
          ecosistema: matchBase?.ecosistema ?? 'Registro en archivo R2',
          coordenadasGeo: matchBase?.coordenadasGeo ?? 'Secano Costero · Chile',
          descripcion: row.descripcion || matchBase?.descripcion || '',
          duracionDemoSeg: row.duracion_seg || matchBase?.duracionDemoSeg || 30,
          perfilAcustico: matchBase?.perfilAcustico ?? {
            oleaje: 0.4,
            viento: 0.4,
            bosque: 0.5,
            aves: 0.8,
          },
          especies: matchBase?.especies ?? [],
          audioR2Key: row.audio_r2_key,
          jsonR2Key: row.json_r2_key,
        };
      });

      return { fuente: 'd1', territorios: desdeD1 };
    }
  } catch {
    // Modo local sin errores
  }

  return { fuente: 'local', territorios: TERRITORIOS_SECANO };
}
