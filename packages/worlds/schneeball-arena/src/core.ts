import { FlowCache, NeighborGrid, canSee, createVision, isBlockedAt, nearestFree, nextRandom, setBlocked, updateVision, type Seer, type StratMap } from '@brett-und-blatt/strategie/light';
import { bakeryWet, isGiant } from './bakery';
import { HOME_RADIUS, freshMap, spawnOf, type ArenaLayout } from './arena';
import { mapOf } from './maps';
import { isSnowGiant, shedSnowGiant } from './snowgiant';
import { HERO_MODULES } from './helden';
import type { HeroModule } from './helden/types';
import { HEROES, HERO_IDS, LEVEL_XP, MAX_LEVEL, type HeroDef } from './heroes';
import { ITEMS } from './items';
import { BOT_TUNE, TUNE } from './tuning';
import { kindIndex, type Area, type ArenaState, type BuffKind, type Fixed, type Hero, type HeroStats, type HitEffect, type Shot, type Unit } from './types';

/* Bausteine der Simulation: Laufzeit-Speicher, Werte, Zustände, Nässe, Belohnung, Wurf und Ereignisse. */

export interface Runtime {
  map: StratMap;
  flows: FlowCache;
  grid: NeighborGrid<Unit>;
  vision: [Uint8Array, Uint8Array];
  byId: Map<number, Unit>;
}

const runtimes = new WeakMap<ArenaState, Runtime>();

/** Laufzeit-Speicher zum Stand (Karte mit Mauern, Flussfelder, Sicht); entsteht bei Bedarf neu, etwa nach `load`. */
export function runtimeOf(s: ArenaState): Runtime {
  let rt = runtimes.get(s);
  if (!rt) {
    const map = freshMap(mapOf(s).layout);
    for (const w of s.walls) for (const c of w.cells) map.blocked[c] = 1;
    rt = { map, flows: new FlowCache(map, 48), grid: new NeighborGrid<Unit>(2), vision: [createVision(map).fill(1), createVision(map).fill(1)], byId: new Map() };
    runtimes.set(s, rt);
    reindex(s, rt);
    refreshVision(s, rt);
    refreshVisible(s, rt);
  }
  return rt;
}

export function reindex(s: ArenaState, rt: Runtime): void {
  rt.byId.clear();
  for (const list of [s.heroes, s.helpers, s.snowmen, s.banners, s.camps] as Unit[][]) for (const u of list) rt.byId.set(u.id, u);
}

/** Beendet, geschmolzen, unterwegs nach Hause: zählt nicht mehr als Ziel. */
export const isUp = (u: Unit): boolean => u.dry > 0 && !(u.sort === 'held' && (u as Hero).wet > 0);

export function refreshVision(s: ArenaState, rt: Runtime): void {
  for (const team of [1, 2] as const) {
    const seers: Seer[] = [];
    for (const h of s.heroes) if (h.team === team && h.wet <= 0) seers.push({ x: h.x, z: h.z, sight: h.s.sight });
    for (const h of s.helpers) if (h.team === team) seers.push({ x: h.x, z: h.z, sight: 7 });
    for (const f of s.snowmen) if (f.team === team && f.dry > 0) seers.push({ x: f.x, z: f.z, sight: 10 });
    const [hx, hz] = spawnOf(team);
    seers.push({ x: hx, z: hz, sight: 13 });
    for (const a of s.areas) if (a.kind === 'laterne' && a.team === team) seers.push({ x: a.x, z: a.z, sight: a.r + 2 });
    updateVision(rt.map, rt.vision[team - 1]!, seers);
    // „Hört, ihr Leut“: kurz ist der ganze Platz zu sehen.
    if (s.areas.some((a) => a.kind === 'ausruf' && a.team === team)) rt.vision[team - 1]!.fill(2);
  }
}

const cellOf = (x: number, z: number): number => Math.max(0, Math.min(71, Math.floor(z + 36))) * 72 + Math.max(0, Math.min(71, Math.floor(x + 36)));
/** Steht der Punkt im Licht einer Laterne dieses Teams? */
export const inLantern = (s: ArenaState, team: number, x: number, z: number): boolean => s.areas.some((a) => a.kind === 'laterne' && a.team === team && Math.hypot(a.x - x, a.z - z) <= a.r);
export const inBrush = (layout: ArenaLayout, x: number, z: number): boolean => layout.brush[cellOf(x, z)] === 1;

export function buff(u: Unit, k: BuffKind): number {
  for (const b of u.buffs) if (b.k === k) return b.v;
  return 0;
}
export const hasBuff = (u: Unit, k: BuffKind): boolean => u.buffs.some((b) => b.k === k);
export function dropBuff(u: Unit, k: BuffKind): void {
  if (hasBuff(u, k)) u.buffs = u.buffs.filter((b) => b.k !== k);
}
/** Gibt einen Zustand; derselbe zählt nicht doppelt, der stärkere und längere gilt. */
export function addBuff(u: Unit, k: BuffKind, t: number, v: number): void {
  if (u.sort === 'schneemann' || u.sort === 'fahne') return;
  // Einen Schneeriesen hält nichts fest; bremsen lässt er sich nur halb.
  if (isSnowGiant(u)) {
    if (k === 'fest' || k === 'schreck' || k === 'aussetzen' || k === 'wirr' || k === 'paar' || k === 'sitzt') return;
    if (k === 'langsam') v *= TUNE.snowGiant.slowed;
  }
  const old = u.buffs.find((b) => b.k === k);
  if (old) {
    old.t = Math.max(old.t, t);
    old.v = Math.max(old.v, v);
  } else u.buffs.push({ k, t, v });
}

/** Wer sieht was? Feld in Sicht, dazu Gebüsch (nur aus 3 m) und Tarnkarte (nur aus 1,5 m). */
export function refreshVisible(s: ArenaState, rt: Runtime): void {
  const layout = mapOf(s).layout;
  const mark = (u: Unit, closer: number): void => {
    let vis = 0;
    // Ein Schneeriese ist zu groß zum Verstecken.
    if (isSnowGiant(u)) {
      u.vis = 3;
      return;
    }
    for (const team of [1, 2] as const) {
      if (u.team === team) {
        vis |= team;
        continue;
      }
      // Im Laternenlicht und vor einer feinen Nase hilft kein Versteck und keine Verkleidung.
      if (inLantern(s, team, u.x, u.z) || sensed(s, team, u)) {
        vis |= team;
        continue;
      }
      if (!canSee(rt.map, rt.vision[team - 1]!, u.x, u.z)) continue;
      const near = inDust(s, u) ? Math.min(closer || 2, 2) : closer;
      // Wer sich als Schneemann ausgibt, ist für die anderen keine Figur (die Ansicht zeigt die Attrappe).
      if (hasBuff(u, 'pose')) continue;
      if (near > 0) {
        let found = false;
        const c2 = near * near;
        for (const h of s.heroes) if (h.team === team && h.wet <= 0 && (h.x - u.x) ** 2 + (h.z - u.z) ** 2 <= c2) found = true;
        if (!found) for (const h of s.helpers) if (h.team === team && (h.x - u.x) ** 2 + (h.z - u.z) ** 2 <= c2) found = true;
        if (!found) continue;
      }
      vis |= team;
    }
    u.vis = vis;
  };
  for (const h of s.heroes) mark(h, h.reveal > 0 || h.wet > 0 ? 0 : hasBuff(h, 'tarnung') ? 1.5 : inBrush(layout, h.x, h.z) ? 3 : 0);
  for (const h of s.helpers) mark(h, 0);
  for (const list of [s.snowmen, s.banners, s.camps]) for (const u of list) mark(u, 0);
  for (const t of s.things ?? []) t.vis = t.team | (canSee(rt.map, rt.vision[t.team === 1 ? 1 : 0]!, t.x, t.z) ? 3 - t.team : 0);
}

/** Spürt jemand aus dem Team diese Figur (nur Figuren und Helfer)? */
const sensed = (s: ArenaState, team: number, u: Unit): boolean =>
  (u.sort === 'held' || u.sort === 'helfer') && s.heroes.some((h) => {
    const r = h.team === team && h.wet <= 0 ? moduleOf(h)?.senses : undefined;
    return r !== undefined && (h.x - u.x) ** 2 + (h.z - u.z) ** 2 <= r * r;
  });
/** Steht die Figur in der Mehlwolke ihres eigenen Teams? */
const inDust = (s: ArenaState, u: Unit): boolean => s.areas.some((a) => a.kind === 'mehlstaub' && a.team === u.team && Math.hypot(a.x - u.x, a.z - u.z) <= a.r);
export const sees = (team: number, u: { vis: number }): boolean => (u.vis & team) !== 0;

export const heroDef = (h: Hero): HeroDef => HEROES[HERO_IDS[h.hero]!];
/** Datei der Figur (nur Figuren unter `helden/`). */
export const moduleOf = (h: Hero): HeroModule | undefined => (isSnowGiant(h) ? undefined : moduleById(h));
/** Wie `moduleOf`, auch im Riesenmantel (für schon aufgestellte Dinge). */
export const moduleById = (h: Hero): HeroModule | undefined => (HERO_MODULES as Partial<Record<string, HeroModule>>)[HERO_IDS[h.hero]!];
/** Anteil, um den Bremsen und Schieben schwächer wirken. */
const resistOf = (u: Unit): number => (u.sort === 'held' ? (moduleOf(u as Hero)?.resist?.(u as Hero) ?? 0) : 0);

export function heroStats(h: Hero): HeroStats & { max: number; guard: number } {
  const b = heroDef(h).base;
  const l = h.level - 1;
  const out = {
    max: b.dry + b.dryUp * l,
    guard: b.guard + b.guardUp * l,
    arm: b.arm + b.armUp * l,
    craft: 0,
    every: b.every,
    range: b.range,
    speed: b.speed,
    regen: b.regen + 0.25 * l,
    maxPuste: b.puste + b.pusteUp * l,
    pusteRegen: b.pusteRegen + 0.18 * l,
    haste: 0,
    sight: 10,
    cookies: 0,
  };
  let rate = 0;
  for (const i of h.items) {
    const st = ITEMS[i]?.stats;
    if (!st) continue;
    out.max += st.dry ?? 0;
    out.guard += st.guard ?? 0;
    out.arm += st.arm ?? 0;
    out.craft += st.craft ?? 0;
    out.speed += st.speed ?? 0;
    out.regen += st.regen ?? 0;
    out.maxPuste += st.puste ?? 0;
    out.pusteRegen += st.pusteRegen ?? 0;
    out.haste = Math.max(out.haste, st.haste ?? 0);
    out.sight += st.sight ?? 0;
    out.cookies += st.cookies ?? 0;
    rate += st.rate ?? 0;
  }
  moduleOf(h)?.stats?.(h, out);
  // Schneeburg (Benno): weiter werfen und trockener bleiben, für alle im Team.
  if (hasBuff(h, 'burg')) {
    out.range += 2;
    out.guard += buff(h, 'burg');
  }
  // Im Riesenmantel gelten die Werte des Riesen, egal wer darin steckt.
  if (hasBuff(h, 'riesig')) {
    const G = TUNE.snowGiant;
    Object.assign(out, { max: buff(h, 'riesig'), guard: G.guard, arm: G.arm, speed: G.speed, range: G.range, every: G.every, regen: 0, sight: 12 });
    rate = 0;
  }
  out.every /= (1 + rate / 100) * (1 + buff(h, 'takt'));
  if (hasBuff(h, 'laune')) {
    out.arm *= 1.12;
    out.craft += 10;
  }
  if (!h.by) out.arm *= BOT_TUNE[h.bot].arm;
  let v = out.speed * (1 + buff(h, 'flott')) * (1 + buff(h, 'punsch')) * (1 - buff(h, 'langsam') * (1 - resistOf(h)));
  if (hasBuff(h, 'wirr')) v *= 0.6;
  if (hasBuff(h, 'festung') || hasBuff(h, 'schreck') || hasBuff(h, 'fest') || hasBuff(h, 'sitzt') || hasBuff(h, 'aussetzen')) v = 0;
  out.speed = v;
  return out;
}

/** Rechnet die Werte neu; steigt die Obergrenze, wächst die Trockenheit mit. */
export function refreshStats(h: Hero): void {
  const { max, guard, ...rest } = heroStats(h);
  if (h.max !== max) {
    if (h.wet <= 0 && h.dry > 0) h.dry = Math.max(1, Math.min(max, h.dry + Math.max(0, max - h.max)));
    h.max = max;
  }
  h.guard = guard;
  h.s = rest;
  h.speed = rest.speed;
}

export const atHome = (h: { x: number; z: number; team: number }): boolean => {
  const [x, z] = spawnOf(h.team as 1 | 2);
  return Math.hypot(h.x - x, h.z - z) <= HOME_RADIUS;
};

export const isThaw = (s: ArenaState): boolean => s.time >= s.len * TUNE.thawFrom;

/** Schneemann bzw. Teamfahne erreichbar? Innen erst nach außen, die Teamfahne erst nach einem ganzen Weg. */
export function isOpen(s: ArenaState, u: Unit): boolean {
  if (u.sort === 'schneemann') {
    const i = (u as Fixed).spot;
    return mapOf(s).snowmen[i]!.row === 0 || s.snowmen[i - 1]!.dry <= 0;
  }
  if (u.sort === 'fahne') return bannerOpen(s, u.team as 1 | 2);
  return true;
}
export function bannerOpen(s: ArenaState, team: 1 | 2): boolean {
  return mapOf(s).lanes.some((_, lane) => laneDown(s, team, lane));
}
/** Sind alle Schneemänner dieses Teams auf dem Weg geschmolzen? */
function laneDown(s: ArenaState, team: number, lane: number): boolean {
  return mapOf(s).snowmen.every((p, i) => p.team !== team || p.lane !== lane || s.snowmen[i]!.dry <= 0);
}

/** Darf `u` diese Figur nass machen? */
export function isFoe(s: ArenaState, team: number, t: Unit): boolean {
  return t.team !== team && isUp(t) && isOpen(s, t);
}

export const gap = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);
/** Abstand bis zum Rand des Ziels. */
export const reach = (a: { x: number; z: number }, t: Unit): number => gap(a, t) - t.r;

/* ---------- Ereignisse ---------- */

export const FX = { throw: 0, splash: 1, ring: 2, wave: 3, hearts: 4, confetti: 5, sparkle: 6, stop: 7, dice: 8, cast: 9, float: 10 } as const;
export const THROW_LOOKS = ['schnee', 'wasser', 'karte', 'wuerfel', 'herz', 'brezel'] as const;
export const SPLASH_LOOKS = ['schnee', 'wasser'] as const;
export const WAVE_LOOKS = ['wasser', 'eis', 'schnee'] as const;
/** Farben für Ringe und Funkeln (Nummer im Ereignis). */
export const FX_COLORS = ['#ffffff', '#ffd76a', '#ff8fa8', '#8fd0ff', '#c79bff', '#8fe0b0'] as const;
export const NEWS = ['schneemann', 'heldNass', 'lager', 'tauwetter', 'stufe', 'teamfahneOffen', 'welle', 'kugelKommt', 'kugelLos', 'kugelTrifft', 'riese', 'glockenKommen', 'glockenLos', 'glocke', 'lawine', 'feuer', 'feuerLos', 'feuerschale', 'mantel', 'riesenEnde'] as const;
export type NewsKind = (typeof NEWS)[number];

export const t10 = (v: number): number => Math.round(v * 10);

function maskAt(s: ArenaState, points: readonly (readonly [number, number])[], team: number): number {
  const rt = runtimeOf(s);
  let mask = team === 1 || team === 2 ? team : 0;
  for (const tm of [1, 2] as const) if (points.some(([x, z]) => canSee(rt.map, rt.vision[tm - 1]!, x, z))) mask |= tm;
  return mask;
}
export function emit(s: ArenaState, team: number, points: readonly (readonly [number, number])[], row: number[]): void {
  s.serial += 1;
  s.fx.push({ n: s.serial, at: s.time, mask: maskAt(s, points, team), row });
}
export function news(s: ArenaState, kind: NewsKind, team: number, a = 0, mask = 3): void {
  s.serial += 1;
  s.news.push({ n: s.serial, at: s.time, mask, row: [NEWS.indexOf(kind), team, a] });
}
export const fxSplash = (s: ArenaState, x: number, z: number, r: number, team: number, look = 0): void => emit(s, team, [[x, z]], [FX.splash, t10(x), t10(z), t10(r), team, look]);
export const fxRing = (s: ArenaState, x: number, z: number, r: number, seconds: number, color: number, team: number): void => emit(s, team, [[x, z]], [FX.ring, t10(x), t10(z), t10(r), t10(seconds), color]);
export const fxHearts = (s: ArenaState, x: number, z: number, r: number, team: number): void => emit(s, team, [[x, z]], [FX.hearts, t10(x), t10(z), t10(r)]);
export const fxConfetti = (s: ArenaState, x: number, z: number, r: number, team: number): void => emit(s, team, [[x, z]], [FX.confetti, t10(x), t10(z), t10(r)]);
export const fxSparkle = (s: ArenaState, x: number, z: number, color: number, team: number): void => emit(s, team, [[x, z]], [FX.sparkle, t10(x), t10(z), color]);
export const fxDice = (s: ArenaState, x: number, z: number, pips: number, second: number, team: number): void => emit(s, team, [[x, z]], [FX.dice, t10(x), t10(z), pips, second]);

/* ---------- Trockenheit ---------- */

/** Trocknet eine Figur; Rückgabe: was wirklich ankam. */
export function dryUp(s: ArenaState, u: Unit, amount: number, by: Hero | null): number {
  if (!isUp(u)) return 0;
  const got = Math.min(isSnowGiant(u) ? amount * TUNE.snowGiant.heal : amount, u.max - u.dry);
  if (got <= 0) return 0;
  u.dry += got;
  if (by) by.made[3]! += got;
  void s;
  return got;
}

/** Steht die Figur auf einem „Sicheren Feld“? Dort wird niemand nass, und niemand wirft von dort. */
export const inSafe = (s: ArenaState, u: Unit): boolean => (u.sort === 'held' || u.sort === 'helfer' || u.sort === 'doppel' || u.sort === 'lager') && s.areas.some((a) => a.kind === 'sicher' && Math.hypot(a.x - u.x, a.z - u.z) <= a.r);

/** Macht nass. `skill`: Fähigkeiten wirken nicht auf Schneemänner und Teamfahne. */
export function soak(s: ArenaState, t: Unit, amount: number, src: Unit | null, skill: boolean, mirrored = false): void {
  if (!isUp(t) || s.over) return;
  if (src && !isFoe(s, src.team, t)) return;
  if (inSafe(s, t) || (src && inSafe(s, src))) return;
  const solid = t.sort === 'schneemann' || t.sort === 'fahne';
  if (solid && skill) return;
  const hero = src && src.sort === 'held' ? (src as Hero) : null;
  let amt = (amount * 100) / (100 + Math.max(0, t.guard));
  if (solid) {
    if (isThaw(s)) amt *= TUNE.thaw + TUNE.thawUp * ((s.time / s.len - TUNE.thawFrom) / (1 - TUNE.thawFrom));
    // Der Schneeriese braucht am Schneemann keine Helfer.
    if (hero && !isSnowGiant(hero) && !s.helpers.some((h) => h.team === hero.team && h.sort === 'helfer' && gap(h, t) < 8.5)) amt *= TUNE.aloneVsSnow;
    if (src && src.kind === 1) amt *= TUNE.sledgeVsSnow;
    if (hero && isSnowGiant(hero)) amt *= TUNE.snowGiant.solid;
    // Am Schneemann helfen auch leichte Bots mit voller Kraft, sonst bliebe die Runde stehen.
    if (hero && !hero.by) amt /= BOT_TUNE[hero.bot].arm;
    // Vom großen Niesen aufgeweicht.
    const mush = s.areas.find((a) => a.kind === 'matsch' && a.team !== t.team && Math.hypot(a.x - t.x, a.z - t.z) < 0.5);
    if (mush) amt *= 1 + mush.v;
    (t as Fixed).hurtAt = s.time;
  }
  if (t.sort === 'held') {
    const h = t as Hero;
    if (HERO_IDS[h.hero] === 'bruno' && !isSnowGiant(h) && h.dry < h.max * 0.4) amt *= 0.75;
    if (s.areas.some((a) => a.kind === 'festung' && a.team === h.team && Math.hypot(a.x - h.x, a.z - h.z) <= a.r)) amt *= 0.5;
    if (src) amt *= moduleOf(h)?.guardFrom?.(s, h, src) ?? 1;
    h.hurtAt = s.time;
    dropBuff(h, 'pose');
    if (hero) {
      h.hurtBy[hero.slot % 3] = s.time;
      hero.naughty = s.time;
    }
    if (h.recall > 0) h.recall = 0;
  }
  if (t.sort === 'lager') {
    (t as Fixed).hurtAt = s.time;
    if (src) (t as Fixed).mem = src.id;
  }
  amt *= 1 + buff(t, 'weich');
  if (hero && t.sort === 'held' && !mirrored) amt *= moduleOf(hero)?.dealt?.(s, hero, t as Hero) ?? 1;
  // Pärchen: Wer verbunden ist, wird mit nass (einmal, nicht hin und her).
  const pair = mirrored ? 0 : buff(t, 'paar');
  if (pair > 0) {
    const other = runtimeOf(s).byId.get(Math.floor(pair));
    if (other && other !== t && other.team === t.team && hasBuff(other, 'paar')) soak(s, other, amount * (pair % 1), src, skill, true);
    if (s.over) return;
  }
  const shield = t.buffs.find((b) => b.k === 'schild');
  if (shield) {
    const eat = Math.min(shield.v, amt);
    shield.v -= eat;
    amt -= eat;
    if (shield.v <= 0.5) dropBuff(t, 'schild');
  }
  if (amt <= 0) return;
  if (solid && hero) hero.made[2]! += (100 * Math.min(amt, t.dry)) / t.max;
  t.dry -= amt;
  if (t.dry > 0) return;
  t.dry = 0;
  gotWet(s, t, src);
}

export function gainXp(s: ArenaState, h: Hero, amount: number): void {
  if (h.level >= MAX_LEVEL) return;
  const mean = s.heroes.reduce((a, o) => a + o.level, 0) / s.heroes.length;
  h.xp += amount * TUNE.pace[s.options.minutes].xp * (1 + TUNE.catchUp * Math.max(-1, Math.min(2.5, mean - h.level)));
  while (h.level < MAX_LEVEL && h.xp >= LEVEL_XP[h.level]!) {
    h.level += 1;
    h.points += 1;
    if (h.points === 1) h.waited = s.time;
    refreshStats(h);
    news(s, 'stufe', h.team, h.id, h.team);
    if (h.wet <= 0) fxSparkle(s, h.x, h.z, 1, h.team);
  }
}

export function gotWet(s: ArenaState, t: Unit, src: Unit | null): void {
  const foes = s.heroes.filter((h) => h.team !== t.team && h.wet <= 0);
  const hero = src && src.sort === 'held' ? (src as Hero) : null;
  fxSplash(s, t.x, t.z, t.sort === 'schneemann' || t.sort === 'fahne' ? 3 : 1, src?.team ?? 0, 0);
  bakeryWet(s, t);
  if (t.sort === 'helfer') {
    // Der Riese zählt wie ein Schlitten, der Riesen-Mutschelmann mehr.
    const g = isGiant(t) ? { xp: TUNE.bakery.giant.xp, cookies: TUNE.bakery.giant.cookies, near: TUNE.bakery.giant.cookies * 0.6 } : t.kind === 1 || t.kind === kindIndex('riese') ? TUNE.sledge : TUNE.helper;
    const near = foes.filter((h) => gap(h, t) <= TUNE.xpNear);
    // Zu zweit bekommt jede Figur etwas mehr als die Hälfte.
    const share = near.length > 1 ? 1.35 / near.length : 1;
    for (const h of near) {
      gainXp(s, h, g.xp * share);
      h.cookies += h === hero ? g.cookies : g.near * share;
      if (h === hero) h.made[1]! += 1;
    }
  } else if (isSnowGiant(t)) {
    // Kein Heimweg: Der Mantel fällt, und die Figur spielt an Ort und Stelle weiter.
    shedSnowGiant(s, t as Hero, true);
  } else if (t.sort === 'held') {
    const h = t as Hero;
    // Mitten im Flug über einer Hecke nass geworden: Er landet erst, damit niemand darin stecken bleibt.
    if (h.leap && isBlockedAt(runtimeOf(s).map, h.x, h.z)) [h.x, h.z] = landing(s, h.x, h.z);
    h.wet = Math.min(TUNE.wet.max, TUNE.wet.base + TUNE.wet.perLevel * h.level + (TUNE.wet.perMinute * s.time) / 60);
    h.buffs = [];
    h.order = { k: 'none' };
    h.stick = null;
    h.leap = null;
    h.recall = 0;
    h.brain.rest = false;
    const helped = s.heroes.filter((o) => o.team !== h.team && (o === hero || s.time - h.hurtBy[o.slot % 3]! < 8));
    const main = hero ?? helped.sort((a, b) => h.hurtBy[b.slot % 3]! - h.hurtBy[a.slot % 3]!)[0] ?? null;
    for (const o of helped) {
      o.cookies += o === main ? TUNE.hero.cookies : TUNE.hero.assist;
      o.made[0]! += 1;
    }
    const near = s.heroes.filter((o) => o.team !== h.team && (helped.includes(o) || (o.wet <= 0 && gap(o, h) <= TUNE.xpNear)));
    const xp = TUNE.hero.xp + TUNE.hero.xpUp * h.level;
    for (const o of near) gainXp(s, o, near.length > 1 ? (xp * 1.4) / near.length : xp);
    h.hurtBy = [-99, -99, -99];
    news(s, 'heldNass', h.team, h.id);
  } else if (t.sort === 'schneemann') {
    for (const o of s.heroes) {
      if (o.team === t.team) continue;
      o.cookies += TUNE.snowmanReward.cookies;
      gainXp(s, o, TUNE.snowmanReward.xp);
    }
    news(s, 'schneemann', t.team, (t as Fixed).spot);
    if (laneDown(s, t.team, mapOf(s).snowmen[(t as Fixed).spot]!.lane)) news(s, 'teamfahneOffen', t.team);
  } else if (t.sort === 'lager') {
    const c = t as Fixed;
    c.back = TUNE.camp.back;
    const near = s.heroes.filter((h) => h.wet <= 0 && src && h.team === src.team && gap(h, c) <= 8);
    for (const h of near) {
      gainXp(s, h, TUNE.camp.xp * (near.length > 1 ? 1.4 / near.length : 1));
      h.cookies += h === hero ? TUNE.camp.cookies : TUNE.camp.cookies * 0.4;
      addBuff(h, 'laune', TUNE.camp.laune, 1);
      dryUp(s, h, h.max * 0.08, null);
    }
    fxHearts(s, c.x, c.z, 1.6, src?.team ?? 0);
    if (src) news(s, 'lager', src.team, c.spot, src.team);
  } else if (t.sort === 'fahne') {
    s.over = { winner: t.team === 1 ? 2 : 1, why: 'teamfahne' };
  }
}

/** Trifft eine Figur mit einer Fähigkeit: Nässe, Bremsen, Durcheinander, Schieben (Richtung `dx`, `dz`). */
export function skillHit(s: ArenaState, t: Unit, amount: number, eff: HitEffect, src: Hero | null, dx = 0, dz = 0): void {
  if (t.sort === 'schneemann' || t.sort === 'fahne') return;
  if (eff.slow) addBuff(t, 'langsam', eff.slowT ?? 1.5, eff.slow);
  if (eff.wirr) addBuff(t, 'wirr', eff.wirr, 1);
  if (eff.fest) addBuff(t, 'fest', eff.fest, 1);
  if (eff.weich) addBuff(t, 'weich', 5, eff.weich);
  if (eff.push && t.sort !== 'lager') shove(s, t, dx, dz, eff.push);
  // Fähigkeiten wirken auf Helfer etwas stärker, damit Wellen zügig weiterlaufen.
  if (amount > 0) soak(s, t, t.sort === 'helfer' ? amount * 1.1 : amount, src, true);
}

export function shove(s: ArenaState, t: Unit, dx: number, dz: number, meters: number): void {
  if (t.sort === 'held' && (hasBuff(t, 'festung') || isSnowGiant(t) || (t as Hero).leap)) return;
  const { map } = runtimeOf(s);
  const l = Math.hypot(dx, dz) || 1;
  const far = meters * (1 - resistOf(t));
  for (let d = 0; d < far; d += 0.25) {
    const nx = t.x + (dx / l) * 0.25;
    const nz = t.z + (dz / l) * 0.25;
    if (isBlockedAt(map, nx, nz)) return;
    t.x = nx;
    t.z = nz;
  }
}

/** Freier Landeplatz bei einem Punkt. */
export function landing(s: ArenaState, x: number, z: number): [number, number] {
  const cx = Math.max(-35, Math.min(35, x));
  const cz = Math.max(-35, Math.min(35, z));
  // Auf der Kugel sind die Ränder breit versperrt: notfalls über die ganze Karte suchen.
  return nearestFree(runtimeOf(s).map, cx, cz, 72) ?? [cx, cz];
}

/** Lässt sich die Figur gerade versetzen? Wer fest steht oder schon fliegt, bleibt. */
export const canMove = (u: Unit): boolean => !(u.sort === 'held' && (u as Hero).leap) && !['festung', 'turm', 'wackelfrei', 'obenauf', 'sitzt', 'riesig'].some((k) => hasBuff(u, k as BuffKind));

/** Dreht einen fliegenden Ball um: Er gehört jetzt `h` und fliegt zurück (ohne Werfer verpufft er). */
export function reflectShot(s: ArenaState, p: Shot, h: Hero): void {
  if (p.team === h.team || !s.shots.includes(p)) return;
  emit(s, p.team, [[p.x, p.z]], [FX.stop, p.id, t10(p.x), t10(p.z)]);
  let tx: number;
  let tz: number;
  if (p.home) {
    const from = runtimeOf(s).byId.get(p.by);
    if (!from || !isUp(from) || (from.sort !== 'held' && from.sort !== 'helfer')) {
      s.shots = s.shots.filter((o) => o !== p);
      fxSplash(s, p.x, p.z, 0.5, h.team, 0);
      return;
    }
    p.home = from.id;
    p.left = 20;
    [tx, tz] = [from.x, from.z];
  } else {
    [p.dx, p.dz] = [-p.dx, -p.dz];
    p.left = 9;
    p.hits = [];
    p.fan = 0;
    p.bounce = 0;
    [tx, tz] = [p.x + p.dx * p.left, p.z + p.dz * p.left];
  }
  p.team = h.team;
  p.by = h.id;
  const d = Math.hypot(tx - p.x, tz - p.z);
  emit(s, h.team, [[p.x, p.z], [tx, tz]], [FX.throw, p.look, t10(p.x), t10(p.z), t10(tx), t10(tz), Math.round((d / p.speed) * 100), h.team, 12, ...(p.home ? [] : [p.id])]);
}

export const nextId = (s: ArenaState): number => {
  s.nextId = s.nextId >= 60000 ? 100 : s.nextId + 1;
  return s.nextId;
};

export function addShot(s: ArenaState, shot: Omit<Shot, 'id' | 'hits' | 'home' | 'splash' | 'skill' | 'fan' | 'eff' | 'pierce'> & Partial<Shot>): Shot {
  const made: Shot = { hits: [], home: 0, splash: 0, skill: true, fan: 0, eff: {}, pierce: false, ...shot, id: nextId(s) };
  s.shots.push(made);
  return made;
}
export function addArea(s: ArenaState, area: Omit<Area, 'id' | 'x2' | 'z2' | 'amt' | 'v' | 'eff' | 'beat'> & Partial<Area>): Area {
  const made: Area = { x2: 0, z2: 0, amt: 0, v: 0, eff: {}, beat: 0, ...area, id: nextId(s) };
  s.areas.push(made);
  return made;
}

/** Schneeball aus freier Hand: fliegt dem Ziel hinterher. */
export function throwBall(s: ArenaState, u: Unit, t: Unit, amt: number, speed: number, look: number, size: number, splash = 0): void {
  const d = Math.max(0.3, gap(u, t));
  // Geblendet wirft man manchmal weit daneben.
  if (hasBuff(u, 'geblendet') && nextRandom(s) < buff(u, 'geblendet')) {
    const a = nextRandom(s) * Math.PI * 2;
    const [wx, wz] = [t.x + Math.sin(a) * 2.2, t.z + Math.cos(a) * 2.2];
    emit(s, u.team, [[u.x, u.z], [wx, wz]], [FX.throw, look, t10(u.x), t10(u.z), t10(wx), t10(wz), Math.round((d / speed) * 100), u.team, size]);
    return;
  }
  const shot = addShot(s, { team: u.team, by: u.id, look, x: u.x, z: u.z, dx: 0, dz: 0, speed, left: 30, r: 0.3, amt, home: t.id, skill: false, splash });
  shot.fan = 0;
  emit(s, u.team, [[u.x, u.z], [t.x, t.z]], [FX.throw, look, t10(u.x), t10(u.z), t10(t.x), t10(t.z), Math.round((d / speed) * 100), u.team, size]);
}

export function buildWall(s: ArenaState, team: 1 | 2, x: number, z: number, dx: number, dz: number, t: number): number[] {
  const { map } = runtimeOf(s);
  const l = Math.hypot(dx, dz) || 1;
  const px = -dz / l;
  const pz = dx / l;
  const cells = new Set<number>();
  for (let k = -2.2; k <= 2.2; k += 0.4) {
    const wx = x + px * k;
    const wz = z + pz * k;
    const c = cellOf(wx, wz);
    if (!map.blocked[c] && Math.abs(wx) < 35 && Math.abs(wz) < 35 && Math.hypot(Math.abs(wx) - 30.5, wz) > HOME_RADIUS) cells.add(c);
  }
  const list = [...cells];
  for (const c of list) setBlocked(map, c % 72, Math.floor(c / 72), true);
  if (list.length > 0) s.walls.push({ cells: list, t, team });
  return list;
}
