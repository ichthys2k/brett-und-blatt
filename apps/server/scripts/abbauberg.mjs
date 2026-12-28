/**
 * Rauchtest gegen den laufenden Spieleserver: gemeinsamer Abbauberg (#2577) mit mehreren nachgebauten Geräten, die gleichzeitig
 * graben, abbrechen und doppelt senden. Am Ende muss in den Beuteln genau das liegen, was dem Berg fehlt.
 * Aufruf: node apps/server/scripts/abbauberg.mjs [Adresse] [--aus]
 * Mit `OPERATOR_KEY` in der Umgebung (derselbe wie am Server) auch Stand und Zurücksetzen; das setzt den Schieferberg zurück.
 * `--aus`: Der Server läuft ohne den Schalter `abbauberge` (`wrangler dev --var FREIGABEN:`); dann muss das Graben gesperrt sein.
 */
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const { createServer } = await import(createRequire(import.meta.url).resolve('vite', { paths: [`${root}apps/web`] }));
const vite = await createServer({ root, configFile: false, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true } });
const { RemoteMine, mineRegion } = await vite.ssrLoadModule('/packages/abbauberg/src/index.ts');
const { createWorksite, creditDug } = await vite.ssrLoadModule('/packages/werkort/src/index.ts');
const { sharedMine } = await vite.ssrLoadModule('/packages/worlds/mutschelbach/src/abbauberge.ts');
await vite.close();

const base = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'http://127.0.0.1:8787';
const ORIGIN = 'http://localhost:5173';
const ID = 'schieferberg';
const spec = sharedMine(ID);
const area = mineRegion(spec);
const url = `${base}/abbauberge/${ID}`;
let failed = 0;
const check = (what, ok, extra = '') => {
  console.log(`${ok ? '✓' : '✗'} ${what}${ok ? '' : ` ${JSON.stringify(extra)}`}`);
  if (!ok) failed++;
};
const token = () => crypto.randomUUID().replaceAll('-', '');
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const until = async (ok, ms = 8000) => {
  for (const end = Date.now() + ms; Date.now() < end; await pause(20)) if (ok()) return true;
  return ok();
};
const post = async (path, body, headers = {}) => {
  const response = await fetch(`${base}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: ORIGIN, ...headers }, body: JSON.stringify(body) });
  return { status: response.status, body: await response.json().catch(() => null) };
};
const sum = (tally) => tally.reduce((n, [, units]) => n + units, 0);

if (process.argv.includes('--aus')) {
  check('Graben gesperrt', (await fetch(url, { headers: { Origin: ORIGIN } })).status === 403);
  check('Konto löschen bleibt möglich', (await post(`/abbauberge/${ID}`, { action: 'forget', key: token() })).status === 200);
  process.exit(failed ? 1 : 0);
}

/** Ein Gerät mit Beutel; `bytes` zählt, was der Server schickt. */
class Device {
  key = token();
  worksite = createWorksite('werkort');
  mine = new RemoteMine(spec, { cm: () => 0, surface: () => null, revision: () => 0 });
  bytes = 0;
  first = 0;
  refused = [];
  delays = [];
  sentAt = 0;

  async connect() {
    const socket = new WebSocket(url.replace(/^http/, 'ws'), { headers: { Origin: ORIGIN } });
    this.socket = socket;
    await new Promise((open, fail) => {
      socket.onopen = open;
      socket.onerror = fail;
    });
    let greeted = false;
    socket.onmessage = ({ data }) => {
      if (this.socket !== socket) return;
      this.bytes += data.length;
      const m = JSON.parse(data);
      if (m.t === 'berg') {
        greeted = true;
        this.first ||= data.length;
      }
      if (m.t === 'stich') this.delays.push(performance.now() - this.sentAt);
      const { account, refused, send } = this.mine.receive(m);
      if (account) this.worksite = creditDug(this.worksite, account);
      if (refused) this.refused.push(refused);
      if (send) this.send(send);
    };
    this.send({ t: 'hallo', key: this.key });
    if (!(await until(() => greeted))) throw new Error('Keine Antwort auf hallo');
  }

  send(m) {
    this.sentAt = performance.now();
    this.socket.send(JSON.stringify(m));
  }

  drop() {
    this.socket.close();
    this.socket = null;
  }

  dig(i, j, more = {}) {
    const m = this.mine.dig({ i, j, power: 40, room: 1000, ...more });
    if (m) this.send(m);
    return m;
  }

  get bag() {
    return sum(this.worksite.bag.materials);
  }
}

check('Fremde Seite abgewiesen', (await fetch(url, { headers: { Origin: 'https://example.org' } })).status === 403);
check('Unbekannter Berg', (await fetch(`${base}/abbauberge/achalm`, { headers: { Origin: ORIGIN } })).status === 404);

const devices = Array.from({ length: 6 }, () => new Device());
await Promise.all(devices.map((d) => d.connect()));
const before = devices[0].mine.left;
check('Alle sehen denselben Berg', devices.every((d) => d.mine.left === before && before <= d.mine.full), devices.map((d) => d.mine.left));

const mid = { i: (area.tx + area.tw / 2) * 32, j: (area.tz + area.th / 2) * 32 };
await Promise.all(devices.map(async (d, n) => {
  for (let k = 0; k < 40; k++) {
    const sent = d.dig(mid.i + ((n + k) % 7) * 2, mid.j + (k % 5) * 2);
    if (sent && k % 9 === n) d.send(sent);
    if (k % 13 === n + 3) {
      d.drop();
      await pause(k * 5);
      await d.connect();
    }
    await until(() => !d.mine.waiting);
  }
}));
check('Jeder hat etwas gegraben', devices.every((d) => d.bag > 0), devices.map((d) => d.bag));
await until(() => devices.every((d) => before - d.mine.left === devices.reduce((n, o) => n + o.bag, 0)));
const dug = devices.reduce((n, d) => n + d.bag, 0);
check('In den Beuteln liegt genau, was dem Berg fehlt', devices.every((d) => before - d.mine.left === dug), { dug, gone: devices.map((d) => before - d.mine.left) });
const fresh = new Device();
await fresh.connect();
let last = -1;
await until(() => {
  const now = devices.reduce((n, d) => n + d.bytes, 0);
  const still = now === last;
  last = now;
  return still;
});
await pause(1000);
const late = new Device();
await late.connect();
const heights = (d) => {
  const all = [];
  for (let j = area.tz * 32; j < (area.tz + area.th) * 32; j++) for (let i = area.tx * 32; i < (area.tx + area.tw) * 32; i++) all.push(d.mine.cm(i, j));
  return all.join();
};
check('Mitgelaufene und neue Geräte sehen dieselben Höhen', [...devices, fresh].every((d) => heights(d) === heights(late)));
const delays = devices.flatMap((d) => d.delays).sort((a, b) => a - b);
console.log(`  Antwort im Mittel ${Math.round(delays[delays.length >> 1])} ms, langsamste 5 % ab ${Math.round(delays[Math.floor(delays.length * 0.95)])} ms; Berg ${Math.round(late.first / 1024)} KB beim Ankommen`);

const greedy = new Device();
await greedy.connect();
greedy.mine.receive = () => ({ account: null, refused: null, send: null });
let answers = 0;
let tempo = 0;
greedy.socket.addEventListener('message', ({ data }) => {
  const m = JSON.parse(data);
  if (m.t === 'stich') {
    answers++;
    if (m.refused === 'tempo') tempo++;
    seq = (m.account?.seq ?? 0) + 1;
  }
});
let seq = 1;
for (const end = Date.now() + 6000; Date.now() < end; await pause(50)) greedy.send({ t: 'stich', seq, i: mid.i, j: mid.j, power: 40, room: 1000 });
check('Wer schneller sendet, gräbt nicht schneller', seq - 1 <= 33, { seq, answers, tempo });

const total = (d) => d.bag;
const [a] = devices;
const had = total(a);
check('Eigenes Konto löschen', (await post(`/abbauberge/${ID}`, { action: 'forget', key: a.key })).status === 200);
a.dig(mid.i, mid.j);
await until(() => !a.mine.waiting);
a.dig(mid.i, mid.j);
await until(() => !a.mine.waiting);
check('Danach geht es mit neuem Konto weiter, der Beutel bleibt', total(a) > had, { had, now: total(a), refused: a.refused });

const operator = process.env.OPERATOR_KEY;
const manage = (action, key = operator) => post(`/betreiber/abbauberge/${ID}`, { action }, { Authorization: `Bearer ${key}` });
if (operator) {
  check('Falscher Betreiberschlüssel', (await manage('zuruecksetzen', 'falsch')).status === 401);
  const state = await manage('stand');
  check('Betreiber sieht den Stand', state.status === 200 && state.body.uebrig < a.mine.full && state.body.konten >= 6, state);
  const bag = total(a);
  check('Betreiber setzt zurück', (await manage('zuruecksetzen')).body.uebrig === a.mine.full);
  check('Alle sehen den vollen Berg, die Beutel bleiben', (await until(() => devices.every((d) => d.mine.left === d.mine.full))) && total(a) === bag);
  a.dig(mid.i, mid.j);
  await until(() => !a.mine.waiting);
  check('Danach wird weiter gutgeschrieben', total(a) > bag);
}
process.exit(failed ? 1 : 0);
