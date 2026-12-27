import { nextRandom } from '@brett-und-blatt/strategie/light';
import { addArea, addBuff, addShot, emit, FX, fxConfetti, fxRing, fxSparkle, gainXp, gap, hasBuff, news, refreshStats, sees, t10 } from './core';
import type { EventRules } from './events';
import { ability, type AbilityDef } from './heroKit';
import { flagsOf } from './score';
import { BOT_TUNE, TUNE } from './tuning';
import { LOOK, type CastAim } from './helden/types';
import type { ArenaState, Hero, Unit } from './types';
import { FIRE_SPOTS, MANTLE_SPOT } from './yards';

/*
 * Schneeriese: In Abständen erscheinen zwei Feuerschalen. Eine Schale gehört dem Team, das allein bei ihr steht, und
 * erlischt für dieses Team wieder, wenn niemand bleibt. Hat ein Team beide zugleich, darf eine Figur den Mantel in der Mitte
 * nehmen: Sie wird für eine Weile ein großer Schneeriese mit zwei eigenen Fähigkeiten (großer Ball, Riesenstampfer). Ist er nass
 * genug, fällt der Mantel und die Figur ist wieder die alte – sie wird nicht nach Hause geschickt.
 */

export interface SnowGiant {
  /** Je Schale: wem sie gehört (0 niemandem). */
  owner: [0 | 1 | 2, 0 | 1 | 2];
  /** Je Schale: Stand von −1 (Blatt) bis 1 (Brett). */
  pull: [number, number];
  /** Sekunden am Mantel und welches Team gerade nimmt. */
  take: number;
  takeBy: 0 | 1 | 2;
  /** Platz der Figur im Mantel, −1 ohne Riese. */
  slot: number;
  /** Rest der Zeit als Riese (s). */
  left: number;
  /** Abklingzeiten von großem Ball und Riesenstampfer. */
  cd: [number, number];
  /** Weg, auf den der Riese zieht (für Bots). */
  lane: 0 | 1;
}

export const freshSnowGiant = (): SnowGiant => ({ owner: [0, 0], pull: [0, 0], take: 0, takeBy: 0, slot: -1, left: 0, cd: [0, 0], lane: 0 });

/** Steckt diese Figur gerade im Mantel? */
export const isSnowGiant = (u: Unit): boolean => u.sort === 'held' && hasBuff(u, 'riesig');
export const snowGiantOf = (s: ArenaState): Hero | null => (s.snowgiant && s.snowgiant.slot >= 0 ? s.heroes[s.snowgiant.slot]! : null);

/** Fahnen Rückstand (höchstens zwei): So viel Hilfe bekommt ein Team. */
const behind = (s: ArenaState, team: 1 | 2): number => Math.max(0, Math.min(2, flagsOf(s, team === 1 ? 2 : 1) - flagsOf(s, team)));
/** Sekunden am Mantel für dieses Team. */
export const takeNeed = (s: ArenaState, team: 1 | 2): number => TUNE.snowGiant.take * (1 - TUNE.snowGiant.takeHelp * behind(s, team));

const G = TUNE.snowGiant;
export const GIANT_ABILITIES: readonly [AbilityDef, AbilityDef] = [
  ability('q', { name: 'Riesenball', aim: 'linie', range: G.ball.range, size: G.ball.r * 2, cost: [0], cooldown: [G.ball.cooldown], v: { nass: [G.ball.amt] }, say: (n) => `Eine dicke Kugel rollt geradeaus, schiebt zur Seite und macht ${n('nass')} nass.` }),
  ability('w', { name: 'Riesenstampfer', aim: 'selbst', range: 0, size: G.stomp.r, cost: [0], cooldown: [G.stomp.cooldown], v: { nass: [G.stomp.amt] }, say: (n) => `Nach kurzem Ausholen bebt der Boden: ${n('nass')} nass und langsamer für alle ringsum.` }),
];

/** Die Figur nimmt den Mantel: volle Riesen-Trockenheit, alle Zustände weg. */
export function becomeSnowGiant(s: ArenaState, h: Hero): void {
  const g = s.snowgiant!;
  const dry = Math.round(G.dry[s.options.minutes] * (1 + G.help * behind(s, h.team)));
  h.buffs = [{ k: 'riesig', t: G.seconds + 2, v: dry }];
  h.order = { k: 'none' };
  h.stick = null;
  h.recall = 0;
  h.trail = null;
  h.r = G.body;
  refreshStats(h);
  h.dry = h.max;
  h.cd = 0.8;
  Object.assign(g, { slot: h.slot, left: G.seconds, cd: [2, 3] });
  // Auf den Weg, wo der nächste Schneemann schon am nassesten ist.
  const rest = ([0, 1] as const).map((lane) => s.snowmen.filter((f) => f.team !== h.team && f.spot % 4 >= lane * 2 && f.spot % 4 < lane * 2 + 2 && f.dry > 0));
  const score = (i: 0 | 1): number => (rest[i]!.length === 0 ? -1 : rest[i]![0]!.dry);
  g.lane = score(0) === score(1) ? h.brain.lane : score(0) < score(1) ? 0 : 1;
  fxConfetti(s, h.x, h.z, 3, h.team);
  fxRing(s, h.x, h.z, 3.5, 0.8, 0, h.team);
  news(s, 'mantel', h.team, h.id);
}

/** Der Mantel fällt: `wet`, weil der Riese nass genug ist, sonst ist die Zeit um. */
export function shedSnowGiant(s: ArenaState, h: Hero, wet: boolean): void {
  const g = s.snowgiant!;
  const share = wet ? G.after : Math.max(G.after, h.dry / h.max);
  h.buffs = [];
  h.r = 0.45;
  refreshStats(h);
  h.dry = Math.round(h.max * Math.min(1, share));
  h.order = { k: 'none' };
  h.brain.rest = false;
  h.hurtBy = [-99, -99, -99];
  addBuff(h, 'flott', 2.5, 0.3);
  g.slot = -1;
  g.left = 0;
  fxSparkle(s, h.x, h.z, 0, h.team);
  fxRing(s, h.x, h.z, 2.5, 0.6, 0, h.team);
  news(s, 'riesenEnde', h.team, wet ? 1 : 0);
  if (!wet) return;
  for (const o of s.heroes) {
    if (o.team === h.team) continue;
    o.cookies += G.reward.cookies;
    gainXp(s, o, G.reward.xp);
  }
}

/** Die beiden Schalen für einen Schritt. */
function warm(s: ArenaState, dt: number): void {
  const g = s.snowgiant!;
  FIRE_SPOTS.forEach(([x, z], i) => {
    const near = [0, 0];
    for (const h of s.heroes) if (h.wet <= 0 && !h.leap && gap(h, { x, z }) <= G.reach) near[h.team - 1]! += 1;
    const [one, two] = near as [number, number];
    if (one && two) return;
    const owner = g.owner[i]!;
    let pull = g.pull[i]!;
    if (one || two) pull = Math.max(-1, Math.min(1, pull + ((one ? 1 : -1) * dt * (Math.max(one, two) > 1 ? 1.5 : 1)) / G.capture));
    else pull -= Math.sign(pull) * Math.min(Math.abs(pull), dt / G.cool);
    g.pull[i] = pull;
    // Gehört sie einmal jemandem, bleibt sie es, bis sie halb erloschen ist.
    const next = pull >= 1 ? 1 : pull <= -1 ? 2 : (owner === 1 && pull < 0.5) || (owner === 2 && pull > -0.5) ? 0 : owner;
    if (next === owner) return;
    g.owner[i] = next;
    if (next) news(s, 'feuerschale', next, i);
  });
}

export const SNOWGIANT_RULES: EventRules<ArenaState> = {
  announce(s) {
    Object.assign(s.snowgiant!, { owner: [0, 0], pull: [0, 0], take: 0, takeBy: 0 });
    news(s, 'feuer', 0);
  },
  start(s) {
    news(s, 'feuerLos', 0);
  },
  step(s, phase, dt) {
    const g = s.snowgiant!;
    if (phase !== 2) return null;
    warm(s, dt);
    const [a, b] = g.owner;
    const team = a && a === b ? a : 0;
    if (!team) {
      g.take = 0;
      g.takeBy = 0;
      return null;
    }
    if (g.takeBy !== team) g.take = 0;
    g.takeBy = team;
    const near = s.heroes.filter((h) => h.wet <= 0 && !h.leap && gap(h, { x: MANTLE_SPOT[0], z: MANTLE_SPOT[1] }) <= G.mantle);
    const mine = near.filter((h) => h.team === team);
    if (mine.length === 0) g.take = Math.max(0, g.take - dt);
    else if (mine.length === near.length) g.take += dt;
    if (mine.length === 0 || g.take < takeNeed(s, team)) return null;
    // Menschen zuerst, sonst wer am nächsten steht.
    const at = { x: MANTLE_SPOT[0], z: MANTLE_SPOT[1] };
    g.slot = [...mine].sort((p, q) => (p.by ? 0 : 1) - (q.by ? 0 : 1) || gap(p, at) - gap(q, at))[0]!.slot;
    return team;
  },
  reward(s) {
    const g = s.snowgiant!;
    const h = s.heroes[g.slot]!;
    Object.assign(g, { owner: [0, 0], pull: [0, 0], take: 0, takeBy: 0 });
    becomeSnowGiant(s, h);
  },
};

export function stepSnowGiant(s: ArenaState, dt: number): void {
  const g = s.snowgiant!;
  const h = snowGiantOf(s);
  if (!h) return;
  g.cd[0] = Math.max(0, g.cd[0] - dt);
  g.cd[1] = Math.max(0, g.cd[1] - dt);
  g.left -= dt;
  if (g.left <= 0 || !isSnowGiant(h)) shedSnowGiant(s, h, false);
}

/** Geht die Riesen-Fähigkeit gerade nicht? */
export function snowGiantProblem(s: ArenaState | undefined, slot: number): 'rang' | 'zeit' | null {
  if (slot > 1) return 'rang';
  return (s?.snowgiant?.cd[slot as 0 | 1] ?? 0) > 0 ? 'zeit' : null;
}

/** Ziel ohne Angabe: nächste sichtbare Figur der anderen, sonst nach vorn. */
function autoAim(s: ArenaState, h: Hero): [number, number] {
  let best: Hero | null = null;
  for (const t of s.heroes) if (t.team !== h.team && t.wet <= 0 && sees(h.team, t) && gap(h, t) <= G.ball.range + 1 && (!best || gap(h, t) < gap(h, best))) best = t;
  return best ? [best.x, best.z] : [h.x + Math.sin(h.yaw) * 5, h.z + Math.cos(h.yaw) * 5];
}

/** Die beiden Riesen-Fähigkeiten; Bots werfen mit ihrem Handicap. */
export function castSnowGiant(s: ArenaState, h: Hero, slot: number, aim: CastAim): boolean {
  if (snowGiantProblem(s, slot) || h.wet > 0) return false;
  const g = s.snowgiant!;
  const factor = h.by ? 1 : BOT_TUNE[h.bot].craft;
  const def = GIANT_ABILITIES[slot]!;
  g.cd[slot as 0 | 1] = def.cooldown[0]!;
  h.act = 0.5;
  h.pause = Math.max(h.pause, 0.3);
  if (slot === 1) {
    addArea(s, { kind: 'stampfer', team: h.team, by: h.id, x: h.x, z: h.z, r: G.stomp.r, t: G.stomp.warn, amt: G.stomp.amt * factor, eff: { slow: G.stomp.slow, slowT: 1.6 } });
    emit(s, h.team, [[h.x, h.z]], [FX.cast, h.id, slot, t10(h.x), t10(h.z)]);
    return true;
  }
  const wish = aim.id === undefined ? undefined : s.heroes.find((o) => o.id === aim.id && o.team !== h.team && sees(h.team, o));
  let [x, z] = aim.x !== undefined && aim.z !== undefined ? [aim.x, aim.z] : wish ? [wish.x, wish.z] : autoAim(s, h);
  if (hasBuff(h, 'geblendet')) [x, z] = [x + (nextRandom(s) - 0.5) * 4, z + (nextRandom(s) - 0.5) * 4];
  const d = Math.hypot(x - h.x, z - h.z);
  const [dx, dz] = d > 0.05 ? [(x - h.x) / d, (z - h.z) / d] : [Math.sin(h.yaw), Math.cos(h.yaw)];
  h.yaw = Math.atan2(dx, dz);
  const shot = addShot(s, { team: h.team, by: h.id, look: LOOK.schnee, x: h.x, z: h.z, dx, dz, speed: G.ball.speed, left: G.ball.range, r: G.ball.r, amt: G.ball.amt * factor, pierce: true, eff: { push: G.ball.push, slow: G.ball.slow, slowT: 1.4 } });
  const [ex, ez] = [h.x + dx * G.ball.range, h.z + dz * G.ball.range];
  emit(s, h.team, [[h.x, h.z], [(h.x + ex) / 2, (h.z + ez) / 2], [ex, ez]], [FX.throw, LOOK.schnee, t10(h.x), t10(h.z), t10(ex), t10(ez), Math.round((G.ball.range / G.ball.speed) * 100), h.team, 44, shot.id]);
  emit(s, h.team, [[h.x, h.z]], [FX.cast, h.id, slot, t10(x), t10(z)]);
  return true;
}
