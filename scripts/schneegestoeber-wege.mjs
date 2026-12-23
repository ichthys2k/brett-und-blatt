/*
 * Berechnet die Wege einer Geländekarte aus dem Höhenfeld (keine fremden Wegedaten): Zwischen je zwei Orten sucht
 * es auf einem 20-m-Raster die Linie mit sanftem Anstieg, glättet sie und schreibt `src/karten/<Karte>-wege.ts`.
 * Aufruf nach Änderungen an den Orten: node scripts/schneegestoeber-wege.mjs [uracher-kessel | achalm | lichtenstein]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL('..', import.meta.url));
const pkg = `${root}packages/worlds/schneegestoeber/`;
const { createServer } = await import(require.resolve('vite', { paths: [`${root}apps/web`] }));
const server = await createServer({ root, configFile: false, logLevel: 'error', server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true } });
const G = await server.ssrLoadModule('/packages/worlds/schneegestoeber/src/index.ts');
const map = G.mapById(process.argv[2] ?? 'uracher-kessel');

/** Je Karte: Datei, Name der Liste und Verbindungen zwischen Orten; Steigen verbinden Tal und Höhe. */
const PLANS = {
  'uracher-kessel': { file: 'urach-wege.ts', name: 'URACH_WEGE', links: [
    ['talmuehle', 'saegewerk'], ['saegewerk', 'bad-urach'], ['saegewerk', 'obstwiesen'], ['obstwiesen', 'wasserfall'], ['bad-urach', 'schmiede'],
    ['bad-urach', 'dreitaelereck'], ['bad-urach', 'flusswiesen'], ['flusswiesen', 'untere-muehle'], ['flusswiesen', 'grotte'], ['bad-urach', 'hoehle'],
    ['bad-urach', 'hohenurach'], ['wasserfall', 'hohenurach'], ['wasserfall', 'rutschenfelsen'], ['bad-urach', 'hof-am-trauf'], ['hof-am-trauf', 'albweiler'],
    ['rutschenfelsen', 'albweiler'], ['untere-muehle', 'albweiler'], ['saegewerk', 'nordhof'], ['schmiede', 'nordhof'], ['schmiede', 'kuppenhof'],
    ['dreitaelereck', 'kuppenhof'], ['hoehle', 'schafhof'], ['untere-muehle', 'schafhof'],
  ] },
  // Um die Burgreste und den Gasthof führt der Weg herum.
  achalm: { file: 'achalm-wege.ts', name: 'ACHALM_WEGE', avoid: ['burgrest', 'gasthof', 'pferch'], links: [
    ['wiesenhof', 'nordhuette'], ['obsthof', 'gipfel'], ['gasthof', 'gipfel'], ['gasthof', 'scheibengipfel'], ['gasthof', 'schafstall'], ['schafstall', 'weinberg'], ['weinberg', 'obsthof'], ['obsthof', 'eningen'],
    ['obsthof', 'obstwiesen'], ['obstwiesen', 'wiesenhof'], ['scheibengipfel', 'reutlingen'], ['schafstall', 'reutlingen'], ['weinberg', 'suedhof'], ['suedhof', 'eningen'],
    ['suedhof', 'reutlingen'], ['scheibengipfel', 'nordhuette'],
  ] },
  lichtenstein: { file: 'lichtenstein-wege.ts', name: 'LICHTENSTEIN_WEGE', avoid: ['schloss', 'burgrest', 'gasthof', 'pferch', 'hoehle', 'quelle'], links: [
    ['talmuehle', 'honau'], ['honau', 'olgahoehle'], ['olgahoehle', 'echazquelle'], ['echazquelle', 'steighuette'], ['steighuette', 'traifelberg'], ['echazquelle', 'forsthaus'], ['forsthaus', 'schloss'],
    ['schloss', 'alter-lichtenstein'], ['honau', 'waldhof'], ['honau', 'holzelfingen'], ['traifelberg', 'felsen'], ['felsen', 'holzelfingen'], ['felsen', 'schafstall'], ['holzelfingen', 'schafstall'],
    ['traifelberg', 'heidehof'], ['traifelberg', 'albhof'], ['heidehof', 'schafstall'], ['steighuette', 'suedweiler'], ['suedweiler', 'albhof'], ['suedweiler', 'heide'], ['heide', 'forsthaus'], ['alter-lichtenstein', 'suedweiler'],
    ['forsthaus', 'kuppe'], ['kuppe', 'heide'], ['kuppe', 'wiesenhof'], ['wiesenhof', 'forsthaus'], ['wiesenhof', 'waldhof'],
  ] },
};
const PLAN = PLANS[map?.id];
if (!PLAN) throw new Error('Unbekannte Karte');
await G.installRelief(map.relief, readFileSync(`${pkg}data/${map.relief}.bin`));

const STEP = 20;
const W = map.size / STEP;
const H = map.depth / STEP;
const X = (i) => (i + 0.5) * STEP - map.size / 2;
const Z = (j) => (j + 0.5) * STEP - map.depth / 2;
const height = new Float32Array(W * H);
const steep = new Float32Array(W * H);
for (let j = 0; j < H; j += 1) for (let i = 0; i < W; i += 1) {
  height[j * W + i] = G.heightAt(map, X(i), Z(j));
  steep[j * W + i] = Math.max(...[[0, 0], [8, 0], [-8, 0], [0, 8], [0, -8]].map(([a, b]) => G.slopeAt(map, X(i) + a, Z(j) + b).steep));
}
for (const b of PLAN.avoid ? G.buildingsOf(map).filter((q) => PLAN.avoid.includes(q.kit)) : []) {
  for (let j = 0; j < H; j += 1) for (let i = 0; i < W; i += 1) if (X(i) > b.x0 - 8 && X(i) < b.x1 + 8 && Z(j) > b.z0 - 8 && Z(j) < b.z1 + 8) steep[j * W + i] = 9;
}
const DIRS = [];
for (let a = -2; a <= 2; a += 1) for (let b = -2; b <= 2; b += 1) if ((a || b) && (Math.abs(a) === 1 || Math.abs(b) === 1 || Math.abs(a) + Math.abs(b) === 1)) DIRS.push([a, b]);
const used = new Uint8Array(W * H);

function route(a, b) {
  const cell = (p) => Math.floor((p.z + map.depth / 2) / STEP) * W + Math.floor((p.x + map.size / 2) / STEP);
  const [s, t] = [cell(a), cell(b)];
  const cost = new Float64Array(W * H).fill(Infinity);
  const from = new Int32Array(W * H).fill(-1);
  // Dijkstra mit Fächern zu 5 Kosteneinheiten: einfach und für ein Werkzeug schnell genug.
  const buckets = [[s]];
  cost[s] = 0;
  const done = new Uint8Array(W * H);
  for (let q = 0; q < buckets.length && !done[t]; q += 1) {
    for (let n = 0; n < (buckets[q]?.length ?? 0); n += 1) {
      const k = buckets[q][n];
      if (done[k]) continue;
      done[k] = 1;
      const i = k % W;
      const j = (k - i) / W;
      for (const [di, dj] of DIRS) {
        const [ni, nj] = [i + di, j + dj];
        if (ni < 1 || nj < 1 || ni >= W - 1 || nj >= H - 1) continue;
        const nk = nj * W + ni;
        if (steep[nk] > 0.62) continue;
        const d = Math.hypot(di, dj) * STEP;
        const slope = Math.abs(height[nk] - height[k]) / d;
        if (slope > 0.45) continue;
        const c = cost[k] + d * (1 + (slope / 0.11) ** 2) * (used[nk] ? 0.45 : 1);
        if (c < cost[nk]) {
          cost[nk] = c;
          from[nk] = k;
          (buckets[Math.floor(c / 5)] ??= []).push(nk);
        }
      }
    }
  }
  if (!done[t]) throw new Error(`kein Weg von ${a.id} nach ${b.id}`);
  let pts = [];
  for (let k = t; k >= 0; k = from[k]) {
    used[k] = 1;
    pts.push([X(k % W), Z(Math.floor(k / W))]);
  }
  pts.reverse();
  // Einmal glätten (Ecken abschneiden), dann Punkte weglassen, die fast auf der Geraden liegen.
  const smooth = [pts[0]];
  for (let i = 0; i + 1 < pts.length; i += 1) {
    const [p, q] = [pts[i], pts[i + 1]];
    smooth.push([p[0] * 0.75 + q[0] * 0.25, p[1] * 0.75 + q[1] * 0.25], [p[0] * 0.25 + q[0] * 0.75, p[1] * 0.25 + q[1] * 0.75]);
  }
  smooth.push(pts.at(-1));
  const thin = (list) => {
    if (list.length < 3) return list;
    const [p, q] = [list[0], list.at(-1)];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    let [far, at] = [0, 0];
    list.forEach(([x, z], i) => {
      const d = Math.abs((x - p[0]) * (q[1] - p[1]) - (z - p[1]) * (q[0] - p[0])) / l;
      if (d > far) [far, at] = [d, i];
    });
    return far < 2.5 ? [p, q] : [...thin(list.slice(0, at + 1)).slice(0, -1), ...thin(list.slice(at))];
  };
  return thin(smooth).flatMap(([x, z]) => [Math.round(x), Math.round(z)]);
}

const place = (id) => map.places.find((p) => p.id === id);
const ways = PLAN.links.map(([a, b]) => {
  const way = route(place(a), place(b));
  let [len, top] = [0, 0];
  for (let i = 0; i + 3 < way.length; i += 2) {
    const l = Math.hypot(way[i + 2] - way[i], way[i + 3] - way[i + 1]);
    len += l;
    if (l > 0) top = Math.max(top, Math.abs(G.heightAt(map, way[i + 2], way[i + 3]) - G.heightAt(map, way[i], way[i + 1])) / l);
  }
  console.log(`${a} – ${b}: ${Math.round(len)} m, größte Steigung ${Math.round(top * 100)} %`);
  return way;
});
writeFileSync(`${pkg}src/karten/${PLAN.file}`, `/* Erzeugt von \`scripts/schneegestoeber-wege.mjs\` aus dem Höhenfeld; nicht von Hand ändern. */\nexport const ${PLAN.name}: readonly (readonly number[])[] = [\n${ways.map((w) => `  [${w.join(', ')}],`).join('\n')}\n];\n`);
for (const p of map.places) {
  let worst = 0;
  for (let a = 0; a < 6.3; a += 0.3) for (let r = 0; r <= p.r; r += p.r / 4) worst = Math.max(worst, G.slopeAt(map, p.x + Math.cos(a) * r, p.z + Math.sin(a) * r).steep);
  console.log(`${p.name}: Höhe ${G.heightAt(map, p.x, p.z).toFixed(0)} m, Mitte ${G.slopeAt(map, p.x, p.z).steep.toFixed(2)}, steilste Stelle ${worst.toFixed(2)}`);
}
for (const c of map.campfires) console.log(`Feuer ${c.x}/${c.z}: Steigung ${G.slopeAt(map, c.x, c.z).steep.toFixed(2)}`);
await server.close();
