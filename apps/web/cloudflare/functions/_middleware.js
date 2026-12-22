/*
 * Nur für die Veröffentlichung bei Cloudflare Pages: Statische Dateien beantwortet Cloudflare ohne Teilanfragen
 * (immer 200), Safari spielt Ton und Video aber nur mit 206. Diese Funktion läuft nur für die Pfade aus
 * `../_routes.json` und schneidet den angefragten Bereich heraus.
 */

/** `bytes=a-b` gegen die Dateigröße; `null` = ganze Datei, `false` = nicht erfüllbar. */
export function parseRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header ?? '');
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return start <= end && start < size ? { start, end } : false;
}

export async function onRequest({ request, env }) {
  const response = await env.ASSETS.fetch(request);
  if (response.status !== 200 || request.method !== 'GET') return response;
  const headers = new Headers(response.headers);
  // Kopfzeilen aus `_headers` gelten nicht für Antworten einer Funktion.
  headers.set('Access-Control-Allow-Origin', '*');
  headers.set('Accept-Ranges', 'bytes');
  if (!request.headers.has('Range')) return new Response(response.body, { status: 200, headers });
  const body = await response.arrayBuffer();
  const range = parseRange(request.headers.get('Range'), body.byteLength);
  if (range === null) return new Response(body, { status: 200, headers });
  if (range === false) {
    headers.set('Content-Range', `bytes */${body.byteLength}`);
    headers.delete('Content-Length');
    return new Response(null, { status: 416, headers });
  }
  headers.set('Content-Range', `bytes ${range.start}-${range.end}/${body.byteLength}`);
  headers.set('Content-Length', String(range.end - range.start + 1));
  return new Response(body.slice(range.start, range.end + 1), { status: 206, headers });
}
