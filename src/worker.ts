import { routeApiRequest } from '../functions/_shared/cfApi';
import type { Env } from '../functions/types';

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/')) {
      const apiResponse = await routeApiRequest(request, env);
      if (apiResponse) {
        return apiResponse;
      }
      return Response.json({ error: 'Endpoint API no encontrado.' }, { status: 404 });
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Assets estáticos no configurados en el Worker.', { status: 500 });
  },
};
