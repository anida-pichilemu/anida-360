import type { EstacionRecorrido360, HotspotRecorrido } from '../data/recorridosData';
import type { PasajeJSON, RecorridoCloudflare, TerritorioSecano } from '../types/bioacustica';

const STORAGE_PAISAJES_KEY = 'anida360_ediciones_paisajes_v1';
const STORAGE_RECORRIDOS_KEY = 'anida360_ediciones_recorridos_v1';

export interface EdicionPaisajeLocal {
  id: string;
  territorio: TerritorioSecano;
  pasaje?: PasajeJSON;
  actualizadoEn: string;
}

export interface EdicionRecorridoLocal {
  id: string;
  titulo: string;
  subtitulo: string;
  localidad: string;
  ecosistema: string;
  coordenadasGeo: string;
  descripcion: string;
  camaraModelo?: string;
  grabadoraAudio?: string;
  yawInicial: number;
  hotspots: HotspotRecorrido[];
  pasaje?: PasajeJSON | null;
  actualizadoEn: string;
}

function leerMapa<T>(key: string): Record<string, T> {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, T>;
    }
  } catch {
    // Ignorar almacenamiento corrupto o bloqueado
  }
  return {};
}

function escribirMapa<T>(key: string, mapa: Record<string, T>): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(mapa));
    return true;
  } catch {
    return false;
  }
}

export function leerEdicionesPaisajesLocales(): Record<string, EdicionPaisajeLocal> {
  return leerMapa<EdicionPaisajeLocal>(STORAGE_PAISAJES_KEY);
}

export function obtenerEdicionPaisajeLocal(id: string): EdicionPaisajeLocal | null {
  const mapa = leerEdicionesPaisajesLocales();
  return mapa[id] ?? null;
}

export function guardarEdicionPaisajeLocal(
  territorio: TerritorioSecano,
  pasaje?: PasajeJSON,
): boolean {
  const mapa = leerEdicionesPaisajesLocales();
  mapa[territorio.id] = {
    id: territorio.id,
    territorio,
    pasaje,
    actualizadoEn: new Date().toISOString(),
  };

  if (escribirMapa(STORAGE_PAISAJES_KEY, mapa)) {
    return true;
  }

  // Si el pasaje.json completo excede la cuota de localStorage, persistir metadatos y resumen
  if (pasaje) {
    mapa[territorio.id] = {
      id: territorio.id,
      territorio,
      actualizadoEn: new Date().toISOString(),
    };
    return escribirMapa(STORAGE_PAISAJES_KEY, mapa);
  }
  return false;
}

export function eliminarEdicionPaisajeLocal(id: string): void {
  const mapa = leerEdicionesPaisajesLocales();
  if (id in mapa) {
    delete mapa[id];
    escribirMapa(STORAGE_PAISAJES_KEY, mapa);
  }
}

export function aplicarEdicionesPaisajes(base: TerritorioSecano[]): TerritorioSecano[] {
  const mapa = leerEdicionesPaisajesLocales();
  const vistos = new Set<string>();
  const actualizados = base.map((item) => {
    vistos.add(item.id);
    const ed = mapa[item.id];
    if (!ed) return item;
    return {
      ...item,
      ...ed.territorio,
      id: item.id,
      audioR2Key: item.audioR2Key ?? ed.territorio.audioR2Key,
      jsonR2Key: item.jsonR2Key ?? ed.territorio.jsonR2Key,
    };
  });

  // Agregar pasajes editados/guardados localmente que no estén en la lista base
  const adicionales: TerritorioSecano[] = [];
  for (const [id, ed] of Object.entries(mapa)) {
    if (!vistos.has(id) && ed?.territorio) {
      adicionales.push(ed.territorio);
    }
  }

  return [...adicionales, ...actualizados];
}

export function leerEdicionesRecorridosLocales(): Record<string, EdicionRecorridoLocal> {
  return leerMapa<EdicionRecorridoLocal>(STORAGE_RECORRIDOS_KEY);
}

export function obtenerEdicionRecorridoLocal(id: string): EdicionRecorridoLocal | null {
  const mapa = leerEdicionesRecorridosLocales();
  return mapa[id] ?? null;
}

export function guardarEdicionRecorridoLocal(edicion: Omit<EdicionRecorridoLocal, 'actualizadoEn'>): boolean {
  const mapa = leerEdicionesRecorridosLocales();
  mapa[edicion.id] = {
    ...edicion,
    actualizadoEn: new Date().toISOString(),
  };

  if (escribirMapa(STORAGE_RECORRIDOS_KEY, mapa)) {
    return true;
  }

  if (edicion.pasaje) {
    mapa[edicion.id] = {
      ...edicion,
      pasaje: null,
      actualizadoEn: new Date().toISOString(),
    };
    return escribirMapa(STORAGE_RECORRIDOS_KEY, mapa);
  }
  return false;
}

export function eliminarEdicionRecorridoLocal(id: string): void {
  const mapa = leerEdicionesRecorridosLocales();
  if (id in mapa) {
    delete mapa[id];
    escribirMapa(STORAGE_RECORRIDOS_KEY, mapa);
  }
}

export function aplicarEdicionesEstaciones(base: EstacionRecorrido360[]): EstacionRecorrido360[] {
  const mapa = leerEdicionesRecorridosLocales();
  return base.map((est) => {
    const ed = mapa[est.id];
    if (!ed) return est;
    return {
      ...est,
      titulo: ed.titulo || est.titulo,
      subtitulo: ed.subtitulo ?? est.subtitulo,
      localidad: ed.localidad || est.localidad,
      ecosistema: ed.ecosistema || est.ecosistema,
      coordenadasGeo: ed.coordenadasGeo || est.coordenadasGeo,
      descripcion: ed.descripcion ?? est.descripcion,
      camaraModelo: ed.camaraModelo ?? est.camaraModelo,
      grabadoraAudio: ed.grabadoraAudio ?? est.grabadoraAudio,
      yawInicial: ed.yawInicial ?? est.yawInicial ?? 0,
      hotspots: Array.isArray(ed.hotspots) ? ed.hotspots : est.hotspots,
    };
  });
}

export function aplicarEdicionesRecorridosCF(base: RecorridoCloudflare[]): RecorridoCloudflare[] {
  const mapa = leerEdicionesRecorridosLocales();
  return base.map((rec) => {
    const ed = mapa[rec.id];
    if (!ed) return rec;
    return {
      ...rec,
      titulo: ed.titulo || rec.titulo,
      subtitulo: ed.subtitulo ?? rec.subtitulo,
      localidad: ed.localidad || rec.localidad,
      ecosistema: ed.ecosistema || rec.ecosistema,
      coordenadasGeo: ed.coordenadasGeo || rec.coordenadasGeo,
      descripcion: ed.descripcion ?? rec.descripcion,
      camaraModelo: ed.camaraModelo ?? rec.camaraModelo,
      grabadoraAudio: ed.grabadoraAudio ?? rec.grabadoraAudio,
      yawInicial: ed.yawInicial ?? rec.yawInicial ?? 0,
      hotspots: Array.isArray(ed.hotspots) ? ed.hotspots : rec.hotspots,
    };
  });
}
