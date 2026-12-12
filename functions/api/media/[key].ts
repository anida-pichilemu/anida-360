import type { PagesFunction, Env } from '../../types';

const MIME_BY_EXT: Record<string, string> = {
  wav: 'audio/wav',
  mp3: 'audio/mpeg',
  ogg: 'audio/ogg',
  flac: 'audio/flac',
  json: 'application/json; charset=utf-8',
  onnx: 'application/octet-stream',
};

function inferContentType(key: string, fallback?: string): string {
  if (fallback) return fallback;
  const ext = key.split('.').pop()?.toLowerCase() ?? '';
  return MIME_BY_EXT[ext] ?? 'application/octet-stream';
}

function parseByteRange(rangeHeader: string, totalSize: number): { offset: number; length: number } | null {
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

/**
 * GET /api/media/[key]
 * Sirve audios (.wav, .mp3, .ogg), JSONs preprocesados y el modelo birdnet.onnx
 * desde Cloudflare R2, con soporte nativo para HTTP Range (streaming y scrubbing).
 */
export const onRequestGet: PagesFunction<Env, 'key'> = async ({ env, params, request }) => {
  const rawKey = params.key;
  const key = Array.isArray(rawKey) ? rawKey.join('/') : rawKey;

  if (!key) {
    return Response.json({ error: 'Falta la clave del recurso en R2.' }, { status: 400 });
  }

  if (!env.BUCKET) {
    return Response.json(
      {
        error: 'Cloudflare R2 (BUCKET binding) no configurado en este entorno.',
        key,
      },
      { status: 404 },
    );
  }

  const normalizedKey = decodeURIComponent(key);
  const rangeHeader = request.headers.get('Range');

  if (rangeHeader) {
    const headObj = await env.BUCKET.head(normalizedKey);
    if (!headObj) {
      return Response.json({ error: 'Recurso no encontrado en R2.' }, { status: 404 });
    }

    const parsed = parseByteRange(rangeHeader, headObj.size);
    if (!parsed) {
      return new Response('Range Not Satisfiable', {
        status: 416,
        headers: { 'Content-Range': `bytes */${headObj.size}` },
      });
    }

    const rangedObject = await env.BUCKET.get(normalizedKey, {
      range: { offset: parsed.offset, length: parsed.length },
    });

    if (!rangedObject) {
      return Response.json({ error: 'Error al leer rango en R2.' }, { status: 404 });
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
    return Response.json({ error: 'Recurso no encontrado en R2.', key: normalizedKey }, { status: 404 });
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
};
