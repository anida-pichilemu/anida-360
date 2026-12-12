import type { PagesFunction, Env } from '../types';

export interface PasajeRow {
  id: string;
  titulo: string;
  localidad: string;
  descripcion: string;
  audio_r2_key: string;
  json_r2_key: string;
  duracion_seg: number;
  creado_en: string;
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

/**
 * GET /api/pasajes
 * Lee el catálogo de pasajes desde Cloudflare D1.
 * Si D1 aún no está enlazado (`env.DB` undefined), responde en modo local sin error
 * para que la aplicación opere de inmediato con sus datos locales.
 */
export const onRequestGet: PagesFunction<Env> = async ({ env, request }) => {
  if (!env.DB) {
    return Response.json(
      {
        mode: 'local',
        configured: false,
        pasajes: [],
        message: 'Cloudflare D1 no enlazado; operando en modo cliente local.',
      },
      { status: 200, headers: CORS_HEADERS },
    );
  }

  try {
    const url = new URL(request.url);
    const localidad = url.searchParams.get('localidad');

    const statement = localidad
      ? env.DB.prepare(
          `SELECT id, titulo, localidad, descripcion, audio_r2_key, json_r2_key, duracion_seg, creado_en
           FROM pasajes
           WHERE localidad = ?
           ORDER BY creado_en DESC`,
        ).bind(localidad)
      : env.DB.prepare(
          `SELECT id, titulo, localidad, descripcion, audio_r2_key, json_r2_key, duracion_seg, creado_en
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
      { status: 200, headers: CORS_HEADERS },
    );
  } catch (error) {
    return Response.json(
      {
        mode: 'local',
        configured: false,
        pasajes: [],
        error: error instanceof Error ? error.message : 'Error al consultar D1',
      },
      { status: 200, headers: CORS_HEADERS },
    );
  }
};

/**
 * POST /api/pasajes
 * Registra metadatos de un nuevo pasaje previamente subido a R2.
 */
export const onRequestPost: PagesFunction<Env> = async ({ env, request }) => {
  if (!env.DB) {
    return Response.json(
      { error: 'Cloudflare D1 (DB binding) no configurado.' },
      { status: 503, headers: CORS_HEADERS },
    );
  }

  try {
    const body = (await request.json()) as Partial<PasajeRow>;
    if (!body.id || !body.titulo || !body.localidad || !body.audio_r2_key || !body.json_r2_key) {
      return Response.json(
        { error: 'Faltan campos obligatorios (id, titulo, localidad, audio_r2_key, json_r2_key).' },
        { status: 400, headers: CORS_HEADERS },
      );
    }

    await env.DB.prepare(
      `INSERT INTO pasajes (id, titulo, localidad, descripcion, audio_r2_key, json_r2_key, duracion_seg)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        body.id,
        body.titulo,
        body.localidad,
        body.descripcion ?? '',
        body.audio_r2_key,
        body.json_r2_key,
        Number(body.duracion_seg ?? 0),
      )
      .run();

    return Response.json({ ok: true, id: body.id }, { status: 201, headers: CORS_HEADERS });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : 'Error al guardar en D1' },
      { status: 500, headers: CORS_HEADERS },
    );
  }
};

export const onRequestOptions: PagesFunction<Env> = async () => {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
};
