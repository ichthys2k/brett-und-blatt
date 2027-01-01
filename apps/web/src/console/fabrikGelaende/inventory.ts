/*
 * Umräumen von Hand (Inventar I4, Plan `docs/plaene/fabrik/inventar.md`): welches Lager in Reichweite ist, was darin auf welchen
 * Plätzen liegt und welche Züge aus dem Verschieben im Fenster werden. Rein, ohne React, three und DOM. Bewegt wird allein über
 * `Runner.stow` und `Runner.fetch`; wo ein Stapel liegt, ist nur Anzeige.
 */
import { WARES, isHandover, type Site } from '@brett-und-blatt/fabrik';
import { lagerOrt } from '@brett-und-blatt/fabrik-gelaende/baustellen';
import { NO_PURSE, stocked, unloadable, type Purse } from '@brett-und-blatt/fabrik-gelaende/shared/cost';
import type { Works } from '@brett-und-blatt/fabrik-gelaende/works';
import { CELL_M } from '@brett-und-blatt/gelaende';
import { BAG_CONTAINER, BAG_WARES, DIG_ITEMS } from '@brett-und-blatt/graben';
import { reconcileSlots, type Container, type HudIntent, type SlotLayout } from '@brett-und-blatt/hud/light';

/** In den Zügen steht 0 für das Baulager. */
export const YARD = 0;
export const STORE_CONTAINER = 'lager';
/** So nah (Meter) muss die Figur zum Umräumen stehen. */
export const REACH_M = 8;
/** Davor steht, wer höchstens so weit weg ist: Dann öffnet „Benutzen“ das Lager. */
const USE_M = 3;
const STACK = 10;
const ROW = 9;

export interface Feet { x: number; z: number }
export type Counts = Readonly<Record<string, number>>;

/** Abstand zum Rand des Lagers in Metern, beim Baulager zu seiner Stelle; `null`, wenn es das Lager nicht gibt. */
export function awayFrom(works: Works, area: number, id: number, { x, z }: Feet): number | null {
  const hill = works.hills[area];
  if (!hill) return null;
  if (id === YARD) {
    const { i, j } = lagerOrt(hill.area);
    return Math.hypot(x - i * CELL_M, z - j * CELL_M);
  }
  const store = hill.site.buildings.get(id);
  if (store?.type.kind !== 'store' || isHandover(store.type)) return null;
  const { corner, side } = hill.area;
  const [left, top] = [corner.x + (store.at % side), corner.z + Math.floor(store.at / side)];
  return Math.hypot(Math.max(left - x, 0, x - left - store.type.width), Math.max(top - z, 0, z - top - store.type.height));
}

/** Das Lager, vor dem die Figur steht. Das Baulager zählt nur, wo Bauen Material kostet (`yard`). */
export function storeBefore(works: Works, feet: Feet, yard: boolean): { area: number; id: number } | null {
  let best: { area: number; id: number } | null = null;
  let nearest = USE_M;
  works.hills.forEach((hill, area) => {
    const ids = [...hill.site.buildings.values()].filter((b) => b.type.kind === 'store' && !isHandover(b.type)).map((b) => b.id);
    for (const id of yard ? [...ids, YARD] : ids) {
      const away = awayFrom(works, area, id, feet);
      if (away === null || away > nearest || (away === nearest && best)) continue;
      nearest = away;
      best = { area, id };
    }
  });
  return best;
}

/** Warum man hier nur hineinsehen darf; `null` = Umräumen geht. */
export function lookOnly(works: Works, area: number, id: number, purse: Purse | null, feet: Feet | null, locked: string | null): string | null {
  if (locked) return locked;
  if (!purse) return 'Hier hast du keinen Beutel. Du kannst nur hineinsehen.';
  if (purse === NO_PURSE) return 'Dein Beutel wird noch geladen.';
  if (id !== YARD && purse.mine?.(works.hills[area]!.site, id) === false) return 'Dieses Lager hat jemand anders gebaut. Du kannst nur hineinsehen.';
  const away = feet && awayFrom(works, area, id, feet);
  return away === null || away > REACH_M ? `Deine Figur steht zu weit weg. Zum Umräumen geh bis auf ${REACH_M} Meter heran.` : null;
}

export const storeCounts = (site: Site, id: number, purse: Purse | null): Counts =>
  Object.fromEntries((id === YARD ? stocked(site, purse) : WARES.map((w) => [w.id, site.buildings.get(id)?.input[w.id] ?? 0] as const)).filter(([, n]) => n > 0).map(([ware, n]) => [WARES[ware]!.key, n]));

export const bagCounts = (purse: Purse): Counts => Object.fromEntries(DIG_ITEMS.map(({ id }) => [id, purse.count(id)] as const).filter(([, n]) => n > 0));

export const sumOf = (counts: Counts): number => Object.values(counts).reduce((a, b) => a + b, 0);

/** Der Beutel als Zählbeutel, wie `bagContainer`, nur aus den Zahlen. */
export const bagOf = (counts: Counts): Container => ({
  id: BAG_CONTAINER, form: 'pouch', slots: Object.entries(counts).map(([item, count]) => ({ item, count })), owner: { kind: 'player', id: 'ich' }, authority: 'host', rev: 0,
});

/**
 * Plätze eines Lagers. `before` hält die Stapel an ihrer Stelle, solange das Fenster offen ist: Die Fabrik läuft weiter, und unter
 * dem Finger darf nichts wegrutschen. Solange noch etwas hineinpasst, ist ein Platz frei.
 */
export function storeSlots(before: SlotLayout, counts: Counts, capacity: number | null): SlotLayout {
  const size = Math.max(2 * ROW, Math.ceil((capacity ?? 0) / STACK / ROW) * ROW);
  const slots = reconcileSlots(before, counts, DIG_ITEMS, {}, size);
  const full = capacity !== null && sumOf(counts) >= capacity;
  return full || slots.includes(null) ? slots : [...slots, ...Array.from({ length: ROW }, () => null)];
}

/** Ein Wunsch aus dem Fenster: `n` Stück aus dem Lager heraus (`out`) oder hinein. */
export interface Wish { out: boolean; item: string; n: number }

/** Was ein Verschieben bedeutet; `null`, wenn dabei nichts den Behälter wechselt. */
export function wishOf(intent: HudIntent, bag: Container, store: Container): Wish | null {
  if (intent.type !== 'move' && intent.type !== 'quick') return null;
  if (intent.type === 'move' && intent.to.container === intent.from.container) return null;
  const out = intent.from.container === store.id;
  const stack = (out ? store : bag).slots[intent.from.index];
  return stack ? { out, item: stack.item, n: Math.min(intent.count ?? stack.count, stack.count) } : null;
}

export interface Step { out: boolean; ware: number; n: number; /** So viel war gewünscht. */ asked: number }

export const FULL_BAG = `Dein Beutel ist voll. Er fasst ${BAG_WARES} Waren, Angebrochenes zählt mit.`;
export const YARD_OUT = 'Aus dem Baulager kommt Material nur durch Bauen wieder heraus.';
export const YARD_ONLY = 'Ins Baulager kommt nur Baumaterial. Anderes bekämst du dort nicht wieder heraus.';

/**
 * Macht aus allen Wünschen eines Handgriffs die Züge, je Ware und Richtung einen: „Alles nehmen“ soll in der gemeinsamen Stadt nicht
 * je Stapel einen Zug schicken. Was sicher nicht geht, fällt gleich weg und steht in `why`; genau prüfen die Regeln.
 */
export function stepsFor(wishes: readonly Wish[], id: number, purse: Purse): { steps: Step[]; why: string | null } {
  const merged = new Map<string, Wish>();
  for (const wish of wishes) {
    const key = `${wish.out}:${wish.item}`;
    merged.set(key, { ...wish, n: wish.n + (merged.get(key)?.n ?? 0) });
  }
  const useful = new Set(unloadable(purse).map(([ware]) => ware));
  const steps: Step[] = [];
  let why: string | null = null;
  let room = BAG_WARES - sumOf(bagCounts(purse));
  for (const { out, item, n: asked } of merged.values()) {
    const ware = WARES.find((w) => w.key === item)?.id;
    if (ware === undefined) continue;
    if (id === YARD && (out || !useful.has(ware))) {
      why = out ? YARD_OUT : YARD_ONLY;
      continue;
    }
    const n = out ? Math.min(asked, room) : asked;
    if (n <= 0) {
      why = FULL_BAG;
      continue;
    }
    if (out) room -= n;
    steps.push({ out, ware, n, asked });
  }
  return { steps, why };
}

/** Satz, wenn nur ein Teil hineinpasste. */
export const partText = ({ out, ware, asked }: Step, moved: number): string | null =>
  (moved >= asked ? null : `Nur ${moved} von ${asked} ${WARES[ware]!.name} ${moved === 1 ? 'passte' : 'passten'} ${out ? 'in deinen Beutel' : 'ins Lager'}.`);
