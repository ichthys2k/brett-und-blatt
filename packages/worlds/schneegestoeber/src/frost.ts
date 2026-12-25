import { Rng } from '@brett-und-blatt/engine';
import { layLoot, refill, scoreOf, stand, startSpots } from './arena';
import { FROST_MAX_ROUNDS, FROST_PAUSE_SECONDS, FROST_ROUND_SECONDS, FROST_WINS } from './modi';
import * as T from './tuning';
import type { Figure, RoundState } from './types';

/*
 * Regeln der Spielart „Einfrieren und Auftauen“: zwei Teams im Schneekessel. Wer eingeschneit ist, bleibt es, bis ein Mitglied
 * auftaut (dieselbe Handlung wie in den großen Runden). Ist ein ganzes Team eingeschneit, geht der Durchgang an das andere; nach
 * Ablauf der Zeit an das Team, in dem mehr noch warm sind. Nach einer kurzen Pause stehen alle wieder an den Startplätzen.
 */

type Floor = (x: number, z: number) => number;

/** Stand der Durchgänge. */
export interface FreezeState {
  /** Laufender Durchgang, ab 1. */
  round: number;
  /** Gewonnene Durchgänge je Team (Squad 0 und 1). */
  wins: [number, number];
  /** Sekunden seit Beginn des Durchgangs. */
  t: number;
  /** Restzeit der Pause; 0 = es wird gespielt. */
  pause: number;
  /** An wen der letzte Durchgang ging; -1 = an niemanden. */
  last: number;
}

export function startFrost(s: RoundState): void {
  s.freeze = { round: 1, wins: [0, 0], t: 0, pause: 0, last: -1 };
  // Hier zählen die Durchgänge, keine Punkte.
  for (const f of s.figures) delete f.score;
}

const warmOf = (figures: readonly Figure[], squad: number): number => figures.filter((f) => f.squad === squad && f.state === 'up').length;
const heatOf = (figures: readonly Figure[], squad: number): number => figures.reduce((n, f) => n + (f.squad === squad && f.state === 'up' ? f.warmth + f.clothing : 0), 0);

/** Wer den Durchgang bekommt: mehr Warme, sonst mehr Wärme samt Kleidung, sonst niemand. */
function winnerOf(s: RoundState): number {
  for (const count of [warmOf, heatOf]) {
    const [a, b] = [count(s.figures, 0), count(s.figures, 1)];
    if (a !== b) return a > b ? 0 : 1;
  }
  return -1;
}

function finish(s: RoundState): void {
  const [a, b] = s.freeze!.wins;
  const hits = [0, 1].map((q) => scoreOf(s.figures, q).hits);
  const lead = a !== b ? (a > b ? 0 : 1) : hits[0] !== hits[1] ? (hits[0]! > hits[1]! ? 0 : 1) : -1;
  for (const q of s.squads) q.place = lead < 0 || q.id === lead ? 1 : 2;
  s.winner = Math.max(0, lead);
  s.phase = 'over';
  s.phaseT = 0;
}

/** Alle zurück an den Start; die Seiten wechseln von Durchgang zu Durchgang. */
function restart(s: RoundState, floor: Floor): void {
  const f = s.freeze!;
  f.round += 1;
  f.t = 0;
  const spots = startSpots(s, f.round % 2 === 0);
  s.figures.forEach((fig, i) => {
    Object.assign(fig, {
      bar: Array.from({ length: T.BAR_SLOTS }, () => null), gear: -1, ammo: -1, shield: -1, clothing: 0, balls: T.ARENA_BALLS,
      packT: 0, catchT: 0, catchCooldown: 0, cooldown: 0, redeemT: 0, using: null,
    });
    stand(fig, spots[i]!, floor(spots[i]!.x, spots[i]!.z));
  });
  layLoot(s, Rng.fromSeed(s.seed, `loot-${f.round}`));
}

/** Ein Schritt der Pause: Nichts bewegt sich, dann beginnt der nächste Durchgang. */
export function frostPause(s: RoundState, floor: Floor): void {
  const f = s.freeze!;
  f.pause -= T.DT;
  if (f.pause > 1e-9) return;
  f.pause = 0;
  restart(s, floor);
}

/** Nach jedem Schritt: Funde ersetzen und prüfen, ob der Durchgang vorbei ist. */
export function frostStep(s: RoundState): void {
  const f = s.freeze!;
  f.t += T.DT;
  refill(s);
  if (warmOf(s.figures, 0) > 0 && warmOf(s.figures, 1) > 0 && f.t < FROST_ROUND_SECONDS - 1e-9) return;
  f.last = winnerOf(s);
  if (f.last >= 0) f.wins[f.last as 0 | 1] += 1;
  s.balls = [];
  s.clouds = [];
  for (const fig of s.figures) {
    fig.thaw = null;
    fig.packT = fig.catchT = 0;
  }
  if (Math.max(...f.wins) >= FROST_WINS || f.round >= FROST_MAX_ROUNDS) finish(s);
  else f.pause = FROST_PAUSE_SECONDS;
}

export interface FreezeView {
  round: number;
  wins: [number, number];
  /** Sekunden bis zum nächsten Durchgang; 0 = es wird gespielt. */
  pause: number;
  last: number;
  /** Wie viele in jedem Team noch warm sind. */
  warm: [number, number];
}

export const freezeView = (s: RoundState): FreezeView => {
  const f = s.freeze!;
  return { round: f.round, wins: [...f.wins], pause: Math.max(0, Math.ceil(f.pause - 1e-9)), last: f.last, warm: [warmOf(s.figures, 0), warmOf(s.figures, 1)] };
};
/** Restzeit des Durchgangs in ganzen Sekunden. */
export const freezeLeft = (s: RoundState): number => Math.max(0, Math.ceil(FROST_ROUND_SECONDS - s.freeze!.t - 1e-9));
