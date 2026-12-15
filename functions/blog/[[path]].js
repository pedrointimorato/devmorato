// Encaminha /blog e /blog/* para o Worker do blog (intimorato-blog), que guarda
// os posts no D1 e as imagens no R2. As páginas estáticas do site não passam por aqui.
const UPSTREAM = "https://intimorato-blog.pedrogomesdasilva015.workers.dev";

export async function onRequest({ request }) {
  const url = new URL(request.url);
  const headers = new Headers(request.headers);
  headers.delete("Host");
  headers.set("X-Forwarded-Host", url.host);
  headers.set("X-Forwarded-Proto", "https");
  const ip = request.headers.get("CF-Connecting-IP");
  if (ip) headers.set("X-Blog-Client-IP", ip);
  const init = { method: request.method, headers, redirect: "manual" };
  if (request.method !== "GET" && request.method !== "HEAD") init.body = request.body;
  // Em GET/HEAD, um parâmetro aleatório evita o cache de subrequisições da Cloudflare,
  // para que posts e imagens apagados sumam na hora. O navegador ainda faz cache normal.
  const target = new URL(UPSTREAM + url.pathname + url.search);
  if (request.method === "GET" || request.method === "HEAD") target.searchParams.set("_nc", crypto.randomUUID());
  const resp = await fetch(target.toString(), init);
  return new Response(resp.body, { status: resp.status, statusText: resp.statusText, headers: resp.headers });
}
