/*
 * Karten für den Lernstoff erzeugen (Erdkunde, #2006): liest Natural Earth (gemeinfrei) und schreibt
 *   packages/engine/src/geo/data/<grundkarte>.ts   Pfade und Namen (nachgeladen, nie im Start-Bundle), dazu `-tafeln.ts` mit Zonen und Ankern
 *   packages/engine/src/geo/catalog.ts             kleine Übersicht: Ausschnitte, Kennungen, Tafeln (immer dabei)
 *   content/erdkunde/bildzonen/<datei>.txt         Bildzonen-Pakete
 *   docs/spiele/werkzeuge-karten.md                nur der Block zwischen den Marken „KENNUNGEN“
 *
 * Aufruf:  node scripts/karten/erzeugen.mjs [--roh <Ordner>] [--laden]
 *   --roh    Ordner der Rohdaten (Standard /tmp/natural-earth-5.1.2), nie im Repo
 *   --laden  fehlende Rohdaten von GitHub holen (nvkelso/natural-earth-vector, Marke v5.1.2; etwa 90 MB)
 * Was gezeigt wird, steht in `karten.mjs`, die Rechnung in `geometrie.mjs`. Am Ende prüft das Skript Hauptstädte und Beschriftungspunkte
 * der Quelle gegen die fertigen Flächen und Trefferzonen und bricht bei einer Abweichung ab.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASES, BOARDS, CAPITALS, CITIES_DE, CITIES_GB, DISPUTED, HILLS, NAMES, RANGES, RIVER_SOUTH, RIVERS, SEAS, ALPS_NORTH } from './karten.mjs';
import { bbox, clipHalf, clipRect, corridor, equalEarth, hull, insideRing, insideRings, laea, pole, ringArea, ringDistance, simplifyLine, simplifyRing, simplifyTopology } from './geometrie.mjs';

const VERSION = '5.1.2';
const SOURCE = `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v${VERSION}/geojson/`;
const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const argv = process.argv.slice(2);
const RAW = argv.includes('--roh') ? resolve(argv[argv.indexOf('--roh') + 1]) : `/tmp/natural-earth-${VERSION}`;
/** Breite jeder Karte in Zeicheneinheiten (wie die übrigen Bildtafeln). */
const W = 340;
/** Mindestabstand der Nummern: 44 px bei 320 px Bildbreite, mit etwas Luft. */
const GAP = (44 * W) / 320 + 0.6;

async function load(name) {
  const file = resolve(RAW, `${name}.geojson`);
  if (!existsSync(file)) {
    if (!argv.includes('--laden')) throw new Error(`${file} fehlt – mit --laden holen oder --roh angeben`);
    mkdirSync(RAW, { recursive: true });
    const res = await fetch(`${SOURCE}${name}.geojson`);
    if (!res.ok) throw new Error(`${name}: ${res.status}`);
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  return JSON.parse(readFileSync(file, 'utf8')).features.filter((f) => f.geometry);
}
const [countries, provinces, units, riversMain, riversEurope, lakes, regions, marine, places] = await Promise.all(
  // `_deu`: Staatsgrenzen nach deutscher Sicht (Krim zur Ukraine, Golan zu Syrien, Zypern ungeteilt …)
  ['ne_10m_admin_0_countries_deu', 'ne_10m_admin_1_states_provinces', 'ne_10m_admin_0_map_units', 'ne_10m_rivers_lake_centerlines', 'ne_10m_rivers_europe', 'ne_50m_lakes', 'ne_10m_geography_regions_polys', 'ne_10m_geography_marine_polys', 'ne_10m_populated_places'].map(load),
);
const riverFiles = { ne_10m_rivers_lake_centerlines: riversMain, ne_10m_rivers_europe: riversEurope };
const ringsOf = (g) => (g.type === 'Polygon' ? g.coordinates : g.coordinates.flat()).map((r) => r.slice(0, -1).map(([x, y]) => [x, y]));
const linesOf = (g) => (g.type === 'LineString' ? [g.coordinates] : g.coordinates);

// ------------------------------------------------------------- Ebenen

const iso = (f) => f.properties.ISO_A2_EH;
const countryId = (f) => (DISPUTED.has(f.properties.ADM0_A3) || !/^[A-Z]{2}$/.test(iso(f)) ? `_${f.properties.ADM0_A3}` : iso(f));
const names = new Map(); // Ebene:Kennung → Name
const name = (layer, id, value) => names.set(`${layer}:${id}`, value);

/** Russland am Ural geteilt: Länge der Grenze je Breite (Ural-Kamm, im Süden der Fluss Ural). */
const URAL = [[41, 58.6], [51.2, 58.6], [53, 58.9], [55, 59.2], [57, 59.8], [59, 59.3], [61, 59.2], [63, 59.5], [65, 62], [67, 65.5], [68.5, 66.5], [70, 66], [70.6, 69], [90, 69]];
const uralLon = (lat) => { const i = Math.max(1, URAL.findIndex(([l]) => l >= lat)); const [[a, x], [b, y]] = [URAL[i - 1], URAL[i]]; return x + ((lat - a) / (b - a)) * (y - x); };
function splitUral(ring) {
  // An der Grenze begradigt: jede Kante höchstens 0,5° lang, dann ist die Teilung nach Länge − Grenze eine Halbebene.
  if (ring.every(([lon]) => lon < 0)) return { west: [], east: [ring] };
  const dense = ring.flatMap((p, i) => { const q = ring[(i + 1) % ring.length]; const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.5)); return Array.from({ length: n }, (_, k) => [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]); });
  const flat = dense.map(([lon, lat]) => [lon - uralLon(lat), lat]);
  const back = (r) => { const d = r.flatMap((p, i) => { const q = r[(i + 1) % r.length]; const n = p[0] === 0 && q[0] === 0 ? Math.ceil(Math.abs(q[1] - p[1]) / 0.5) || 1 : 1; return Array.from({ length: n }, (_, k) => [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]); }); return d.map(([x, lat]) => [x + uralLon(lat), lat]); };
  const [w, e] = [clipHalf(flat, (p) => -p[0]), clipHalf(flat, (p) => p[0])];
  return { west: w.length > 2 ? [back(w)] : [], east: e.length > 2 ? [back(e)] : [] };
}
const CONTINENT = { Europe: 'europa', Asia: 'asien', Africa: 'afrika', 'North America': 'nordamerika', 'South America': 'suedamerika', Oceania: 'australien', Antarctica: 'antarktis' };
const CONTINENT_NAMES = { europa: 'Europa', asien: 'Asien', afrika: 'Afrika', nordamerika: 'Nordamerika', suedamerika: 'Südamerika', australien: 'Australien (und Ozeanien)', antarktis: 'Antarktis' };
/** Teile eines Staates auf einem anderen Kontinent als sein Hauptland. */
function continentOf(f, ring) {
  const [lon, lat] = [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length];
  const a3 = f.properties.ADM0_A3;
  if (['FRA', 'NLD'].includes(a3) && lon < -30) return lat < 7 ? 'suedamerika' : 'nordamerika';
  if (a3 === 'FRA' && lat < 0) return 'afrika';
  if (a3 === 'USA' && lat < 25 && lon < -140) return 'australien';
  if (a3 === 'TUR' && lon < 28.5 && lat > 40.3) return 'europa';
  if (a3 === 'ESP' && lat < 30) return 'afrika';
  return CONTINENT[f.properties.CONTINENT] ?? null;
}

function push(map, id, rings) { if (rings.length) (map.get(id) ?? map.set(id, []).get(id)).push(...rings); }

/** Rohflächen einer Ebene: Kennung → Ringe in Grad. Kennungen mit „_“ sind nur Untergrund. */
function layerAreas(layer) {
  const out = new Map();
  const ground = (skip) => { for (const f of countries) if (!skip.includes(f.properties.ADM0_A3)) push(out, `_${f.properties.ADM0_A3}`, ringsOf(f.geometry)); };
  if (layer === 'laender' || layer === 'usa') {
    const a3 = layer === 'usa' ? 'USA' : 'DEU';
    for (const f of provinces.filter((p) => p.properties.adm0_a3 === a3)) {
      const code = f.properties.iso_3166_2;
      push(out, code.slice(3), ringsOf(f.geometry));
      name(layer, code.slice(3), NAMES[code] ?? f.properties.name_de);
    }
    if (layer === 'laender') ground(['DEU']);
  } else if (layer === 'britisch') {
    for (const f of units.filter((u) => ['ENG', 'SCT', 'WLS', 'NIR', 'IRL'].includes(u.properties.GU_A3))) {
      push(out, f.properties.GU_A3, ringsOf(f.geometry));
      name(layer, f.properties.GU_A3, f.properties.NAME_DE);
    }
    ground(['GBR', 'IRL']);
  } else {
    for (const f of countries) {
      const id = countryId(f);
      push(out, id, ringsOf(f.geometry));
      if (id[0] !== '_') name(layer, id, NAMES[id] ?? f.properties.NAME_DE);
    }
  }
  return out;
}
function continentAreas() {
  const out = new Map();
  for (const f of countries)
    for (const ring of ringsOf(f.geometry)) {
      if (f.properties.ADM0_A3 === 'RUS') { const { west, east } = splitUral(ring); push(out, 'europa', west); push(out, 'asien', east); continue; }
      const id = continentOf(f, ring);
      if (id) push(out, id, [ring]);
    }
  return out;
}

/** Welt mit Mittelmeridian 11° O: der Schnitt liegt bei 169° W (Beringstraße); was westlich davon liegt, wandert ans rechte Ende. */
const cutWorld = (map) => new Map([...map].map(([id, rings]) => [id, rings.flatMap((ring) => {
  if (ring.every((p) => p[0] >= -169)) return [ring];
  if (ring.every((p) => p[0] <= -169)) return [ring.map(([x, y]) => [x + 360, y])];
  return [clipHalf(ring, (p) => p[0] + 169), clipHalf(ring, (p) => -169 - p[0]).map(([x, y]) => [x + 360, y])].filter((r) => r.length > 2);
})]));

/** USA: Alaska und Hawaii in eigenem Maßstab unten links. */
function usaProject(main) {
  const [ak, hi] = [laea(-152, 63), laea(-157.5, 20.8)];
  return (p) => {
    if (p[1] > 51 && (p[0] < -129.9 || p[0] > 170)) { const [x, y] = ak(p); return [x * 0.33 - 1850, y * 0.33 + 1390]; }
    if (p[1] < 24 && p[0] < -150) { const [x, y] = hi(p); return [x * 0.9 - 1010, y * 0.9 + 1500]; }
    return main(p);
  };
}

// ------------------------------------------------------------- eine Grundkarte rechnen

let checks = 0;
const problems = [];
const fmt = (n) => String(Math.round(n * 1000) / 1000).replace(/^(-?)0\./, '$1.');
const round = (p) => [Math.round(p[0]), Math.round(p[1])];
/** Kurzer Pfad mit ganzen Zahlen: „M12 34l5-6 7 8z“. */
function pathOf(rings, closed) {
  let out = '';
  for (const ring of rings) {
    const pts = ring.map(round).filter((p, i, a) => i === 0 || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1]);
    if (closed && pts.length > 1 && pts[0][0] === pts.at(-1)[0] && pts[0][1] === pts.at(-1)[1]) pts.pop();
    if (pts.length < (closed ? 3 : 2)) continue;
    let nums = '';
    for (let i = 1; i < pts.length; i++) for (const k of [0, 1]) { const d = pts[i][k] - pts[i - 1][k]; nums += (nums && d >= 0 ? ' ' : '') + d; }
    out += `M${pts[0][0]} ${pts[0][1]}l${nums}${closed ? 'z' : ''}`;
  }
  return out;
}

/** Verbindet die Teilstücke eines Flusses zum längsten Linienzug (für die Trefferzone). */
function chain(parts) {
  const len = (l) => l.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) : 0), 0);
  const rest = parts.slice().sort((a, b) => len(b) - len(a));
  let line = rest.shift().slice();
  for (;;) {
    let best = null;
    rest.forEach((l, i) => { for (const [end, rev] of [['tail', false], ['tail', true], ['head', false], ['head', true]]) {
      const seg = rev ? l.slice().reverse() : l;
      const d = end === 'tail' ? Math.hypot(line.at(-1)[0] - seg[0][0], line.at(-1)[1] - seg[0][1]) : Math.hypot(line[0][0] - seg.at(-1)[0], line[0][1] - seg.at(-1)[1]);
      if (!best || d < best.d) best = { d, i, seg, end };
    } });
    if (!best || best.d > 90) return line;
    rest.splice(best.i, 1);
    line = best.end === 'tail' ? [...line, ...best.seg] : [...best.seg, ...line];
  }
}

function buildBase(baseName, def) {
  const [kind, ...args] = def.project;
  let project = kind === 'laea' ? laea(...args) : equalEarth(...args);
  if (baseName === 'usa') project = usaProject(project);
  const world = kind === 'equalEarth';
  const windows = {};
  for (const [v, { corners }] of Object.entries(def.views)) windows[v] = bbox(corners.map(project));
  const all = bbox(Object.values(windows).flatMap(([a, b, c, d]) => [[a, b], [c, d]]));
  const pad = (all[2] - all[0]) * 0.02;
  const rect = [all[0] - pad, all[1] - pad, all[2] + pad, all[3] + pad];
  const G = (p) => [(p[0] - all[0]) / def.grid, (p[1] - all[1]) / def.grid];

  /** Nur Ringe in der Nähe der Karte rechnen (die Projektion verzerrt am Gegenpol). */
  const reach = (map) => { if (world) return cutWorld(map); const m = new Map(); for (const [id, rings] of map) { const r = rings.filter((ring) => { const b = bbox(ring.filter((_, i) => i % 5 === 0 || i === ring.length - 1).map(project)); return b[2] > rect[0] && b[0] < rect[2] && b[3] > rect[1] && b[1] < rect[3]; }); if (r.length) m.set(id, r); } return m; };
  const areaRings = (map, tol = def.tolerance) => {
    const simple = simplifyTopology(reach(map), project, tol);
    const out = new Map();
    for (const [id, rings] of simple) {
      const big = Math.max(...rings.map((r) => Math.abs(ringArea(r))));
      const kept = rings.filter((r) => { const a = Math.abs(ringArea(r)); return a >= def.island || (a === big && id[0] !== '_'); }).map((r) => (world ? r : clipRect(r, rect))).filter((r) => r.length > 2);
      if (kept.length) out.set(id, kept);
    }
    return out;
  };

  const areas = areaRings(layerAreas(def.layer));
  // Ganz kleine Staaten kann die Vereinfachung verschlucken: ihre Lage bleibt als Punkt erhalten.
  const dots = new Map();
  for (const f of def.layer === 'staaten' || world ? countries : []) {
    const id = countryId(f);
    if (id[0] === '_' ) continue;
    const p = project([f.properties.LABEL_X, f.properties.LABEL_Y]);
    if (!areas.has(id) && p[0] > rect[0] && p[0] < rect[2] && p[1] > rect[1] && p[1] < rect[3]) dots.set(id, p);
  }
  const themes = new Map(); // Kennung → { kind: 'sea'|'range'|'river'|'city', rings|lines|at }
  const put = (id, label, value) => { themes.set(id, value); name(def.layer, id, label); };

  if (world) for (const [id, rings] of areaRings(continentAreas())) put(id, CONTINENT_NAMES[id], { kind: 'land', rings });
  if (baseName === 'deutschland' || baseName === 'europa') {
    for (const [id, [label, ...src]] of Object.entries(RIVERS)) {
      const lines = src.flatMap(([file, ...n]) => riverFiles[file].filter((f) => n.includes(f.properties.name)).flatMap((f) => linesOf(f.geometry))).filter((l) => l.every(([x, y]) => x > -12 && x < 62 && y > 34 && y < 66)).map((l) => (RIVER_SOUTH[id] ? l.filter((p) => p[1] > RIVER_SOUTH[id]) : l)).filter((l) => l.length > 1).map((l) => simplifyLine(l.map(project), def.tolerance));
      if (!lines.length) throw new Error(`Fluss ${id} fehlt in der Quelle`);
      const near = lines.filter((l) => l.some(([x, y]) => x > rect[0] && x < rect[2] && y > rect[1] && y < rect[3]));
      if (near.length && (baseName === 'europa' || ['rhein', 'elbe', 'donau', 'weser', 'ems', 'oder', 'main', 'mosel', 'inn', 'neckar', 'isar', 'saale', 'spree'].includes(id))) put(id, label, { kind: 'river', lines: near });
    }
    for (const [id, [label, ...src]] of Object.entries(RANGES)) {
      if (baseName === 'deutschland' && id !== 'alpen') continue;
      const rings = src.flatMap((n) => { const f = regions.filter((r) => r.properties.NAME === n && r.properties.FEATURECLA === 'Range/mtn' || r.properties.NAME === n && n === 'Massif Central' || r.properties.NAME === n && n === 'Hardanger-vidda'); if (!f.length) throw new Error(`Gebirge ${n} fehlt`); return f.flatMap((r) => ringsOf(r.geometry)); });
      put(id, label, { kind: 'range', rings: (baseName === 'deutschland' ? [ALPS_NORTH] : rings).map((r) => clipRect(simplifyRing(r.map(project), def.tolerance * 2), rect)).filter((r) => r.length > 2) });
    }
  }
  if (baseName === 'deutschland')
    for (const [id, [label, lon, lat, a, b, deg]] of Object.entries(HILLS)) {
      const c = project([lon, lat]);
      const t = (-deg * Math.PI) / 180;
      put(id, label, { kind: 'range', rings: [Array.from({ length: 28 }, (_, i) => { const w = (i / 28) * 2 * Math.PI; const [x, y] = [a * Math.cos(w), b * Math.sin(w)]; return [c[0] + x * Math.cos(t) - y * Math.sin(t), c[1] + x * Math.sin(t) + y * Math.cos(t)]; })] });
    }
  if (baseName === 'europa' || world)
    for (const [id, [label, ...src]] of Object.entries(SEAS)) {
      if (world && !['atlantik', 'pazifik', 'indik'].includes(id)) continue;
      if (!world && ['pazifik', 'indik'].includes(id)) continue;
      const m = new Map([[id, src.flatMap((n) => { const f = marine.filter((r) => r.properties.name === n); if (!f.length) throw new Error(`Meer ${n} fehlt`); return f.flatMap((r) => ringsOf(r.geometry)); })]]);
      // Der Atlantik reicht weit aus der Europakarte: vor der Projektion auf die Umgebung begrenzen.
      if (!world) m.set(id, m.get(id).map((r) => clipRect(r, [-60, 25, 75, 80])).filter((r) => r.length > 2));
      const rings = (world ? [...simplifyTopology(cutWorld(m), project, def.tolerance).values()][0] : m.get(id).map((r) => clipRect(simplifyRing(r.map(project), def.tolerance), rect))).filter((r) => r.length > 2 && Math.abs(ringArea(r)) > def.island * 4);
      put(id, label, { kind: 'sea', rings });
    }
  const cityAt = (n, a3, capital) => {
    const hits = places.filter((f) => (capital ? f.properties.ADM0_A3 === a3 && /^Admin-0 capital$/.test(f.properties.FEATURECLA) : f.properties.NAME === n && f.properties.ADM0_A3 === a3)).sort((a, b) => b.properties.POP_MAX - a.properties.POP_MAX);
    if (!hits.length) throw new Error(`Stadt ${n} (${a3}) fehlt`);
    return [hits[0].properties.LONGITUDE, hits[0].properties.LATITUDE];
  };
  if (baseName === 'deutschland') for (const [id, [label, src]] of Object.entries(CITIES_DE)) put(id, label, { kind: 'city', at: project(cityAt(src, 'DEU')) });
  if (baseName === 'europa') for (const [id, [label, cc]] of Object.entries(CAPITALS)) put(id, label, { kind: 'city', at: project(cityAt(label, countries.find((f) => iso(f) === cc).properties.ADM0_A3, true)), country: cc });
  if (baseName === 'britischeinseln') for (const [id, [label, src, part]] of Object.entries(CITIES_GB)) put(id, label, { kind: 'city', at: project(cityAt(src, part === 'IRL' ? 'IRL' : 'GBR')), country: part });

  const lakeRings = lakes.flatMap((f) => ringsOf(f.geometry)).filter((r) => { const b = bbox(world ? r.map(([x, y]) => project([x < -169 ? x + 360 : x, y])) : r.map(project)); return b[2] > rect[0] && b[0] < rect[2] && b[3] > rect[1] && b[1] < rect[3]; }).map((r) => simplifyRing(r.map(project), def.tolerance)).filter((r) => r.length > 2 && Math.abs(ringArea(r)) > 1500 * def.grid ** 2).filter((r) => baseName !== 'usa' || r.every((p) => p[1] < 1200)).map((r) => (world ? r : clipRect(r, rect))).filter((r) => r.length > 2);

  // Mittelmeer: Die Quelle teilt es in Teilmeere (gezeichnet werden alle zusammen); als Trefferfläche dient ein grobes Vieleck.
  if (baseName === 'europa') {
    const outline = [[-5.4, 36], [-2, 36.9], [0, 38.7], [0.8, 41], [3.2, 42], [3.3, 43.4], [6.5, 43.3], [8.8, 44.5], [10.4, 43.6], [12.2, 41.9], [15.5, 40.2], [16, 38.6], [17, 39.6], [18.4, 40.2], [19.4, 40.4], [20.5, 38.5], [22, 36.7], [23, 36.4], [23.6, 38], [23, 40.3], [26, 40.8], [27, 38.5], [27.8, 36.9], [30.6, 36.8], [32.5, 36.1], [36, 36.8], [36, 34], [34.6, 31.5], [32, 31.1], [25, 31.5], [20, 30.8], [18, 30.4], [15.5, 32.2], [10.5, 33.8], [10.2, 37], [5, 36.8], [-2, 35.2], [-5.4, 35.8]];
    const parts = ['Mediterranean Sea', 'Ionian Sea', 'Balearic Sea', 'Sea of Crete', 'Alboran Sea', 'Tyrrhenian Sea', 'Ligurian Sea', 'Adriatic Sea', 'Aegean Sea', 'Golfe du Lion'];
    const rings = marine.filter((r) => parts.includes(r.properties.name)).flatMap((r) => ringsOf(r.geometry)).map((r) => clipRect(simplifyRing(r.map(project), def.tolerance), rect)).filter((r) => r.length > 2 && Math.abs(ringArea(r)) > def.island * 4);
    put('mittelmeer', 'Mittelmeer', { kind: 'sea', rings, hit: [clipRect(outline.map(project), rect)] });
  }

  // ------------------------------------------------------------- Ausschnitte und Tafeln
  const out = { views: {}, boards: {} };
  for (const [v, win] of Object.entries(windows)) {
    const s = W / (win[2] - win[0]);
    const h = Math.round((win[3] - win[1]) * s);
    const area = (rings) => rings.reduce((t, r) => t + Math.abs(ringArea(r)), 0);
    const inWin = ([x, y]) => x > win[0] && x < win[2] && y > win[1] && y < win[3];
    const ids = [];
    for (const [id, rings] of areas) {
      if (id[0] === '_') continue;
      const seen = area(rings.map((r) => clipRect(r, win)).filter((r) => r.length > 2));
      if (seen > 0.4 * area(rings) || seen * s * s > 900) ids.push(id);
    }
    for (const [id, at] of dots) if (inWin(at)) ids.push(id);
    ids.sort();
    for (const [id, t] of themes) {
      const len = (l) => l.reduce((n, p) => n + (inWin(p) ? 1 : 0), 0);
      const ok = t.kind === 'city' ? inWin(t.at) : t.kind === 'river' ? t.lines.reduce((n, l) => n + len(l), 0) > (baseName === 'deutschland' ? 0 : 0.15) * t.lines.reduce((n, l) => n + l.length, 0) : area(t.rings.map((r) => clipRect(r, win)).filter((r) => r.length > 2)) > (baseName === 'deutschland' ? 0 : 0.3 * area(t.rings));
      if (ok) ids.push(id);
    }
    const low = ids.map((i) => i.toLowerCase());
    const twice = low.filter((i, n) => low.indexOf(i) !== n);
    if (twice.length) throw new Error(`${v}: Kennung doppelt ${twice}`);
    const o = G([win[0], win[1]]);
    out.views[v] = { base: baseName, title: def.views[v].title, x: o[0], y: o[1], w: (win[2] - win[0]) / def.grid, h, ids };

    for (const [board, b] of Object.entries(BOARDS)) {
      if (b.view !== v) continue;
      const U = (p) => [(p[0] - win[0]) * s, (p[1] - win[1]) * s];
      const zones = b.zones.map((id) => zoneOf(id, b, U, h));
      const missing = b.zones.filter((id) => !ids.includes(id));
      if (missing.length) throw new Error(`${board}: Kennung nicht im Ausschnitt ${missing}`);
      const anchors = placeAnchors(board, zones, h);
      const parts = zones.map((z, i) => z.ring
        ? `{{c${i + 1}::image-occlusion:polygon:left=${fmt(Math.min(...z.ring.map((p) => p[0])) / W)}:top=${fmt(Math.min(...z.ring.map((p) => p[1])) / h)}:points=${z.ring.map(([x, y]) => `${fmt(x / W)},${fmt(y / h)}`).join(' ')}:oi=1}}`
        : `{{c${i + 1}::image-occlusion:ellipse:left=${fmt((z.at[0] - z.r) / W)}:top=${fmt((z.at[1] - z.r) / h)}:rx=${fmt(z.r / W)}:ry=${fmt(z.r / h)}:oi=1}}`);
      out.boards[board] = { zones: b.zones, occlusion: parts.join('<br>'), anchors: anchors.map(([x, y]) => [Number((x / W).toFixed(3)), Number((y / h).toFixed(3))]), ...targetsOf(zones, anchors, h) };
    }
  }

  function zoneOf(id, b, U, h) {
    const t = b.theme === 'staaten' ? undefined : themes.get(id);
    if (t?.kind === 'city') return { at: U(t.at), r: 9 };
    if (t?.kind === 'river') {
      const line = simplifyLine(chain(t.lines).map(U), 3).filter(([x, y]) => x > -20 && x < W + 20 && y > -20 && y < h + 20);
      const ring = clipRect(corridor(line, 6), [1, 1, W - 1, h - 1]);
      return { ring, line };
    }
    const src = t ? (t.hit ?? t.rings) : areas.get(id);
    if (!src) return { at: U(dots.get(id)), r: 10 };
    const seen = src.map((r) => clipRect(r.map(U), [1, 1, W - 1, h - 1])).filter((r) => r.length > 2).sort((x, y) => Math.abs(ringArea(y)) - Math.abs(ringArea(x)));
    let ring = seen[0];
    if (b.hull?.includes(id) || (baseName === 'usa' && id === 'HI')) ring = hull(seen.filter((r) => Math.abs(ringArea(r)) > 0.05 * Math.abs(ringArea(seen[0]))).flat());
    const mid = pole(ring);
    if (t?.kind !== 'range' && (mid.d < 5 || Math.abs(ringArea(ring)) < 230) && !(baseName === 'usa' && id === 'HI')) return { at: mid.p, r: 10 };
    let tol = 0.8;
    let thin = ring;
    while (thin.length > 24) { thin = simplifyRing(ring, tol); tol *= 1.25; }
    return { ring: thin };
  }
  return { out, areas, dots, themes, lakeRings, G, project, rect, windows };
}

/**
 * Nummern so setzen, dass je zwei mindestens 44 px (bei 320 px Breite) auseinanderliegen: möglichst mitten in der Zone, bei kleinen Zonen
 * darf die Nummer daneben stehen (die Karte zeichnet dann einen Strich zur Zone). Fester Zufall, damit das Ergebnis gleich bleibt.
 */
function placeAnchors(board, zones, h) {
  let seed = 7;
  const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  const ok = ([x, y]) => x >= 13 && x <= W - 13 && y >= 13 && y <= h - 13;
  const cands = zones.map((z) => {
    const list = [];
    // Bei Flüssen steht die Nummer möglichst in der Mitte und nicht neben einem anderen Fluss.
    const others = z.line ? zones.filter((o) => o !== z && o.line).map((o) => o.line) : [];
    const crowd = (p) => Math.max(0, 15 - Math.min(99, ...others.flatMap((l) => l.slice(1).map((q, i) => ringDistance([l[i], q], p))))) * 2;
    if (z.line) {
      const run = z.line.flatMap((p, i) => (i ? Array.from({ length: 6 }, (_, k) => { const q = z.line[i - 1]; return [q[0] + ((p[0] - q[0]) * k) / 6, q[1] + ((p[1] - q[1]) * k) / 6]; }) : [])).filter(ok);
      const total = run.reduce((t, p, i) => (i ? t + Math.hypot(p[0] - run[i - 1][0], p[1] - run[i - 1][1]) : 0), 0);
      let way = 0;
      run.forEach((p, i) => { if (i) way += Math.hypot(p[0] - run[i - 1][0], p[1] - run[i - 1][1]); list.push({ p, c: Math.abs(way / (total || 1) - 0.5) * 12 + crowd(p) }); });
    }
    const mid = z.at ?? (z.line ? list[Math.floor(list.length / 2)].p : pole(z.ring).p);
    if (z.ring && !z.line) {
      const [x0, y0, x1, y1] = bbox(z.ring);
      const deep = pole(z.ring).d;
      for (let i = 0; i <= 24; i++) for (let j = 0; j <= 24; j++) {
        const p = [x0 + ((x1 - x0) * i) / 24, y0 + ((y1 - y0) * j) / 24];
        if (insideRing(z.ring, p)) list.push({ p, c: Math.max(0, Math.min(12, deep) - ringDistance(z.ring, p)) * 1.5 + Math.hypot(p[0] - mid[0], p[1] - mid[1]) * 0.05 });
      }
      list.push({ p: mid, c: 0 });
    }
    const small = z.at || z.line || pole(z.ring).d < 16;
    if (z.at) list.push({ p: mid, c: 0 });
    if (small) for (let r = 18; r <= 62; r += 4) for (let a = 0; a < 24; a++) list.push({ p: [mid[0] + r * Math.cos((a * Math.PI) / 12), mid[1] + r * Math.sin((a * Math.PI) / 12)], c: 14 + r * 0.5 });
    const good = list.filter((c) => ok(c.p));
    if (!good.length) throw new Error(`${board}: keine Stelle für eine Nummer`);
    return good;
  });
  const cost = (pick, i, c) => { let t = c.c; pick.forEach((q, j) => { if (j !== i) { const d = Math.hypot(c.p[0] - q.p[0], c.p[1] - q.p[1]); if (d < GAP) t += 60 + (GAP - d) * 20; } }); return t; };
  let best = null;
  for (let run = 0; run < 60; run++) {
    const pick = cands.map((l) => (run ? l[Math.floor(rnd() * l.length)] : l.reduce((a, b) => (b.c < a.c ? b : a))));
    for (let turn = 0, moved = true; moved && turn < 40; turn++) {
      moved = false;
      cands.forEach((l, i) => { let now = cost(pick, i, pick[i]); for (const c of l) { const t = cost(pick, i, c); if (t < now - 1e-9) { pick[i] = c; now = t; moved = true; } } });
    }
    const total = pick.reduce((t, c) => t + c.c, 0) + pick.reduce((t, c, i) => t + (cost(pick, i, c) - c.c) * 10, 0);
    if (!best || total < best.total) best = { total, pick: pick.map((c) => c.p) };
  }
  best.pick.forEach((p, i) => best.pick.forEach((q, j) => { if (j > i && Math.hypot(p[0] - q[0], p[1] - q[1]) < GAP - 0.3) problems.push(`${board}: Nummern ${zones.length > i ? BOARDS[board].zones[i] : i} und ${BOARDS[board].zones[j]} zu nah (${Math.hypot(p[0] - q[0], p[1] - q[1]).toFixed(0)})`); }));
  return best.pick;
}

/** Steht eine Nummer neben ihrer Zone, führt eine Linie zu diesem Punkt der Zone (`targets` wie in `zoneBoards.ts`). */
function targetsOf(zones, anchors, h) {
  const targets = {};
  zones.forEach((z, i) => {
    const a = anchors[i];
    if (z.at ? Math.hypot(a[0] - z.at[0], a[1] - z.at[1]) < 1 : insideRing(z.ring, a)) return;
    const near = z.at ?? (z.line ?? [pole(z.ring).p]).filter(([x, y]) => x > 4 && x < W - 4 && y > 4 && y < h - 4).reduce((b, p) => (!b || Math.hypot(p[0] - a[0], p[1] - a[1]) < Math.hypot(b[0] - a[0], b[1] - a[1]) ? p : b), null);
    targets[i + 1] = [Number((near[0] / W).toFixed(3)), Number((near[1] / h).toFixed(3))];
  });
  return Object.keys(targets).length ? { targets } : {};
}

// ------------------------------------------------------------- Prüfung gegen die Quelle

function verify(baseName, def, r) {
  const { areas, themes, project, out, windows } = r;
  const inBoard = (board, id, p) => {
    const { zones, occlusion } = out.boards[board];
    const i = zones.indexOf(id);
    const part = occlusion.split('<br>')[i];
    const win = windows[BOARDS[board].view];
    const q = [(p[0] - win[0]) / (win[2] - win[0]), (p[1] - win[1]) / (win[3] - win[1])];
    const poly = /points=([^:]+)/.exec(part);
    return poly ? insideRing(poly[1].split(' ').map((s) => s.split(',').map(Number)), q) : null;
  };
  // Hauptstädte der Quelle liegen in der Fläche ihres Staates (bei Kleinstaaten und Inseln höchstens knapp daneben).
  if (def.layer === 'staaten' || def.layer === 'welt')
    for (const f of places.filter((x) => /^Admin-0 capital$/.test(x.properties.FEATURECLA))) {
      const c = countries.find((x) => x.properties.ADM0_A3 === f.properties.ADM0_A3);
      const id = c && countryId(c);
      if (!c || !areas.has(id) || id[0] === '_') continue;
      const lon = f.properties.LONGITUDE;
      const p = project([def.layer === 'welt' && lon < -169 ? lon + 360 : lon, f.properties.LATITUDE]);
      // Liegt die Hauptstadt auf einer Insel, die für diese Karte zu klein ist, gibt es nichts zu vergleichen.
      const home = ringsOf(c.geometry).find((g) => insideRing(g, [lon, f.properties.LATITUDE]));
      if (home && Math.abs(ringArea(home.map(project))) < def.island) continue;
      if (p[0] < r.rect[0] || p[0] > r.rect[2] || p[1] < r.rect[1] || p[1] > r.rect[3]) continue;
      checks++;
      const own = areas.get(id);
      const d = insideRings(own, p) ? 0 : Math.min(...own.map((g) => ringDistance(g, p)));
      if (d > def.tolerance * 2.5) problems.push(`${baseName}: ${f.properties.NAME} liegt ${d.toFixed(0)} km neben ${id}`);
      for (const [other, rings] of areas) if (other !== id && d === 0 && insideRings(rings, p) && Math.abs(ringArea(rings[0])) < Math.abs(ringArea(own[0]))) problems.push(`${baseName}: ${f.properties.NAME} liegt in ${other} statt ${id}`);
    }
  // Beschriftungspunkte der Quelle liegen in der Trefferzone der Tafel.
  for (const [board, b] of Object.entries(BOARDS)) {
    if (!out.boards[board] || b.theme !== 'staaten') continue;
    for (const id of b.zones) {
      const f = def.layer === 'laender' || def.layer === 'usa' ? provinces.find((x) => x.properties.iso_3166_2 === `${def.layer === 'usa' ? 'US' : 'DE'}-${id}`) : def.layer === 'britisch' ? units.find((x) => x.properties.GU_A3 === id) : countries.find((x) => iso(x) === id);
      const P = f.properties;
      const p = project([P.LABEL_X ?? P.longitude, P.LABEL_Y ?? P.latitude]);
      const win = windows[b.view];
      if (p[0] < win[0] || p[0] > win[2] || p[1] < win[1] || p[1] > win[3]) continue;
      checks++;
      if (inBoard(board, id, p) === false) problems.push(`${board}: Beschriftungspunkt von ${id} (${P.NAME_DE ?? P.name_de}) liegt nicht in der Zone`);
    }
  }
  for (const [id, t] of themes) if (t.country) { checks++; const own = areas.get(t.country); if (own && !insideRings(own, t.at) && Math.min(...own.map((g) => ringDistance(g, t.at))) > def.tolerance * 2) problems.push(`${baseName}: Stadt ${id} nicht in ${t.country}`); }
}

// ------------------------------------------------------------- Schreiben

const HEAD = `/* Erzeugt von scripts/karten/erzeugen.mjs aus Natural Earth ${VERSION} (gemeinfrei) – nicht von Hand ändern. */\n`;
const catalogViews = {};
const catalogBoards = {};
const labelsOf = {};
const sizes = [];
mkdirSync(resolve(ROOT, 'packages/engine/src/geo/data'), { recursive: true });
for (const [baseName, def] of Object.entries(BASES)) {
  const r = buildBase(baseName, def);
  verify(baseName, def, r);
  const { out, areas, dots, themes, lakeRings, G } = r;
  const known = new Set(Object.values(out.views).flatMap((v) => v.ids));
  const g = (rings) => rings.map((ring) => ring.map(G));
  const data = { grid: def.grid, land: {}, ground: '', lakes: pathOf(g(lakeRings), true), dots: {}, names: {} };
  // Große Flächen zuerst: Kleinstaaten in einem anderen Staat (San Marino) liegen dann obenauf.
  const size = (rings) => Math.max(...rings.map((ring) => Math.abs(ringArea(ring))));
  for (const [id, rings] of [...areas].sort((a, b) => size(b[1]) - size(a[1]))) if (known.has(id)) data.land[id] = pathOf(g(rings), true); else data.ground += pathOf(g(rings), true);
  for (const [id, at] of dots) if (known.has(id)) data.dots[id] = round(G(at));
  for (const [id, t] of themes) {
    if (!known.has(id)) continue;
    const key = { land: 'groups', sea: 'seas', range: 'ranges', river: 'rivers', city: 'cities' }[t.kind];
    (data[key] ??= {})[id] = t.kind === 'city' ? round(G(t.at)) : t.kind === 'river' ? pathOf(g(t.lines), false) : pathOf(g(t.rings), true);
  }
  for (const id of known) { const n = names.get(`${def.layer}:${id}`); if (!n) throw new Error(`${baseName}: Name für ${id} fehlt`); data.names[id] = n; }
  if (baseName === 'welt') {
    const edge = [];
    const proj = equalEarth(11);
    for (let lat = -90; lat <= 90; lat += 6) edge.push(proj([-169, lat]));
    for (let lat = 90; lat >= -90; lat -= 6) edge.push(proj([191, lat]));
    data.outline = pathOf(g([edge]), true);
  }
  // Die USA stehen ohne ihre Nachbarn: neutraler Grund statt Meer, Rahmen um Alaska und Hawaii.
  if (baseName === 'usa') data.insets = ['AK', 'HI'].map((id) => { const b = bbox(g(areas.get(id)).flat()); return [Math.round(b[0] - 25), Math.round(b[1] - 25), Math.round(b[2] - b[0] + 50), Math.round(b[3] - b[1] + 50)]; });
  const text = `${HEAD}import type { GeoData } from '../types';\n\nexport const data: GeoData = ${JSON.stringify(data)};\n`;
  const zoneText = `${HEAD}import type { GeoBoards } from '../types';\n\nexport const boards: GeoBoards = ${JSON.stringify(out.boards)};\n`;
  writeFileSync(resolve(ROOT, `packages/engine/src/geo/data/${baseName}.ts`), text);
  writeFileSync(resolve(ROOT, `packages/engine/src/geo/data/${baseName}-tafeln.ts`), zoneText);
  sizes.push(`${baseName} ${(text.length / 1024).toFixed(1)} kB, Tafeln ${(zoneText.length / 1024).toFixed(1)} kB (${known.size} Kennungen)`);
  for (const [v, x] of Object.entries(out.views)) {
    catalogViews[v] = { base: x.base, title: x.title, x: Number(x.x.toFixed(1)), y: Number(x.y.toFixed(1)), w: Number(x.w.toFixed(1)), h: x.h, ids: x.ids.join(' ') };
    labelsOf[v] = Object.fromEntries(x.ids.map((id) => [id, data.names[id]]));
  }
  for (const [b, x] of Object.entries(out.boards)) catalogBoards[b] = { view: BOARDS[b].view, theme: BOARDS[b].theme, label: BOARDS[b].title, count: x.zones.length, h: out.views[BOARDS[b].view].h, occlusion: x.occlusion, zones: x.zones };
}
if (problems.length) { console.error(problems.join('\n')); process.exitCode = 1; }

const boardOrder = Object.keys(BOARDS);
writeFileSync(
  resolve(ROOT, 'packages/engine/src/geo/catalog.ts'),
  `${HEAD}import type { MapBoardInfo, MapViewInfo } from './types';\n\n/** Ausschnitte: erster Wert von \`karte(…)\` → Grundkarte, Lage im Raster und Kennungen. */\nexport const MAP_VIEWS: Readonly<Record<string, MapViewInfo>> = {\n${Object.entries(catalogViews).map(([k, v]) => `  ${k}: ${JSON.stringify(v)},`).join('\n')}\n};\n\n/** Bildzonen-Tafeln mit Zahl der Zonen (Lage der Zonen und Zeichnung stehen in den nachgeladenen Daten). */\nexport const MAP_BOARDS: Readonly<Record<string, MapBoardInfo>> = {\n${boardOrder.map((k) => `  ${k}: ${JSON.stringify({ view: catalogBoards[k].view, theme: catalogBoards[k].theme, label: catalogBoards[k].label, count: catalogBoards[k].count })},`).join('\n')}\n};\n`,
);

// Inhaltsdateien: je Gruppe von Ausschnitten eine Datei
const FILES = {
  deutschland: { klasse: 5, name: 'Topographie Deutschland', views: ['deutschland', 'nachbarn'] },
  'welt-erdteile': { klasse: 5, name: 'Kontinente und Ozeane', boards: ['kartewelt'] },
  europa: { klasse: 6, name: 'Topographie Europa', views: ['europa', 'europaural', 'italien', 'nordeuropa', 'westeuropa', 'mitteleuropa', 'suedeuropa', 'suedosteuropa', 'osteuropa', 'frankreich', 'britischeinseln'] },
  'welt-staaten': { klasse: 7, name: 'Topographie Welt', views: ['welt', 'afrika', 'asien', 'nordamerika', 'suedamerika', 'usa'] },
};
const quote = (s) => (/["\t\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
const taken = new Set();
for (const [file, f] of Object.entries(FILES)) {
  const boards = boardOrder.filter((b) => !taken.has(b) && (f.boards ? f.boards.includes(b) : f.views.includes(BOARDS[b].view)));
  boards.forEach((b) => taken.add(b));
  const deck = `Brett & Blatt::Erdkunde ${f.klasse}`;
  const head = ['#separator:tab', '#html:true', '#notetype:Brett & Blatt: Bildzonen', `#deck:${deck}`, '#columns:guid\tStapel\tOcclusion\tBild\tTitel\tErklärung\tBeschriftungen\tStufe\tThema\tTags', '#guid column:1', '#deck column:2', '#tags column:10',
    `#bub paket:${JSON.stringify({ id: `bildzonen-erdkunde-${file}`, name: `Erdkunde Klasse ${f.klasse} – ${f.name} (Bildzonen)`, license: 'CC-BY-SA-4.0', hinweis: `Karten aus Natural Earth ${VERSION} (gemeinfrei), erzeugt mit scripts/karten/erzeugen.mjs; Auswahl und Texte von Claude (21.12.2026, #2006), vor dem Einsatz fachlich prüfen.` })}`];
  const rows = boards.map((b) => {
    const d = BOARDS[b];
    if (d.klasse !== f.klasse) throw new Error(`${b}: Klasse passt nicht zur Datei ${file}`);
    const labels = catalogBoards[b].zones.map((id) => labelsOf[d.view][id]);
    return [`bub:erdkunde:zonen-${d.view}-${d.id}`, `${deck}::${f.name}`, catalogBoards[b].occlusion, `<img src="figur-${b}.svg">`, d.title, d.info ?? '', labels.join('<br>'), String(d.level), f.name, `fach::erdkunde klasse::${d.klasse} niveau::e niveau::g niveau::m`].map(quote).join('\t');
  });
  mkdirSync(resolve(ROOT, 'content/erdkunde/bildzonen'), { recursive: true });
  writeFileSync(resolve(ROOT, `content/erdkunde/bildzonen/${file}.txt`), `${[...head, ...rows].join('\n')}\n`);
}
const lost = boardOrder.filter((b) => !taken.has(b));
if (lost.length) throw new Error(`Tafeln ohne Inhaltsdatei: ${lost}`);

// Kennungslisten in der Doku
const doc = resolve(ROOT, 'docs/spiele/werkzeuge-karten.md');
if (existsSync(doc)) {
  const lists = Object.entries(catalogViews).map(([v, x]) => `**\`${v}\`** (${x.title}): ${x.ids.split(' ').map((id) => `\`${id}\` ${labelsOf[v][id]}`).join(', ')}`).join('\n\n');
  const table = boardOrder.map((b) => `| \`${b}\` | ${BOARDS[b].title} | ${BOARDS[b].klasse} | ${catalogBoards[b].zones.map((id, i) => `${i + 1} ${labelsOf[BOARDS[b].view][id].replace(/ \(.*\)$/, '')}`).join(', ')} |`).join('\n');
  const text = readFileSync(doc, 'utf8')
    .replace(/(<!-- TAFELN -->\n)[\s\S]*?(<!-- \/TAFELN -->)/, (_, a, z) => `${a}| Tafel | Titel | Klasse | Zonen (Nummer und Name) |\n|---|---|---|---|\n${table}\n${z}`)
    .replace(/(<!-- KENNUNGEN -->\n)[\s\S]*?(<!-- \/KENNUNGEN -->)/, (_, a, z) => `${a}${lists}\n${z}`);
  writeFileSync(doc, text);
}
console.log(sizes.join('\n'));
console.log(`Prüfungen gegen die Quelle: ${checks}, Abweichungen: ${problems.length}`);
