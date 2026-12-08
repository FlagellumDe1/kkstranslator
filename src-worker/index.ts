import '@cloudflare/workers-types';

type Env = {
  DEEPL_KEY: string;
};

const DEEPL_API = 'https://api-free.deepl.com';
const ALLOWED_PATHS = new Set(['/v3/languages', '/v2/translate']);
const ALLOWED_ORIGINS = new Set([
  'https://flagellumde1.github.io',
  'http://localhost:9000',
]);

function corsFor(request: Request): Record<string, string> | null {
  const origin = request.headers.get('Origin');
  if (!origin || !ALLOWED_ORIGINS.has(origin)) return null;
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      const cors = corsFor(request);
      if (!cors) return new Response(null, { status: 403 });
      return new Response(null, { headers: cors });
    }

    const cors = corsFor(request);
    if (!cors) return new Response('Forbidden', { status: 403 });

    const url = new URL(request.url);
    if (!ALLOWED_PATHS.has(url.pathname)) {
      return new Response('Not Found', { status: 404 });
    }

    const headers = new Headers(cors);
    headers.set('Content-Type', 'application/json');
    headers.set('Authorization', `DeepL-Auth-Key ${env.DEEPL_KEY}`);

    const response = await fetch(`${DEEPL_API}${url.pathname}${url.search}`, {
      method: request.method,
      headers,
      body: request.method === 'POST' ? request.body : null,
    });

    const responseHeaders = new Headers(response.headers);
    for (const [key, value] of Object.entries(cors)) {
      responseHeaders.set(key, value);
    }
    responseHeaders.delete('content-encoding');
    responseHeaders.delete('content-length');

    return new Response(response.body, {
      status: response.status,
      headers: responseHeaders,
    });
  },
};
