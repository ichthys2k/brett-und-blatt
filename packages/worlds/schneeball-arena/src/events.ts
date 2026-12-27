/*
 * Ereignisse einer Karte: ankündigen, laufen lassen, belohnen, Pause, wieder von vorn. Was dabei geschieht, steht in den
 * `EventRules` der Art (Schneekugel in `ball.ts`, Lawinenglocken in `bells.ts`,
 * Feuerschalen in `snowgiant.ts`). Die Winterbäckerei (`bakery.ts`) hat keine
 * festen Zeiten und läuft ohne Ereignis.
 */

/** 0 Pause, 1 angekündigt, 2 läuft. */
export type EventPhase = 0 | 1 | 2;

export interface EventTiming {
  /** Spielzeit der ersten Ankündigung (s). */
  first: number;
  /** Vorwarnzeit zwischen Ankündigung und Beginn (s). */
  announce: number;
  /** Pause vom Ende bis zur nächsten Ankündigung (s). */
  gap: number;
}

export interface EventSpec {
  kind: 'kugel' | 'glocken' | 'riese';
  timing: Readonly<Record<5 | 8 | 12, EventTiming>>;
}

export interface MapEvent {
  phase: EventPhase;
  /** Spielzeit des nächsten Wechsels (in Phase 2 ohne Bedeutung). */
  at: number;
  /** Gewonnene Ereignisse je Team. */
  done: [number, number];
}

export interface EventRules<S> {
  /** Phase 1 beginnt. */
  announce(s: S): void;
  /** Phase 2 beginnt. */
  start(s: S): void;
  /** Ein Schritt in Phase 1 oder 2; in Phase 2 ist das Ergebnis das Team, das es geschafft hat. */
  step(s: S, phase: 1 | 2, dt: number): 1 | 2 | null;
  reward(s: S, team: 1 | 2): void;
}

export const freshEvent = (timing: EventTiming): MapEvent => ({ phase: 0, at: timing.first, done: [0, 0] });

export function stepEvent<S extends { time: number }>(s: S, event: MapEvent, timing: EventTiming, rules: EventRules<S>, dt: number): void {
  if (event.phase === 0) {
    if (s.time < event.at) return;
    event.phase = 1;
    event.at = s.time + timing.announce;
    rules.announce(s);
  }
  if (event.phase === 1 && s.time >= event.at) {
    event.phase = 2;
    rules.start(s);
  }
  const winner = rules.step(s, event.phase as 1 | 2, dt);
  if (event.phase !== 2 || !winner) return;
  event.done[winner - 1]! += 1;
  event.phase = 0;
  event.at = s.time + timing.gap;
  rules.reward(s, winner);
}
