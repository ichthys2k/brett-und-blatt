/**
 * Speicherformat in Stücken zu 16 × 16 Feldern, je Ort getrennt. Felder zählen ab der Ecke der
 * Baufläche, ein Strang gehört zum Stück seines ersten Felds. Orte dürfen verschiedene Takte haben,
 * was dazwischen unterwegs ist, steht unter `verkehr`. Fehlt der Laufzustand eines Orts oder ist er
 * beschädigt, beginnt er mit leeren Bahnen, der Bau bleibt.
 */
import { CATALOG_VERSION, WARES } from './catalog';
import { createFactory } from './factory';
import type { Factory } from './factory';
import type { DepositRow } from './deposits';
import type { Fold } from './fold';
import { laneDir, neighbour } from './grid';
import { heightOf, validHeight } from './heights';
import { siteFromImage, siteImage } from './image';
import type { BuildingRow, MachineRow, RouteRow, SiteImage } from './image';
import type { Site } from './site';
import { isBand } from './lines';
import { KERNEL_VERSION } from './step';
import type { Timetable, TimetableEntry } from './timetable';
import { TICKS_PER_SECOND } from './types';
import type { SiteSpec, TrainMessage } from './types';

/**
/**
 * Bei jeder Änderung des Speicherformats erhöhen. 2 = mit Zusatzeinträgen der Geländeschicht, 3 = mehr als `PLAIN_PLOTS` eigene
 * Plätze (ältere Fassungen hielten das sonst für beschädigt), 4 = mit Anlieferung (eine ältere App kennt deren Einträge nicht und
 * verlöre sie beim Sichern). Geschrieben wird immer die niedrigste passende Nummer, damit unveränderte Stände Zeichen für Zeichen
 * bleiben.
 */
export const FORMAT = 4;
const PLOTS_FORMAT = 3;
const PLAIN_PLOTS = 8;
const DELIVERY_KEYS = ['anlieferung', 'baustellen', 'fuhren'];
const formatOf = (extra: SavedFactory): number => {
  const keys = Object.keys(extra);
  if (keys.some((key) => DELIVERY_KEYS.includes(key))) return FORMAT;
  if (keys.filter((key) => key.startsWith('platz:')).length > PLAIN_PLOTS) return PLOTS_FORMAT;
  return keys.length > 0 ? 2 : 1;
};
/** Zusatzeinträge der Geländeschicht (`fabrik-gelaende/src/plots.ts`). Der Kern liest sie nicht; wer sichert, reicht sie weiter. */
const EXTRA = /^(platz:\d+|erbauer|vorrat|abgegraben|gleise|gleisplaene|proben|projekte|anlieferung|baustellen|fuhren)$/;
export const extraEntries = (saved: SavedFactory): SavedFactory => Object.fromEntries(Object.entries(saved).filter(([key]) => EXTRA.test(key)));
const CHUNK = 16;

/** Schlüssel → JSON-Text. */
export type SavedFactory = Record<string, string>;

interface Head { format: number; kernel: number; catalog: number; sites: number[] }
interface SiteHead extends Pick<SiteImage, 'tick' | 'nextBuilding' | 'nextRoute' | 'stock' | 'delivered' | 'produced' | 'consumed'> {
  /** Stücke mit Laufzustand, damit ein fehlendes auffällt. */
  running: string[];
  /** Fehlt an Orten ohne Vorkommen. */
  deposits?: DepositRow[];
  /** Stücke mit Höhen. Fehlt auf ebenem Grund. */
  heights?: string[];
}
/** `x` und `y` im Stück, Ebene 1 = Brücke; `length` Felder in Laufrichtung. */
type BeltRun = [x: number, y: number, layer: number, value: number, length: number];
type SavedBuilding = [id: number, type: number, x: number, y: number, recipe: number, filter: number, extra?: Fold | number];
interface BuildChunk { belts: BeltRun[]; buildings: SavedBuilding[] }
/** Höhen Zeile für Zeile, jede als Unterschied zum Feld davor; ist das Stück eben, nur eine Zahl. */
type HeightChunk = number | number[];
interface RunChunk { strands: number[][]; machines: MachineRow[] }
interface SavedTraffic { site: number; routes: RouteRow[]; waiting: TrainMessage[]; inbox: TrainMessage[] }

export function saveFactory(factory: Factory, extra: SavedFactory = {}): SavedFactory {
  const images = factory.sites.map((site) => ({ site, image: siteImage(site) }));
  const saved: SavedFactory = {};
  const put = (key: string, value: unknown): void => { saved[key] = JSON.stringify(value); };
  put('kopf', { format: formatOf(extra), kernel: KERNEL_VERSION, catalog: CATALOG_VERSION, sites: factory.sites.map((s) => s.id) } satisfies Head);
  for (const { site, image } of images) {
    const build = new Map<string, BuildChunk>();
    const run = new Map<string, RunChunk>();
    const locate = (cell: number): { key: string; x: number; y: number } => {
      const x = cell % site.width;
      const y = Math.floor(cell / site.width);
      return { key: `${Math.floor(x / CHUNK)},${Math.floor(y / CHUNK)}`, x: x % CHUNK, y: y % CHUNK };
    };
    const buildAt = (key: string): BuildChunk => entry(build, key, () => ({ belts: [], buildings: [] }));
    const runAt = (key: string): RunChunk => entry(run, key, () => ({ strands: [], machines: [] }));
    for (const [lane, value] of image.belts) {
      const start = locate(lane >> 1);
      // Nur am Anfang eines geraden Stücks beginnt eine Lauflänge.
      const back = neighbour(lane >> 1, (laneDir(value) + 2) & 3, site.width, site.height);
      if (back >= 0 && site.lanes[back * 2 + (lane & 1)] === value && locate(back).key === start.key) continue;
      let length = 0;
      for (let cell = lane >> 1; cell >= 0; cell = neighbour(cell, laneDir(value), site.width, site.height)) {
        if (site.lanes[cell * 2 + (lane & 1)] !== value || locate(cell).key !== start.key) break;
        length++;
      }
      buildAt(start.key).belts.push([start.x, start.y, lane & 1, value, length]);
    }
    const home = new Map<number, string>();
    for (const [id, type, at, recipe, filter, extra] of image.buildings) {
      const { key, x, y } = locate(at);
      home.set(id, key);
      buildAt(key).buildings.push(extra === undefined ? [id, type, x, y, recipe, filter] : [id, type, x, y, recipe, filter, extra]);
    }
    for (const [first, ...rest] of image.strands) {
      const { key, x, y } = locate(first! >> 1);
      runAt(key).strands.push([(y * CHUNK + x) * 2 + (first! & 1), ...rest]);
    }
    for (const row of image.machines) runAt(home.get(row[0])!).machines.push(row);
    const { tick, nextBuilding, nextRoute, stock, delivered, produced, consumed } = image;
    const heights = heightChunks(site);
    put(`ort:${site.id}:kopf`, {
      tick, nextBuilding, nextRoute, stock, delivered, produced, consumed, running: [...run.keys()],
      ...(image.deposits ? { deposits: image.deposits } : {}),
      ...(heights.size > 0 ? { heights: [...heights.keys()] } : {}),
    } satisfies SiteHead);
    for (const [key, chunk] of heights) put(`ort:${site.id}:hoehe:${key}`, chunk);
    for (const [key, chunk] of build) put(`ort:${site.id}:bau:${key}`, chunk);
    for (const [key, chunk] of run) put(`ort:${site.id}:lauf:${key}`, chunk);
  }
  put('verkehr', images.map(({ site, image }) =>
    ({ site: site.id, routes: image.routes, waiting: image.waiting, inbox: image.inbox }) satisfies SavedTraffic));
  put('fahrplan', timetableOf(factory));
  return Object.assign(saved, extra);
}

function heightChunks(site: Site): Map<string, HeightChunk> {
  const chunks = new Map<string, HeightChunk>();
  if (!site.heights) return chunks;
  for (let cy = 0; cy * CHUNK < site.height; cy++) {
    for (let cx = 0; cx * CHUNK < site.width; cx++) {
      const list: number[] = [];
      let before = 0;
      for (let y = cy * CHUNK; y < Math.min(site.height, (cy + 1) * CHUNK); y++) {
        for (let x = cx * CHUNK; x < Math.min(site.width, (cx + 1) * CHUNK); x++) {
          const cm = heightOf(site, y * site.width + x);
          list.push(cm - before);
          before = cm;
        }
      }
      if (list.some((n, i) => i > 0 && n !== 0)) chunks.set(`${cx},${cy}`, list);
      else if (before !== 0) chunks.set(`${cx},${cy}`, before);
    }
  }
  return chunks;
}

/** Höhen der Fläche. Fehlt ein Stück, ist der Stand beschädigt: Ohne Höhe wären Bahnen falsch verbunden. */
function readHeights(spec: SiteSpec, saved: SavedFactory, expected: readonly string[]): Int16Array {
  const heights = new Int16Array(spec.width * spec.height);
  for (const key of expected) {
    const [cx, cy] = key.split(',').map(Number);
    const chunk = JSON.parse(saved[`ort:${spec.id}:hoehe:${key}`]!) as HeightChunk;
    let cm = typeof chunk === 'number' ? chunk : 0;
    let i = 0;
    for (let y = cy! * CHUNK; y < Math.min(spec.height, (cy! + 1) * CHUNK); y++) {
      for (let x = cx! * CHUNK; x < Math.min(spec.width, (cx! + 1) * CHUNK); x++) {
        if (typeof chunk !== 'number') cm += chunk[i++]!;
        if (!validHeight(cm)) throw new Error('Höhe außerhalb der Grenzen');
        heights[y * spec.width + x] = cm;
      }
    }
  }
  return heights;
}

function entry<K, V>(map: Map<K, V>, key: K, create: () => V): V {
  let value = map.get(key);
  if (!value) map.set(key, (value = create()));
  return value;
}

export type LoadResult =
  /** `emptied`: Orte, deren Laufzustand fehlte oder beschädigt war. */
  | { ok: true; factory: Factory; emptied: number[] }
  /** `newer`: von einer neueren Fassung gespeichert. `size`: Der Bau passt nicht auf die Fläche. */
  | { ok: false; reason: 'broken' | 'newer' | 'size' };

export function loadFactory(specs: readonly SiteSpec[], saved: SavedFactory): LoadResult {
  try {
    const head = JSON.parse(saved.kopf!) as Head;
    if (head.format > FORMAT || head.kernel > KERNEL_VERSION || head.catalog > CATALOG_VERSION) return { ok: false, reason: 'newer' };
    const traffic = JSON.parse(saved.verkehr!) as SavedTraffic[];
    const emptied: number[] = [];
    const sites = [];
    for (const id of head.sites) {
      const spec = specs.find((s) => s.id === id);
      const lanes = traffic.find((t) => t.site === id);
      if (!spec || !lanes) return { ok: false, reason: 'broken' };
      const siteHead = JSON.parse(saved[`ort:${id}:kopf`]!) as SiteHead;
      const { heights: heightKeys, ...counts } = siteHead;
      const image: SiteImage = {
        ...counts, ...readBuild(spec, saved), ...lanes, strands: [], machines: [],
        ...(heightKeys ? { heights: readHeights(spec, saved, heightKeys) } : {}),
      };
      const run = readRun(spec, saved, siteHead.running);
      const loaded = image.belts && siteFromImage(spec, { ...image, ...run });
      if (!loaded) return { ok: false, reason: 'size' };
      if (loaded.runLost) emptied.push(id);
      sites.push(loaded.site);
    }
    return { ok: true, factory: createFactory(sites), emptied };
  } catch {
    return { ok: false, reason: 'broken' };
  }
}

/** Alle Stücke einer Art mit dem Feld ihrer Ecke. */
function* chunks<T>(saved: SavedFactory, prefix: string): Generator<{ chunk: T; x: number; y: number }> {
  for (const key of Object.keys(saved)) {
    if (!key.startsWith(prefix)) continue;
    const [cx, cy] = key.slice(prefix.length).split(',').map(Number);
    yield { chunk: JSON.parse(saved[key]!) as T, x: cx! * CHUNK, y: cy! * CHUNK };
  }
}

function readBuild(spec: SiteSpec, saved: SavedFactory): { belts: [number, number][]; buildings: BuildingRow[] } {
  const belts: [number, number][] = [];
  const buildings: BuildingRow[] = [];
  // Felder außerhalb der Fläche ergeben -1 und werden beim Bauen abgelehnt.
  const cellAt = (x: number, y: number): number => (x < spec.width && y < spec.height ? y * spec.width + x : -1);
  for (const { chunk, x, y } of chunks<BuildChunk>(saved, `ort:${spec.id}:bau:`)) {
    for (const [dx, dy, layer, value, length] of chunk.belts) {
      let cell = cellAt(x + dx, y + dy);
      for (let i = 0; i < length; i++) {
        belts.push([cell < 0 ? -1 : cell * 2 + layer, value]);
        if (cell >= 0) cell = neighbour(cell, laneDir(value), spec.width, spec.height);
      }
    }
    for (const [id, type, dx, dy, recipe, filter, extra] of chunk.buildings) {
      const at = cellAt(x + dx, y + dy);
      buildings.push(extra === undefined ? [id, type, at, recipe, filter] : [id, type, at, recipe, filter, extra]);
    }
  }
  return { belts: belts.sort(([a], [b]) => a - b), buildings: buildings.sort(([a], [b]) => a - b) };
}

/** Der Laufzustand gilt nur als vollständiger Satz. Fehlt ein Stück, bleibt er leer. */
function readRun(spec: SiteSpec, saved: SavedFactory, expected: readonly string[]): { strands: number[][]; machines: MachineRow[] } {
  const prefix = `ort:${spec.id}:lauf:`;
  const none = { strands: [], machines: [] };
  if (expected.some((key) => saved[prefix + key] === undefined)) return none;
  try {
    const strands: number[][] = [];
    const machines: MachineRow[] = [];
    for (const { chunk, x, y } of chunks<RunChunk>(saved, prefix)) {
      for (const [local, ...rest] of chunk.strands) {
        const cell = local! >> 1;
        strands.push([((y + Math.floor(cell / CHUNK)) * spec.width + x + (cell % CHUNK)) * 2 + (local! & 1), ...rest]);
      }
      machines.push(...chunk.machines);
    }
    return { strands, machines };
  } catch {
    return none;
  }
}

/** Auszug für die offene Welt. */
export function timetableOf(factory: Factory): Timetable {
  const entries: TimetableEntry[] = [];
  for (const site of factory.sites) {
    for (const route of site.routes.values()) {
      // Ein Band über den Rand fährt nicht sichtbar.
      if (isBand(route)) continue;
      const mine = (m: TrainMessage): boolean => m.owner === site.id && m.route === route.id;
      const travelling = factory.sites.flatMap((s) => s.inbox).filter(mine);
      const unloading = factory.sites.flatMap((s) => s.waiting).filter(mine);
      const back = route.backTicks ?? route.travelTicks;
      const add = (phase: TimetableEntry['phase'], since: number, load: number): void => void entries.push({
        from: site.id, to: route.to, ware: WARES[route.ware]!.name, capacity: route.capacity, travel: route.travelTicks,
        ...(back !== route.travelTicks ? { back } : {}), round: route.round || route.travelTicks + back, phase, since, load,
      });
      // Ein Eintrag je Fahrzeug: erst die fahrenden, dann die beim Entladen, dann die zu Hause.
      for (const m of travelling) add(m.kind === 'cargo' ? 'out' : 'back', m.depart, m.load);
      for (const m of unloading) add('unload', m.arrive, m.load);
      for (let i = 0; i < route.docked; i++) add('dock', site.tick, 0);
    }
  }
  return { format: 1, ticksPerSecond: TICKS_PER_SECOND, tick: Math.min(...factory.sites.map((s) => s.tick)), entries };
}
