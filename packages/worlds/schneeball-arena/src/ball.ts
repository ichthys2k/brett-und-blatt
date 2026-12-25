import { isBlockedAt } from '@brett-und-blatt/strategie/light';
import { laneAt, laneProgress, lineLength } from './arena';
import { fxRing, fxSplash, gap, gotWet, news, runtimeOf, soak } from './core';
import type { EventRules } from './events';
import { mapOf } from './maps';
import { flagsOf } from './score';
import { TUNE } from './tuning';
import type { ArenaState, Fixed, Hero, Unit } from './types';

/*
 * Die große Schneekugel: Wer in ihrer Nähe steht, rollt sie zu den anderen; stehen beide Teams dort, liegt sie still. Sie
 * wächst beim Rollen, schiebt zur Seite und macht nass, was im Weg steht. Kommt sie am vordersten Schneemann der anderen an,
 * fällt er um (ohne Schneemänner trifft sie die Teamfahne).
 */

export interface Ball {
  /** Meter auf der Wegmitte ab Haus Brett. */
  s: number;
  /** Insgesamt gerollt (m): Daraus wächst sie. */
  rolled: number;
  /** Wer rollt: 0 niemand, 1 Brett, 2 Blatt, 3 beide (liegt still). */
  push: 0 | 1 | 2 | 3;
}

export const ballRadius = (ball: Ball): number => Math.min(TUNE.ball.rMax, TUNE.ball.rMin + TUNE.ball.grow * ball.rolled);

export function ballAt(s: ArenaState): { x: number; z: number; r: number } | null {
  if (!s.ball) return null;
  const [x, z] = laneAt(0, s.ball.s, mapOf(s).lanes);
  return { x, z, r: ballRadius(s.ball) };
}

/** Wie weit die Kugel für dieses Team leichter ist (1 = gar nicht): Aufholhilfe bei Fahnen-Rückstand. */
export const ballLightness = (s: ArenaState, team: 1 | 2): number => 1 + TUNE.ball.light * Math.max(0, Math.min(2, flagsOf(s, team === 1 ? 2 : 1) - flagsOf(s, team)));

/** Vorderstes Ziel für `team`: der erste stehende Schneemann der anderen, sonst deren Teamfahne. */
export function ballTarget(s: ArenaState, team: 1 | 2): Fixed {
  const foe = team === 1 ? 2 : 1;
  return s.snowmen.find((f) => f.team === foe && f.dry > 0) ?? s.banners[foe - 1]!;
}

/** Schiebt eine Figur aus der Kugel, seitlich an ihr vorbei. */
function pushOut(s: ArenaState, u: Unit, x: number, z: number, r: number): boolean {
  const min = r + u.r;
  let dx = u.x - x;
  let dz = u.z - z;
  const d = Math.hypot(dx, dz);
  if (d >= min) return false;
  // Genau davor oder dahinter: zur Seite, sonst käme man nie vorbei.
  // Bei beiden Teams dieselbe Seite je Platz, damit keine Seite bevorzugt wird.
  if (Math.abs(dz) < 0.35) dz = ((u.sort === 'held' ? (u as Hero).slot % 3 : u.id) % 2 ? 1 : -1) * 0.35;
  const k = 1 / (Math.hypot(dx, dz) || 1);
  dx *= k;
  dz *= k;
  const nx = x + dx * min;
  const nz = z + dz * min;
  if (!isBlockedAt(runtimeOf(s).map, nx, nz)) {
    u.x = nx;
    u.z = nz;
  }
  return true;
}

export const BALL_RULES: EventRules<ArenaState> = {
  announce(s) {
    s.ball = { s: lineLength(mapOf(s).lanes[0]!) / 2, rolled: 0, push: 0 };
    news(s, 'kugelKommt', 0);
  },
  start(s) {
    news(s, 'kugelLos', 0);
  },
  step(s, phase, dt) {
    const ball = s.ball;
    if (!ball) return null;
    const at = ballAt(s)!;
    const near = [0, 0];
    for (const h of s.heroes) if (h.wet <= 0 && !h.leap && gap(h, at) <= at.r + TUNE.ball.reach) near[h.team - 1]! += 1;
    ball.push = phase === 1 ? 0 : near[0] && near[1] ? 3 : near[0] ? 1 : near[1] ? 2 : 0;
    const team = ball.push === 1 || ball.push === 2 ? ball.push : 0;
    if (team) {
      const n = near[team - 1]!;
      const way = TUNE.ball.speed * TUNE.ball.helpers[Math.min(3, n) - 1]! * ballLightness(s, team) * dt;
      ball.s += team === 1 ? way : -way;
      ball.rolled += way;
    }
    const now = ballAt(s)!;
    for (const h of s.heroes) {
      if (h.wet > 0 || h.leap) continue;
      // Nur wer der rollenden Kugel im Weg steht, wird nass.
      if (pushOut(s, h, now.x, now.z, now.r) && team && h.team !== team) soak(s, h, TUNE.ball.splash * dt, null, true);
    }
    for (const u of s.helpers) if (u.dry > 0 && pushOut(s, u, now.x, now.z, now.r) && team && u.team !== team) soak(s, u, TUNE.ball.splash * dt, null, true);
    if (!team) return null;
    const target = ballTarget(s, team);
    const goal = laneProgress(0, target.x, target.z, mapOf(s).lanes).s;
    const left = (team === 1 ? goal - ball.s : ball.s - goal) - now.r * 0.6;
    return left <= 0 ? team : null;
  },
  reward(s, team) {
    const at = ballAt(s)!;
    const target = ballTarget(s, team);
    fxSplash(s, at.x, at.z, at.r + 1.5, team, 0);
    fxSplash(s, target.x, target.z, 3, team, 0);
    fxRing(s, target.x, target.z, 4, 0.6, 1, team);
    for (const h of s.heroes) if (h.team === team) h.cookies += TUNE.ball.cookies;
    news(s, 'kugelTrifft', team, target.sort === 'schneemann' ? target.spot : -1);
    s.ball = null;
    target.hurtAt = s.time;
    target.dry = Math.max(0, target.dry - (target.sort === 'schneemann' ? target.dry : target.max * TUNE.ball.banner));
    if (target.dry <= 0) gotWet(s, target, null);
  },
};
