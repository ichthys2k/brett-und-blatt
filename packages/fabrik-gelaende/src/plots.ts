/*
 * Selbst angelegte Bauplätze (#2577, „Fabrik überall“ F2): anlegen, festschreiben, wieder lesen.
 *
 * Was ein Ort hergibt, rechnet `areaAt` aus Kommazahlen, und die sind je Gerät nicht bitgleich. Darum rechnet nur das Gerät, das
 * den Platz anlegt: `foundMove` packt Höhen, Wasser und Vorkommen in den Zug, alle anderen übernehmen sie daraus, und im Stand
 * bleiben sie für immer so stehen. Rein, ohne React, three und DOM.
 *
 * Im Stand steht je Platz ein Eintrag `platz:<Werkort>` neben der Fabrik (`saveFactory`, Format 2), dazu `erbauer`: wer welches
 * Haus und welche Bahn gebaut hat, und `vorrat`: was wem im Baulager gehört. Beides füllt nur die öffentliche Stadt (`city.ts`).
 */
import { BUILDING, HANG_SITE, TAL_SITE, TERRAIN_PLANT, WARES, WORK_SITES, loadFactory, type Edit, type SavedFactory, type Site, type SiteSpec } from '@brett-und-blatt/fabrik';
import { CELL_M, TILE_CELLS, freezeGround, validGround, type Column, type FrozenGround, type HeightField, type Region } from '@brett-und-blatt/gelaende';
import { AREA_SIDE, PLACE_WORDS, WATER_FLOW, areaAt, areaSiteId, type NewArea } from './area';
import type { BauSpec } from './echazwerk/zug';
import { HANG, TAL, type Area } from './hill';

/** So viele Plätze passen neben Hang und Talplatz in einen Stand. Voll bebaut bleiben sie unter `MAX_PLANT_CHARS`. */
export const MAX_PLOTS = 24;
/** In der öffentlichen Stadt: auf so vielen Plätzen mit eigenen Häusern legt eine Person noch einen neuen an. Der Gründer selbst wird nicht gemerkt. */
export const MAX_OWN_PLOTS = 6;
export const OWN_PLOTS_FULL = `Du baust in dieser Stadt schon auf ${MAX_OWN_PLOTS} Bauplätzen. Einen neuen kannst du dort nicht anlegen.`;
/** In der öffentlichen Stadt: so viele unbebaute Plätze dürfen gleichzeitig offen sein. */
export const MAX_EMPTY_PLOTS = 3;
export const PLOTS_FULL = `Du hast schon ${MAX_PLOTS} eigene Bauplätze. Mehr passen nicht in einen Spielstand.`;
export const PLOTS_FULL_GROUP = `Hier gibt es schon ${MAX_PLOTS} eigene Bauplätze. Mehr passen nicht in einen Spielstand.`;
const CELLS = AREA_SIDE * AREA_SIDE;
const POINTS = TILE_CELLS * TILE_CELLS;

/** Ein Vorkommen im Zug: Ware, Menge, Grenze, Nachwachsen, Restader, Felder als Läufe. */
export type PackedDeposit = readonly [ware: number, amount: number, limit: number, grow: number, rest: number, cells: string];

/** Einen Bauplatz auf der Kachel `(tx, tz)` anlegen, mit allem, was das Gerät dort gefunden hat. */
export interface FoundMove {
  k: 'found';
  tx: number;
  tz: number;
  /** Eines aus `PLACE_WORDS`. */
  word: string;
  ground: string;
  water: string;
  deposits: readonly PackedDeposit[];
  /** Waren, die es hier nur aus Vorkommen gibt. */
  mined: readonly number[];
  /** Albhochfläche: Wind und Albweide. */
  alb: boolean;
  /** Die Fabrik ändert hier den sichtbaren Boden nicht. */
  keep: boolean;
}

/** Was von einem Platz für immer feststeht. */
export interface PlotRecord {
  tx: number;
  tz: number;
  /** Platz in der Reihe der selbst angelegten, ab 0. */
  n: number;
  name: string;
  /** Wer ihn angelegt hat; leer im Alleinspiel. */
  founder: string;
  spec: BauSpec;
  keep: boolean;
}

// ---------------------------------------------------------------- Packen

/** Aufsteigende Zahlen als Läufe: abwechselnd Lücke und Länge, zur Basis 36. */
export function packRuns(list: readonly number[]): string {
  const parts: number[] = [];
  let end = 0;
  for (let n = 0; n < list.length;) {
    const start = list[n]!;
    let length = 1;
    while (list[n + length] === start + length) length += 1;
    parts.push(start - end, length);
    end = start + length;
    n += length;
  }
  return parts.map((v) => v.toString(36)).join(',');
}

/** Längster Lauf: Ein kurzer Text soll nicht den Speicher füllen. */
const RUN_MAX = 100_000;
/** `null`, wenn der Text keine aufsteigenden Zahlen unter `below` ergibt. */
export function unpackRuns(text: string, below: number): number[] | null {
  if (text === '') return [];
  const parts = text.split(',').map((v) => (/^[0-9a-z]{1,7}$/.test(v) ? parseInt(v, 36) : NaN));
  if (parts.length % 2 !== 0 || parts.some(Number.isNaN)) return null;
  const list: number[] = [];
  let at = 0;
  for (let n = 0; n < parts.length; n += 2) {
    at += parts[n]!;
    const end = at + parts[n + 1]!;
    if (end > below || parts[n + 1]! > RUN_MAX || parts[n + 1] === 0 || (n > 0 && parts[n] === 0)) return null;
    for (; at < end; at++) list.push(at);
  }
  return list;
}

const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
/** Vorhersage aus den Nachbarn links, oben und schräg: Auf glattem Gelände bleiben nur ein paar Zentimeter übrig. */
const guess = (cm: ArrayLike<number>, n: number): number => {
  const [a, b] = [n % TILE_CELLS, Math.floor(n / TILE_CELLS)];
  if (a === 0) return b === 0 ? 0 : cm[n - TILE_CELLS]!;
  return b === 0 ? cm[n - 1]! : cm[n - 1]! + cm[n - TILE_CELLS]! - cm[n - TILE_CELLS - 1]!;
};

/** Höhen einer Kachel als Text, je Punkt meist ein Zeichen. */
export function packGround({ cm }: Pick<FrozenGround, 'cm'>): string {
  let text = '';
  for (let n = 0; n < POINTS; n++) {
    const off = cm[n]! - guess(cm, n);
    let v = off < 0 ? -off * 2 - 1 : off * 2;
    do {
      text += DIGITS[(v & 31) | (v > 31 ? 32 : 0)]!;
      v >>= 5;
    } while (v > 0);
  }
  return text;
}

export function unpackGround(text: string): FrozenGround | null {
  const cm = new Int16Array(POINTS);
  let at = 0;
  for (let n = 0; n < POINTS; n++) {
    let v = 0;
    for (let shift = 0; ; shift += 5) {
      const digit = DIGITS.indexOf(text[at++] ?? ' ');
      if (digit < 0 || shift > 15) return null;
      v |= (digit & 31) << shift;
      if (digit < 32) break;
    }
    const height = guess(cm, n) + (v & 1 ? -((v + 1) >> 1) : v >> 1);
    if (Math.abs(height) > 30_000) return null;
    cm[n] = height;
  }
  const ground = { width: TILE_CELLS, height: TILE_CELLS, cm };
  return at === text.length && validGround(regionOf(0, 0), ground) ? ground : null;
}

// ---------------------------------------------------------------- Anlegen

const regionOf = (tx: number, tz: number): Region => ({ id: `fabrik-${tx}-${tz}`, layer: 'group', owner: 'probe', tx, tz, tw: 1, th: 1 });

/** Der Zug, der diesen Platz anlegt. Nur das eigene Gerät rechnet ihn aus; `base` ist das Gelände ohne Abbau. */
export function foundMove(area: NewArea, base: HeightField): FoundMove {
  const { tx, tz } = area.region;
  return {
    k: 'found', tx, tz, word: area.word,
    ground: packGround(freezeGround(regionOf(tx, tz), (x, z) => base.cm(x / CELL_M, z / CELL_M) / 100)),
    water: packRuns(area.water),
    deposits: area.deposits.map((d) => [d.ware, d.amount, d.limit, d.grow, d.rest ?? 0, packRuns(d.cells)] as const),
    mined: [...(area.spec.mined ?? [])],
    alb: area.spec.windy === true,
    keep: area.keepGround,
  };
}

const isInt = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
/** Größtes Lager der Landschaft mal Luft: Mehr verspricht kein ehrliches Gerät. */
const DEPOSIT_MAX = 200_000;
const TILE_MAX = 128;

const isDeposit = (v: unknown): v is PackedDeposit => Array.isArray(v) && v.length === 6 && isInt(v[0], 0, WARES.length - 1) && isInt(v[2], 1, DEPOSIT_MAX)
  && isInt(v[1], 0, v[2]) && isInt(v[3], 0, 1e6) && isInt(v[4], 0, 1e6) && v[3] % 20 === 0 && v[4] % 20 === 0 && (v[3] === 0 || v[4] === 0) && typeof v[5] === 'string' && (unpackRuns(v[5], CELLS)?.length ?? 0) > 0;

/** Hat der Zug die richtige Form? Die Länge prüft `isFactoryMove`. */
export function isFoundMove(v: Record<string, unknown>): boolean {
  return v.k === 'found' && isInt(v.tx, -TILE_MAX, TILE_MAX - 1) && isInt(v.tz, -TILE_MAX, TILE_MAX - 1) && PLACE_WORDS.includes(v.word as string)
    && typeof v.ground === 'string' && unpackGround(v.ground) !== null && typeof v.water === 'string' && unpackRuns(v.water, CELLS) !== null
    && Array.isArray(v.deposits) && v.deposits.length <= 8 && v.deposits.every(isDeposit)
    && Array.isArray(v.mined) && v.mined.length <= 16 && v.mined.every((ware) => isInt(ware, 0, WARES.length - 1))
    && typeof v.alb === 'boolean' && typeof v.keep === 'boolean';
}

/** So weit dürfen die Höhen zweier ehrlicher Geräte auseinanderliegen. */
const LOOSE_CM = 5;

/**
 * Passt der Zug zur Landschaft? Rechnet den Ort mit `areaAt` nach und vergleicht mit Spielraum. Weil zwei Geräte am Rand
 * verschieden urteilen könnten, gehört das nicht ins Anwenden, sondern zum Server oder zu einer Prüfung danach.
 */
export function verifyFound(move: FoundMove, base: HeightField): boolean {
  const area = areaAt(move.tx, move.tz);
  const ground = unpackGround(move.ground);
  if (!area.buildable || area.existing !== null || !ground) return false;
  const mine = foundMove(area, base);
  const near = (a: number, b: number): boolean => Math.abs(a - b) <= Math.max(5, b * 0.02);
  return move.word === mine.word && move.alb === mine.alb && move.keep === mine.keep && move.mined.join() === mine.mined.join()
    && unpackGround(mine.ground)!.cm.every((cm, n) => Math.abs(cm - ground.cm[n]!) <= LOOSE_CM)
    && Math.abs(unpackRuns(move.water, CELLS)!.length - area.water.length) <= 60
    && move.deposits.length === mine.deposits.length
    && move.deposits.every(([ware, amount, limit, grow, rest, cells], n) => {
      const other = mine.deposits[n]!;
      return ware === other[0] && near(amount, other[1]) && near(limit, other[2]) && grow === other[3] && rest === other[4]
        && Math.abs(unpackRuns(cells, CELLS)!.length - unpackRuns(other[5], CELLS)!.length) <= 60;
    });
}

/** Schreibt den Platz fest. `names`: schon vergebene Namen; der zweite in der Wüste heißt „Wüste 2“. */
export function recordOf(move: FoundMove, n: number, founder: string, names: readonly string[]): PlotRecord {
  const { tx, tz, word } = move;
  let name = word;
  for (let k = 2; names.includes(name); k++) name = `${word} ${k}`;
  const water = unpackRuns(move.water, CELLS)!;
  return {
    tx, tz, n, name, founder, keep: move.keep,
    spec: {
      ...WORK_SITES[0]!, id: areaSiteId(tx, tz), key: `fabrik-${tx}-${tz}`, name, width: AREA_SIDE, height: AREA_SIDE, maxMachines: 100, charged: false,
      blocked: [], streams: water.length > 0 ? [{ cells: water, flow: WATER_FLOW }] : [], ...(move.alb ? { windy: true as const } : {}),
      mined: [...move.mined], gesperrt: move.alb ? [] : [BUILDING['hill-pasture']],
    },
  };
}

/** Der Bauplatz zu einem festgeschriebenen Eintrag. */
export function areaOf(plot: PlotRecord): Area {
  const { tx, tz, spec, name, keep } = plot;
  const origin = { i: tx * TILE_CELLS + 2, j: tz * TILE_CELLS + 2 };
  return { name, region: regionOf(tx, tz), origin, side: AREA_SIDE, corner: { x: origin.i * CELL_M, z: origin.j * CELL_M }, spec, pit: false, keep, plot };
}

/** Liegt der Platz auf einer Kachel, die schon einer hat? */
export const taken = (areas: readonly Area[], tx: number, tz: number): Area | null =>
  areas.find(({ region: r }) => tx >= r.tx && tx < r.tx + r.tw && tz >= r.tz && tz < r.tz + r.th) ?? null;

// ---------------------------------------------------------------- Speichern

export const plotKey = (site: number): string => `platz:${site}`;

/** Boden eines Platzes, der den sichtbaren nicht ändert: Er steht im Eintrag statt als Gebiet am Werkort. */
export interface KeptGround {
  ground: FrozenGround;
  columns: readonly (readonly [index: number, column: Column])[];
}

interface SavedPlot extends Omit<PlotRecord, 'spec' | 'keep'> {
  v: 1;
  spec: Omit<BauSpec, 'streams'> & { streams: { cells: string; flow: number }[] };
  ground?: string;
  columns?: KeptGround['columns'];
}

export function plotText(plot: PlotRecord, kept: KeptGround | null): string {
  const { tx, tz, n, name, founder, spec } = plot;
  return JSON.stringify({
    v: 1, tx, tz, n, name, founder,
    spec: { ...spec, streams: (spec.streams ?? []).map(({ cells, flow }) => ({ cells: packRuns([...cells]), flow })) },
    ...(kept ? { ground: packGround(kept.ground), columns: kept.columns } : {}),
  } satisfies SavedPlot);
}

/** Alle Plätze eines Stands in ihrer Reihenfolge; `null`, wenn ein Eintrag beschädigt ist. */
export function readPlots(saved: SavedFactory): { plot: PlotRecord; kept: KeptGround | null }[] | null {
  try {
    const plots = Object.entries(saved).filter(([key]) => key.startsWith('platz:')).map(([key, text]) => {
      const { v, tx, tz, n, name, founder, spec, ground, columns } = JSON.parse(text) as SavedPlot;
      const frozen = ground === undefined ? null : unpackGround(ground);
      if (v !== 1 || !isInt(tx, -TILE_MAX, TILE_MAX - 1) || !isInt(tz, -TILE_MAX, TILE_MAX - 1) || typeof name !== 'string' || typeof founder !== 'string'
        || spec.id !== areaSiteId(tx, tz) || key !== plotKey(spec.id) || spec.width !== AREA_SIDE || spec.height !== AREA_SIDE || (ground !== undefined && !frozen)) throw new Error('Platz beschädigt');
      const streams = spec.streams.map(({ cells, flow }) => {
        const list = unpackRuns(cells, CELLS);
        if (!list) throw new Error('Wasser beschädigt');
        return { cells: list, flow };
      });
      return { plot: { tx, tz, n, name, founder, keep: frozen !== null, spec: { ...spec, streams } }, kept: frozen && { ground: frozen, columns: columns ?? [] } };
    }).sort((a, b) => a.plot.n - b.plot.n);
    return plots.length <= MAX_PLOTS && plots.every(({ plot }, n) => plot.n === n) ? plots : null;
  } catch {
    return null;
  }
}

/** Steht oder liegt etwas auf dem Feld einer Quelle? */
function intakeTaken(sites: readonly Site[]): boolean {
  return sites.some((site) => (site.spec.streams ?? []).some(({ cells }) => cells.some((cell) =>
    site.owner[cell] || site.lanes[cell * 2] || site.lanes[cell * 2 + 1] || (cells.length === 1 && [...site.deposits.values()].some((d) => d.cells.includes(cell))))));
}

type Loaded = Extract<ReturnType<typeof loadFactory>, { ok: true }>;

/** Liest die Fabrik eines Stands samt ihren Plätzen. */
export function readPlant(saved: SavedFactory): { read: Loaded; plots: NonNullable<ReturnType<typeof readPlots>> } | 'newer' | 'broken' {
  const plots = readPlots(saved);
  // Kennt diese Fassung einen Eintrag nicht, kann der Stand trotzdem nur neuer sein.
  const own = (plots ?? []).map(({ plot }) => plot.spec);
  let read = loadFactory([HANG.spec, TAL.spec, ...own], saved);
  // Die Quelle kam erst später dazu: Steht in einem älteren Stand etwas auf ihrem Feld, lädt er wie bisher ohne sie.
  if ((!read.ok && read.reason !== 'newer') || (read.ok && intakeTaken(read.factory.sites))) {
    read = loadFactory([...[HANG.spec, TAL.spec].map((spec) => ({ ...spec, streams: [] })), ...own], saved);
  }
  if (!read.ok) return read.reason === 'newer' ? 'newer' : 'broken';
  const ids = [HANG_SITE.id, TAL_SITE.id, ...own.map((spec) => spec.id)].sort((a, b) => a - b);
  return plots && read.factory.sites.map((s) => s.id).join() === ids.join() ? { read, plots } : 'broken';
}

/**
 * Die Orte einer gespeicherten Fabrik im Gelände, damit der Server sie nachholen kann (`PlantSites`). `null` bei anderen Fabriken
 * und bei Ständen ohne eigene Plätze: Die holt wie bisher das Gerät nach, und der Server lässt sie, wie sie sind.
 */
export function plantSitesFrom(plant: string, saved: SavedFactory): readonly SiteSpec[] | null {
  if (plant !== TERRAIN_PLANT || !Object.keys(saved).some((key) => key.startsWith('platz:'))) return null;
  const found = readPlant(saved);
  return typeof found === 'string' ? null : found.read.factory.sites.map((site) => site.spec);
}

// ---------------------------------------------------------------- Wer hat was gebaut?

interface Built {
  /** Nummer des Hauses → Person. Bleibt nach dem Abreißen stehen: Kommt das Haus zurück, gehört es wieder ihr. */
  houses: Map<number, string>;
  /** Spur (Feld × 2, Brücke + 1) → Person. */
  lanes: Map<number, string>;
}
const PERSON = /^[\w-]{1,40}$/;

/** Wer in der öffentlichen Stadt welches Haus, welche Welle, welchen Graben und welche Bahn gebaut hat, je Werkort. Sonst überall leer. */
export class Builders {
  private readonly sites = new Map<number, Built>();

  house(site: number, id: number): string | null {
    return this.sites.get(site)?.houses.get(id) ?? null;
  }

  lane(site: number, lane: number): string | null {
    return this.sites.get(site)?.lanes.get(lane) ?? null;
  }

  /** Merkt sich den jüngsten Umbau; `back` ist seine Gegenänderung. Was zurückgeholt wird, behält seine Erbauer. */
  note(site: Site, back: Edit, who: string, restored: boolean): void {
    const built = this.sites.get(site.id) ?? { houses: new Map(), lanes: new Map() };
    const set = (map: Map<number, string>, key: number): void => {
      if (restored && map.has(key)) return;
      if (who) map.set(key, who);
      else map.delete(key);
    };
    for (const id of back.removeBuildings ?? []) set(built.houses, id);
    for (const [lane, before] of back.lanes ?? []) if (before === 0 && site.lanes[lane] !== 0) set(built.lanes, lane);
    if (built.houses.size + built.lanes.size > 0) this.sites.set(site.id, built);
  }

  /** Merkt sich eine einzelne Sache außerhalb der Fabrik (Werkbank, Ofen); `null` vergisst sie. */
  mark(site: number, id: number, who: string | null): void {
    const built = this.sites.get(site) ?? { houses: new Map(), lanes: new Map() };
    if (who) built.houses.set(id, who);
    else built.houses.delete(id);
    if (built.houses.size + built.lanes.size > 0) this.sites.set(site, built);
    else this.sites.delete(site);
  }

  /** Der Platz ist weg. */
  drop(site: number): void {
    this.sites.delete(site);
  }

  /** `who` gehört nicht mehr dazu: Was die Person gebaut hat, bleibt ohne ihre Kennung stehen. */
  forget(who: string): void {
    for (const [id, { houses, lanes }] of [...this.sites]) {
      for (const map of [houses, lanes]) for (const [key, person] of [...map]) if (person === who) map.delete(key);
      if (houses.size + lanes.size === 0) this.sites.delete(id);
    }
  }

  /** `null`, solange niemand gemerkt ist. */
  text(): string | null {
    const people = (map: Map<number, string>): Record<string, string> => {
      const lists = new Map<string, number[]>();
      for (const [key, who] of [...map].sort(([a], [b]) => a - b)) lists.set(who, [...(lists.get(who) ?? []), key]);
      return Object.fromEntries([...lists].sort(([a], [b]) => (a < b ? -1 : 1)).map(([who, list]) => [who, packRuns(list)]));
    };
    const sites = [...this.sites].sort(([a], [b]) => a - b).map(([id, { houses, lanes }]) => [id, people(houses), people(lanes)]);
    return sites.length > 0 ? JSON.stringify(sites) : null;
  }

  /** Beschädigtes zählt als unbekannt: Daran darf kein Stand scheitern. */
  static from(text: string | undefined): Builders {
    const builders = new Builders();
    if (text === undefined) return builders;
    try {
      const fill = (people: Record<string, string>): Map<number, string> =>
        new Map(Object.entries(people).flatMap(([who, runs]) => (PERSON.test(who) ? (unpackRuns(runs, 2 ** 31) ?? []).map((key) => [key, who] as const) : [])));
      for (const [id, houses, lanes] of JSON.parse(text) as [number, Record<string, string>, Record<string, string>][]) {
        builders.sites.set(id, { houses: fill(houses), lanes: fill(lanes) });
      }
    } catch {
      return new Builders();
    }
    return builders;
  }
}
