import { handleAdminRoute } from '../../_shared/cfApi';
import type { Env, PagesFunction } from '../../types';

export const onRequest: PagesFunction<Env, 'route'> = async ({ env, params, request }) => {
  const raw = params.route;
  const subpath = Array.isArray(raw) ? raw.join('/') : raw || '';
  return handleAdminRoute(env, subpath, request);
};
