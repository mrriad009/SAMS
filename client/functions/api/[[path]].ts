// Cloudflare Pages Function: forwards samsbd.online/api/* and /uploads/* to the API on the VPS.
// The web app calls api.samsbd.online directly; this keeps mobile builds that use samsbd.online/api/v1
// and avatar links saved as samsbd.online/uploads/... working.
interface Env {
  API_ORIGIN: string;
  EDGE_PROXY_KEY?: string;
}

export const onRequest = async ({ request, env }: { request: Request; env: Env }) => {
  const url = new URL(request.url);
  const upstream = new Request(env.API_ORIGIN + url.pathname + url.search, request);
  upstream.headers.set('X-Edge-Client-IP', request.headers.get('CF-Connecting-IP') ?? '');
  if (env.EDGE_PROXY_KEY) upstream.headers.set('X-Edge-Proxy-Key', env.EDGE_PROXY_KEY);
  return fetch(upstream);
};
