// Rauchtest für den Werkzeug-Zugang einer Klasse (#1145): Klasse anlegen, Zugang erzeugen, mit `lernpaket` bauen und hochladen,
// als Mitglied abholen und entschlüsseln, widerrufen.
// Aufruf (Server läuft lokal mit `wrangler dev`): node apps/server/scripts/werkzeug.mjs [http://127.0.0.1:8787]
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { shareId } from '../../cli/src/lernpaket-core.mjs';

const base = process.argv[2] ?? 'http://127.0.0.1:8787';
const origin = 'http://localhost:5173';
const dir = mkdtempSync(join(tmpdir(), 'lernpaket-'));
const cli = resolve(import.meta.dirname, '../../cli/src/lernpaket.mjs');
let failures = 0;
const check = (ok, text) => {
  console.log(`${ok ? '✓' : '✗'} ${text}`);
  if (!ok) failures++;
};
const post = async (path, body, headers = { Origin: origin }) => {
  const response = await fetch(`${base}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
  return { status: response.status, data: await response.json().catch(() => ({})) };
};
const run = (...args) => {
  try {
    return { ok: true, out: execFileSync(process.execPath, [cli, ...args, '--server', base], { env: { ...process.env, XDG_CONFIG_HOME: dir }, encoding: 'utf8', stdio: 'pipe' }) };
  } catch (error) {
    return { ok: false, out: `${error.stdout}${error.stderr}` };
  }
};

try {
  const lead = crypto.randomUUID();
  const kid = crypto.randomUUID();
  const { data: made } = await post('/klassen', { className: 'Probeklasse', token: lead, name: 'Lehrkraft' });
  const path = `/klassen/${encodeURIComponent(made.code)}`;
  await post(path, { action: 'join', token: kid, name: 'Fuchs' });

  const secret = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
  const hash = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret))).toString('hex');
  const denied = await post(path, { action: 'toolAdd', token: kid, label: 'x', hash });
  check(denied.status === 409, 'Mitglieder dürfen keinen Zugang anlegen');
  const added = await post(path, { action: 'toolAdd', token: lead, label: 'Probe', hash });
  check(added.status === 200 && added.data.view.tools.length === 1, 'Leitung legt einen Zugang an');

  const connected = run('verbinden', '--zugang', `bubw1:${made.code}:${secret}`);
  check(connected.ok && connected.out.includes('Probeklasse'), `verbinden (${connected.out.trim().split('\n')[0]})`);
  writeFileSync(join(dir, 'karten.json'), JSON.stringify({ pair: [{ vorderseite: '3 · 4', rueckseite: '12' }], cloze: [{ text: 'Der {{c1::Nenner}} steht unten.', zusatz: '' }] }));
  const built = run('bauen', '--karten', join(dir, 'karten.json'), '--name', 'Brüche KA 3', '--aus', join(dir, 'p.apkg'));
  check(built.ok && built.out.includes('2 Karten'), `bauen (${built.out.trim().split('\n').at(-1)})`);
  const until = new Date(Date.now() + 8 * 86_400_000).toISOString().slice(0, 10);
  const uploaded = run('hochladen', '--datei', join(dir, 'p.apkg'), '--name', 'Brüche KA 3', '--sichtbar-bis', until);
  check(uploaded.ok, `hochladen (${uploaded.out.trim()})`);
  const again = run('hochladen', '--datei', join(dir, 'p.apkg'), '--name', 'Brüche KA 3', '--sichtbar-bis', until);
  check(again.ok, 'erneutes Hochladen ersetzt dasselbe Paket');

  const seen = await post(path, { action: 'view', token: kid });
  const packs = seen.data.view.packs;
  check(packs.length === 1 && packs[0].until > Date.now() && seen.data.view.tools === undefined, 'Mitglied sieht genau ein Paket mit Ende, aber keine Zugänge');
  const file = await fetch(`${base}/pakete/${await shareId(packs[0].key)}`, { headers: { Origin: origin } });
  const sealed = new Uint8Array(await file.arrayBuffer());
  const base256 = await crypto.subtle.importKey('raw', Buffer.from(packs[0].key, 'base64url'), 'HKDF', false, ['deriveKey']);
  const aes = await crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: new TextEncoder().encode('brett-und-blatt/teilen/key') }, base256, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: sealed.slice(0, 12) }, aes, sealed.slice(12)));
  check(plain[0] === 0x50 && plain[1] === 0x4b, 'Mitglied holt das Paket und kann es entschlüsseln');

  await post(path, { action: 'toolRemove', token: lead, id: added.data.view.tools[0].id });
  const gone = run('liste');
  check(!gone.ok && gone.out.includes('nicht (mehr)'), 'widerrufener Zugang wird abgewiesen');
  const wrongPut = await fetch(`${base}/werkzeug/klassen/${encodeURIComponent(made.code)}/paket/${'0'.repeat(32)}`, { method: 'PUT', headers: { Authorization: `Bearer ${secret}`, 'X-Geheimnis': secret }, body: 'x'.repeat(40) });
  check(wrongPut.status === 403, 'widerrufener Zugang darf nichts hochladen');
  await post(path, { action: 'dissolve', token: lead });
} finally {
  rmSync(dir, { recursive: true, force: true });
}
console.log(failures ? `${failures} Fehler` : 'alles gut');
process.exit(failures ? 1 : 0);
