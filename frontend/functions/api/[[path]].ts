// Cloudflare Pages Function: /api/* проксируется на Spring Boot бэкенд (BACKEND_URL в настройках Pages).
// Один origin для фронта и API: сессионная cookie и CSRF работают без CORS.
interface Env { BACKEND_URL: string }

export const onRequest = async ({ request, env }: { request: Request; env: Env }): Promise<Response> => {
  if (!env.BACKEND_URL) return new Response(JSON.stringify({ code: "BACKEND_NOT_CONFIGURED" }), { status: 503, headers: { "Content-Type": "application/json" } });
  const url = new URL(request.url);
  const target = new URL(url.pathname + url.search, env.BACKEND_URL);
  const headers = new Headers(request.headers);
  headers.set("X-Forwarded-Host", url.host);
  headers.set("X-Forwarded-Proto", "https");
  const ip = request.headers.get("CF-Connecting-IP");
  if (ip) headers.set("X-Forwarded-For", ip);
  return fetch(new Request(target, { method: request.method, headers, body: request.body, redirect: "manual" }));
};
