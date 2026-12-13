import type { Env } from '../types';

export interface PasajeRow {
  id: string;
  tipo_contenido?: 'paisaje' | 'ultrasonico';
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
  creado_en: string;
}

export interface RegistroEspecieRow {
  id: string;
  pasaje_origen_id: string;
  titulo: string;
  localidad: string;
  especie_nombre: string;
  especie_cientifica: string;
  habitat: string;
  hz_min: number;
  hz_max: number;
  descripcion_canto: string;
  ficha_json: string;
  audio_r2_key: string;
  json_r2_key: string;
  duracion_seg: number;
  creado_en: string;
}

const PUBLIC_CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Range',
};

function buildAdminHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get('Origin');
  const reqUrl = new URL(request.url);
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Cache-Control': 'no-store',
    Vary: 'Origin',
  };
  if (origin && origin === reqUrl.origin) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

const MIME_BY_EXT: Record<string, string> = {
  wav: 'audio/wav',
  mp3: 'audio/mpeg',
  ogg: 'audio/ogg',
  webm: 'video/webm',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  flac: 'audio/flac',
  json: 'application/json; charset=utf-8',
  txt: 'text/plain; charset=utf-8',
  onnx: 'application/octet-stream',
};

const ALLOWED_UPLOAD_CONTENT_TYPES = new Set([
  'audio/wav',
  'audio/wave',
  'audio/x-wav',
  'audio/mpeg',
  'audio/mp3',
  'audio/ogg',
  'audio/webm',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/json',
  'application/octet-stream',
]);

const MAX_UPLOAD_BYTES = 24 * 1024 * 1024; // 24 MiB límite seguro por solicitud en Workers
const WRITABLE_R2_KEY_REGEX =
  /^(pasajes|recorridos|especies)\/[a-z0-9][a-z0-9._-]{0,120}\.(wav|mp3|ogg|webm|mp4|mov|jpg|jpeg|png|webp|json)$/;
const SAFE_ID_REGEX = /^[a-z0-9][a-z0-9_-]{1,80}$/;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();
let volatileFallbackSecret: string | null = null;

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function fromHex(hex: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[0-9a-f]+$/i.test(hex) || hex.length % 2 !== 0) return null;
  const out = new Uint8Array(new ArrayBuffer(hex.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array<ArrayBuffer> | null {
  try {
    const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
    const binary = atob(padded);
    const out = new Uint8Array(new ArrayBuffer(binary.length));
    for (let i = 0; i < binary.length; i++) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function sha256Bytes(value: string): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest('SHA-256', textEncoder.encode(value));
  return new Uint8Array(digest);
}

async function hashPasscodePbkdf2(passcode: string): Promise<string> {
  const salt = new Uint8Array(new ArrayBuffer(16));
  crypto.getRandomValues(salt);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(passcode),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );
  return `pbkdf2$100000$${toHex(salt)}$${toHex(new Uint8Array(bits))}`;
}

async function verifyPbkdf2Passcode(passcode: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iterations = parseInt(parts[1], 10);
  const salt = fromHex(parts[2]);
  const expected = fromHex(parts[3]);
  if (!Number.isFinite(iterations) || iterations < 10000 || !salt || !expected) return false;

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(passcode),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    expected.length * 8,
  );
  return constantTimeEqual(new Uint8Array(bits), expected);
}

async function ensureAdminSchema(env: Env): Promise<void> {
  if (!env.DB) return;
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS admin_config (
       id TEXT PRIMARY KEY,
       password_hash TEXT NOT NULL,
       updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
     )`,
  ).run();
}

async function ensurePasajesSchema(env: Env): Promise<void> {
  if (!env.DB) return;
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS pasajes (
       id TEXT PRIMARY KEY,
       tipo_contenido TEXT NOT NULL DEFAULT 'paisaje',
       titulo TEXT NOT NULL,
       localidad TEXT NOT NULL,
       descripcion TEXT NOT NULL DEFAULT '',
       audio_r2_key TEXT NOT NULL,
       json_r2_key TEXT NOT NULL,
       duracion_seg REAL NOT NULL DEFAULT 0,
       sample_rate INTEGER NOT NULL DEFAULT 48000,
       tipo_registro TEXT NOT NULL DEFAULT 'pasaje',
       especie_nombre TEXT NOT NULL DEFAULT '',
       especie_cientifica TEXT NOT NULL DEFAULT '',
       ficha_json TEXT NOT NULL DEFAULT '',
       creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
     )`,
  ).run();

  const migrations = [
    `ALTER TABLE pasajes ADD COLUMN tipo_contenido TEXT NOT NULL DEFAULT 'paisaje'`,
    `ALTER TABLE pasajes ADD COLUMN sample_rate INTEGER NOT NULL DEFAULT 48000`,
    `ALTER TABLE pasajes ADD COLUMN tipo_registro TEXT NOT NULL DEFAULT 'pasaje'`,
    `ALTER TABLE pasajes ADD COLUMN especie_nombre TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE pasajes ADD COLUMN especie_cientifica TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE pasajes ADD COLUMN ficha_json TEXT NOT NULL DEFAULT ''`,
  ];
  for (const sql of migrations) {
    try {
      await env.DB.prepare(sql).run();
    } catch {
      // Columna ya existe
    }
  }
}

async function ensureRegistrosEspeciesSchema(env: Env): Promise<void> {
  if (!env.DB) return;
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS registros_especies (
       id TEXT PRIMARY KEY,
       pasaje_origen_id TEXT NOT NULL DEFAULT '',
       titulo TEXT NOT NULL,
       localidad TEXT NOT NULL,
       especie_nombre TEXT NOT NULL,
       especie_cientifica TEXT NOT NULL DEFAULT '',
       habitat TEXT NOT NULL DEFAULT '',
       hz_min REAL NOT NULL DEFAULT 0,
       hz_max REAL NOT NULL DEFAULT 0,
       descripcion_canto TEXT NOT NULL DEFAULT '',
       ficha_json TEXT NOT NULL DEFAULT '{}',
       audio_r2_key TEXT NOT NULL,
       json_r2_key TEXT NOT NULL,
       duracion_seg REAL NOT NULL DEFAULT 0,
       creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
     )`,
  ).run();
}

export interface RecorridoRow {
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
  creado_en: string;
}

async function ensureRecorridosSchema(env: Env): Promise<void> {
  if (!env.DB) return;
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS recorridos (
       id TEXT PRIMARY KEY,
       tipo_contenido TEXT NOT NULL DEFAULT 'recorrido_360',
       titulo TEXT NOT NULL,
       localidad TEXT NOT NULL,
       subtitulo TEXT NOT NULL DEFAULT '',
       ecosistema TEXT NOT NULL DEFAULT '',
       coordenadas_geo TEXT NOT NULL DEFAULT '',
       descripcion TEXT NOT NULL DEFAULT '',
       camara_modelo TEXT NOT NULL DEFAULT '',
       grabadora_audio TEXT NOT NULL DEFAULT '',
       yaw_inicial REAL NOT NULL DEFAULT 0,
       panorama_r2_key TEXT NOT NULL,
       panorama_tipo TEXT NOT NULL DEFAULT 'imagen',
       audio_r2_key TEXT NOT NULL DEFAULT '',
       json_r2_key TEXT NOT NULL DEFAULT '',
       hotspots_json TEXT NOT NULL DEFAULT '[]',
       creado_en TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
     )`,
  ).run();

  const migrations = [
    `ALTER TABLE recorridos ADD COLUMN tipo_contenido TEXT NOT NULL DEFAULT 'recorrido_360'`,
    `ALTER TABLE recorridos ADD COLUMN camara_modelo TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE recorridos ADD COLUMN grabadora_audio TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE recorridos ADD COLUMN yaw_inicial REAL NOT NULL DEFAULT 0`,
    `ALTER TABLE recorridos ADD COLUMN hotspots_json TEXT NOT NULL DEFAULT '[]'`,
  ];
  for (const sql of migrations) {
    try {
      await env.DB.prepare(sql).run();
    } catch {
      // Columna ya existe
    }
  }
}

async function getStoredAdminHash(env: Env): Promise<string | null> {
  if (env.DB) {
    try {
      await ensureAdminSchema(env);
      const row = await env.DB.prepare(
        `SELECT password_hash FROM admin_config WHERE id = ?`,
      )
        .bind('primary')
        .first<{ password_hash: string }>();
      if (row?.password_hash) return row.password_hash;
    } catch {
      // Continuar hacia respaldo R2
    }
  }
  if (env.BUCKET) {
    try {
      const obj = await env.BUCKET.get('_system/admin.json');
      if (obj) {
        const parsed = (await obj.json()) as { password_hash?: string };
        if (parsed?.password_hash) return parsed.password_hash;
      }
    } catch {
      // Sin configuración previa
    }
  }
  return null;
}

async function saveStoredAdminHash(env: Env, hash: string): Promise<boolean> {
  let saved = false;
  if (env.DB) {
    try {
      await ensureAdminSchema(env);
      await env.DB.prepare(
        `INSERT INTO admin_config (id, password_hash, updated_at)
         VALUES (?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
         ON CONFLICT(id) DO UPDATE SET
           password_hash = excluded.password_hash,
           updated_at = excluded.updated_at`,
      )
        .bind('primary', hash)
        .run();
      saved = true;
    } catch {
      // Intentar guardar en R2 si D1 falla
    }
  }
  if (env.BUCKET) {
    try {
      await env.BUCKET.put(
        '_system/admin.json',
        JSON.stringify({ password_hash: hash, updated_at: new Date().toISOString() }),
        { httpMetadata: { contentType: 'application/json; charset=utf-8' } },
      );
      saved = true;
    } catch {
      // Ignorar
    }
  }
  return saved;
}

async function getSessionSigningSecret(env: Env): Promise<string> {
  const configured = env.SESSION_SECRET?.trim() || env.ADMIN_PASSCODE?.trim();
  if (configured) return configured;

  if (env.DB) {
    try {
      await ensureAdminSchema(env);
      const row = await env.DB.prepare(
        `SELECT password_hash FROM admin_config WHERE id = ?`,
      )
        .bind('session_key')
        .first<{ password_hash: string }>();
      if (row?.password_hash) return row.password_hash;

      const bytes = new Uint8Array(32);
      crypto.getRandomValues(bytes);
      const generated = toHex(bytes);
      await env.DB.prepare(
        `INSERT OR IGNORE INTO admin_config (id, password_hash) VALUES (?, ?)`,
      )
        .bind('session_key', generated)
        .run();
      const verified = await env.DB.prepare(
        `SELECT password_hash FROM admin_config WHERE id = ?`,
      )
        .bind('session_key')
        .first<{ password_hash: string }>();
      if (verified?.password_hash) return verified.password_hash;
    } catch {
      // Continuar
    }
  }

  if (env.BUCKET) {
    try {
      const existing = await env.BUCKET.get('_system/session_key.txt');
      if (existing) {
        const txt = (await existing.text()).trim();
        if (txt.length >= 32) return txt;
      }
      const bytes = new Uint8Array(32);
      crypto.getRandomValues(bytes);
      const generated = toHex(bytes);
      await env.BUCKET.put('_system/session_key.txt', generated, {
        httpMetadata: { contentType: 'text/plain; charset=utf-8' },
      });
      return generated;
    } catch {
      // Continuar
    }
  }

  if (!volatileFallbackSecret) {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    volatileFallbackSecret = toHex(bytes);
  }
  return volatileFallbackSecret;
}

async function signAdminToken(env: Env): Promise<{ token: string; expiresAt: number }> {
  const nowSec = Math.floor(Date.now() / 1000);
  const exp = nowSec + 12 * 3600;
  const payload = JSON.stringify({ role: 'admin', iat: nowSec, exp });
  const payloadB64 = toBase64Url(textEncoder.encode(payload));

  const secret = await getSessionSigningSecret(env);
  const key = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, textEncoder.encode(payloadB64));
  const sigB64 = toBase64Url(new Uint8Array(sig));

  return { token: `${payloadB64}.${sigB64}`, expiresAt: exp * 1000 };
}

async function verifyAdminBearer(request: Request, env: Env): Promise<boolean> {
  const auth = request.headers.get('Authorization') || '';
  const match = /^Bearer\s+([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/.exec(auth.trim());
  if (!match) return false;

  const [payloadB64, sigB64] = match[1].split('.');
  const sigBytes = fromBase64Url(sigB64);
  const payloadBytes = fromBase64Url(payloadB64);
  if (!sigBytes || !payloadBytes) return false;

  const secret = await getSessionSigningSecret(env);
  const key = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const expectedSig = new Uint8Array(
    await crypto.subtle.sign('HMAC', key, textEncoder.encode(payloadB64)),
  );
  if (!constantTimeEqual(sigBytes, expectedSig)) return false;

  try {
    const parsed = JSON.parse(textDecoder.decode(payloadBytes)) as {
      role?: string;
      exp?: number;
    };
    const nowSec = Math.floor(Date.now() / 1000);
    return parsed.role === 'admin' && typeof parsed.exp === 'number' && parsed.exp > nowSec;
  } catch {
    return false;
  }
}

function inferContentType(key: string, fallback?: string): string {
  if (fallback) return fallback;
  const ext = key.split('.').pop()?.toLowerCase() ?? '';
  return MIME_BY_EXT[ext] ?? 'application/octet-stream';
}

function parseByteRange(
  rangeHeader: string,
  totalSize: number,
): { offset: number; length: number } | null {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!match) return null;

  const startStr = match[1];
  const endStr = match[2];

  let start = startStr ? parseInt(startStr, 10) : 0;
  let end = endStr ? parseInt(endStr, 10) : totalSize - 1;

  if (!startStr && endStr) {
    const suffixLength = parseInt(endStr, 10);
    start = Math.max(0, totalSize - suffixLength);
    end = totalSize - 1;
  }

  if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= totalSize) {
    return null;
  }

  end = Math.min(end, totalSize - 1);
  return { offset: start, length: end - start + 1 };
}

function sanitizeReadableR2Key(rawKey: string): string | null {
  try {
    const decoded = decodeURIComponent(rawKey).trim();
    if (
      !decoded ||
      decoded.startsWith('/') ||
      decoded.startsWith('_system/') ||
      decoded.includes('..') ||
      decoded.includes('\\') ||
      /[\x00-\x1f\x7f]/.test(decoded)
    ) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

function sanitizeWritableR2Key(rawKey: string): string | null {
  const key = sanitizeReadableR2Key(rawKey);
  if (!key || !WRITABLE_R2_KEY_REGEX.test(key)) return null;
  return key;
}

export async function handlePasajesGet(env: Env, request: Request): Promise<Response> {
  if (!env.DB) {
    return Response.json(
      {
        mode: 'local',
        configured: false,
        pasajes: [],
        message: 'Cloudflare D1 no enlazado; operando en modo cliente local.',
      },
      { status: 200, headers: PUBLIC_CORS_HEADERS },
    );
  }

  try {
    await ensurePasajesSchema(env);
    const url = new URL(request.url);
    const localidad = url.searchParams.get('localidad');

    const statement = localidad
      ? env.DB.prepare(
          `SELECT id, tipo_contenido, titulo, localidad, descripcion, audio_r2_key, json_r2_key,
                  duracion_seg, sample_rate, tipo_registro, especie_nombre, especie_cientifica,
                  ficha_json, creado_en
           FROM pasajes
           WHERE localidad = ?
           ORDER BY creado_en DESC`,
        ).bind(localidad)
      : env.DB.prepare(
          `SELECT id, tipo_contenido, titulo, localidad, descripcion, audio_r2_key, json_r2_key,
                  duracion_seg, sample_rate, tipo_registro, especie_nombre, especie_cientifica,
                  ficha_json, creado_en
           FROM pasajes
           ORDER BY creado_en DESC`,
        );

    const { results } = await statement.all<PasajeRow>();

    return Response.json(
      {
        mode: 'd1',
        configured: true,
        pasajes: results ?? [],
      },
      { status: 200, headers: PUBLIC_CORS_HEADERS },
    );
  } catch (error) {
    return Response.json(
      {
        mode: 'local',
        configured: false,
        pasajes: [],
        error: error instanceof Error ? error.message : 'Error al consultar D1',
      },
      { status: 200, headers: PUBLIC_CORS_HEADERS },
    );
  }
}

export async function handlePasajesPost(env: Env, request: Request): Promise<Response> {
  const headers = buildAdminHeaders(request);
  if (!(await verifyAdminBearer(request, env))) {
    return Response.json({ error: 'Sesión de administrador requerida.' }, { status: 401, headers });
  }
  if (!env.DB) {
    return Response.json(
      { error: 'Cloudflare D1 (DB binding) no configurado.' },
      { status: 503, headers },
    );
  }

  try {
    const body = (await request.json()) as Partial<PasajeRow>;
    const id = typeof body.id === 'string' ? body.id.trim().toLowerCase() : '';
    const tipoContenido = body.tipo_contenido === 'ultrasonico' ? 'ultrasonico' : 'paisaje';
    const titulo = typeof body.titulo === 'string' ? body.titulo.trim() : '';
    const localidad = typeof body.localidad === 'string' ? body.localidad.trim() : '';
    const descripcion = typeof body.descripcion === 'string' ? body.descripcion.trim() : '';
    const audioKey = typeof body.audio_r2_key === 'string' ? sanitizeWritableR2Key(body.audio_r2_key) : null;
    const jsonKey = typeof body.json_r2_key === 'string' ? sanitizeWritableR2Key(body.json_r2_key) : null;
    const duracionSeg = Number(body.duracion_seg ?? 0);
    const sampleRateRaw = Number(body.sample_rate ?? 48000);
    const sampleRate =
      Number.isFinite(sampleRateRaw) && sampleRateRaw >= 8000 && sampleRateRaw <= 384000
        ? Math.round(sampleRateRaw)
        : 48000;
    const tipoRegistro = body.tipo_registro === 'especie' ? 'especie' : 'pasaje';
    const especieNombre =
      typeof body.especie_nombre === 'string' ? body.especie_nombre.trim().slice(0, 120) : '';
    const especieCientifica =
      typeof body.especie_cientifica === 'string' ? body.especie_cientifica.trim().slice(0, 140) : '';
    const fichaJson =
      typeof body.ficha_json === 'string' ? body.ficha_json.trim().slice(0, 4000) : '';

    if (!SAFE_ID_REGEX.test(id)) {
      return Response.json(
        { error: 'ID de pasaje inválido (usa minúsculas, números o guiones).' },
        { status: 400, headers },
      );
    }
    if (!titulo || titulo.length > 140 || !localidad || localidad.length > 80 || descripcion.length > 600) {
      return Response.json(
        { error: 'Título, localidad o descripción inválidos.' },
        { status: 400, headers },
      );
    }
    if (!audioKey || !jsonKey) {
      return Response.json(
        { error: 'Las claves R2 deben pertenecer a pasajes/* o especies/*.' },
        { status: 400, headers },
      );
    }
    if (!Number.isFinite(duracionSeg) || duracionSeg < 0 || duracionSeg > 36000) {
      return Response.json({ error: 'Duración fuera de rango.' }, { status: 400, headers });
    }

    await ensurePasajesSchema(env);
    await env.DB.prepare(
      `INSERT INTO pasajes (
         id, tipo_contenido, titulo, localidad, descripcion, audio_r2_key, json_r2_key,
         duracion_seg, sample_rate, tipo_registro, especie_nombre, especie_cientifica, ficha_json
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         tipo_contenido = excluded.tipo_contenido,
         titulo = excluded.titulo,
         localidad = excluded.localidad,
         descripcion = excluded.descripcion,
         audio_r2_key = excluded.audio_r2_key,
         json_r2_key = excluded.json_r2_key,
         duracion_seg = excluded.duracion_seg,
         sample_rate = excluded.sample_rate,
         tipo_registro = excluded.tipo_registro,
         especie_nombre = excluded.especie_nombre,
         especie_cientifica = excluded.especie_cientifica,
         ficha_json = excluded.ficha_json`,
    )
      .bind(
        id,
        tipoContenido,
        titulo,
        localidad,
        descripcion,
        audioKey,
        jsonKey,
        duracionSeg,
        sampleRate,
        tipoRegistro,
        especieNombre,
        especieCientifica,
        fichaJson,
      )
      .run();

    return Response.json({ ok: true, id }, { status: 201, headers });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : 'Error al guardar en D1' },
      { status: 500, headers },
    );
  }
}

export async function handlePasajesPut(env: Env, request: Request): Promise<Response> {
  const headers = buildAdminHeaders(request);
  if (!(await verifyAdminBearer(request, env))) {
    return Response.json({ error: 'Sesión de administrador requerida.' }, { status: 401, headers });
  }
  if (!env.DB) {
    return Response.json(
      { error: 'Cloudflare D1 (DB binding) no configurado.' },
      { status: 503, headers },
    );
  }

  try {
    const body = (await request.json()) as Partial<PasajeRow>;
    const id = typeof body.id === 'string' ? body.id.trim().toLowerCase() : '';
    if (!SAFE_ID_REGEX.test(id)) {
      return Response.json(
        { error: 'ID de pasaje inválido (usa minúsculas, números o guiones).' },
        { status: 400, headers },
      );
    }

    await ensurePasajesSchema(env);
    const existing = await env.DB.prepare(
      `SELECT id, tipo_contenido, titulo, localidad, descripcion, audio_r2_key, json_r2_key,
              duracion_seg, sample_rate, tipo_registro, especie_nombre, especie_cientifica, ficha_json
       FROM pasajes WHERE id = ?`,
    )
      .bind(id)
      .first<PasajeRow>();

    if (!existing) {
      return Response.json({ error: 'Pasaje no encontrado en D1.' }, { status: 404, headers });
    }

    const titulo =
      typeof body.titulo === 'string' ? body.titulo.trim().slice(0, 140) : existing.titulo;
    const localidad =
      typeof body.localidad === 'string' ? body.localidad.trim().slice(0, 80) : existing.localidad;
    const descripcion =
      typeof body.descripcion === 'string'
        ? body.descripcion.trim().slice(0, 600)
        : existing.descripcion;
    const tipoContenido =
      body.tipo_contenido !== undefined
        ? body.tipo_contenido === 'ultrasonico'
          ? 'ultrasonico'
          : 'paisaje'
        : existing.tipo_contenido === 'ultrasonico'
          ? 'ultrasonico'
          : 'paisaje';

    let audioKey = existing.audio_r2_key;
    if (typeof body.audio_r2_key === 'string' && body.audio_r2_key.trim()) {
      const sanitized = sanitizeWritableR2Key(body.audio_r2_key);
      if (!sanitized) {
        return Response.json(
          { error: 'La clave de audio R2 debe pertenecer a pasajes/* o especies/*.' },
          { status: 400, headers },
        );
      }
      audioKey = sanitized;
    }

    let jsonKey = existing.json_r2_key;
    if (typeof body.json_r2_key === 'string' && body.json_r2_key.trim()) {
      const sanitized = sanitizeWritableR2Key(body.json_r2_key);
      if (!sanitized) {
        return Response.json(
          { error: 'La clave JSON R2 debe pertenecer a pasajes/* o especies/*.' },
          { status: 400, headers },
        );
      }
      jsonKey = sanitized;
    }

    const duracionSeg =
      body.duracion_seg !== undefined ? Number(body.duracion_seg) : existing.duracion_seg;
    if (!Number.isFinite(duracionSeg) || duracionSeg < 0 || duracionSeg > 36000) {
      return Response.json({ error: 'Duración fuera de rango.' }, { status: 400, headers });
    }

    const sampleRateRaw =
      body.sample_rate !== undefined ? Number(body.sample_rate) : (existing.sample_rate ?? 48000);
    const sampleRate =
      Number.isFinite(sampleRateRaw) && sampleRateRaw >= 8000 && sampleRateRaw <= 384000
        ? Math.round(sampleRateRaw)
        : 48000;

    const tipoRegistro =
      body.tipo_registro !== undefined
        ? body.tipo_registro === 'especie'
          ? 'especie'
          : 'pasaje'
        : existing.tipo_registro === 'especie'
          ? 'especie'
          : 'pasaje';

    const especieNombre =
      typeof body.especie_nombre === 'string'
        ? body.especie_nombre.trim().slice(0, 120)
        : (existing.especie_nombre ?? '');
    const especieCientifica =
      typeof body.especie_cientifica === 'string'
        ? body.especie_cientifica.trim().slice(0, 140)
        : (existing.especie_cientifica ?? '');
    const fichaJson =
      typeof body.ficha_json === 'string'
        ? body.ficha_json.trim().slice(0, 4000)
        : (existing.ficha_json ?? '');

    if (!titulo || !localidad) {
      return Response.json(
        { error: 'Título y localidad son obligatorios.' },
        { status: 400, headers },
      );
    }

    await env.DB.prepare(
      `UPDATE pasajes SET
         tipo_contenido = ?,
         titulo = ?,
         localidad = ?,
         descripcion = ?,
         audio_r2_key = ?,
         json_r2_key = ?,
         duracion_seg = ?,
         sample_rate = ?,
         tipo_registro = ?,
         especie_nombre = ?,
         especie_cientifica = ?,
         ficha_json = ?
       WHERE id = ?`,
    )
      .bind(
        tipoContenido,
        titulo,
        localidad,
        descripcion,
        audioKey,
        jsonKey,
        duracionSeg,
        sampleRate,
        tipoRegistro,
        especieNombre,
        especieCientifica,
        fichaJson,
        id,
      )
      .run();

    if (env.BUCKET) {
      const obsolete: string[] = [];
      if (existing.audio_r2_key && existing.audio_r2_key !== audioKey) {
        const k = sanitizeWritableR2Key(existing.audio_r2_key);
        if (k) obsolete.push(k);
      }
      if (existing.json_r2_key && existing.json_r2_key !== jsonKey) {
        const k = sanitizeWritableR2Key(existing.json_r2_key);
        if (k) obsolete.push(k);
      }
      if (obsolete.length > 0) {
        await env.BUCKET.delete(obsolete);
      }
    }

    return Response.json(
      { ok: true, id, audio_r2_key: audioKey, json_r2_key: jsonKey },
      { status: 200, headers },
    );
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : 'Error al actualizar pasaje en D1' },
      { status: 500, headers },
    );
  }
}

export async function handlePasajesDelete(env: Env, request: Request): Promise<Response> {
  const headers = buildAdminHeaders(request);
  if (!(await verifyAdminBearer(request, env))) {
    return Response.json({ error: 'Sesión de administrador requerida.' }, { status: 401, headers });
  }
  if (!env.DB) {
    return Response.json(
      { error: 'Cloudflare D1 (DB binding) no configurado.' },
      { status: 503, headers },
    );
  }

  try {
    const url = new URL(request.url);
    const id = (url.searchParams.get('id') || '').trim().toLowerCase();
    if (!SAFE_ID_REGEX.test(id)) {
      return Response.json({ error: 'ID de pasaje inválido.' }, { status: 400, headers });
    }

    await ensurePasajesSchema(env);
    const existing = await env.DB.prepare(
      `SELECT audio_r2_key, json_r2_key FROM pasajes WHERE id = ?`,
    )
      .bind(id)
      .first<{ audio_r2_key: string; json_r2_key: string }>();

    if (!existing) {
      return Response.json({ error: 'Pasaje no encontrado en D1.' }, { status: 404, headers });
    }

    await env.DB.prepare(`DELETE FROM pasajes WHERE id = ?`).bind(id).run();

    if (env.BUCKET) {
      const keysToDelete = [existing.audio_r2_key, existing.json_r2_key]
        .map((k) => sanitizeWritableR2Key(k))
        .filter((k): k is string => Boolean(k));
      if (keysToDelete.length > 0) {
        await env.BUCKET.delete(keysToDelete);
      }
    }

    return Response.json({ ok: true, id }, { status: 200, headers });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : 'Error al eliminar en D1/R2' },
      { status: 500, headers },
    );
  }
}

export async function handleMediaGet(env: Env, rawKey: string, request: Request): Promise<Response> {
  const normalizedKey = sanitizeReadableR2Key(rawKey);
  if (!normalizedKey) {
    return Response.json(
      { error: 'Clave de recurso R2 inválida.' },
      { status: 400, headers: PUBLIC_CORS_HEADERS },
    );
  }

  if (!env.BUCKET) {
    return Response.json(
      {
        error: 'Cloudflare R2 (BUCKET binding) no configurado en este entorno.',
        key: normalizedKey,
      },
      { status: 404, headers: PUBLIC_CORS_HEADERS },
    );
  }

  const rangeHeader = request.headers.get('Range');
  if (rangeHeader) {
    const headObj = await env.BUCKET.head(normalizedKey);
    if (!headObj) {
      return Response.json(
        { error: 'Recurso no encontrado en R2.' },
        { status: 404, headers: PUBLIC_CORS_HEADERS },
      );
    }

    const parsed = parseByteRange(rangeHeader, headObj.size);
    if (!parsed) {
      return new Response('Range Not Satisfiable', {
        status: 416,
        headers: { ...PUBLIC_CORS_HEADERS, 'Content-Range': `bytes */${headObj.size}` },
      });
    }

    const rangedObject = await env.BUCKET.get(normalizedKey, {
      range: { offset: parsed.offset, length: parsed.length },
    });

    if (!rangedObject) {
      return Response.json(
        { error: 'Error al leer rango en R2.' },
        { status: 404, headers: PUBLIC_CORS_HEADERS },
      );
    }

    const headers = new Headers();
    rangedObject.writeHttpMetadata(headers);
    headers.set('Content-Type', inferContentType(normalizedKey, rangedObject.httpMetadata?.contentType));
    headers.set('Accept-Ranges', 'bytes');
    headers.set(
      'Content-Range',
      `bytes ${parsed.offset}-${parsed.offset + parsed.length - 1}/${headObj.size}`,
    );
    headers.set('Content-Length', String(parsed.length));
    headers.set('Access-Control-Allow-Origin', '*');
    headers.set('Cache-Control', 'public, max-age=86400');

    return new Response(rangedObject.body, { status: 206, headers });
  }

  const object = await env.BUCKET.get(normalizedKey);
  if (!object) {
    return Response.json(
      { error: 'Recurso no encontrado en R2.', key: normalizedKey },
      { status: 404, headers: PUBLIC_CORS_HEADERS },
    );
  }

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set('Content-Type', inferContentType(normalizedKey, object.httpMetadata?.contentType));
  headers.set('Accept-Ranges', 'bytes');
  headers.set('Content-Length', String(object.size));
  headers.set('Access-Control-Allow-Origin', '*');
  headers.set(
    'Cache-Control',
    normalizedKey.endsWith('.onnx') ? 'public, max-age=604800, immutable' : 'public, max-age=86400',
  );
  if (object.httpEtag) {
    headers.set('ETag', object.httpEtag);
  }

  return new Response(object.body, { status: 200, headers });
}

export async function handleMediaPut(env: Env, rawKey: string, request: Request): Promise<Response> {
  const headers = buildAdminHeaders(request);
  if (!(await verifyAdminBearer(request, env))) {
    return Response.json({ error: 'Sesión de administrador requerida.' }, { status: 401, headers });
  }
  if (!env.BUCKET) {
    return Response.json(
      { error: 'Cloudflare R2 (BUCKET binding) no configurado.' },
      { status: 503, headers },
    );
  }

  const safeKey = sanitizeWritableR2Key(rawKey);
  if (!safeKey) {
    return Response.json(
      { error: 'Ruta R2 no permitida. Solo se aceptan archivos bajo pasajes/* o recorridos/*.' },
      { status: 400, headers },
    );
  }

  const contentLengthHeader = request.headers.get('Content-Length');
  if (contentLengthHeader && Number(contentLengthHeader) > MAX_UPLOAD_BYTES) {
    return Response.json(
      { error: 'El archivo supera el límite máximo de 24 MiB por carga.' },
      { status: 413, headers },
    );
  }

  const rawContentType = (request.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
  if (rawContentType && !ALLOWED_UPLOAD_CONTENT_TYPES.has(rawContentType)) {
    return Response.json(
      { error: `Tipo de contenido no permitido: ${rawContentType}` },
      { status: 415, headers },
    );
  }

  const buffer = await request.arrayBuffer();
  if (buffer.byteLength === 0) {
    return Response.json({ error: 'El archivo enviado está vacío.' }, { status: 400, headers });
  }
  if (buffer.byteLength > MAX_UPLOAD_BYTES) {
    return Response.json(
      { error: 'El archivo supera el límite máximo de 24 MiB por carga.' },
      { status: 413, headers },
    );
  }

  const contentType = inferContentType(safeKey, rawContentType || undefined);
  await env.BUCKET.put(safeKey, buffer, {
    httpMetadata: {
      contentType,
      cacheControl: 'public, max-age=86400',
    },
  });

  return Response.json({ ok: true, key: safeKey, size: buffer.byteLength }, { status: 201, headers });
}

export async function handleMediaDelete(
  env: Env,
  rawKey: string,
  request: Request,
): Promise<Response> {
  const headers = buildAdminHeaders(request);
  if (!(await verifyAdminBearer(request, env))) {
    return Response.json({ error: 'Sesión de administrador requerida.' }, { status: 401, headers });
  }
  if (!env.BUCKET) {
    return Response.json(
      { error: 'Cloudflare R2 (BUCKET binding) no configurado.' },
      { status: 503, headers },
    );
  }

  const safeKey = sanitizeWritableR2Key(rawKey);
  if (!safeKey) {
    return Response.json({ error: 'Ruta R2 no permitida.' }, { status: 400, headers });
  }

  await env.BUCKET.delete(safeKey);
  return Response.json({ ok: true, key: safeKey }, { status: 200, headers });
}

export async function handleAdminRoute(
  env: Env,
  subpath: string,
  request: Request,
): Promise<Response> {
  const headers = buildAdminHeaders(request);
  const method = request.method.toUpperCase();

  if (method === 'OPTIONS') {
    return new Response(null, { status: 204, headers });
  }

  if (subpath === 'status' && method === 'GET') {
    const envConfigured = Boolean(env.ADMIN_PASSCODE?.trim());
    const storedHash = envConfigured ? null : await getStoredAdminHash(env);
    return Response.json(
      {
        backend: 'cloudflare',
        envConfigured,
        claimed: envConfigured || Boolean(storedHash),
        hasR2: Boolean(env.BUCKET),
        hasD1: Boolean(env.DB),
      },
      { status: 200, headers },
    );
  }

  if (subpath === 'setup' && method === 'POST') {
    if (env.ADMIN_PASSCODE?.trim()) {
      return Response.json(
        { error: 'La clave de administrador ya está configurada por secreto de entorno.' },
        { status: 409, headers },
      );
    }
    const existing = await getStoredAdminHash(env);
    if (existing) {
      return Response.json(
        { error: 'La clave inicial de administrador ya fue registrada previamente.' },
        { status: 409, headers },
      );
    }
    if (!env.DB && !env.BUCKET) {
      return Response.json(
        { error: 'Se requiere al menos D1 o R2 enlazado para registrar la clave de administrador.' },
        { status: 503, headers },
      );
    }

    const body = (await request.json().catch(() => ({}))) as { passcode?: string };
    const passcode = typeof body.passcode === 'string' ? body.passcode.trim() : '';
    if (passcode.length < 8 || passcode.length > 128) {
      return Response.json(
        { error: 'La clave debe tener entre 8 y 128 caracteres.' },
        { status: 400, headers },
      );
    }

    const hash = await hashPasscodePbkdf2(passcode);
    const saved = await saveStoredAdminHash(env, hash);
    if (!saved) {
      return Response.json(
        { error: 'No se pudo persistir la configuración inicial en D1/R2.' },
        { status: 500, headers },
      );
    }

    const { token, expiresAt } = await signAdminToken(env);
    return Response.json({ ok: true, token, expiresAt }, { status: 201, headers });
  }

  if (subpath === 'login' && method === 'POST') {
    const body = (await request.json().catch(() => ({}))) as { passcode?: string };
    const passcode = typeof body.passcode === 'string' ? body.passcode : '';
    if (!passcode) {
      return Response.json({ error: 'Ingresa la clave de administrador.' }, { status: 400, headers });
    }

    const envPasscode = env.ADMIN_PASSCODE?.trim();
    let valid = false;

    if (envPasscode) {
      const [a, b] = await Promise.all([sha256Bytes(passcode), sha256Bytes(envPasscode)]);
      valid = constantTimeEqual(a, b);
    } else {
      const storedHash = await getStoredAdminHash(env);
      if (!storedHash) {
        return Response.json(
          { error: 'Administrador aún no configurado.', needsSetup: true },
          { status: 409, headers },
        );
      }
      valid = await verifyPbkdf2Passcode(passcode, storedHash);
    }

    if (!valid) {
      return Response.json({ error: 'Clave de administrador incorrecta.' }, { status: 401, headers });
    }

    const { token, expiresAt } = await signAdminToken(env);
    return Response.json({ ok: true, token, expiresAt }, { status: 200, headers });
  }

  if (subpath === 'verify' && method === 'POST') {
    const ok = await verifyAdminBearer(request, env);
    if (!ok) {
      return Response.json({ valid: false }, { status: 401, headers });
    }
    return Response.json({ valid: true }, { status: 200, headers });
  }

  return Response.json({ error: 'Ruta de administración no encontrada.' }, { status: 404, headers });
}

export async function handleEspeciesGet(env: Env, request: Request): Promise<Response> {
  if (!env.DB) {
    return Response.json(
      { mode: 'local', configured: false, registros: [] },
      { status: 200, headers: PUBLIC_CORS_HEADERS },
    );
  }

  try {
    await ensureRegistrosEspeciesSchema(env);
    const url = new URL(request.url);
    const localidad = url.searchParams.get('localidad');

    const stmt = localidad
      ? env.DB.prepare(
          `SELECT id, pasaje_origen_id, titulo, localidad, especie_nombre, especie_cientifica,
                  habitat, hz_min, hz_max, descripcion_canto, ficha_json,
                  audio_r2_key, json_r2_key, duracion_seg, creado_en
           FROM registros_especies
           WHERE localidad = ?
           ORDER BY creado_en DESC`,
        ).bind(localidad)
      : env.DB.prepare(
          `SELECT id, pasaje_origen_id, titulo, localidad, especie_nombre, especie_cientifica,
                  habitat, hz_min, hz_max, descripcion_canto, ficha_json,
                  audio_r2_key, json_r2_key, duracion_seg, creado_en
           FROM registros_especies
           ORDER BY creado_en DESC`,
        );

    const { results } = await stmt.all<RegistroEspecieRow>();
    return Response.json(
      { mode: 'd1', configured: true, registros: results ?? [] },
      { status: 200, headers: PUBLIC_CORS_HEADERS },
    );
  } catch (error) {
    return Response.json(
      {
        mode: 'local',
        configured: false,
        registros: [],
        error: error instanceof Error ? error.message : 'Error al consultar registros_especies en D1',
      },
      { status: 200, headers: PUBLIC_CORS_HEADERS },
    );
  }
}

export async function handleEspeciesPost(env: Env, request: Request): Promise<Response> {
  const headers = buildAdminHeaders(request);
  if (!(await verifyAdminBearer(request, env))) {
    return Response.json({ error: 'Sesión de administrador requerida.' }, { status: 401, headers });
  }
  if (!env.DB) {
    return Response.json(
      { error: 'Cloudflare D1 (DB binding) no configurado.' },
      { status: 503, headers },
    );
  }

  try {
    const body = (await request.json()) as Partial<RegistroEspecieRow>;
    const id = typeof body.id === 'string' ? body.id.trim().toLowerCase() : '';
    const pasajeOrigenId =
      typeof body.pasaje_origen_id === 'string' ? body.pasaje_origen_id.trim().slice(0, 100) : '';
    const titulo = typeof body.titulo === 'string' ? body.titulo.trim().slice(0, 140) : '';
    const localidad = typeof body.localidad === 'string' ? body.localidad.trim().slice(0, 80) : '';
    const especieNombre =
      typeof body.especie_nombre === 'string' ? body.especie_nombre.trim().slice(0, 120) : '';
    const especieCientifica =
      typeof body.especie_cientifica === 'string' ? body.especie_cientifica.trim().slice(0, 140) : '';
    const habitat = typeof body.habitat === 'string' ? body.habitat.trim().slice(0, 240) : '';
    const hzMin = Number.isFinite(Number(body.hz_min)) ? Number(body.hz_min) : 0;
    const hzMax = Number.isFinite(Number(body.hz_max)) ? Number(body.hz_max) : 0;
    const descripcionCanto =
      typeof body.descripcion_canto === 'string' ? body.descripcion_canto.trim().slice(0, 1200) : '';
    const fichaJson =
      typeof body.ficha_json === 'string' ? body.ficha_json.trim().slice(0, 4000) : '{}';
    const audioKey =
      typeof body.audio_r2_key === 'string' ? sanitizeWritableR2Key(body.audio_r2_key) : null;
    const jsonKey =
      typeof body.json_r2_key === 'string' ? sanitizeWritableR2Key(body.json_r2_key) : null;
    const duracionSeg = Number(body.duracion_seg ?? 0);

    if (!SAFE_ID_REGEX.test(id) || !titulo || !localidad || !especieNombre || !audioKey || !jsonKey) {
      return Response.json(
        { error: 'Datos de registro individual de especie incompletos o inválidos.' },
        { status: 400, headers },
      );
    }

    await ensureRegistrosEspeciesSchema(env);
    await env.DB.prepare(
      `INSERT INTO registros_especies (
         id, pasaje_origen_id, titulo, localidad, especie_nombre, especie_cientifica,
         habitat, hz_min, hz_max, descripcion_canto, ficha_json,
         audio_r2_key, json_r2_key, duracion_seg
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         pasaje_origen_id = excluded.pasaje_origen_id,
         titulo = excluded.titulo,
         localidad = excluded.localidad,
         especie_nombre = excluded.especie_nombre,
         especie_cientifica = excluded.especie_cientifica,
         habitat = excluded.habitat,
         hz_min = excluded.hz_min,
         hz_max = excluded.hz_max,
         descripcion_canto = excluded.descripcion_canto,
         ficha_json = excluded.ficha_json,
         audio_r2_key = excluded.audio_r2_key,
         json_r2_key = excluded.json_r2_key,
         duracion_seg = excluded.duracion_seg`,
    )
      .bind(
        id,
        pasajeOrigenId,
        titulo,
        localidad,
        especieNombre,
        especieCientifica,
        habitat,
        hzMin,
        hzMax,
        descripcionCanto,
        fichaJson,
        audioKey,
        jsonKey,
        Number.isFinite(duracionSeg) ? duracionSeg : 0,
      )
      .run();

    return Response.json({ ok: true, id }, { status: 201, headers });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : 'Error al guardar especie en D1' },
      { status: 500, headers },
    );
  }
}

export async function handleEspeciesPut(env: Env, request: Request): Promise<Response> {
  const headers = buildAdminHeaders(request);
  if (!(await verifyAdminBearer(request, env))) {
    return Response.json({ error: 'Sesión de administrador requerida.' }, { status: 401, headers });
  }
  if (!env.DB) {
    return Response.json(
      { error: 'Cloudflare D1 (DB binding) no configurado.' },
      { status: 503, headers },
    );
  }

  try {
    const body = (await request.json()) as Partial<RegistroEspecieRow>;
    const id = typeof body.id === 'string' ? body.id.trim().toLowerCase() : '';
    if (!SAFE_ID_REGEX.test(id)) {
      return Response.json({ error: 'ID de registro inválido.' }, { status: 400, headers });
    }

    await ensureRegistrosEspeciesSchema(env);
    const existing = await env.DB.prepare(
      `SELECT id, pasaje_origen_id, titulo, localidad, especie_nombre, especie_cientifica,
              habitat, hz_min, hz_max, descripcion_canto, ficha_json, audio_r2_key, json_r2_key, duracion_seg
       FROM registros_especies WHERE id = ?`,
    )
      .bind(id)
      .first<RegistroEspecieRow>();

    if (!existing) {
      return Response.json({ error: 'Registro de especie no encontrado en D1.' }, { status: 404, headers });
    }

    const titulo =
      typeof body.titulo === 'string' ? body.titulo.trim().slice(0, 140) : existing.titulo;
    const localidad =
      typeof body.localidad === 'string' ? body.localidad.trim().slice(0, 80) : existing.localidad;
    const especieNombre =
      typeof body.especie_nombre === 'string'
        ? body.especie_nombre.trim().slice(0, 120)
        : existing.especie_nombre;
    const especieCientifica =
      typeof body.especie_cientifica === 'string'
        ? body.especie_cientifica.trim().slice(0, 140)
        : existing.especie_cientifica;
    const habitat =
      typeof body.habitat === 'string' ? body.habitat.trim().slice(0, 240) : existing.habitat;
    const hzMin =
      body.hz_min !== undefined && Number.isFinite(Number(body.hz_min))
        ? Number(body.hz_min)
        : existing.hz_min;
    const hzMax =
      body.hz_max !== undefined && Number.isFinite(Number(body.hz_max))
        ? Number(body.hz_max)
        : existing.hz_max;
    const descripcionCanto =
      typeof body.descripcion_canto === 'string'
        ? body.descripcion_canto.trim().slice(0, 1200)
        : existing.descripcion_canto;
    const fichaJson =
      typeof body.ficha_json === 'string'
        ? body.ficha_json.trim().slice(0, 4000)
        : existing.ficha_json;

    let audioKey = existing.audio_r2_key;
    if (typeof body.audio_r2_key === 'string' && body.audio_r2_key.trim()) {
      const sanitized = sanitizeWritableR2Key(body.audio_r2_key);
      if (!sanitized) {
        return Response.json({ error: 'Clave de audio R2 inválida.' }, { status: 400, headers });
      }
      audioKey = sanitized;
    }

    let jsonKey = existing.json_r2_key;
    if (typeof body.json_r2_key === 'string' && body.json_r2_key.trim()) {
      const sanitized = sanitizeWritableR2Key(body.json_r2_key);
      if (!sanitized) {
        return Response.json({ error: 'Clave JSON R2 inválida.' }, { status: 400, headers });
      }
      jsonKey = sanitized;
    }

    const duracionSeg =
      body.duracion_seg !== undefined && Number.isFinite(Number(body.duracion_seg))
        ? Number(body.duracion_seg)
        : existing.duracion_seg;

    if (!titulo || !localidad || !especieNombre) {
      return Response.json(
        { error: 'Título, localidad y nombre de especie son obligatorios.' },
        { status: 400, headers },
      );
    }

    await env.DB.prepare(
      `UPDATE registros_especies SET
         titulo = ?,
         localidad = ?,
         especie_nombre = ?,
         especie_cientifica = ?,
         habitat = ?,
         hz_min = ?,
         hz_max = ?,
         descripcion_canto = ?,
         ficha_json = ?,
         audio_r2_key = ?,
         json_r2_key = ?,
         duracion_seg = ?
       WHERE id = ?`,
    )
      .bind(
        titulo,
        localidad,
        especieNombre,
        especieCientifica,
        habitat,
        hzMin,
        hzMax,
        descripcionCanto,
        fichaJson,
        audioKey,
        jsonKey,
        duracionSeg,
        id,
      )
      .run();

    if (env.BUCKET) {
      const obsolete: string[] = [];
      if (existing.audio_r2_key && existing.audio_r2_key !== audioKey) {
        const k = sanitizeWritableR2Key(existing.audio_r2_key);
        if (k) obsolete.push(k);
      }
      if (existing.json_r2_key && existing.json_r2_key !== jsonKey) {
        const k = sanitizeWritableR2Key(existing.json_r2_key);
        if (k) obsolete.push(k);
      }
      if (obsolete.length > 0) {
        await env.BUCKET.delete(obsolete);
      }
    }

    return Response.json(
      { ok: true, id, audio_r2_key: audioKey, json_r2_key: jsonKey },
      { status: 200, headers },
    );
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : 'Error al actualizar especie en D1' },
      { status: 500, headers },
    );
  }
}

export async function handleEspeciesDelete(env: Env, request: Request): Promise<Response> {
  const headers = buildAdminHeaders(request);
  if (!(await verifyAdminBearer(request, env))) {
    return Response.json({ error: 'Sesión de administrador requerida.' }, { status: 401, headers });
  }
  if (!env.DB) {
    return Response.json(
      { error: 'Cloudflare D1 (DB binding) no configurado.' },
      { status: 503, headers },
    );
  }

  try {
    const url = new URL(request.url);
    const id = (url.searchParams.get('id') || '').trim().toLowerCase();
    if (!SAFE_ID_REGEX.test(id)) {
      return Response.json({ error: 'ID de registro inválido.' }, { status: 400, headers });
    }

    await ensureRegistrosEspeciesSchema(env);
    const existing = await env.DB.prepare(
      `SELECT audio_r2_key, json_r2_key FROM registros_especies WHERE id = ?`,
    )
      .bind(id)
      .first<{ audio_r2_key: string; json_r2_key: string }>();

    if (!existing) {
      return Response.json({ error: 'Registro de especie no encontrado en D1.' }, { status: 404, headers });
    }

    await env.DB.prepare(`DELETE FROM registros_especies WHERE id = ?`).bind(id).run();

    if (env.BUCKET) {
      const keysToDelete = [existing.audio_r2_key, existing.json_r2_key]
        .map((k) => sanitizeWritableR2Key(k))
        .filter((k): k is string => Boolean(k));
      if (keysToDelete.length > 0) {
        await env.BUCKET.delete(keysToDelete);
      }
    }

    return Response.json({ ok: true, id }, { status: 200, headers });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : 'Error al eliminar especie en D1/R2' },
      { status: 500, headers },
    );
  }
}

export async function handleRecorridosGet(env: Env): Promise<Response> {
  if (!env.DB) {
    return Response.json(
      { mode: 'local', configured: false, recorridos: [] },
      { status: 200, headers: PUBLIC_CORS_HEADERS },
    );
  }

  try {
    await ensureRecorridosSchema(env);
    const { results } = await env.DB.prepare(
      `SELECT id, tipo_contenido, titulo, localidad, subtitulo, ecosistema, coordenadas_geo,
              descripcion, camara_modelo, grabadora_audio, yaw_inicial,
              panorama_r2_key, panorama_tipo, audio_r2_key, json_r2_key, hotspots_json, creado_en
       FROM recorridos
       ORDER BY creado_en DESC`,
    ).all<RecorridoRow>();

    return Response.json(
      { mode: 'd1', configured: true, recorridos: results ?? [] },
      { status: 200, headers: PUBLIC_CORS_HEADERS },
    );
  } catch (error) {
    return Response.json(
      {
        mode: 'local',
        configured: false,
        recorridos: [],
        error: error instanceof Error ? error.message : 'Error al consultar recorridos en D1',
      },
      { status: 200, headers: PUBLIC_CORS_HEADERS },
    );
  }
}

export async function handleRecorridosPost(env: Env, request: Request): Promise<Response> {
  const headers = buildAdminHeaders(request);
  if (!(await verifyAdminBearer(request, env))) {
    return Response.json({ error: 'Sesión de administrador requerida.' }, { status: 401, headers });
  }
  if (!env.DB) {
    return Response.json(
      { error: 'Cloudflare D1 (DB binding) no configurado.' },
      { status: 503, headers },
    );
  }

  try {
    const body = (await request.json()) as Partial<RecorridoRow>;
    const id = typeof body.id === 'string' ? body.id.trim().toLowerCase() : '';
    const titulo = typeof body.titulo === 'string' ? body.titulo.trim() : '';
    const localidad = typeof body.localidad === 'string' ? body.localidad.trim() : '';
    const subtitulo = typeof body.subtitulo === 'string' ? body.subtitulo.trim() : '';
    const ecosistema = typeof body.ecosistema === 'string' ? body.ecosistema.trim() : '';
    const coordenadasGeo = typeof body.coordenadas_geo === 'string' ? body.coordenadas_geo.trim() : '';
    const descripcion = typeof body.descripcion === 'string' ? body.descripcion.trim() : '';
    const camaraModelo =
      typeof body.camara_modelo === 'string' ? body.camara_modelo.trim().slice(0, 100) : '';
    const grabadoraAudio =
      typeof body.grabadora_audio === 'string' ? body.grabadora_audio.trim().slice(0, 100) : '';
    const yawRaw = Number(body.yaw_inicial ?? 0);
    const yawInicial = Number.isFinite(yawRaw) ? Math.max(-180, Math.min(180, yawRaw)) : 0;
    const panoramaKey =
      typeof body.panorama_r2_key === 'string' ? sanitizeWritableR2Key(body.panorama_r2_key) : null;
    const panoramaTipo = body.panorama_tipo === 'video' ? 'video' : 'imagen';
    const audioKey =
      typeof body.audio_r2_key === 'string' && body.audio_r2_key.trim()
        ? sanitizeWritableR2Key(body.audio_r2_key) ?? ''
        : '';
    const jsonKey =
      typeof body.json_r2_key === 'string' && body.json_r2_key.trim()
        ? sanitizeWritableR2Key(body.json_r2_key) ?? ''
        : '';

    let hotspotsJson = '[]';
    if (typeof body.hotspots_json === 'string' && body.hotspots_json.trim()) {
      try {
        const parsed = JSON.parse(body.hotspots_json);
        if (Array.isArray(parsed)) {
          hotspotsJson = JSON.stringify(parsed).slice(0, 16000);
        }
      } catch {
        return Response.json(
          { error: 'El campo hotspots_json debe ser un arreglo JSON válido.' },
          { status: 400, headers },
        );
      }
    }

    if (!SAFE_ID_REGEX.test(id)) {
      return Response.json({ error: 'ID de recorrido inválido.' }, { status: 400, headers });
    }
    if (!titulo || !localidad || !panoramaKey) {
      return Response.json(
        { error: 'Título, localidad y archivo equirectangular en R2 son obligatorios.' },
        { status: 400, headers },
      );
    }

    await ensureRecorridosSchema(env);
    await env.DB.prepare(
      `INSERT INTO recorridos (
         id, tipo_contenido, titulo, localidad, subtitulo, ecosistema, coordenadas_geo,
         descripcion, camara_modelo, grabadora_audio, yaw_inicial,
         panorama_r2_key, panorama_tipo, audio_r2_key, json_r2_key, hotspots_json
       )
       VALUES (?, 'recorrido_360', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         tipo_contenido = 'recorrido_360',
         titulo = excluded.titulo,
         localidad = excluded.localidad,
         subtitulo = excluded.subtitulo,
         ecosistema = excluded.ecosistema,
         coordenadas_geo = excluded.coordenadas_geo,
         descripcion = excluded.descripcion,
         camara_modelo = excluded.camara_modelo,
         grabadora_audio = excluded.grabadora_audio,
         yaw_inicial = excluded.yaw_inicial,
         panorama_r2_key = excluded.panorama_r2_key,
         panorama_tipo = excluded.panorama_tipo,
         audio_r2_key = excluded.audio_r2_key,
         json_r2_key = excluded.json_r2_key,
         hotspots_json = excluded.hotspots_json`,
    )
      .bind(
        id,
        titulo,
        localidad,
        subtitulo,
        ecosistema,
        coordenadasGeo,
        descripcion,
        camaraModelo,
        grabadoraAudio,
        yawInicial,
        panoramaKey,
        panoramaTipo,
        audioKey,
        jsonKey,
        hotspotsJson,
      )
      .run();

    return Response.json({ ok: true, id }, { status: 201, headers });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : 'Error al guardar recorrido en D1' },
      { status: 500, headers },
    );
  }
}

export async function handleRecorridosPut(env: Env, request: Request): Promise<Response> {
  const headers = buildAdminHeaders(request);
  if (!(await verifyAdminBearer(request, env))) {
    return Response.json({ error: 'Sesión de administrador requerida.' }, { status: 401, headers });
  }
  if (!env.DB) {
    return Response.json(
      { error: 'Cloudflare D1 (DB binding) no configurado.' },
      { status: 503, headers },
    );
  }

  try {
    const body = (await request.json()) as Partial<RecorridoRow>;
    const id = typeof body.id === 'string' ? body.id.trim().toLowerCase() : '';
    if (!SAFE_ID_REGEX.test(id)) {
      return Response.json({ error: 'ID de recorrido inválido.' }, { status: 400, headers });
    }

    await ensureRecorridosSchema(env);
    const existing = await env.DB.prepare(
      `SELECT id, titulo, localidad, subtitulo, ecosistema, coordenadas_geo, descripcion,
              camara_modelo, grabadora_audio, yaw_inicial, panorama_r2_key, panorama_tipo,
              audio_r2_key, json_r2_key, hotspots_json
       FROM recorridos WHERE id = ?`,
    )
      .bind(id)
      .first<RecorridoRow>();

    if (!existing) {
      return Response.json({ error: 'Recorrido no encontrado en D1.' }, { status: 404, headers });
    }

    const titulo =
      typeof body.titulo === 'string' ? body.titulo.trim().slice(0, 140) : existing.titulo;
    const localidad =
      typeof body.localidad === 'string' ? body.localidad.trim().slice(0, 80) : existing.localidad;
    const subtitulo =
      typeof body.subtitulo === 'string' ? body.subtitulo.trim().slice(0, 220) : existing.subtitulo;
    const ecosistema =
      typeof body.ecosistema === 'string'
        ? body.ecosistema.trim().slice(0, 140)
        : existing.ecosistema;
    const coordenadasGeo =
      typeof body.coordenadas_geo === 'string'
        ? body.coordenadas_geo.trim().slice(0, 100)
        : existing.coordenadas_geo;
    const descripcion =
      typeof body.descripcion === 'string'
        ? body.descripcion.trim().slice(0, 1200)
        : existing.descripcion;
    const camaraModelo =
      typeof body.camara_modelo === 'string'
        ? body.camara_modelo.trim().slice(0, 100)
        : (existing.camara_modelo ?? '');
    const grabadoraAudio =
      typeof body.grabadora_audio === 'string'
        ? body.grabadora_audio.trim().slice(0, 100)
        : (existing.grabadora_audio ?? '');

    const yawRaw = body.yaw_inicial !== undefined ? Number(body.yaw_inicial) : (existing.yaw_inicial ?? 0);
    const yawInicial = Number.isFinite(yawRaw) ? Math.max(-180, Math.min(180, yawRaw)) : 0;

    let panoramaKey = existing.panorama_r2_key;
    if (typeof body.panorama_r2_key === 'string' && body.panorama_r2_key.trim()) {
      const sanitized = sanitizeWritableR2Key(body.panorama_r2_key);
      if (!sanitized) {
        return Response.json({ error: 'Clave de panorama R2 inválida.' }, { status: 400, headers });
      }
      panoramaKey = sanitized;
    }

    const panoramaTipo =
      body.panorama_tipo !== undefined
        ? body.panorama_tipo === 'video'
          ? 'video'
          : 'imagen'
        : existing.panorama_tipo === 'video'
          ? 'video'
          : 'imagen';

    let audioKey = existing.audio_r2_key ?? '';
    if (body.audio_r2_key !== undefined) {
      if (typeof body.audio_r2_key === 'string' && body.audio_r2_key.trim()) {
        const sanitized = sanitizeWritableR2Key(body.audio_r2_key);
        if (!sanitized) {
          return Response.json({ error: 'Clave de audio R2 inválida.' }, { status: 400, headers });
        }
        audioKey = sanitized;
      } else {
        audioKey = '';
      }
    }

    let jsonKey = existing.json_r2_key ?? '';
    if (body.json_r2_key !== undefined) {
      if (typeof body.json_r2_key === 'string' && body.json_r2_key.trim()) {
        const sanitized = sanitizeWritableR2Key(body.json_r2_key);
        if (!sanitized) {
          return Response.json({ error: 'Clave JSON R2 inválida.' }, { status: 400, headers });
        }
        jsonKey = sanitized;
      } else {
        jsonKey = '';
      }
    }

    let hotspotsJson = existing.hotspots_json ?? '[]';
    if (body.hotspots_json !== undefined) {
      if (typeof body.hotspots_json === 'string' && body.hotspots_json.trim()) {
        try {
          const parsed = JSON.parse(body.hotspots_json);
          if (!Array.isArray(parsed)) {
            return Response.json(
              { error: 'El campo hotspots_json debe ser un arreglo JSON válido.' },
              { status: 400, headers },
            );
          }
          hotspotsJson = JSON.stringify(parsed).slice(0, 16000);
        } catch {
          return Response.json(
            { error: 'El campo hotspots_json debe ser un arreglo JSON válido.' },
            { status: 400, headers },
          );
        }
      } else {
        hotspotsJson = '[]';
      }
    }

    if (!titulo || !localidad || !panoramaKey) {
      return Response.json(
        { error: 'Título, localidad y panorama R2 son obligatorios.' },
        { status: 400, headers },
      );
    }

    await env.DB.prepare(
      `UPDATE recorridos SET
         titulo = ?,
         localidad = ?,
         subtitulo = ?,
         ecosistema = ?,
         coordenadas_geo = ?,
         descripcion = ?,
         camara_modelo = ?,
         grabadora_audio = ?,
         yaw_inicial = ?,
         panorama_r2_key = ?,
         panorama_tipo = ?,
         audio_r2_key = ?,
         json_r2_key = ?,
         hotspots_json = ?
       WHERE id = ?`,
    )
      .bind(
        titulo,
        localidad,
        subtitulo,
        ecosistema,
        coordenadasGeo,
        descripcion,
        camaraModelo,
        grabadoraAudio,
        yawInicial,
        panoramaKey,
        panoramaTipo,
        audioKey,
        jsonKey,
        hotspotsJson,
        id,
      )
      .run();

    if (env.BUCKET) {
      const obsolete: string[] = [];
      if (existing.panorama_r2_key && existing.panorama_r2_key !== panoramaKey) {
        const k = sanitizeWritableR2Key(existing.panorama_r2_key);
        if (k) obsolete.push(k);
      }
      if (existing.audio_r2_key && existing.audio_r2_key !== audioKey) {
        const k = sanitizeWritableR2Key(existing.audio_r2_key);
        if (k) obsolete.push(k);
      }
      if (existing.json_r2_key && existing.json_r2_key !== jsonKey) {
        const k = sanitizeWritableR2Key(existing.json_r2_key);
        if (k) obsolete.push(k);
      }
      if (obsolete.length > 0) {
        await env.BUCKET.delete(obsolete);
      }
    }

    return Response.json(
      {
        ok: true,
        id,
        panorama_r2_key: panoramaKey,
        audio_r2_key: audioKey,
        json_r2_key: jsonKey,
      },
      { status: 200, headers },
    );
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : 'Error al actualizar recorrido en D1' },
      { status: 500, headers },
    );
  }
}

export async function handleRecorridosDelete(env: Env, request: Request): Promise<Response> {
  const headers = buildAdminHeaders(request);
  if (!(await verifyAdminBearer(request, env))) {
    return Response.json({ error: 'Sesión de administrador requerida.' }, { status: 401, headers });
  }
  if (!env.DB) {
    return Response.json(
      { error: 'Cloudflare D1 (DB binding) no configurado.' },
      { status: 503, headers },
    );
  }

  try {
    const url = new URL(request.url);
    const id = (url.searchParams.get('id') || '').trim().toLowerCase();
    if (!SAFE_ID_REGEX.test(id)) {
      return Response.json({ error: 'ID de recorrido inválido.' }, { status: 400, headers });
    }

    await ensureRecorridosSchema(env);
    const existing = await env.DB.prepare(
      `SELECT panorama_r2_key, audio_r2_key, json_r2_key FROM recorridos WHERE id = ?`,
    )
      .bind(id)
      .first<{ panorama_r2_key: string; audio_r2_key: string; json_r2_key: string }>();

    if (!existing) {
      return Response.json({ error: 'Recorrido no encontrado en D1.' }, { status: 404, headers });
    }

    await env.DB.prepare(`DELETE FROM recorridos WHERE id = ?`).bind(id).run();

    if (env.BUCKET) {
      const keysToDelete = [existing.panorama_r2_key, existing.audio_r2_key, existing.json_r2_key]
        .map((k) => sanitizeWritableR2Key(k))
        .filter((k): k is string => Boolean(k));
      if (keysToDelete.length > 0) {
        await env.BUCKET.delete(keysToDelete);
      }
    }

    return Response.json({ ok: true, id }, { status: 200, headers });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : 'Error al eliminar recorrido en D1/R2' },
      { status: 500, headers },
    );
  }
}

export async function routeApiRequest(request: Request, env: Env): Promise<Response | null> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  if (path === '/api/pasajes') {
    if (method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: buildAdminHeaders(request) });
    }
    if (method === 'GET') return handlePasajesGet(env, request);
    if (method === 'POST') return handlePasajesPost(env, request);
    if (method === 'PUT') return handlePasajesPut(env, request);
    if (method === 'DELETE') return handlePasajesDelete(env, request);
    return Response.json({ error: 'Método no permitido.' }, { status: 405 });
  }

  if (path === '/api/especies') {
    if (method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: buildAdminHeaders(request) });
    }
    if (method === 'GET') return handleEspeciesGet(env, request);
    if (method === 'POST') return handleEspeciesPost(env, request);
    if (method === 'PUT') return handleEspeciesPut(env, request);
    if (method === 'DELETE') return handleEspeciesDelete(env, request);
    return Response.json({ error: 'Método no permitido.' }, { status: 405 });
  }

  if (path === '/api/recorridos') {
    if (method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: buildAdminHeaders(request) });
    }
    if (method === 'GET') return handleRecorridosGet(env);
    if (method === 'POST') return handleRecorridosPost(env, request);
    if (method === 'PUT') return handleRecorridosPut(env, request);
    if (method === 'DELETE') return handleRecorridosDelete(env, request);
    return Response.json({ error: 'Método no permitido.' }, { status: 405 });
  }

  if (path.startsWith('/api/media/')) {
    const rawKey = path.slice('/api/media/'.length);
    if (method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: buildAdminHeaders(request) });
    }
    if (method === 'GET') return handleMediaGet(env, rawKey, request);
    if (method === 'PUT') return handleMediaPut(env, rawKey, request);
    if (method === 'DELETE') return handleMediaDelete(env, rawKey, request);
    return Response.json({ error: 'Método no permitido.' }, { status: 405 });
  }

  if (path.startsWith('/api/admin/')) {
    const subpath = path.slice('/api/admin/'.length).replace(/\/+$/, '');
    return handleAdminRoute(env, subpath, request);
  }

  return null;
}
