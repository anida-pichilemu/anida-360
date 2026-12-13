import { TERRITORIOS_SECANO } from '../data/territorios';
import {
  aplicarEdicionesPaisajes,
  aplicarEdicionesRecorridosCF,
} from './localEditsStore';
import type {
  FichaEspecie,
  HotspotRecorrido360,
  PasajeJSON,
  RecorridoCloudflare,
  TerritorioSecano,
  TipoContenidoD1,
  TipoRegistroPasaje,
} from '../types/bioacustica';

export interface ApiPasajeRow {
  id: string;
  tipo_contenido?: TipoContenidoD1;
  titulo: string;
  localidad: string;
  descripcion: string;
  audio_r2_key: string;
  json_r2_key: string;
  duracion_seg: number;
  sample_rate?: number;
  tipo_registro?: string;
  especie_nombre?: string;
  especie_cientifica?: string;
  ficha_json?: string;
  creado_en?: string;
}

export interface ApiRegistroEspecieRow {
  id: string;
  pasaje_origen_id?: string;
  titulo: string;
  localidad: string;
  especie_nombre: string;
  especie_cientifica?: string;
  habitat?: string;
  hz_min?: number;
  hz_max?: number;
  descripcion_canto?: string;
  ficha_json?: string;
  audio_r2_key: string;
  json_r2_key: string;
  duracion_seg: number;
  creado_en?: string;
}

interface ApiPasajesResponse {
  mode: 'd1' | 'local';
  configured: boolean;
  pasajes: ApiPasajeRow[];
}

interface ApiEspeciesResponse {
  mode: 'd1' | 'local';
  configured: boolean;
  registros: ApiRegistroEspecieRow[];
}

export interface CatalogoResultado {
  fuente: 'd1' | 'local';
  territorios: TerritorioSecano[];
  pasajesD1: TerritorioSecano[];
}

export interface EstadoAdminCloudflare {
  disponible: boolean;
  envConfigured: boolean;
  claimed: boolean;
  hasR2: boolean;
  hasD1: boolean;
}

export interface SesionAdmin {
  token: string;
  expiresAt: number;
}

function mapearRowATerritorio(row: ApiPasajeRow): TerritorioSecano {
  const matchBase = TERRITORIOS_SECANO.find(
    (t) => t.localidad.toLowerCase() === row.localidad.toLowerCase(),
  );
  let fichaParseada: FichaEspecie | undefined;
  if (row.ficha_json) {
    try {
      fichaParseada = JSON.parse(row.ficha_json) as FichaEspecie;
    } catch {
      fichaParseada = undefined;
    }
  }
  const tipoRegistro: TipoRegistroPasaje =
    row.tipo_registro === 'especie' ? 'especie' : 'pasaje';
  const esUltra = row.tipo_contenido === 'ultrasonico';

  return {
    id: row.id,
    localidad: row.localidad,
    titulo: row.titulo,
    ecosistema:
      tipoRegistro === 'especie'
        ? fichaParseada?.habitat || `Registro individual · ${row.localidad}`
        : matchBase?.ecosistema ?? 'Registro en archivo R2',
    coordenadasGeo: matchBase?.coordenadasGeo ?? 'Secano Costero · Chile',
    descripcion: row.descripcion || fichaParseada?.descripcionCanto || matchBase?.descripcion || '',
    duracionDemoSeg: row.duracion_seg || matchBase?.duracionDemoSeg || 30,
    perfilAcustico: matchBase?.perfilAcustico ?? {
      oleaje: 0.4,
      viento: 0.4,
      bosque: 0.5,
      aves: 0.8,
    },
    especies:
      tipoRegistro === 'especie' && row.especie_nombre
        ? [
            {
              nombreComun: row.especie_nombre,
              nombreCientifico: row.especie_cientifica || fichaParseada?.nombreCientifico || '',
              frecuenciaBaseHz: fichaParseada?.rangoHz?.[0] ?? 3500,
              patron: fichaParseada?.patron ?? 'canto',
            },
          ]
        : matchBase?.especies ?? [],
    audioR2Key: row.audio_r2_key,
    jsonR2Key: row.json_r2_key,
    modoEspectral: esUltra ? 'ultrasonico' : 'audible',
    tipoContenido: esUltra ? 'ultrasonico' : 'paisaje',
    sampleRate: row.sample_rate || (esUltra ? 192000 : 48000),
    tipoRegistro,
    especieNombre: row.especie_nombre || undefined,
    especieCientifica: row.especie_cientifica || undefined,
    fichaEspecie: fichaParseada,
  };
}

function mapearEspecieRowATerritorio(row: ApiRegistroEspecieRow): TerritorioSecano {
  const matchBase = TERRITORIOS_SECANO.find(
    (t) => t.localidad.toLowerCase() === row.localidad.toLowerCase(),
  );
  let fichaParseada: FichaEspecie | undefined;
  if (row.ficha_json && row.ficha_json !== '{}') {
    try {
      fichaParseada = JSON.parse(row.ficha_json) as FichaEspecie;
    } catch {
      fichaParseada = undefined;
    }
  }
  const fichaFinal: FichaEspecie = fichaParseada ?? {
    id: row.id,
    nombreComun: row.especie_nombre,
    nombreCientifico: row.especie_cientifica || '',
    habitat: row.habitat || `Secano Costero · ${row.localidad}`,
    rangoHz: [row.hz_min || 1800, row.hz_max || 6500],
    descripcionCanto: row.descripcion_canto || 'Registro individual aislado en Estudio Acústico.',
    patron: 'canto',
  };

  return {
    id: row.id,
    localidad: row.localidad,
    titulo: row.titulo,
    ecosistema: fichaFinal.habitat || `Registro individual · ${row.localidad}`,
    coordenadasGeo: matchBase?.coordenadasGeo ?? 'Secano Costero · Chile',
    descripcion: row.descripcion_canto || fichaFinal.descripcionCanto,
    duracionDemoSeg: row.duracion_seg || 10,
    perfilAcustico: { oleaje: 0.1, viento: 0.1, bosque: 0.3, aves: 1.0 },
    especies: [
      {
        nombreComun: row.especie_nombre,
        nombreCientifico: fichaFinal.nombreCientifico,
        frecuenciaBaseHz: fichaFinal.rangoHz[0] || 3200,
        patron: fichaFinal.patron ?? 'canto',
      },
    ],
    audioR2Key: row.audio_r2_key,
    jsonR2Key: row.json_r2_key,
    modoEspectral: 'audible',
    tipoContenido: 'paisaje',
    tipoRegistro: 'especie',
    especieNombre: row.especie_nombre,
    especieCientifica: fichaFinal.nombreCientifico,
    fichaEspecie: fichaFinal,
  };
}

/**
 * Consulta /api/pasajes y /api/especies (Cloudflare D1). Si D1 aún no está enlazado o estamos
 * en Vite local, cae silenciosamente al catálogo curado del Secano Costero.
 */
export async function cargarCatalogoTerritorial(): Promise<CatalogoResultado> {
  try {
    const [resPasajes, resEspecies] = await Promise.all([
      fetch('/api/pasajes', { headers: { Accept: 'application/json' } }),
      fetch('/api/especies', { headers: { Accept: 'application/json' } }).catch(() => null),
    ]);

    if (!resPasajes.ok) {
      return {
        fuente: 'local',
        territorios: aplicarEdicionesPaisajes(TERRITORIOS_SECANO),
        pasajesD1: [],
      };
    }
    const contentType = resPasajes.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        fuente: 'local',
        territorios: aplicarEdicionesPaisajes(TERRITORIOS_SECANO),
        pasajesD1: [],
      };
    }

    const data = (await resPasajes.json()) as ApiPasajesResponse;
    let especiesD1: TerritorioSecano[] = [];
    if (resEspecies && resEspecies.ok) {
      const espCt = resEspecies.headers.get('content-type') || '';
      if (espCt.includes('application/json')) {
        const espData = (await resEspecies.json()) as ApiEspeciesResponse;
        if (espData.mode === 'd1' && Array.isArray(espData.registros)) {
          especiesD1 = espData.registros.map(mapearEspecieRowATerritorio);
        }
      }
    }

    if (data.mode === 'd1') {
      const desdePasajes = Array.isArray(data.pasajes) ? data.pasajes.map(mapearRowATerritorio) : [];
      const vistos = new Set<string>(desdePasajes.map((p) => p.id));
      const combinados = [
        ...desdePasajes,
        ...especiesD1.filter((e) => !vistos.has(e.id)),
      ];
      if (combinados.length > 0) {
        return { fuente: 'd1', territorios: combinados, pasajesD1: combinados };
      }
      return {
        fuente: 'd1',
        territorios: aplicarEdicionesPaisajes(TERRITORIOS_SECANO),
        pasajesD1: [],
      };
    }
  } catch {
    // Modo local sin errores
  }

  return {
    fuente: 'local',
    territorios: aplicarEdicionesPaisajes(TERRITORIOS_SECANO),
    pasajesD1: [],
  };
}

export async function obtenerEstadoAdmin(): Promise<EstadoAdminCloudflare> {
  try {
    const res = await fetch('/api/admin/status', { headers: { Accept: 'application/json' } });
    const contentType = res.headers.get('content-type') || '';
    if (!res.ok || !contentType.includes('application/json')) {
      return {
        disponible: false,
        envConfigured: false,
        claimed: false,
        hasR2: false,
        hasD1: false,
      };
    }
    const data = (await res.json()) as {
      backend?: string;
      envConfigured?: boolean;
      claimed?: boolean;
      hasR2?: boolean;
      hasD1?: boolean;
    };
    return {
      disponible: data.backend === 'cloudflare',
      envConfigured: Boolean(data.envConfigured),
      claimed: Boolean(data.claimed),
      hasR2: Boolean(data.hasR2),
      hasD1: Boolean(data.hasD1),
    };
  } catch {
    return {
      disponible: false,
      envConfigured: false,
      claimed: false,
      hasR2: false,
      hasD1: false,
    };
  }
}

export async function configurarClaveAdmin(passcode: string): Promise<SesionAdmin> {
  const res = await fetch('/api/admin/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ passcode }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    token?: string;
    expiresAt?: number;
    error?: string;
  };
  if (!res.ok || !data.token) {
    throw new Error(data.error || 'No se pudo configurar la clave de administrador.');
  }
  return { token: data.token, expiresAt: data.expiresAt || Date.now() + 12 * 3600 * 1000 };
}

export async function iniciarSesionAdmin(passcode: string): Promise<SesionAdmin> {
  const res = await fetch('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ passcode }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    token?: string;
    expiresAt?: number;
    error?: string;
  };
  if (!res.ok || !data.token) {
    throw new Error(data.error || 'Clave de administrador incorrecta.');
  }
  return { token: data.token, expiresAt: data.expiresAt || Date.now() + 12 * 3600 * 1000 };
}

export async function verificarSesionAdmin(token: string): Promise<boolean> {
  try {
    const res = await fetch('/api/admin/verify', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
    });
    return res.ok;
  } catch {
    return false;
  }
}

export function generarSlugPasaje(titulo: string, localidad: string): string {
  const raw = `${localidad}-${titulo}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  const base = raw || 'pasaje';
  const suffix = Date.now().toString(36).slice(-4);
  return `${base}-${suffix}`;
}

export interface PublicarPasajeInput {
  token: string;
  id?: string;
  titulo: string;
  localidad: string;
  descripcion: string;
  pasaje: PasajeJSON;
  audioBlob: Blob;
  audioExtension: 'wav' | 'mp3' | 'ogg' | 'webm';
  tipoRegistro?: TipoRegistroPasaje;
  especieNombre?: string;
  especieCientifica?: string;
  fichaEspecie?: FichaEspecie;
  onProgress?: (etapa: string) => void;
}

export async function publicarPasajeCloudflare({
  token,
  id,
  titulo,
  localidad,
  descripcion,
  pasaje,
  audioBlob,
  audioExtension,
  tipoRegistro = 'pasaje',
  especieNombre = '',
  especieCientifica = '',
  fichaEspecie,
  onProgress,
}: PublicarPasajeInput): Promise<{ id: string; audioKey: string; jsonKey: string }> {
  const safeId = (id || generarSlugPasaje(titulo, localidad))
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

  const esEspecie = tipoRegistro === 'especie';
  const r2Prefix = esEspecie ? 'especies' : 'pasajes';
  const audioKey = `${r2Prefix}/${safeId}.${audioExtension}`;
  const jsonKey = `${r2Prefix}/${safeId}.json`;

  onProgress?.('Subiendo pista de audio a Cloudflare R2…');
  const mimeAudio =
    audioExtension === 'mp3'
      ? 'audio/mpeg'
      : audioExtension === 'ogg'
        ? 'audio/ogg'
        : audioExtension === 'webm'
          ? 'audio/webm'
          : 'audio/wav';

  const resAudio = await fetch(`/api/media/${encodeURIComponent(audioKey)}`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': mimeAudio,
    },
    body: audioBlob,
  });

  if (!resAudio.ok) {
    const err = (await resAudio.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Error al subir audio a R2 (${resAudio.status}).`);
  }

  onProgress?.('Subiendo cartografía pasaje.json a Cloudflare R2…');
  const payloadPasaje: PasajeJSON = {
    ...pasaje,
    id: safeId,
    titulo,
    localidad,
    descripcion,
    tipoRegistro,
    especiePrincipal: fichaEspecie ?? pasaje.especiePrincipal,
  };

  const resJson = await fetch(`/api/media/${encodeURIComponent(jsonKey)}`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payloadPasaje),
  });

  if (!resJson.ok) {
    const err = (await resJson.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Error al subir pasaje.json a R2 (${resJson.status}).`);
  }

  if (esEspecie) {
    onProgress?.('Registrando ficha individual en tabla registros_especies (D1)…');
    const resEsp = await fetch('/api/especies', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        id: safeId,
        pasaje_origen_id: pasaje.id,
        titulo,
        localidad,
        especie_nombre: especieNombre || fichaEspecie?.nombreComun || titulo,
        especie_cientifica: especieCientifica || fichaEspecie?.nombreCientifico || '',
        habitat: fichaEspecie?.habitat || `Secano Costero · ${localidad}`,
        hz_min: fichaEspecie?.rangoHz?.[0] ?? 1800,
        hz_max: fichaEspecie?.rangoHz?.[1] ?? 6500,
        descripcion_canto: descripcion || fichaEspecie?.descripcionCanto || '',
        ficha_json: fichaEspecie ? JSON.stringify(fichaEspecie) : '{}',
        audio_r2_key: audioKey,
        json_r2_key: jsonKey,
        duracion_seg: Number(pasaje.duracionSeg.toFixed(2)),
      }),
    });

    if (!resEsp.ok) {
      const err = (await resEsp.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || `Error al registrar especie en D1 (${resEsp.status}).`);
    }
    return { id: safeId, audioKey, jsonKey };
  }

  onProgress?.('Registrando en catálogo permanente de Cloudflare D1…');
  const tipoContenido: 'paisaje' | 'ultrasonico' =
    pasaje.modoEspectral === 'ultrasonico' ? 'ultrasonico' : 'paisaje';
  const resD1 = await fetch('/api/pasajes', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      id: safeId,
      tipo_contenido: tipoContenido,
      titulo,
      localidad,
      descripcion,
      audio_r2_key: audioKey,
      json_r2_key: jsonKey,
      duracion_seg: Number(pasaje.duracionSeg.toFixed(2)),
      sample_rate: Math.round(pasaje.sampleRate || 48000),
      tipo_registro: tipoRegistro,
      especie_nombre: especieNombre,
      especie_cientifica: especieCientifica,
      ficha_json: fichaEspecie ? JSON.stringify(fichaEspecie) : '',
    }),
  });

  if (!resD1.ok) {
    const err = (await resD1.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Error al registrar en D1 (${resD1.status}).`);
  }

  return { id: safeId, audioKey, jsonKey };
}

export interface ActualizarPasajeInput {
  token: string;
  id: string;
  titulo: string;
  localidad: string;
  descripcion: string;
  pasaje?: PasajeJSON;
  audioBlob?: Blob | null;
  audioExtension?: 'wav' | 'mp3' | 'ogg' | 'webm';
  tipoRegistro?: TipoRegistroPasaje;
  especieNombre?: string;
  especieCientifica?: string;
  fichaEspecie?: FichaEspecie;
  onProgress?: (etapa: string) => void;
}

export async function actualizarPasajeCloudflare({
  token,
  id,
  titulo,
  localidad,
  descripcion,
  pasaje,
  audioBlob,
  audioExtension = 'wav',
  tipoRegistro = 'pasaje',
  especieNombre = '',
  especieCientifica = '',
  fichaEspecie,
  onProgress,
}: ActualizarPasajeInput): Promise<{ id: string; audioKey?: string; jsonKey?: string }> {
  const safeId = id
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

  const esEspecie = tipoRegistro === 'especie';
  const r2Prefix = esEspecie ? 'especies' : 'pasajes';
  const versionSuffix = Date.now().toString(36).slice(-5);

  let audioKey: string | undefined;
  if (audioBlob) {
    audioKey = `${r2Prefix}/${safeId}-${versionSuffix}.${audioExtension}`;
    onProgress?.('Actualizando pista de audio en Cloudflare R2…');
    const mimeAudio =
      audioExtension === 'mp3'
        ? 'audio/mpeg'
        : audioExtension === 'ogg'
          ? 'audio/ogg'
          : audioExtension === 'webm'
            ? 'audio/webm'
            : 'audio/wav';
    const resAudio = await fetch(`/api/media/${encodeURIComponent(audioKey)}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': mimeAudio,
      },
      body: audioBlob,
    });
    if (!resAudio.ok) {
      const err = (await resAudio.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || `Error al actualizar audio en R2 (${resAudio.status}).`);
    }
  }

  let jsonKey: string | undefined;
  if (pasaje) {
    jsonKey = `${r2Prefix}/${safeId}-${versionSuffix}.json`;
    onProgress?.('Actualizando cartografía pasaje.json en R2…');
    const payloadPasaje: PasajeJSON = {
      ...pasaje,
      id: safeId,
      titulo,
      localidad,
      descripcion,
      tipoRegistro,
      especiePrincipal: fichaEspecie ?? pasaje.especiePrincipal,
    };
    const resJson = await fetch(`/api/media/${encodeURIComponent(jsonKey)}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payloadPasaje),
    });
    if (!resJson.ok) {
      const err = (await resJson.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || `Error al actualizar pasaje.json en R2 (${resJson.status}).`);
    }
  }

  if (esEspecie) {
    onProgress?.('Actualizando ficha en registros_especies (D1)…');
    const resEsp = await fetch('/api/especies', {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        id: safeId,
        titulo,
        localidad,
        especie_nombre: especieNombre || fichaEspecie?.nombreComun || titulo,
        especie_cientifica: especieCientifica || fichaEspecie?.nombreCientifico || '',
        habitat: fichaEspecie?.habitat,
        hz_min: fichaEspecie?.rangoHz?.[0],
        hz_max: fichaEspecie?.rangoHz?.[1],
        descripcion_canto: descripcion || fichaEspecie?.descripcionCanto,
        ficha_json: fichaEspecie ? JSON.stringify(fichaEspecie) : undefined,
        audio_r2_key: audioKey,
        json_r2_key: jsonKey,
        duracion_seg: pasaje ? Number(pasaje.duracionSeg.toFixed(2)) : undefined,
      }),
    });
    if (resEsp.ok) {
      return { id: safeId, audioKey, jsonKey };
    }
    if (resEsp.status !== 404) {
      const err = (await resEsp.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || `Error al actualizar especie en D1 (${resEsp.status}).`);
    }
  }

  onProgress?.('Actualizando registro en Cloudflare D1…');
  const resD1 = await fetch('/api/pasajes', {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      id: safeId,
      tipo_contenido: pasaje?.modoEspectral === 'ultrasonico' ? 'ultrasonico' : undefined,
      titulo,
      localidad,
      descripcion,
      audio_r2_key: audioKey,
      json_r2_key: jsonKey,
      duracion_seg: pasaje ? Number(pasaje.duracionSeg.toFixed(2)) : undefined,
      sample_rate: pasaje?.sampleRate ? Math.round(pasaje.sampleRate) : undefined,
      tipo_registro: tipoRegistro,
      especie_nombre: especieNombre || undefined,
      especie_cientifica: especieCientifica || undefined,
      ficha_json: fichaEspecie ? JSON.stringify(fichaEspecie) : undefined,
    }),
  });

  if (!resD1.ok) {
    const err = (await resD1.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Error al actualizar pasaje en D1 (${resD1.status}).`);
  }

  return { id: safeId, audioKey, jsonKey };
}

export async function eliminarPasajeCloudflare(
  token: string,
  id: string,
  tipoRegistro?: TipoRegistroPasaje,
): Promise<void> {
  if (tipoRegistro === 'especie') {
    const resEsp = await fetch(`/api/especies?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
    });
    if (resEsp.ok) return;
    if (resEsp.status !== 404) {
      const err = (await resEsp.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || `No se pudo eliminar el registro (${resEsp.status}).`);
    }
  }

  const res = await fetch(`/api/pasajes?id=${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `No se pudo eliminar el pasaje (${res.status}).`);
  }
}

interface ApiRecorridoRow {
  id: string;
  tipo_contenido?: 'recorrido_360';
  titulo: string;
  localidad: string;
  subtitulo: string;
  ecosistema: string;
  coordenadas_geo: string;
  descripcion: string;
  camara_modelo?: string;
  grabadora_audio?: string;
  yaw_inicial?: number;
  panorama_r2_key: string;
  panorama_tipo: 'imagen' | 'video';
  audio_r2_key: string;
  json_r2_key: string;
  hotspots_json?: string;
  creado_en?: string;
}

export async function cargarRecorridosCloudflare(): Promise<RecorridoCloudflare[]> {
  try {
    const res = await fetch('/api/recorridos', { headers: { Accept: 'application/json' } });
    if (!res.ok) return [];
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) return [];
    const data = (await res.json()) as { mode?: string; recorridos?: ApiRecorridoRow[] };
    if (!Array.isArray(data.recorridos)) return [];
    const mapped: RecorridoCloudflare[] = data.recorridos.map((r) => {
      let hotspots: HotspotRecorrido360[] = [];
      if (r.hotspots_json) {
        try {
          const parsed = JSON.parse(r.hotspots_json);
          if (Array.isArray(parsed)) hotspots = parsed as HotspotRecorrido360[];
        } catch {
          hotspots = [];
        }
      }
      return {
        id: r.id,
        tipoContenido: 'recorrido_360',
        titulo: r.titulo,
        localidad: r.localidad,
        subtitulo: r.subtitulo,
        ecosistema: r.ecosistema,
        coordenadasGeo: r.coordenadas_geo,
        descripcion: r.descripcion,
        camaraModelo: r.camara_modelo || undefined,
        grabadoraAudio: r.grabadora_audio || undefined,
        yawInicial: typeof r.yaw_inicial === 'number' ? r.yaw_inicial : 0,
        panoramaR2Key: r.panorama_r2_key,
        panoramaTipo: r.panorama_tipo === 'video' ? 'video' : 'imagen',
        audioR2Key: r.audio_r2_key || undefined,
        jsonR2Key: r.json_r2_key || undefined,
        hotspots,
        creadoEn: r.creado_en,
      };
    });
    return data.mode === 'd1' ? mapped : aplicarEdicionesRecorridosCF(mapped);
  } catch {
    return [];
  }
}

export interface PublicarRecorridoInput {
  token: string;
  titulo: string;
  localidad: string;
  subtitulo: string;
  ecosistema: string;
  coordenadasGeo: string;
  descripcion: string;
  camaraModelo?: string;
  grabadoraAudio?: string;
  yawInicial?: number;
  hotspotsJson?: string;
  panoramaFile: File;
  audioFile: File | null;
  pasajeJson: PasajeJSON | null;
  onProgress?: (etapa: string) => void;
}

export async function publicarRecorridoCloudflare({
  token,
  titulo,
  localidad,
  subtitulo,
  ecosistema,
  coordenadasGeo,
  descripcion,
  camaraModelo = '',
  grabadoraAudio = '',
  yawInicial = 0,
  hotspotsJson = '[]',
  panoramaFile,
  audioFile,
  pasajeJson,
  onProgress,
}: PublicarRecorridoInput): Promise<{ id: string }> {
  const safeId = `rec-${generarSlugPasaje(titulo, localidad)}`;
  const rawExt = panoramaFile.name.split('.').pop()?.toLowerCase() || 'jpg';
  const validExt = ['jpg', 'jpeg', 'png', 'webp', 'mp4', 'webm', 'mov'].includes(rawExt)
    ? rawExt
    : 'jpg';
  const panoramaTipo: 'imagen' | 'video' =
    validExt === 'mp4' ||
    validExt === 'webm' ||
    validExt === 'mov' ||
    panoramaFile.type.startsWith('video/')
      ? 'video'
      : 'imagen';
  const panoramaKey = `recorridos/${safeId}.${validExt}`;

  onProgress?.('Subiendo panorama equirectangular 360° a Cloudflare R2…');
  const mimePan =
    panoramaFile.type ||
    (validExt === 'mov'
      ? 'video/quicktime'
      : panoramaTipo === 'video'
        ? `video/${validExt}`
        : `image/${validExt === 'jpg' ? 'jpeg' : validExt}`);

  const resPan = await fetch(`/api/media/${encodeURIComponent(panoramaKey)}`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': mimePan,
    },
    body: panoramaFile,
  });
  if (!resPan.ok) {
    const err = (await resPan.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Error al subir panorama a R2 (${resPan.status}).`);
  }

  let audioKey = '';
  if (audioFile) {
    const aExtRaw = audioFile.name.split('.').pop()?.toLowerCase() || 'wav';
    const aExt = ['wav', 'mp3', 'ogg', 'webm'].includes(aExtRaw) ? aExtRaw : 'wav';
    audioKey = `recorridos/${safeId}-audio.${aExt}`;
    onProgress?.('Subiendo audio ambiental del recorrido a R2…');
    const resAudio = await fetch(`/api/media/${encodeURIComponent(audioKey)}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': audioFile.type || `audio/${aExt === 'mp3' ? 'mpeg' : aExt}`,
      },
      body: audioFile,
    });
    if (!resAudio.ok) {
      const err = (await resAudio.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || `Error al subir audio del recorrido (${resAudio.status}).`);
    }
  }

  let jsonKey = '';
  if (pasajeJson) {
    jsonKey = `recorridos/${safeId}.json`;
    onProgress?.('Subiendo constelación sonora 3D a R2…');
    const resJson = await fetch(`/api/media/${encodeURIComponent(jsonKey)}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(pasajeJson),
    });
    if (!resJson.ok) {
      const err = (await resJson.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || `Error al subir JSON del recorrido (${resJson.status}).`);
    }
  }

  onProgress?.('Registrando Recorrido 360° en Cloudflare D1…');
  const resD1 = await fetch('/api/recorridos', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      id: safeId,
      tipo_contenido: 'recorrido_360',
      titulo,
      localidad,
      subtitulo,
      ecosistema,
      coordenadas_geo: coordenadasGeo,
      descripcion,
      camara_modelo: camaraModelo,
      grabadora_audio: grabadoraAudio,
      yaw_inicial: yawInicial,
      panorama_r2_key: panoramaKey,
      panorama_tipo: panoramaTipo,
      audio_r2_key: audioKey,
      json_r2_key: jsonKey,
      hotspots_json: hotspotsJson,
    }),
  });
  if (!resD1.ok) {
    const err = (await resD1.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Error al registrar recorrido en D1 (${resD1.status}).`);
  }

  return { id: safeId };
}

export interface ActualizarRecorridoInput {
  token: string;
  id: string;
  titulo: string;
  localidad: string;
  subtitulo: string;
  ecosistema: string;
  coordenadasGeo: string;
  descripcion: string;
  camaraModelo?: string;
  grabadoraAudio?: string;
  yawInicial?: number;
  hotspotsJson?: string;
  panoramaFile?: File | null;
  audioFile?: File | null;
  pasajeJson?: PasajeJSON | null;
  onProgress?: (etapa: string) => void;
}

export async function actualizarRecorridoCloudflare({
  token,
  id,
  titulo,
  localidad,
  subtitulo,
  ecosistema,
  coordenadasGeo,
  descripcion,
  camaraModelo = '',
  grabadoraAudio = '',
  yawInicial = 0,
  hotspotsJson,
  panoramaFile,
  audioFile,
  pasajeJson,
  onProgress,
}: ActualizarRecorridoInput): Promise<{ id: string }> {
  const safeId = id
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  const ver = Date.now().toString(36).slice(-5);

  let panoramaKey: string | undefined;
  let panoramaTipo: 'imagen' | 'video' | undefined;
  if (panoramaFile) {
    const rawExt = panoramaFile.name.split('.').pop()?.toLowerCase() || 'jpg';
    const validExt = ['jpg', 'jpeg', 'png', 'webp', 'mp4', 'webm', 'mov'].includes(rawExt)
      ? rawExt
      : 'jpg';
    panoramaTipo =
      validExt === 'mp4' ||
      validExt === 'webm' ||
      validExt === 'mov' ||
      panoramaFile.type.startsWith('video/')
        ? 'video'
        : 'imagen';
    panoramaKey = `recorridos/${safeId}-${ver}.${validExt}`;
    onProgress?.('Actualizando panorama 360° en Cloudflare R2…');
    const mimePan =
      panoramaFile.type ||
      (validExt === 'mov'
        ? 'video/quicktime'
        : panoramaTipo === 'video'
          ? `video/${validExt}`
          : `image/${validExt === 'jpg' ? 'jpeg' : validExt}`);
    const resPan = await fetch(`/api/media/${encodeURIComponent(panoramaKey)}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': mimePan,
      },
      body: panoramaFile,
    });
    if (!resPan.ok) {
      const err = (await resPan.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || `Error al actualizar panorama en R2 (${resPan.status}).`);
    }
  }

  let audioKey: string | undefined;
  if (audioFile) {
    const aExtRaw = audioFile.name.split('.').pop()?.toLowerCase() || 'wav';
    const aExt = ['wav', 'mp3', 'ogg', 'webm'].includes(aExtRaw) ? aExtRaw : 'wav';
    audioKey = `recorridos/${safeId}-${ver}-audio.${aExt}`;
    onProgress?.('Actualizando audio ambiental en Cloudflare R2…');
    const resAudio = await fetch(`/api/media/${encodeURIComponent(audioKey)}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': audioFile.type || `audio/${aExt === 'mp3' ? 'mpeg' : aExt}`,
      },
      body: audioFile,
    });
    if (!resAudio.ok) {
      const err = (await resAudio.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || `Error al actualizar audio en R2 (${resAudio.status}).`);
    }
  }

  let jsonKey: string | undefined;
  if (pasajeJson) {
    jsonKey = `recorridos/${safeId}-${ver}.json`;
    onProgress?.('Actualizando constelación sonora 3D en R2…');
    const resJson = await fetch(`/api/media/${encodeURIComponent(jsonKey)}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(pasajeJson),
    });
    if (!resJson.ok) {
      const err = (await resJson.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || `Error al actualizar JSON en R2 (${resJson.status}).`);
    }
  }

  onProgress?.('Guardando cambios del Recorrido 360° en D1…');
  const resD1 = await fetch('/api/recorridos', {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      id: safeId,
      titulo,
      localidad,
      subtitulo,
      ecosistema,
      coordenadas_geo: coordenadasGeo,
      descripcion,
      camara_modelo: camaraModelo,
      grabadora_audio: grabadoraAudio,
      yaw_inicial: yawInicial,
      hotspots_json: hotspotsJson,
      panorama_r2_key: panoramaKey,
      panorama_tipo: panoramaTipo,
      audio_r2_key: audioKey,
      json_r2_key: jsonKey,
    }),
  });
  if (!resD1.ok) {
    const err = (await resD1.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Error al actualizar recorrido en D1 (${resD1.status}).`);
  }

  return { id: safeId };
}

export async function eliminarRecorridoCloudflare(token: string, id: string): Promise<void> {
  const res = await fetch(`/api/recorridos?id=${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `No se pudo eliminar el recorrido (${res.status}).`);
  }
}

