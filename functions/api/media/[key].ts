import {
  handleMediaDelete,
  handleMediaGet,
  handleMediaPut,
} from '../../_shared/cfApi';
import type { Env, PagesFunction } from '../../types';

function extractKey(rawParam: string | string[]): string {
  return Array.isArray(rawParam) ? rawParam.join('/') : rawParam || '';
}

export const onRequestGet: PagesFunction<Env, 'key'> = async ({ env, params, request }) => {
  return handleMediaGet(env, extractKey(params.key), request);
};

export const onRequestPut: PagesFunction<Env, 'key'> = async ({ env, params, request }) => {
  return handleMediaPut(env, extractKey(params.key), request);
};

export const onRequestDelete: PagesFunction<Env, 'key'> = async ({ env, params, request }) => {
  return handleMediaDelete(env, extractKey(params.key), request);
};

export const onRequestOptions: PagesFunction<Env, 'key'> = async ({ request }) => {
  const origin = request.headers.get('Origin');
  const reqOrigin = new URL(request.url).origin;
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, Range',
    Vary: 'Origin',
  };
  if (origin && origin === reqOrigin) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return new Response(null, { status: 204, headers });
};
