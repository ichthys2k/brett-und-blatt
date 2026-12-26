import { nextRandom } from '@brett-und-blatt/strategie/light';
import type { Lane } from './arena';
import { atHome, fxRing, fxSparkle, gap, landing, news, nextId, runtimeOf } from './core';
import { mapOf } from './maps';
import { TUNE } from './tuning';
import { kindIndex, type ArenaState, type Helper, type Hero, type Unit } from './types';

/*
 * Winterbäckerei: Nasse Helfer und Waldlager verlieren Zutaten. Wer darüberläuft, hebt sie auf und bringt sie zum eigenen
 * Ofen; wer nass wird, verliert sie wieder. Hat ein Team genug abgeliefert, läuft auf jedem Weg ein Riesen-Mutschelmann
 * los und macht die Schneemänner der anderen nass. Danach braucht dasselbe Team mehr Zutaten.
 */

export interface Item {
  id: number;
  x: number;
  z: number;
  /** Rest der Zeit am Boden (s). */
  t: number;
}

export interface Bakery {
  items: Item[];
  /** Getragene Zutaten je Platz. */
  carry: number[];
  /** Im Ofen je Team (seit dem letzten Riesen). */
  stock: [number, number];
  /** Gebackene Riesen je Team. */
  done: [number, number];
}

export const freshBakery = (): Bakery => ({ items: [], carry: [0, 0, 0, 0, 0, 0], stock: [0, 0], done: [0, 0] });

/** So viele Zutaten braucht der nächste Riese dieses Teams. */
export const needOf = (b: Bakery, team: 1 | 2): number => TUNE.bakery.need + TUNE.bakery.needUp * b.done[team - 1]!;

export const MUTSCHELMANN = (): number => kindIndex('mutschelmann');
export const isGiant = (u: Unit): boolean => u.sort === 'helfer' && u.kind === MUTSCHELMANN();

/** Legt `n` Zutaten um einen Punkt auf freien Boden; die ältesten verschwinden, wenn es zu viele werden. */
function scatter(s: ArenaState, x: number, z: number, n: number): void {
  const b = s.bakery!;
  for (let i = 0; i < n; i += 1) {
    const a = nextRandom(s) * Math.PI * 2;
    const r = n > 1 ? 0.6 + nextRandom(s) * 1.1 : 0;
    const [px, pz] = landing(s, x + Math.cos(a) * r, z + Math.sin(a) * r);
    b.items.push({ id: nextId(s), x: px, z: pz, t: TUNE.bakery.life });
  }
  if (b.items.length > TUNE.bakery.max) b.items.splice(0, b.items.length - TUNE.bakery.max);
}

/** Jemand ist nass geworden: Helfer und Lager verlieren Zutaten, Figuren alles, was sie tragen. */
export function bakeryWet(s: ArenaState, t: Unit): void {
  const b = s.bakery;
  if (!b) return;
  if (t.sort === 'held') {
    const slot = (t as Hero).slot;
    if (b.carry[slot]! > 0) scatter(s, t.x, t.z, b.carry[slot]!);
    b.carry[slot] = 0;
  } else if (t.sort === 'lager') scatter(s, t.x, t.z, TUNE.bakery.camp);
  else if (t.sort === 'helfer' && !isGiant(t) && (t.kind === 1 || nextRandom(s) < TUNE.bakery.drop)) scatter(s, t.x, t.z, 1);
}

/** Ein Riesen-Mutschelmann je Weg, am eigenen Ende los. */
export function spawnGiants(s: ArenaState, team: 1 | 2): void {
  const T = TUNE.bakery.giant;
  const map = mapOf(s);
  const dry = T.dry * TUNE.pace[s.options.minutes].snow;
  map.lanes.forEach((line, lane) => {
    const [x, z] = line[team === 1 ? 1 : line.length - 2]!;
    const giant: Helper = {
      id: nextId(s), team, sort: 'helfer', kind: MUTSCHELMANN(), x, z, yaw: team === 1 ? Math.PI / 2 : -Math.PI / 2, r: 1, speed: T.speed, goal: null, arrive: 0.5, moving: false,
      dry, max: dry, guard: 0, cd: 1, tgt: 0, act: 0, buffs: [], vis: 3, lane: lane as Lane, wp: 2, life: T.life, amt: T.arm, by: 0,
    };
    s.helpers.push(giant);
    runtimeOf(s).byId.set(giant.id, giant);
    fxRing(s, x, z, 3, 0.8, 1, team);
    fxSparkle(s, x, z, 1, team);
  });
}

export function stepBakery(s: ArenaState, dt: number): void {
  const b = s.bakery!;
  const T = TUNE.bakery;
  for (const item of b.items) item.t -= dt;
  // Wer am nächsten steht, hebt auf; bei Gleichstand wechselt die Reihenfolge, damit keine Seite vorn liegt.
  const heroes = s.tick % 2 ? s.heroes : [...s.heroes].reverse();
  b.items = b.items.filter((item) => {
    if (item.t <= 0) return false;
    let best: Hero | null = null;
    let bestD: number = T.reach;
    for (const h of heroes) {
      if (h.wet > 0 || h.leap || b.carry[h.slot]! >= T.carry) continue;
      const d = gap(h, item);
      if (d < bestD) {
        bestD = d;
        best = h;
      }
    }
    if (!best) return true;
    b.carry[best.slot]! += 1;
    return false;
  });
  for (const h of heroes) {
    if (h.wet > 0 || !b.carry[h.slot] || !atHome(h)) continue;
    b.stock[h.team - 1]! += b.carry[h.slot]!;
    b.carry[h.slot] = 0;
    fxSparkle(s, h.x, h.z, 1, h.team);
  }
  for (const team of s.tick % 2 ? ([1, 2] as const) : ([2, 1] as const)) {
    const need = needOf(b, team);
    if (b.stock[team - 1]! < need) continue;
    b.stock[team - 1]! -= need;
    b.done[team - 1]! += 1;
    spawnGiants(s, team);
    news(s, 'riese', team);
  }
}
