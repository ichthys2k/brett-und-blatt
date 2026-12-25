import { guarded } from '../arena';
import { incoming, nearestFire } from '../bot';
import { WARM_ITEMS } from '../items';
import { isDriver, sledOf } from '../schlitten';
import * as T from '../tuning';
import type { Figure, Vec2 } from '../types';
import type { SquadView } from '../view';

/* Was gerade läuft, als Anteil 0–1 für den Ring in der Bildmitte und die Balken über Eingeschneiten. Kein React, kein three. */

export type RingTone = 'good' | 'cold' | 'plain' | 'catch';
export interface Ring {
  share: number;
  tone: RingTone;
  /** Kurzes Wort unter dem Ring. */
  word: string;
}

/** Ab so vielen Sekunden vor dem Treffer erscheint der Fanghinweis. */
export const CATCH_CUE = 0.6;

export function ringOf(view: SquadView, me: Figure): Ring | null {
  // Einfrieren und Auftauen: keine Frist, also auch kein Ring ohne Hilfe.
  if (me.state === 'snowed' && view.mode === 'frost' && !me.thaw) return null;
  if (me.state === 'snowed') return me.thaw ? { share: me.thaw.t / T.THAW_SECONDS, tone: 'good', word: 'Du taust auf' } : { share: me.snowT / (view.arena ? T.ARENA_BACK_SECONDS : T.SNOWED_SECONDS), tone: 'cold', word: `${Math.ceil(me.snowT)} s` };
  if (me.state !== 'up') return null;
  if (me.dazeT > 0) return { share: me.dazeT / T.DAZE_SECONDS, tone: 'plain', word: 'Hoppla!' };
  if (me.catchCooldown <= 0 && !isDriver(sledOf(view.sleds, me), me.id) && view.balls.some((b) => incoming(me, b, CATCH_CUE) !== null)) return { share: 1, tone: 'catch', word: 'Fang!' };
  const thawing = (view.own.find((f) => f.thaw?.by === me.id) ?? view.friends.find((f) => f.thaw?.by === me.id))?.thaw;
  if (thawing) return { share: thawing.t / T.THAW_SECONDS, tone: 'good', word: 'Auftauen' };
  if (me.redeemT > 0) return { share: me.redeemT / T.REDEEM_SECONDS, tone: 'good', word: 'Einlösen' };
  const slot = me.using ? me.bar[me.using.slot] : null;
  const warm = slot && slot.type in WARM_ITEMS ? WARM_ITEMS[slot.type as keyof typeof WARM_ITEMS] : null;
  if (me.using && warm) return { share: me.using.t / warm.rest, tone: 'good', word: 'Aufwärmen' };
  if (me.packT > 0) return { share: me.packT / T.packSeconds(view.mode), tone: 'plain', word: view.mode === 'vorrat' ? 'Auffüllen' : 'Formen' };
  if (guarded(me)) return { share: me.guardT! / T.ARENA_GUARD_SECONDS, tone: 'good', word: 'Geschützt' };
  return null;
}

/** Balken über einem eingeschneiten Mitglied: grün wächst beim Auftauen, orange schwindet die Restzeit. */
export const barOf = (f: Pick<Figure, 'thaw' | 'snowT'>, wait: number = T.SNOWED_SECONDS): { share: number; good: boolean } => (f.thaw ? { share: f.thaw.t / T.THAW_SECONDS, good: true } : { share: f.snowT / wait, good: false });

/** Wohin es für die Rückkehr geht: mit Mütze zum nächsten Lagerfeuer in der Zone, sonst zu den liegenden Mützen des Squads. */
export function returnMarks(view: SquadView, id: number): Vec2[] {
  const me = view.own.find((f) => f.id === id);
  if (!me || me.state !== 'up' || view.storm.step >= T.modeTune(view.mode).returnSteps) return [];
  if (me.caps.length === 0) return view.items.filter((i) => i.type === 'cap').slice(0, 4);
  const fire = nearestFire(view, me);
  return fire ? [fire] : [];
}
