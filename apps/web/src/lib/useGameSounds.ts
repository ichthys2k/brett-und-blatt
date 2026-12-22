import type { GameSession, Result, SeatId } from '@brett-und-blatt/engine';
import {
  eventsOfSeats,
  hapticsForEvents,
  soundCatalog,
  soundDuration,
  soundsForEvents,
  type HapticMap,
  type SoundMap,
  type SoundName,
} from '@brett-und-blatt/ui';
import { useEffect, useRef } from 'react';
import { hapticFor, vibrate, vibratePattern } from './haptics';
import { sound } from './sound';
import { turnTimeLeft, WAITED_MS, warnAtMs } from './turnAlert';

/** Züge der Gegner klingen etwas leiser als die eigenen. */
const OTHERS_VOLUME = 0.6;

/**
 * Vertont eine Partie: Klänge zu den Ereignissen jedes Zugs (aus der Zuordnung des
 * Spiels), dazu Sieg, Niederlage, Zeitwarnung und „Du bist dran“ (online immer, gegen Bots nur nach längerem Warten, #2212).
 * Beim Fortsetzen einer gespeicherten Partie spielt nichts nach.
 */
export function useGameSounds(
  session: GameSession,
  sounds: SoundMap | undefined,
  yourSeat: SeatId | null | undefined,
  ownOnly = false,
  haptics?: HapticMap,
) {
  const online = yourSeat !== undefined;
  const soundsRef = useRef(sounds);
  soundsRef.current = sounds;
  const hapticsRef = useRef(haptics);
  hapticsRef.current = haptics;

  useEffect(() => {
    sound.preload(Object.keys(soundCatalog) as SoundName[]);
    const seats = session.config.seats;
    /** Plätze, die an diesem Gerät gespielt werden. */
    const local: SeatId[] = online ? (yourSeat === null ? [] : [yourSeat]) : seats.flatMap((seat, i) => (seat.kind === 'human' ? [i] : []));
    /** Wann der einzige Mensch an diesem Gerät zuletzt nicht mehr dran war. */
    let turnEndedAt = performance.now();
    let before = { current: session.currentSeats(), result: session.result };

    return session.subscribe(({ events, entry }) => {
      const now = { current: session.currentSeats(), result: session.result };
      const previous = before;
      before = now;
      const me = local.length === 1 ? local[0]! : null;
      const started = me !== null && !now.result && now.current.includes(me) && !previous.current.includes(me);
      const waited = performance.now() - turnEndedAt >= WAITED_MS;
      if (me !== null && previous.current.includes(me)) turnEndedAt = performance.now();
      if (events.some((event) => event.type === 'undo')) return;

      const movers = entry && typeof entry.actor === 'number' ? [entry.actor] : previous.current;
      const volume = movers.some((seat) => local.includes(seat)) || local.length === 0 ? 1 : OTHERS_VOLUME;
      const relevant = ownOnly && local.length > 0 ? eventsOfSeats(events, local) : events;
      const names = soundsForEvents(relevant, soundsRef.current, { local });
      if (events.some((event) => event.type === 'forfeit' && event.reason === 'time')) names.push('zeit-um');

      let delay = 0;
      // Vibration, wenn an diesem Gerät ein Mensch spielt (auch wenn der Gegner trifft); Zuschauer spüren nichts.
      const buzz = local.length > 0;
      const customPatterns = buzz ? hapticsForEvents(relevant, hapticsRef.current) : [];
      if (customPatterns.length > 0) {
        let hapticDelayMs = 0;
        for (const pattern of customPatterns) {
          window.setTimeout(() => vibratePattern(pattern), hapticDelayMs);
          hapticDelayMs += pattern.reduce((sum, ms) => sum + ms, 0) + 40;
        }
      }
      for (const name of names) {
        const kind = buzz && customPatterns.length === 0 ? hapticFor(name) : null;
        if (kind) window.setTimeout(() => vibrate(kind), delay * 1000);
        sound.play(name, { volume, delay });
        delay += Math.min(soundDuration(name) * 0.7, 0.8);
      }
      if (!previous.result && now.result) {
        const end = resultSound(now.result, local);
        const kind = local.length > 0 ? hapticFor(end) : null;
        if (kind) window.setTimeout(() => vibrate(kind), (delay + 0.15) * 1000);
        sound.play(end, { delay: delay + 0.15 });
      }
      else if (started && (online || waited)) {
        sound.play('dein-zug', { volume: 0.8, delay: delay + 0.1 });
        window.setTimeout(() => vibrate('turn'), (delay + 0.1) * 1000);
      }
    });
  }, [session, online, yourSeat, ownOnly]);

  // Zeitwarnung für die Plätze an diesem Gerät.
  useEffect(() => {
    if (!session.timed) return;
    const seats = session.config.seats;
    const local: SeatId[] = online ? (yourSeat === null ? [] : [yourSeat]) : seats.flatMap((seat, i) => (seat.kind === 'human' ? [i] : []));
    const lastLeft = new Map<SeatId, number>();
    const id = window.setInterval(() => {
      if (session.result) return;
      for (const seat of local) {
        const clock = session.clock(seat);
        const left = turnTimeLeft(clock);
        if (left === null) {
          lastLeft.delete(seat);
          continue;
        }
        const last = lastLeft.get(seat);
        const warnAt = warnAtMs(clock);
        // Die Extrazeit meldet `TurnAlert` selbst.
        if (!clock.extra && last !== undefined && last > warnAt && left <= warnAt) {
          sound.play('zeit-knapp');
          vibrate('turn');
        }
        lastLeft.set(seat, left);
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [session, online, yourSeat]);
}

/** Bei einem Rundensieg ertönt immer der Siegesklang; Niederlagenklang nur bei echtem Partieverlust (z. B. Solitaire). */
function resultSound(result: Result, _local: SeatId[]): SoundName {
  if (result.kind === 'draw') return 'unentschieden';
  if (result.kind === 'loss') return 'niederlage';
  return 'sieg';
}
