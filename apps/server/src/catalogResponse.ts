/**
 * Antwort mit einem Fragenkatalog: Der JSON-Text entsteht je Katalog nur einmal pro Worker-Instanz und trägt eine
 * Kennung (`ETag`); wer sie schon hat, bekommt `304` ohne Inhalt.
 */
const texts = new WeakMap<object, { text: string; etag: string }>();

function prepared(catalog: object): { text: string; etag: string } {
  let entry = texts.get(catalog);
  if (!entry) {
    const text = JSON.stringify(catalog);
    // FNV-1a über den Text.
    let hash = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
    entry = { text, etag: `"${(hash >>> 0).toString(16)}-${text.length.toString(16)}"` };
    texts.set(catalog, entry);
  }
  return entry;
}

export function catalogResponse(request: Request, catalog: object, headers: Record<string, string>): Response {
  const { text, etag } = prepared(catalog);
  const all = { ...headers, 'Cache-Control': 'public, max-age=300', ETag: etag };
  const known = (request.headers.get('If-None-Match') ?? '').split(',').map((t) => t.trim().replace(/^W\//, ''));
  if (known.includes(etag)) return new Response(null, { status: 304, headers: all });
  return new Response(text, { status: 200, headers: { 'Content-Type': 'application/json', ...all } });
}
