/**
 * Speicherformat: Schlüssel → JSON-Text, wie beim Fabrikkern. Kleine Stücke je Geländekachel, damit eine Sicherung nur schreibt,
 * was sich geändert hat (`changedEntries`). Der Satz gilt nur ganz: `kopf` nennt die Zahl der Einträge, und wer ihn ablegt,
 * schreibt alle Änderungen in einem Vorgang. So steht nie Erde im Beutel, die im Boden noch fehlt oder doppelt ist.
 */
import type { SavedFactory } from '@brett-und-blatt/fabrik';
import {
  TILE_CELLS, TILE_SLOTS, checkRegion, connectedLand, editable, editableIn, isLandId, locate, stampState, tileKey, validColumn, validForest, validForestState, validGround,
  type Column, type ForestState, type FrozenForest, type FrozenGround, type LayerStamp, type Region, type WorldVersions,
} from '@brett-und-blatt/gelaende';
import { checkBag, type Bag } from './bag';
import { checkCredits, type Credit } from './credit';
import { EMPTY_GEAR, validGear, type Gear } from './gear';
import { checkHeaps, checkSoil, type Heap, type SoilHeap } from './heaps';
import { jobRows, readJobs } from './jobs';
import { orderRows, readOrders } from './orders';
import { readStations, stationRows } from './stations';
import { validCuts, type WildCut } from './wild';
import { PART_ID, type Grove, type Pit, type MemberHand, type Plant, type Worksite } from './worksite';

/** Bei jeder Änderung des Formats erhöhen. Ältere Stände müssen lesbar bleiben. 2 = Werkzeuge und Wald, 3 = Gutschriften aus Abbaubergen,
 * 4 = Werkbank und Ofen, 5 = Aufträge der Leute, 6 = Holz aus der ganzen Welt,
 * 7 = Beutel und Werkzeug je Person in einer Gruppe, 8 = abgelegte Waren, 9 = Geländeaufträge, Erdhaufen und offenes Land
 * (Säulen an den Nähten zwischen Kacheln). */
export const WORKSITE_FORMAT = 10;
/** So heißt ein Stand, in dem kein Auftrag eine Arbeiterzahl hat: Er bleibt Zeichen für Zeichen wie bisher und für ältere Apps lesbar. */
const PLAIN_FORMAT = 9;

export type SavedWorksite = Record<string, string>;

interface Head extends Pick<Worksite, 'id' | 'revision' | 'tick' | 'nextSeq'> {
  format: number;
  /** Zahl aller Einträge samt diesem. */
  entries: number;
  pits: string[];
  /** Fehlt vor Fassung 2. */
  groves?: string[];
  plants: Omit<Plant, 'saved'>[];
}
interface PitHead { region: Region; stamp: LayerStamp; sliding: readonly number[] }
type GroveHead = Pick<Grove, 'region' | 'openedAt' | 'tick'>;
/** Nummer in der Kachel, Oberkante des Gewachsenen, dann je Lage Stoff und Dicke. */
type ColumnRow = number[];

const HEAD = 'kopf';
const BAG = 'beutel';
/** Gutschriften der gemeinsamen Abbauberge, seit Fassung 3; fehlt, solange es keine gibt. */
const CREDITS = 'gutschrift';
const GEAR = 'werkzeug';
const STATIONS = 'werkplaetze';
/** Seit Fassung 5; fehlt, solange es nichts zu merken gibt. */
const JOBS = 'anliegen';
/** Seit Fassung 6; fehlt, solange draußen kein Baum fehlt. */
const WILD = 'wildholz';
/** Seit Fassung 8; fehlt, solange nichts am Boden liegt. */
const HEAPS = 'haufen';
/** Seit Fassung 9; fehlen, solange es keine gibt. */
const ORDERS = 'auftraege';
const SOIL = 'erdhaufen';
/** Je Person ein Eintrag `person:<Kennung>`, seit Fassung 7. */
const HAND = 'person:';
const MEMBER = /^[0-9a-f]{8}$/;
const plantKey = (id: string): string => `fabrik:${id}:`;
const pitKey = (id: string, part: string): string => `gebiet:${id}:${part}`;

const groveKey = (id: string, part: string): string => `wald:${id}:${part}`;

/** Der festgeschriebene Boden ändert sich nie, also wird er nur einmal in Text verwandelt. */
const groundTexts = new WeakMap<FrozenGround, SavedWorksite>();

/** Kachel und Nummer darin zu einer Nummer im Gebiet. */
function tileOf(region: Region, index: number): { key: string; index: number } {
  const width = region.tw * TILE_CELLS;
  const at = locate(region.tx * TILE_CELLS + (index % width), region.tz * TILE_CELLS + Math.floor(index / width));
  return { key: tileKey(at.tx, at.tz), index: at.index };
}

function* tilesOf(region: Region): Generator<{ key: string; first: number }> {
  for (let b = 0; b < region.th; b++) {
    for (let a = 0; a < region.tw; a++) {
      yield { key: tileKey(region.tx + a, region.tz + b), first: (b * TILE_CELLS * region.tw + a) * TILE_CELLS };
    }
  }
}

/** Je Kachel die erste Höhe und danach die Unterschiede, Zeile für Zeile. */
function groundEntries({ region, ground }: Pit): SavedWorksite {
  let texts = groundTexts.get(ground);
  if (!texts) {
    texts = {};
    for (const { key, first } of tilesOf(region)) {
      let last = 0;
      const steps = Array.from({ length: TILE_CELLS * TILE_CELLS }, (_, n) => {
        const cm = ground.cm[first + Math.floor(n / TILE_CELLS) * ground.width + (n % TILE_CELLS)]!;
        const step = cm - last;
        last = cm;
        return step;
      });
      texts[pitKey(region.id, `grund:${key}`)] = JSON.stringify(steps);
    }
    groundTexts.set(ground, texts);
  }
  return texts;
}

/** Die Einträge eines Gebiets; auch die gemeinsamen Abbauberge werden so abgelegt. */
export function pitEntries(pit: Pit): SavedWorksite {
  const saved: SavedWorksite = {};
  const { region, stamp, sliding } = pit;
  saved[pitKey(region.id, 'kopf')] = JSON.stringify({ region, stamp, sliding } satisfies PitHead);
  Object.assign(saved, groundEntries(pit));
  const tiles = new Map<string, ColumnRow[]>();
  for (const [index, { firm, loose }] of pit.columns) {
    const at = tileOf(region, index);
    let rows = tiles.get(at.key);
    if (!rows) tiles.set(at.key, (rows = []));
    rows.push([at.index, firm, ...loose.flat()]);
  }
  for (const [key, rows] of tiles) saved[pitKey(region.id, `saeulen:${key}`)] = JSON.stringify(rows);
  return saved;
}

export function saveWorksite(worksite: Worksite): SavedWorksite {
  const { id, revision, tick, nextSeq, bag, gear, credits, pits, groves, wild, heaps, orders, soil, stations, jobs, plants, hands } = worksite;
  const saved: SavedWorksite = { [BAG]: JSON.stringify(bag), [GEAR]: JSON.stringify(gear), [STATIONS]: JSON.stringify(stationRows(stations)) };
  if (credits.length) saved[CREDITS] = JSON.stringify(credits);
  if (jobs.length) saved[JOBS] = JSON.stringify(jobRows(jobs));
  if (wild.length) saved[WILD] = JSON.stringify(wild);
  if (heaps.length) saved[HEAPS] = JSON.stringify(heaps);
  if (orders.length) saved[ORDERS] = JSON.stringify(orderRows(orders));
  if (soil.length) saved[SOIL] = JSON.stringify(soil);
  for (const { member, bag: own, gear: tools } of hands) saved[HAND + member] = JSON.stringify({ bag: own, gear: tools });
  for (const pit of pits) Object.assign(saved, pitEntries(pit));
  for (const { region, natural, state, openedAt, tick: grown } of groves) {
    saved[groveKey(region.id, 'kopf')] = JSON.stringify({ region, openedAt, tick: grown } satisfies GroveHead);
    // Je Platz eine Ziffer, Zeile für Zeile.
    saved[groveKey(region.id, 'baeume')] = JSON.stringify(natural.species.join(''));
    saved[groveKey(region.id, 'stand')] = JSON.stringify(state);
  }
  for (const plant of plants) {
    for (const [key, text] of Object.entries(plant.saved)) saved[plantKey(plant.id) + key] = text;
  }
  saved[HEAD] = JSON.stringify({
    format: worksite.orders.some((o) => o.workers !== undefined) ? WORKSITE_FORMAT : PLAIN_FORMAT, id, revision, tick, nextSeq,
    entries: Object.keys(saved).length + 1,
    pits: pits.map((p) => p.region.id),
    groves: groves.map((g) => g.region.id),
    plants: plants.map(({ saved: _, ...rest }) => rest),
  } satisfies Head);
  return saved;
}

/** Was sich von `before` nach `after` ändert. */
export function changedEntries(before: SavedWorksite, after: SavedWorksite): { put: [key: string, text: string][]; remove: string[] } {
  return {
    put: Object.entries(after).filter(([key, text]) => before[key] !== text),
    remove: Object.keys(before).filter((key) => after[key] === undefined),
  };
}

/** `newer`: von einer neueren App. `broken`: beschädigt. Beides bleibt liegen und wird nie überschrieben. */
export type WorksiteResult = { ok: true; worksite: Worksite } | { ok: false; reason: 'newer' | 'broken' };

const BROKEN: WorksiteResult = { ok: false, reason: 'broken' };
const NEWER: WorksiteResult = { ok: false, reason: 'newer' };
const isCount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;

/** Unbekannte Felder kommen nie in den Stand. */
export function loadWorksite(saved: SavedWorksite, world: WorldVersions): WorksiteResult {
  try {
    const head = JSON.parse(saved[HEAD]!) as Head;
    if (!isCount(head.format)) return BROKEN;
    // Vor allem anderen: Was eine neuere Fassung anders zählt, ist nicht beschädigt.
    if (head.format > WORKSITE_FORMAT) return NEWER;
    if (typeof head.id !== 'string' || head.id === '' || ![head.revision, head.tick, head.nextSeq].every(isCount)) return BROKEN;
    if (head.entries !== Object.keys(saved).length) return BROKEN;
    // Auch was der Kopf nicht nennt, wäre verloren.
    const groveIds = head.groves ?? [];
    const known = [...head.pits.map((id) => pitKey(id, '')), ...groveIds.map((id) => groveKey(id, '')), ...head.plants.map(({ id }) => plantKey(id))];
    if (Object.keys(saved).some((key) => key !== HEAD && key !== BAG && !(key === CREDITS && head.format >= 3) && !(key === GEAR && head.format >= 2) && !(key === STATIONS && head.format >= 4) && !(key === JOBS && head.format >= 5) && !(key === WILD && head.format >= 6) && !(key === HEAPS && head.format >= 8) && !((key === ORDERS || key === SOIL) && head.format >= 9) && !(key.startsWith(HAND) && head.format >= 7) && !known.some((prefix) => key.startsWith(prefix)))) return BROKEN;
    const pits: Pit[] = [];
    const open = head.format < 9 ? undefined : openLand(saved, head.pits);
    for (const id of head.pits) {
      // Bauplätze und offenes Land stoßen ohne festen Rand aneinander. Fehlt der Nachbar inzwischen (Bauplatz entfernt, Graben neu
      // begonnen), bleibt dort eine Stufe; der Stand ist deshalb nicht beschädigt.
      const seamed = open && (isLandId(id) || id.startsWith('fabrik-'));
      const read = loadPit(saved, id, world, seamed ? () => true : open?.ids.has(id) ? open.tiles : undefined);
      if (typeof read === 'string') return read === 'newer' ? NEWER : BROKEN;
      const { region } = read;
      if (region.layer !== 'group' || region.owner !== head.id || checkRegion(pits.map((p) => p.region), region) !== null) return BROKEN;
      pits.push(read);
    }
    const groves: Grove[] = [];
    for (const id of groveIds) {
      const grove = readGrove(id, head.id, saved);
      if (!grove || checkRegion(groves.map((g) => g.region), grove.region) !== null) return BROKEN;
      groves.push(grove);
    }
    const gear = head.format < 2 ? EMPTY_GEAR : (JSON.parse(saved[GEAR]!) as Gear);
    if (!validGear(gear)) return BROKEN;
    const stations = head.format < 4 ? [] : readStations(JSON.parse(saved[STATIONS]!), pits.map((p) => p.region), open ? pits.map((p) => p.region).filter((r) => isLandId(r.id) || r.id.startsWith('fabrik-')) : []);
    if (!stations) return BROKEN;
    const plants = head.plants.map((plant) => readPlant(plant, saved));
    const bag = JSON.parse(saved[BAG]!) as Bag | null;
    if (!plants.every((plant) => plant !== null) || new Set(plants.map((plant) => plant.id)).size !== plants.length) return BROKEN;
    const state = checkBag(bag);
    if (state !== 'ok') return state === 'unknown' ? NEWER : BROKEN;
    const credits = JSON.parse(saved[CREDITS] ?? '[]') as Credit[];
    const credited = checkCredits(credits);
    if (credited !== 'ok') return credited === 'unknown' ? NEWER : BROKEN;
    const jobs = readJobs(JSON.parse(saved[JOBS] ?? '[]'));
    if (!Array.isArray(jobs)) return jobs === 'unknown' ? NEWER : BROKEN;
    const wild: unknown = JSON.parse(saved[WILD] ?? '[]');
    if (!validCuts(wild)) return BROKEN;
    const heaps = JSON.parse(saved[HEAPS] ?? '[]') as Heap[];
    const lying = checkHeaps(heaps, MEMBER);
    if (lying !== 'ok') return lying === 'unknown' ? NEWER : BROKEN;
    const orders = readOrders(JSON.parse(saved[ORDERS] ?? '[]'));
    if (!Array.isArray(orders)) return orders === 'unknown' ? NEWER : BROKEN;
    const soil = JSON.parse(saved[SOIL] ?? '[]') as SoilHeap[];
    const piled = checkSoil(soil);
    if (piled !== 'ok') return piled === 'unknown' ? NEWER : BROKEN;
    const hands: MemberHand[] = [];
    for (const key of Object.keys(saved).filter((k) => k.startsWith(HAND)).sort()) {
      const member = key.slice(HAND.length);
      const own = JSON.parse(saved[key]!) as { bag: Bag; gear: Gear };
      const known = checkBag(own.bag);
      if (known === 'unknown') return NEWER;
      if (known !== 'ok' || !MEMBER.test(member) || !validGear(own.gear)) return BROKEN;
      hands.push({ member, bag: readBag(own.bag), gear: readGear(own.gear) });
    }
    return { ok: true, worksite: { id: head.id, revision: head.revision, tick: head.tick, nextSeq: head.nextSeq, bag: readBag(bag!), gear: readGear(gear), credits: credits.map(({ mine, serial, taken }) => ({ mine, serial, taken })), pits, groves, wild: wild.map(([x, z, since, work]): WildCut => [x, z, since, work]), heaps, orders, soil, stations, jobs, plants, hands } };
  } catch {
    return BROKEN;
  }
}

const readBag = ({ materials, wares }: Bag): Bag => ({ materials, wares });
const readGear = ({ tools: { hoe, axe }, saplings }: Gear): Gear => ({ tools: { hoe, axe }, saplings });

/** Die Gebiete, die im offenen Land aufgehen (`connectedLand`), und dessen Kacheln. */
function openLand(saved: SavedWorksite, ids: readonly string[]): { ids: Set<string>; tiles: Open } {
  const regions = ids.map((id) => (JSON.parse(saved[pitKey(id, 'kopf')]!) as PitHead).region);
  const land = connectedLand(regions);
  const tiles = new Set(regions.filter((r) => land.has(r.id)).flatMap((r) => [...tilesOf(r)].map(({ key }) => key)));
  return { ids: land, tiles: (tx, tz) => tiles.has(tileKey(tx, tz)) };
}

type Open = (tx: number, tz: number) => boolean;

/**
 * Liest ein Gebiet aus `pitEntries`. Wirft bei fehlenden Einträgen. Wem es gehören darf, prüft der Aufrufer.
 * `open` für Stücke im offenen Land: Dort ist auch die Naht zum Nachbarstück veränderlich.
 */
export function loadPit(saved: SavedWorksite, id: string, world: WorldVersions, open?: Open): Pit | 'newer' | 'broken' {
  const head = JSON.parse(saved[pitKey(id, 'kopf')]!) as PitHead;
  const state = stampState(head.stamp, world);
  if (state === 'newer') return 'newer';
  if (state === 'invalid' || !PART_ID.test(id) || head.region.id !== id || checkRegion([], head.region) !== null) return 'broken';
  return readPit(head, saved, open) ?? 'broken';
}

function readPit(head: PitHead, saved: SavedWorksite, open?: Open): Pit | null {
  const { sliding } = head;
  const { id, layer, owner, tx, tz, tw, th } = head.region;
  const region: Region = { id, layer, owner, tx, tz, tw, th };
  const { format, ground: groundVersion, strata, material, revision } = head.stamp;
  const stamp: LayerStamp = { format, ground: groundVersion, strata, material, revision };
  const width = region.tw * TILE_CELLS;
  const height = region.th * TILE_CELLS;
  const heights = new Array<number>(width * height);
  const columns: [number, Column][] = [];
  for (const { key, first } of tilesOf(region)) {
    const at = (n: number): number => first + Math.floor(n / TILE_CELLS) * width + (n % TILE_CELLS);
    const steps = JSON.parse(saved[pitKey(region.id, `grund:${key}`)]!) as number[];
    if (steps.length !== TILE_CELLS * TILE_CELLS || !steps.every(Number.isInteger)) return null;
    let cm = 0;
    steps.forEach((step, n) => (heights[at(n)] = cm += step));
    const rows = JSON.parse(saved[pitKey(region.id, `saeulen:${key}`)] ?? '[]') as ColumnRow[];
    for (const [n, firm, ...flat] of rows) {
      if (!isCount(n) || n >= TILE_CELLS * TILE_CELLS || flat.length % 2 !== 0) return null;
      const loose = Array.from({ length: flat.length / 2 }, (_, k) => [flat[2 * k]!, flat[2 * k + 1]!] as const);
      const index = at(n);
      const column = { firm: firm!, loose };
      const i = region.tx * TILE_CELLS + (index % width);
      const j = region.tz * TILE_CELLS + Math.floor(index / width);
      if (!validColumn(column, heights[index]!) || !(open ? editableIn(open, i, j) : editable(region, i, j))) return null;
      columns.push([index, column]);
    }
  }
  const ground: FrozenGround = { width, height, cm: Int16Array.from(heights) };
  // Erst prüfen, dann vertrauen: In `Int16Array` liefen zu große Zahlen still über.
  if (!heights.every((cm, n) => cm === ground.cm[n]) || !validGround(region, ground)) return null;
  columns.sort(([a], [b]) => a - b);
  if (columns.some(([index], n) => n > 0 && columns[n - 1]![0] === index)) return null;
  if (!sliding.every((n) => isCount(n) && n < width * height) || new Set(sliding).size !== sliding.length) return null;
  return { region, stamp, ground, columns, sliding };
}

function readGrove(id: string, owner: string, saved: SavedWorksite): Grove | null {
  const head = JSON.parse(saved[groveKey(id, 'kopf')]!) as GroveHead;
  const { openedAt, tick } = head;
  const { layer, tx, tz, tw, th } = head.region;
  const region: Region = { id: head.region.id, layer, owner: head.region.owner, tx, tz, tw, th };
  if (!PART_ID.test(id) || region.id !== id || region.layer !== 'group' || region.owner !== owner || !isCount(openedAt) || !isCount(tick)) return null;
  const digits = JSON.parse(saved[groveKey(id, 'baeume')]!) as string;
  const state = JSON.parse(saved[groveKey(id, 'stand')]!) as ForestState;
  if (typeof digits !== 'string' || !/^\d*$/.test(digits)) return null;
  const natural: FrozenForest = { width: region.tw * TILE_SLOTS, height: region.th * TILE_SLOTS, species: Uint8Array.from(digits, Number) };
  return validForest(region, natural) && validForestState(region, state) ? { region, natural, state, openedAt, tick } : null;
}

/** Den Inhalt der Fabrik prüft erst `loadFactory`. */
function readPlant({ id, computedUntil, anchors, origin }: Head['plants'][number], saved: SavedWorksite): Plant | null {
  if (typeof id !== 'string' || !PART_ID.test(id)) return null;
  const prefix = plantKey(id);
  const entries: SavedFactory = {};
  for (const [key, text] of Object.entries(saved)) if (key.startsWith(prefix)) entries[key.slice(prefix.length)] = text;
  if (Object.keys(entries).length === 0 || (computedUntil !== null && !isCount(computedUntil))) return null;
  if (!anchors.every((a) => isCount(a.site) && Number.isInteger(a.i) && Number.isInteger(a.j))) return null;
  if (origin !== null && (!isCount(origin.adoptedAt) || (origin.level !== null && typeof origin.level !== 'string'))) return null;
  return {
    id, saved: entries, computedUntil,
    anchors: anchors.map(({ site, i, j }) => ({ site, i, j })),
    origin: origin && { adoptedAt: origin.adoptedAt, level: origin.level },
  };
}

/** Kurze Prüfzahl eines Stands: Rechnen zwei Geräte dasselbe, ist sie gleich. Kein Schutz vor Absicht. */
export function fingerprint(saved: SavedWorksite): string {
  let a = 0x811c9dc5;
  let b = 0x9e3779b9;
  for (const key of Object.keys(saved).sort()) {
    const text = `${key}\n${saved[key]!}\n`;
    for (let k = 0; k < text.length; k++) {
      a = Math.imul(a ^ text.charCodeAt(k), 16777619);
      b = Math.imul(b ^ text.charCodeAt(k), 0x5bd1e995) ^ (b >>> 15);
    }
  }
  return `${(a >>> 0).toString(16)}-${(b >>> 0).toString(16)}`;
}

/** Wer was gebaut hat, wem wie viel im Lager gehört und wer eine Baustelle gesetzt oder ein Gleis geplant hat, samt ihren Fuhren (`packages/fabrik-gelaende/src/save.ts`). */
const WHOSE = /^fabrik:[^:]+:(erbauer|vorrat|baustellen|fuhren|gleisplaene)$/;

const isPersonal = (key: string): boolean => key.startsWith(HAND) || key === ORDERS || key === HEAPS || WHOSE.test(key);

/** Teilt einen Stand: was für alle gleich ist, und die Einträge, in denen Kennungen stehen können. */
export function splitPersonal(saved: SavedWorksite): [common: SavedWorksite, personal: SavedWorksite] {
  const part = (personal: boolean): SavedWorksite => Object.fromEntries(Object.entries(saved).filter(([key]) => isPersonal(key) === personal));
  return [part(false), part(true)];
}

/** Fingerabdruck einer gemeinsamen Stadt in zwei Teilen: Der Server rechnet den ersten einmal für alle, den zweiten je Gerät. */
export const cityPrint = (saved: SavedWorksite): string => splitPersonal(saved).map(fingerprint).join('.');

type ByPerson<T> = [who: string, value: T][];
const byKey = <T>(rows: ByPerson<T>): ByPerson<T> => rows.sort(([a], [b]) => (a < b ? -1 : 1));

/**
 * Derselbe Stand mit anderen Kennungen (`name`), Zeichen für Zeichen so, wie ein Gerät ihn sichert, das mit ihnen rechnet: Was nach
 * Personen geordnet ist, wird neu geordnet.
 */
export function renamedEntries(saved: SavedWorksite, name: (who: string) => string): SavedWorksite {
  const out: SavedWorksite = {};
  const hands: ByPerson<string> = [];
  for (const [key, text] of Object.entries(saved)) {
    if (key.startsWith(HAND)) hands.push([HAND + name(key.slice(HAND.length)), text]);
    else out[key] = isPersonal(key) ? renamedText(key, text, name) : text;
  }
  return Object.assign(out, Object.fromEntries(byKey(hands)));
}

function renamedText(key: string, text: string, name: (who: string) => string): string {
  const people = (all: Record<string, unknown>) => Object.fromEntries(byKey(Object.entries(all).map(([who, v]) => [name(who), v])));
  const row = (v: unknown): unknown => {
    switch (key === ORDERS || key === HEAPS ? key : WHOSE.exec(key)![1]) {
      case ORDERS: return (v as unknown[]).map((cell, n) => (n === 3 ? name(cell as string) : cell));
      case HEAPS: return (v as unknown[]).map((cell, n) => (n === 5 ? name(cell as string) : cell));
      case 'erbauer': {
        const [site, houses, lanes] = v as [number, Record<string, unknown>, Record<string, unknown>];
        return [site, people(houses), people(lanes)];
      }
      case 'vorrat': {
        const [site, shares] = v as [number, ByPerson<unknown>];
        return [site, byKey(shares.map(([who, goods]) => [name(who), goods]))];
      }
      default: {
        const { owner } = v as { owner?: string };
        return owner ? { ...(v as object), owner: name(owner) } : v;
      }
    }
  };
  try {
    const rows: unknown = JSON.parse(text);
    // Die Fuhren sind kein Verzeichnis und nennen niemanden.
    return Array.isArray(rows) ? JSON.stringify(rows.map(row)) : text;
  } catch {
    // Beschädigtes zählt beim Laden als leer.
    return '[]';
  }
}

/** Der Stand zum bloßen Ansehen: was gegraben, gefällt und gebaut ist, ohne alles, was zu einer Person gehört. */
export function shownEntries(saved: SavedWorksite): SavedWorksite {
  const shown = Object.fromEntries(Object.entries(saved).filter(([key]) => !key.startsWith(HAND) && !WHOSE.test(key)));
  // `by` (Spalte 4) sagt, wer den Auftrag gab.
  if (shown[ORDERS]) shown[ORDERS] = JSON.stringify((JSON.parse(shown[ORDERS]) as unknown[][]).map((row) => row.map((v, n) => (n === 3 ? '' : v))));
  if (shown[HEAPS]) shown[HEAPS] = JSON.stringify((JSON.parse(shown[HEAPS]) as Heap[]).map((heap) => heap.slice(0, 5)));
  shown[HEAD] = JSON.stringify({ ...(JSON.parse(shown[HEAD]!) as object), entries: Object.keys(shown).length });
  return shown;
}

/** Was sich an einer laufenden Fabrik ständig ändert, ohne dass jemand etwas gebaut hat. */
const RUNNING = /^kopf$|^(gebiet|wald):[^:]+:kopf$|^fabrik:[^:]+:(kopf|verkehr|fahrplan|ort:\d+:(kopf|lauf:.*))$/;

/** Sieht der zweite Stand anders aus als der erste? */
export function looksChanged(before: SavedWorksite, after: SavedWorksite): boolean {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  // Kommt ein Gebiet dazu oder fällt weg, zählt auch dessen Kopf.
  return [...keys].some((key) => before[key] !== after[key] && !(RUNNING.test(key) && before[key] !== undefined && after[key] !== undefined));
}
