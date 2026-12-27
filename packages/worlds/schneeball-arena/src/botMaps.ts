import { nextRandom } from '@brett-und-blatt/strategie/light';
import { spawnOf } from './arena';
import { isGiant, needOf } from './bakery';
import { slideAt, slideRadius } from './bells';
import { at, covered, go, nextSolid, useAbilities } from './bot';
import { isSnowGiant, snowGiantOf } from './snowgiant';
import { castAbility } from './abilities';
import { atHome, gap, isFoe, isUp, reach, sees } from './core';
import { mapOf } from './maps';
import { TUNE } from './tuning';
import type { ArenaState, Hero } from './types';
import { BELL_SPOTS, FIRE_SPOTS, MANTLE_SPOT } from './yards';

/* Was Bots auf den Karten mit eigener Mechanik zusätzlich tun: Zutaten und Riesen, Glocken und Lawinen, Feuerschalen und Schneeriese. */

const nearestOf = (h: Hero, foes: readonly Hero[]): Hero | null => [...foes].sort((p, q) => gap(p, h) - gap(q, h))[0] ?? null;

/** Aus der Bahn einer Lawine gehen. */
export function dodgeSlide(s: ArenaState, h: Hero): boolean {
  if (!s.bells || h.bot === 'leicht') return false;
  for (const slide of s.bells.slides) {
    if (slide.team === h.team) continue;
    const l = slideAt(s, slide);
    const rx = h.x - l.x;
    const rz = h.z - l.z;
    const along = rx * l.dx + rz * l.dz;
    const side = rx * l.dz - rz * l.dx;
    const r = slideRadius(slide.k);
    if (along < -r || along > TUNE.bells.speed * 1.2 || Math.abs(side) > r + 0.5) continue;
    const k = side >= 0 ? 1 : -1;
    go(h, h.x + l.dz * k * (r + 1.5), h.z - l.dx * k * (r + 1.5));
    return true;
  }
  return false;
}

/**
 * Läutende Glocken: Zwei Figuren halten die eigene Seite der Aufstellung (je eine Glocke), die dritte geht dorthin, wo eine
 * fehlt. In der Unterzahl wird nicht einzeln hineingelaufen. Leichte Bots lassen eine Figur auf dem Weg.
 */
export function ringBells(s: ArenaState, h: Hero, foes: Hero[], pals: Hero[]): boolean {
  const bells = s.bells;
  if (!bells || !s.event || s.event.phase === 0) return false;
  const nth = h.slot % 3;
  if (h.bot === 'leicht' && nth === 2) return false;
  const missing = ([0, 1] as const).filter((i) => bells.owner[i] !== h.team || bells.pull[i] * (h.team === 1 ? 1 : -1) < 0.9);
  let i: 0 | 1 = nth === 1 ? 1 : 0;
  if (nth === 2) i = missing[0] ?? (s.heroes.some((f) => f.team !== h.team && isUp(f) && sees(h.team, f) && gap(f, { x: BELL_SPOTS[1]![0], z: BELL_SPOTS[1]![1] }) < 9) ? 1 : 0);
  const count = (b: 0 | 1, team: number, known: boolean): number =>
    s.heroes.filter((f) => f !== h && f.team === team && isUp(f) && (!known || sees(h.team, f)) && gap(f, { x: BELL_SPOTS[b]![0], z: BELL_SPOTS[b]![1] }) < 7).length;
  const other = (1 - i) as 0 | 1;
  const enemy = h.team === 1 ? 2 : 1;
  if (h.bot !== 'leicht' && count(i, enemy, true) > count(i, h.team, false) + 1 && count(other, enemy, true) <= count(other, h.team, false)) i = other;
  const [bx, bz] = BELL_SPOTS[i]!;
  const closest = nearestOf(h, foes);
  if (closest) useAbilities(s, h, closest, foes, pals, false);
  if (h.leap) return true;
  const x = bx + (h.team === 1 ? -1 : 1) * 0.9;
  const z = bz + (nth - 1) * 0.9;
  if (gap(h, { x: bx, z: bz }) <= TUNE.bells.reach - 0.8) {
    // Unter der Glocke stehen bleiben und von hier werfen.
    if (closest && reach(h, closest) <= h.s.range) at(h, closest);
    else h.order = { k: 'none' };
    if (closest && gap(closest, { x: bx, z: bz }) > TUNE.bells.reach + 1) h.order = { k: 'none' };
  } else if (closest && reach(h, closest) <= h.s.range) h.order = { k: 'advance', x, z };
  else go(h, x, z);
  return true;
}

/** Heim zum Ofen: unbeobachtet und weit weg mit dem Heimweg, sonst zu Fuß. */
function deliver(s: ArenaState, h: Hero, foes: Hero[]): void {
  const [hx, hz] = spawnOf(h.team);
  if (foes.length === 0 && s.time - h.hurtAt > 2 && gap(h, { x: hx, z: hz }) > 24 && !covered(s, h.team, h.x, h.z)) {
    h.order = { k: 'none' };
    h.recall = TUNE.recall;
  } else go(h, hx, hz);
}

/** Zutaten: abliefern, wenn es sich lohnt, sonst aufsammeln, was in der Nähe liegt. */
export function gatherBot(s: ArenaState, h: Hero, foes: Hero[]): boolean {
  const b = s.bakery;
  if (!b) return false;
  const T = TUNE.bakery;
  const carry = b.carry[h.slot]!;
  const enough = s.heroes.reduce((a, f) => a + (f.team === h.team ? b.carry[f.slot]! : 0), 0) + b.stock[h.team - 1]! >= needOf(b, h.team);
  const limit = h.bot === 'leicht' ? 4 : 3;
  if (carry > 0 && !atHome(h) && (carry >= Math.min(limit, T.carry) || enough)) {
    deliver(s, h, foes);
    return true;
  }
  if (carry >= T.carry) return false;
  const close = nearestOf(h, foes);
  const far = h.bot === 'leicht' ? 7 : close && gap(close, h) < 8 ? 4 : 13;
  let best: { x: number; z: number } | null = null;
  let bestD: number = far;
  for (const item of b.items) {
    const d = gap(h, item);
    if (d < bestD && !covered(s, h.team, item.x, item.z, 0.5)) {
      bestD = d;
      best = item;
    }
  }
  if (!best || (h.bot === 'leicht' && nextRandom(s) < 0.3)) return false;
  go(h, best.x, best.z);
  return true;
}

/** Riesen-Mutschelmänner: den der anderen aufhalten, den eigenen begleiten. */
export function giantBot(s: ArenaState, h: Hero, foes: Hero[], pals: Hero[]): boolean {
  if (!s.bakery) return false;
  const map = mapOf(s);
  const [hx] = spawnOf(h.team);
  const lane = map.lanes.length === 1 ? 0 : h.brain.lane;
  // Der gefährlichste der anderen: schon auf unserer Hälfte, auf dem eigenen Weg zuerst.
  let foe = null;
  let score = Infinity;
  for (const u of s.helpers) {
    if (!isGiant(u) || u.team === h.team || !isFoe(s, h.team, u) || !sees(h.team, u)) continue;
    const near = Math.abs(u.x - hx) + (u.lane === lane ? 0 : 12);
    if (near < 46 && gap(h, u) < 34 && near < score) {
      score = near;
      foe = u;
    }
  }
  if (foe) {
    useAbilities(s, h, null, foes, pals, false);
    if (h.leap) return true;
    if (reach(h, foe) < h.s.range + 8) at(h, foe);
    else h.order = { k: 'advance', x: foe.x, z: foe.z };
    return true;
  }
  const own = s.helpers.find((u) => isGiant(u) && u.team === h.team && u.dry > 0 && u.lane === lane);
  // Weit weg lohnt sich das Nachlaufen nicht; am Schneemann übernimmt das Belagern.
  if (!own || gap(h, own) > 40 || (gap(h, own) < 6 && covered(s, h.team, own.x, own.z, 2))) return false;
  useAbilities(s, h, null, foes, pals, false);
  if (h.leap) return true;
  const x = own.x + (h.team === 1 ? -2 : 2);
  const z = own.z + ((h.slot % 3) - 1) * 1.4;
  h.order = { k: 'advance', x, z };
  return true;
}

/** Als Schneeriese: zum nächsten Schneemann (bzw. zur Fahne) stapfen, unterwegs Stampfer und Riesenball. */
export function driveSnowGiant(s: ArenaState, h: Hero, foes: Hero[]): void {
  const g = s.snowgiant!;
  const G = TUNE.snowGiant;
  const near = (r: number): number => foes.filter((f) => gap(f, h) <= r).length;
  const helpers = s.helpers.filter((u) => u.team !== h.team && u.dry > 0 && gap(u, h) <= G.stomp.r - 0.5).length;
  const clumsy = h.bot === 'leicht' && nextRandom(s) < 0.7;
  if (!clumsy) {
    if (g.cd[1] <= 0 && (near(G.stomp.r - 0.4) > 0 || helpers >= 3)) castAbility(s, h, 1, {});
    else if (g.cd[0] <= 0) {
      const t = nearestOf(h, foes);
      if (t && gap(t, h) < G.ball.range - 1.5) castAbility(s, h, 0, { x: t.x, z: t.z });
    }
  }
  const map = mapOf(s);
  const goal = nextSolid(s, h.team, map.lanes.length === 1 ? 0 : g.lane);
  if (reach(h, goal) <= h.s.range + 0.5) {
    at(h, goal);
    return;
  }
  // Unterwegs werfen; erst bis auf den Weg, dann am Ziel entlang.
  const off = h.team === 1 ? -2 : 2;
  h.order = { k: 'advance', x: goal.x + off, z: goal.z };
}

/** Den Schneeriesen der anderen nass machen: hingehen und werfen, aus dem Stampfer heraus, wer weiter werfen kann. */
export function counterSnowGiant(s: ArenaState, h: Hero, foes: Hero[], pals: Hero[]): boolean {
  const giant = snowGiantOf(s);
  if (!giant || giant.team === h.team || giant.wet > 0) return false;
  const d = gap(h, giant);
  // Leichte Bots wehren sich nur, wenn er bei ihnen auftaucht.
  if (d > (h.bot === 'leicht' ? 24 : h.bot === 'mittel' ? 30 : 45)) return false;
  useAbilities(s, h, giant, foes.includes(giant) ? foes : [...foes, giant], pals, false);
  if (h.leap) return true;
  if (h.bot === 'schwer' && h.s.range > TUNE.snowGiant.stomp.r + 0.6 && d < TUNE.snowGiant.stomp.r + 0.2 && s.snowgiant!.cd[1] < 1) {
    go(h, h.x + ((h.x - giant.x) / (d || 1)) * 3, h.z + ((h.z - giant.z) / (d || 1)) * 3);
    return true;
  }
  if (reach(h, giant) <= h.s.range + 2) at(h, giant);
  else h.order = { k: 'advance', x: giant.x, z: giant.z };
  return true;
}

/** Den eigenen Schneeriesen begleiten (zwei von dreien, wenn er nicht zu weit weg ist). */
export function escortSnowGiant(s: ArenaState, h: Hero, foes: Hero[], pals: Hero[]): boolean {
  const giant = snowGiantOf(s);
  if (!giant || giant.team !== h.team || giant === h || h.slot % 3 === (giant.slot + 1) % 3) return false;
  const d = gap(h, giant);
  if (d > 34) return false;
  const close = nearestOf(h, foes);
  useAbilities(s, h, close, foes, pals, false);
  if (h.leap) return true;
  if (close && reach(h, close) <= h.s.range) at(h, close);
  else h.order = { k: 'advance', x: giant.x + (h.team === 1 ? -2 : 2), z: giant.z + ((h.slot % 3) - 1) * 2 * (h.team === 1 ? 1 : -1) };
  return true;
}

/**
 * Feuerschalen: je eine Figur an jede Schale, die dritte an den Mantel. Brennen beide fürs eigene Team, holt die dritte den
 * Mantel; fehlt sie, läuft die Figur von der oberen Schale hin. Haben die anderen beide, gehen alle zum Mantel. Leichte
 * Bots lassen eine Figur auf dem Weg.
 */
export function warmBot(s: ArenaState, h: Hero, foes: Hero[], pals: Hero[]): boolean {
  const g = s.snowgiant;
  if (!g || !s.event || s.event.phase === 0 || g.slot >= 0) return false;
  const nth = h.slot % 3;
  const enemy = h.team === 1 ? 2 : 1;
  if (h.bot === 'leicht' && nth === 2) return false;
  const center = { x: MANTLE_SPOT[0], z: MANTLE_SPOT[1] };
  const mine = g.owner[0] === h.team && g.owner[1] === h.team;
  const theirs = g.owner[0] === enemy && g.owner[1] === enemy;
  const helper = s.heroes.some((f) => f !== h && f.team === h.team && f.slot % 3 === 2 && isUp(f) && gap(f, center) < 9);
  // Punktsymmetrisch wie die Startplätze: Team Blatt nimmt die Schalen andersherum.
  const turn = h.team === 1 ? 1 : -1;
  // 0 und 1: Schale, 2: Mantel.
  let goal = nth === 2 || h.team === 1 ? nth : 1 - nth;
  if (theirs) goal = 2;
  else if (mine && nth === 0 && (!helper || h.bot === 'leicht')) goal = 2;
  else if (!mine && nth === 2 && s.event.phase === 2) {
    // Fehlt eine Schale, hilft die dritte dort.
    const missing = ([0, 1] as const).filter((i) => g.owner[i] !== h.team);
    if (missing.length === 1) goal = missing[0]!;
  }
  const spot = goal === 2 ? center : { x: FIRE_SPOTS[goal]![0], z: FIRE_SPOTS[goal]![1] };
  const closest = nearestOf(h, foes);
  if (closest) useAbilities(s, h, closest, foes, pals, false);
  if (h.leap) return true;
  const x = spot.x + (h.team === 1 ? -0.9 : 0.9);
  const z = spot.z + (nth - 1) * 0.6 * turn;
  const radius = goal === 2 ? TUNE.snowGiant.mantle : TUNE.snowGiant.reach;
  if (gap(h, spot) <= radius - 0.6) {
    // Stehen bleiben und von hier werfen; nicht hinterherlaufen.
    if (closest && reach(h, closest) <= h.s.range) at(h, closest);
    else h.order = { k: 'none' };
  } else if (closest && reach(h, closest) <= h.s.range && goal !== 2) h.order = { k: 'advance', x, z };
  else go(h, x, z);
  return true;
}
