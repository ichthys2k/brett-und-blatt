/**
 * Rauchtest gegen den laufenden Spieleserver: öffentliche Lernpakete-Bibliothek (#1144).
 * Der Server braucht das Secret OPERATOR_KEY; der Test bekommt es als Umgebungsvariable.
 * Aufruf: OPERATOR_KEY=… node apps/server/scripts/bibliothek.mjs [Adresse]
 */
const base = process.argv[2] ?? 'http://127.0.0.1:8787';
const key = process.env.OPERATOR_KEY;
if (!key) {
  console.error('OPERATOR_KEY fehlt.');
  process.exit(2);
}
const ORIGIN = { Origin: 'http://localhost:5173' };
let failed = 0;
const check = (what, ok, extra = '') => {
  console.log(`${ok ? '✓' : '✗'} ${what}${ok ? '' : ` ${extra}`}`);
  if (!ok) failed++;
};
const request = async (method, path, { body, auth, raw } = {}) => {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: { ...ORIGIN, ...(body ? { 'Content-Type': 'application/json' } : {}), ...(auth ? { Authorization: `Bearer ${auth}` } : {}) },
    ...(body ? { body: JSON.stringify(body) } : raw ? { body: raw } : {}),
  });
  const bytes = new Uint8Array(await response.arrayBuffer());
  let data = null;
  try {
    data = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    // eine Datei
  }
  return { status: response.status, data, bytes };
};

const teacher = `kennung-lehrkraft-${crypto.randomUUID()}`;
const stranger = `kennung-fremd-${crypto.randomUUID()}`;
const school = (await request('POST', '/org', { body: { name: 'Probeschule', kind: 'schule', founder: { token: teacher, name: 'Eule', avatar: '🦊' } }, auth: key })).data.code;
const meta = { action: 'submit', school, name: 'Brüche', subject: 'Mathematik', level: 'Klasse 6', topic: 'Bruchrechnung', author: 'Eule', kinds: ['pair'], cards: 2, license: 'CC BY-SA 4.0' };

check('Fremde dürfen nicht einreichen', (await request('POST', '/bibliothek', { body: { ...meta, token: stranger } })).status === 403);
check('ohne Lizenzzusage abgelehnt', (await request('POST', '/bibliothek', { body: { ...meta, token: teacher, license: '' } })).status === 409);
const made = await request('POST', '/bibliothek', { body: { ...meta, token: teacher } });
check('Lehrkraft reicht ein', made.status === 201 && made.data.id, JSON.stringify(made.data));
const id = made.data.id;
const file = new Uint8Array([0x50, 0x4b, 5, 6, ...new Array(30).fill(0)]);
check('fremde Kennung darf nichts hochladen', (await request('PUT', `/bibliothek/${id}/datei`, { auth: stranger, raw: file })).status === 403);
check('keine ZIP-Datei wird abgewiesen', (await request('PUT', `/bibliothek/${id}/datei`, { auth: teacher, raw: new Uint8Array(40) })).status === 400);
check('Datei hochgeladen', (await request('PUT', `/bibliothek/${id}/datei`, { auth: teacher, raw: file })).status === 200);
check('vor der Freigabe nicht gelistet', !(await request('GET', '/bibliothek')).data.packs.some((p) => p.id === id));
check('vor der Freigabe keine Datei', (await request('GET', `/bibliothek/${id}/datei`)).status === 404);
check('Betreiber ohne Schlüssel abgewiesen', (await request('GET', '/betreiber/bibliothek')).status === 401);
check('Betreiber sieht die Warteschlange', (await request('GET', '/betreiber/bibliothek', { auth: key })).data.packs.some((p) => p.id === id && p.status === 'pending'));
check('Betreiber holt die wartende Datei', (await request('GET', `/betreiber/bibliothek/${id}/datei`, { auth: key })).bytes.length === file.length);
check('Freigabe', (await request('POST', `/betreiber/bibliothek/${id}`, { auth: key, body: { approve: true } })).status === 200);
const listed = (await request('GET', '/bibliothek')).data.packs.find((p) => p.id === id);
check('gelistet, ohne Schule und Besitz', listed && !('school' in listed) && !('owner' in listed));
check('jede Person kann die Datei holen', (await request('GET', `/bibliothek/${id}/datei`)).bytes.length === file.length);
check('Fremde können nicht zurückziehen', (await request('POST', '/bibliothek', { body: { action: 'withdraw', id, token: stranger } })).status === 409);
check('eigenes Paket zurückziehen', (await request('POST', '/bibliothek', { body: { action: 'withdraw', id, token: teacher } })).status === 200);
check('danach keine Datei mehr', (await request('GET', `/bibliothek/${id}/datei`)).status === 404);
await request('DELETE', `/betreiber/org/${encodeURIComponent(school)}`, { auth: key });
console.log(failed ? `${failed} Fehler` : 'alles gut');
process.exit(failed ? 1 : 0);
