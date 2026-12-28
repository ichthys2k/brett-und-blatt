/**
 * Rauchtest gegen den laufenden Spieleserver: Gruppenstand des Aufbauspiels (#2577) mit zwei nachgebauten Geräten.
 * Anlegen, einladen, sichern, doppelt senden, gleichzeitig sichern, herausnehmen, verlassen; dazu die Zeiten für einen großen Stand.
 * Aufruf: node apps/server/scripts/gruppe.mjs [Adresse] [--aus]
 * `--aus`: Der Server läuft ohne den Schalter `aufbau-gruppen` (`wrangler dev --var FREIGABEN:`); dann muss alles gesperrt sein.
 */
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const { createServer } = await import(createRequire(import.meta.url).resolve('vite', { paths: [`${root}apps/web`] }));
const vite = await createServer({ root, configFile: false, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true } });
const { createWorksite, changedEntries, loadWorksite, openPit, saveWorksite } = await vite.ssrLoadModule('/packages/werkort/src/index.ts');
const { TILE_CELLS, freezeGround } = await vite.ssrLoadModule('/packages/gelaende/src/index.ts');
await vite.close();

const base = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'http://127.0.0.1:8787';
const WORLD = { ground: 1, strata: 1 };
let failed = 0;
const check = (what, ok, extra = '') => {
  console.log(`${ok ? '✓' : '✗'} ${what}${ok ? '' : ` ${JSON.stringify(extra)}`}`);
  if (!ok) failed++;
};
const token = () => crypto.randomUUID().replaceAll('-', '');
const post = async (path, body, origin = 'http://localhost:5173') => {
  const response = await fetch(`${base}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body: JSON.stringify(body) });
  return { status: response.status, body: await response.json().catch(() => null) };
};
const A = token();
const B = token();

if (process.argv.includes('--aus')) {
  const id = token();
  check('Anlegen gesperrt', (await post('/gruppen', { key: A, name: 'Mia' })).status === 403);
  for (const action of ['view', 'join', 'siteLoad', 'siteSave']) check(`${action} gesperrt`, (await post(`/gruppen/${id}`, { key: A, action })).status === 403);
  for (const action of ['leave', 'siteDelete']) check(`${action} bleibt möglich`, (await post(`/gruppen/${id}`, { key: A, action })).status === 404);
  process.exit(failed ? 1 : 0);
}

/** Ein Gebiet von 512 × 512 m mit rund 5.000 abgegrabenen Punkten. */
function big(id) {
  const region = { id: 'grube', layer: 'group', owner: id, tx: 0, tz: 0, tw: 8, th: 8 };
  const ground = freezeGround(region, (x, z) => 60 + Math.sin(x / 40) * 8 + Math.cos(z / 30) * 6);
  const columns = [];
  for (let j = 60; j < 131; j++) for (let i = 60; i < 131; i++) {
    const index = j * 8 * TILE_CELLS + i;
    columns.push([index, { firm: ground.cm[index] - 150, loose: [[1, 40]] }]);
  }
  return { ...createWorksite(id), pits: [{ ...openPit(region, ground, WORLD), columns, sliding: columns.slice(0, 500).map(([n]) => n) }] };
}

const made = await post('/gruppen', { key: A, name: 'Mia' });
check('Gruppe angelegt', made.status === 201 && /^[0-9a-f]{32}$/.test(made.body.id), made);
const path = `/gruppen/${made.body.id}`;
const act = (key, action, more = {}) => post(path, { key, action, ...more });
const me = made.body.group.you;
check('Fremde Seite abgewiesen', (await post(path, { key: A, action: 'view' }, 'https://example.org')).status === 403);
check('Fremder Schlüssel erfährt nichts', (await act(B, 'view')).status === 404);
const { invite } = (await act(A, 'invite')).body;
const joined = await act(B, 'join', { name: 'Ben', invite });
check('Beitritt mit Link', joined.status === 200 && joined.body.group.members.length === 2, joined);
const other = joined.body.group.you;

const start = big('werkort-a');
const first = { site: me, base: null, save: token(), put: saveWorksite(start), remove: [] };
let t = performance.now();
const saved = await act(A, 'siteSave', first);
console.log(`  erste Sicherung ${Math.round(performance.now() - t)} ms, ${Math.round(JSON.stringify(first).length / 1024)} KB`);
check('Großer Stand gesichert', saved.status === 200, saved);
check('Doppelt gesendet zählt einmal', (await act(A, 'siteSave', first)).body.repeated === true);

const later = { ...start, revision: 1, pits: [{ ...start.pits[0], columns: start.pits[0].columns.slice(1) }] };
const diff = changedEntries(saveWorksite(start), saveWorksite(later));
t = performance.now();
const second = await act(A, 'siteSave', { site: me, base: 0, save: token(), put: Object.fromEntries(diff.put), remove: diff.remove });
console.log(`  zweite Sicherung ${Math.round(performance.now() - t)} ms, ${diff.put.length} Einträge`);
check('Änderung gesichert', second.body.revision === 1, second);
t = performance.now();
const loaded = await act(B, 'siteLoad', { site: me });
console.log(`  Laden ${Math.round(performance.now() - t)} ms`);
const read = loadWorksite(loaded.body.entries, WORLD);
check('Das andere Gerät bekommt genau diesen Stand', read.ok && JSON.stringify(saveWorksite(read.worksite)) === JSON.stringify(saveWorksite(later)));
check('Fremder Werkort ist geschützt', (await act(B, 'siteSave', { site: me, base: 1, save: token(), put: {}, remove: [] })).status === 403);

const shared = createWorksite('zusammen');
await act(A, 'siteSave', { site: 'gemeinsam', base: null, save: token(), put: saveWorksite(shared), remove: [] });
const race = await Promise.all([A, B, A, B].map((key) => act(key, 'siteSave', { site: 'gemeinsam', base: 0, save: token(), put: { kopf: saveWorksite({ ...shared, revision: 1 }).kopf }, remove: [] })));
check('Von vier gleichzeitigen Sicherungen gewinnt eine', race.map((r) => r.status).sort().join() === '200,409,409,409', race);

check('Herausnehmen', (await act(A, 'remove', { member: other })).body.group.members.length === 1);
check('Herausgenommen: keine Einsicht mehr', (await act(B, 'siteLoad', { site: me })).status === 403);
check('Verlassen', (await act(B, 'leave')).status === 200 && (await act(A, 'leave')).status === 200);
check('Danach ist die Gruppe weg', (await act(A, 'view')).status === 404);
process.exit(failed ? 1 : 0);
