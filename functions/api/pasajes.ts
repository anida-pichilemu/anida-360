import {
  handlePasajesDelete,
  handlePasajesGet,
  handlePasajesPost,
} from '../_shared/cfApi';
import type { Env, PagesFunction } from '../types';

export const onRequestGet: PagesFunction<Env> = async ({ env, request }) => {
  return handlePasajesGet(env, request);
};

export const onRequestPost: PagesFunction<Env> = async ({ env, request }) => {
  return handlePasajesPost(env, request);
};

export const onRequestDelete: PagesFunction<Env> = async ({ env, request }) => {
  return handlePasajesDelete(env, request);
};

export const onRequestOptions: PagesFunction<Env> = async ({ request }) => {
  const origin = request.headers.get('Origin');
  const reqOrigin = new URL(request.url).origin;
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    Vary: 'Origin',
  };
  if (origin && origin === reqOrigin) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return new Response(null, { status: 204, headers });
};
