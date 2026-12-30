/**
 * Tiere locken, halten, Nachwuchs. Wilde Tiere stehen an festen Stellen; wer eines füttert, dem folgt es, und in einem Gehege mit
 * Platz bleibt es. Zwei gleiche im Gehege bekommen mit Futter ein Junges. Kein Tier hungert, läuft weg oder stirbt. Futter ist
 * Korn vom Hofstapel. Reines JSON.
 */
import { cellKey } from './cells';
import type { Plot } from './crops';
import { MAX_ANIMALS_PER_PEN, PASTURE, type Animal, type Farms, type Pen } from './find';

export const ANIMALS: Readonly<Record<Animal, { one: string; many: string; young: string; cost: number }>> = {
  chicken: { one: 'Huhn', many: 'Hühner', young: 'Küken', cost: 1 },
  sheep: { one: 'Schaf', many: 'Schafe', young: 'Lamm', cost: 2 },
  goat: { one: 'Ziege', many: 'Ziegen', young: 'Zicklein', cost: 2 },
  cow: { one: 'Kuh', many: 'Kühe', young: 'Kalb', cost: 3 },
};
const KINDS = Object.keys(ANIMALS) as Animal[];

/** Ein Tier. `home`: bleibt im Gehege, sonst folgt es. `born`: Junge tragen den Zeitpunkt, gefangene 0. */
export interface Beast {
  kind: Animal;
  x: number;
  z: number;
  home: boolean;
  born: number;
}

export interface Herd {
  animals: readonly Beast[];
  /** Bis wann an der wilden Stelle noch kein neues Tier steht. */
  away: Readonly<Partial<Record<Animal, number>>>;
}

export const EMPTY_HERD: Herd = { animals: [], away: {} };

export interface WildSpot {
  kind: Animal;
  x: number;
  z: number;
}

/** So lange bis zum nächsten wilden Tier, bis zum nächsten Jungen und bis ein Junges groß ist. Startwerte für die Probe. */
export const WILD_MS = 60_000;
export const BREED_MS = 60_000;
export const GROW_UP_MS = 90_000;
export const MAX_FOLLOWERS = 3;
/** So nah am Ziel muss ein Tier sein (Meter). */
export const TOUCH_M = 1.2;

export const isYoung = (beast: Beast, now: number): boolean => beast.born > 0 && now - beast.born < GROW_UP_MS;
export const wildReady = (herd: Herd, kind: Animal, now: number): boolean => now >= (herd.away[kind] ?? 0);

export function penAt({ pens }: Farms, x: number, z: number): Pen | null {
  const key = cellKey(Math.floor(x), Math.floor(z));
  return pens.find((p) => p.cells.includes(key)) ?? null;
}

const homeIn = (herd: Herd, pen: Pen): Beast[] => {
  const cells = new Set(pen.cells);
  return herd.animals.filter((b) => b.home && cells.has(cellKey(Math.floor(b.x), Math.floor(b.z))));
};

/** Steht ein Gehege mit Tieren höchstens `reach` Meter (auch schräg) entfernt? Dessen Dung verdoppelt die Ernte. */
export function manured(herd: Herd, farms: Farms, x: number, z: number, reach: number): boolean {
  return farms.pens.some((pen) => homeIn(herd, pen).length > 0 && pen.cells.some((key) => {
    const [px, pz] = key.split(',').map(Number) as [number, number];
    return Math.abs(px - Math.floor(x)) <= reach && Math.abs(pz - Math.floor(z)) <= reach;
  }));
}

/** Passt noch ein Tier dieser Art hinein? Verschiedene Arten teilen sich die Weide. */
export function fits(herd: Herd, pen: Pen, kind: Animal): boolean {
  const { space, min } = PASTURE[kind];
  const area = kind === 'goat' ? pen.hillside : pen.flat;
  const here = homeIn(herd, pen);
  const used = here.reduce((sum, b) => sum + PASTURE[b.kind].space, 0);
  return pen.gates > 0 && area >= min && here.length < MAX_ANIMALS_PER_PEN && used + space <= area;
}

/** Wer gerade folgt und in einem Gehege mit Platz steht, bleibt dort. */
export function settle(herd: Herd, farms: Farms): Herd {
  let next = herd;
  herd.animals.forEach((beast, at) => {
    if (beast.home) return;
    const pen = penAt(farms, beast.x, beast.z);
    if (pen && fits(next, pen, beast.kind)) next = { ...next, animals: next.animals.map((b, k) => (k === at ? { ...b, home: true } : b)) };
  });
  return next;
}

export type FeedRefusal = 'food' | 'followers' | 'alone' | 'young' | 'full' | 'wait' | 'outside';

export interface Feeding {
  herd: Herd;
  plot: Plot;
  farms: Farms;
  wild: readonly WildSpot[];
  aim: { x: number; z: number };
  now: number;
}

export type Fed =
  | { herd: Herd; plot: Plot; done: 'lured' | 'born'; kind: Animal }
  | { done: 'refused'; refusal: FeedRefusal; kind: Animal }
  /** Am Ziel steht kein Tier; dann gilt der Handgriff dem Boden. */
  | { done: 'nothing' };

/** Was am Ziel steht: ein eigenes Tier (Index) oder ein wildes. */
export function beastAt(herd: Herd, wild: readonly WildSpot[], aim: { x: number; z: number }, now: number): { at: number } | { wild: WildSpot } | null {
  const near = (p: { x: number; z: number }) => Math.hypot(p.x - aim.x, p.z - aim.z);
  let best: { at: number } | { wild: WildSpot } | null = null;
  let distance = TOUCH_M;
  herd.animals.forEach((b, at) => {
    // Wer folgt, steht nur im Weg; füttern kann man ihn nicht noch einmal.
    if (b.home && near(b) <= distance) [best, distance] = [{ at }, near(b)];
  });
  for (const spot of wild) if (wildReady(herd, spot.kind, now) && near(spot) <= distance) [best, distance] = [{ wild: spot }, near(spot)];
  return best;
}

/** Füttern: ein wildes Tier anlocken oder im Gehege Nachwuchs bekommen. */
export function feed({ herd, plot, farms, wild, aim, now }: Feeding): Fed {
  const target = beastAt(herd, wild, aim, now);
  if (!target) return { done: 'nothing' };
  const kind = 'wild' in target ? target.wild.kind : herd.animals[target.at]!.kind;
  const no = (refusal: FeedRefusal): Fed => ({ done: 'refused', refusal, kind });
  const { cost } = ANIMALS[kind];
  const grain = plot.stack.grain ?? 0;
  const pay = (): Plot => ({ ...plot, stack: { ...plot.stack, grain: grain - cost } });

  if ('wild' in target) {
    if (herd.animals.filter((b) => !b.home).length >= MAX_FOLLOWERS) return no('followers');
    if (grain < cost) return no('food');
    const beast: Beast = { kind, x: target.wild.x, z: target.wild.z, home: false, born: 0 };
    return { done: 'lured', kind, plot: pay(), herd: { animals: [...herd.animals, beast], away: { ...herd.away, [kind]: now + WILD_MS } } };
  }
  const parent = herd.animals[target.at]!;
  const pen = penAt(farms, parent.x, parent.z);
  if (!pen) return no('outside');
  if (isYoung(parent, now)) return no('young');
  const same = homeIn(herd, pen).filter((b) => b.kind === kind);
  if (same.filter((b) => !isYoung(b, now)).length < 2) return no('alone');
  if (same.some((b) => b.born > 0 && now - b.born < BREED_MS)) return no('wait');
  if (!fits(herd, pen, kind)) return no('full');
  if (grain < cost) return no('food');
  // Das Junge steht auf einem freien Feld des Geheges, möglichst bei dem, das gefüttert wurde.
  const taken = new Set(herd.animals.map((b) => cellKey(Math.floor(b.x), Math.floor(b.z))));
  const spot = pen.cells
    .filter((key) => !taken.has(key))
    .map((key) => key.split(',').map(Number) as [number, number])
    .map(([x, z]) => ({ x: x + 0.5, z: z + 0.5 }))
    .sort((a, b) => Math.hypot(a.x - parent.x, a.z - parent.z) - Math.hypot(b.x - parent.x, b.z - parent.z))[0] ?? parent;
  return { done: 'born', kind, plot: pay(), herd: { ...herd, animals: [...herd.animals, { kind, x: spot.x, z: spot.z, home: true, born: now }] } };
}

export function feedText(fed: Exclude<Fed, { done: 'nothing' }>): string {
  const { one, many, young, cost } = ANIMALS[fed.kind];
  if (fed.done !== 'refused') return fed.done === 'born' ? `Nachwuchs: ein ${young}!` : `${one} frisst und folgt dir. Führ es in ein Gehege mit Tor.`;
  return {
    food: `Dafür brauchst du ${cost} Korn auf dem Hofstapel. Säe und ernte Korn.`,
    followers: `Mehr als ${MAX_FOLLOWERS} Tiere folgen dir nicht. Bring erst eines ins Gehege.`,
    alone: `Für Nachwuchs braucht es zwei große ${many} im Gehege.`,
    young: `Das ${young} muss erst groß werden.`,
    full: 'Das Gehege ist voll. Bau es größer oder ein zweites.',
    wait: 'Gerade war erst Nachwuchs da. Warte ein wenig.',
    outside: 'Hier fehlt das Gehege.',
  }[fed.refusal];
}

/** „2 Hühner, 1 Schaf“, `null` = noch keine Tiere im Gehege. */
export function herdSummary({ animals }: Herd): string | null {
  const parts = KINDS.flatMap((kind) => {
    const n = animals.filter((b) => b.home && b.kind === kind).length;
    return n ? [`${n} ${n === 1 ? ANIMALS[kind].one : ANIMALS[kind].many}`] : [];
  });
  return parts.length > 0 ? `Tiere: ${parts.join(', ')}.` : null;
}

export function validHerd(v: unknown): v is Herd {
  const record = (o: unknown): o is Record<string, unknown> => typeof o === 'object' && o !== null && !Array.isArray(o);
  if (!record(v) || !Array.isArray(v.animals) || !record(v.away) || v.animals.length > 500) return false;
  return v.animals.every((b) => record(b) && KINDS.includes(b.kind as Animal) && Number.isFinite(b.x) && Number.isFinite(b.z)
    && typeof b.home === 'boolean' && Number.isFinite(b.born))
    && Object.entries(v.away).every(([kind, t]) => KINDS.includes(kind as Animal) && Number.isFinite(t));
}
