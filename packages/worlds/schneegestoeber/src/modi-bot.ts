import { PILES, VB_BALLS, homeSide, isOuter, zoneOfPlayer } from './modi';
import type { Figure, Vec2 } from './types';
import type { SquadView, Stranger } from './view';

/* Was Bots in den Spielarten mit eigenen Regeln zusätzlich wissen: wen sie auftauen, wo es Schnee gibt und wie Völkerball geht. */

const dist = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.z - b.z);

/**
 * Einfrieren und Auftauen: das nächste eingeschneite Mitglied, zu dem kein anderer warmer Bot näher steht. So läuft nicht das ganze
 * Team zur selben Figur. Menschen zählen nicht mit, auf sie ist kein Verlass.
 */
export function thawTarget(view: SquadView, me: Figure): Figure | undefined {
  const helpers = view.own.filter((m) => m.id !== me.id && m.state === 'up' && !m.by);
  return view.own
    .filter((m) => m.id !== me.id && m.state === 'snowed' && helpers.every((h) => dist(h, m) >= dist(me, m)))
    .sort((a, b) => dist(me, a) - dist(me, b))[0];
}

/** Schneeballvorrat: der nächste Haufen, möglichst keiner, an dem eine fremde Figur steht. */
export function pileFor(me: Vec2, foe: Vec2 | undefined): Vec2 {
  const cost = (p: Vec2): number => dist(me, p) + (foe && dist(foe, p) < 10 ? 25 : 0);
  return PILES.reduce((best, p) => (cost(p) < cost(best) ? p : best));
}

/**
 * Völkerball: wen der Bot bewirft. Nur wer im Feld steht und nicht gerade geschützt ist zählt; lieber nah, und wer den Rücken zeigt,
 * kann nicht fangen. `view.others` enthält nie das eigene Team.
 */
export function voelkerFoe(view: SquadView, me: Figure): Stranger | undefined {
  const score = (o: Stranger): number => dist(me, o) + (Math.abs(Math.atan2(Math.sin(Math.atan2(me.x - o.x, o.z - me.z) - o.yaw), Math.cos(Math.atan2(me.x - o.x, o.z - me.z) - o.yaw))) > 1.3 ? -5 : 0);
  return view.others.filter((o) => o.state === 'up' && o.busy !== 3 && !isOuter(o.squad, o.z)).sort((a, b) => score(a) - score(b) || a.id - b.id)[0];
}

/**
 * Völkerball: wohin der Bot läuft. Mit Ball nach vorn, ohne Ball nach hinten; im Außenstreifen an die Linie auf Höhe des Ziels.
 * `jitter` (zwei Zahlen 0..1) streut die Stelle, damit niemand stillsteht.
 */
export function voelkerSpot(me: Figure, foe: Vec2 | undefined, jitter: readonly [number, number]): Vec2 {
  const box = zoneOfPlayer(me.squad, me.z);
  const out = isOuter(me.squad, me.z);
  const side = out ? -homeSide(me.squad) : homeSide(me.squad);
  const depth = out ? 13.2 + jitter[1] * 2 : me.balls > 0 ? 1.5 + jitter[1] * 4.5 : 6 + jitter[1] * 5;
  const x = out && foe ? foe.x + (jitter[0] - 0.5) * 8 : (jitter[0] - 0.5) * (box.x1 - box.x0);
  return { x: Math.max(box.x0 + 0.5, Math.min(box.x1 - 0.5, x)), z: side * depth };
}

/** Ein voller Beutel muss geworfen werden, sonst verfallen die nächsten Bälle. */
export const voelkerHurry = (me: Figure): boolean => me.balls >= VB_BALLS;
