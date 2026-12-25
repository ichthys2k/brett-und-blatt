import { PILES } from './modi';
import type { Figure, Vec2 } from './types';
import type { SquadView } from './view';

/* Was Bots in den Spielarten mit eigenen Regeln zusätzlich wissen: wen sie auftauen und wo es Schnee gibt. */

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
