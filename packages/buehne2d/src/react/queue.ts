/**
 * Spielt die Ereignisse der Regeln nacheinander ab. Die Regeln warten nie darauf: Die Wiedergabe führt nur einen
 * eigenen Anzeigestand (`shown`), der Ereignis für Ereignis nachgezogen wird, bis er der echten Sicht entspricht.
 * Neue Züge mitten in der Wiedergabe (Bots, Mitspielende) werden angehängt. Mit `reduced` wird nichts abgespielt.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

export interface Played<E> {
  /** Fortlaufende Nummer; als React-Schlüssel startet sie Bewegungen neu. */
  seq: number;
  event: E;
}

interface Queue<S, E> {
  source: readonly E[];
  current: Played<E> | null;
  pending: Played<E>[];
  shown: S | null;
  /** Die letzten abgespielten Ereignisse (für Zahlen, die noch ausklingen). */
  recent: Played<E>[];
  seq: number;
}

export interface Playback<S, E> {
  /** Anzeigestand; ohne laufende Wiedergabe die echte Sicht. */
  shown: S;
  current: Played<E> | null;
  recent: Played<E>[];
  playing: boolean;
  /** Alles überspringen. */
  skip(): void;
}

export interface PlaybackOptions<S, E> {
  /** Die Ereignisse des letzten Zugs; eine neue Liste heißt: neuer Zug. */
  events: readonly E[];
  view: S;
  /** Zieht den Anzeigestand um ein Ereignis nach, ohne die Eingabe zu verändern. */
  reduce(shown: S, event: E, view: S): S;
  /** Dauer je Ereignis in Millisekunden; 0 wird ohne Pause übernommen. */
  duration(event: E): number;
  reduced?: boolean;
}

export function useEventPlayback<S, E>({ events, view, reduce, duration, reduced }: PlaybackOptions<S, E>): Playback<S, E> {
  const committed = useRef(view);
  const [state, setState] = useState<Queue<S, E>>({ source: events, current: null, pending: [], shown: null, recent: [], seq: 0 });

  let queue = state;
  if (state.source !== events) {
    queue = { ...state, source: events };
    if (!reduced && events.length > 0) {
      let seq = state.seq;
      const added = events.filter((e) => duration(e) > 0).map((event) => ({ seq: ++seq, event }));
      queue = { ...queue, seq, pending: [...state.pending, ...added] };
      if (!queue.current && queue.pending.length > 0) {
        const [first, ...rest] = queue.pending;
        queue = { ...queue, current: first!, pending: rest, shown: reduce(committed.current, first!.event, view), recent: [...queue.recent, first!].slice(-8) };
      }
    }
    setState(queue);
  }

  useEffect(() => {
    committed.current = view;
  });

  const current = reduced ? null : queue.current;
  const seq = current?.seq;
  const latest = useRef({ view, reduce });
  latest.current = { view, reduce };

  useEffect(() => {
    if (!current) return undefined;
    const timer = window.setTimeout(() => {
      setState((q) => {
        if (q.current?.seq !== current.seq) return q;
        const [next, ...rest] = q.pending;
        if (!next) return { ...q, current: null, shown: null };
        const { view: now, reduce: step } = latest.current;
        return { ...q, current: next, pending: rest, shown: step(q.shown ?? now, next.event, now), recent: [...q.recent, next].slice(-8) };
      });
    }, duration(current.event));
    return () => window.clearTimeout(timer);
    // Nur ein neues Ereignis stellt den Wecker neu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seq]);

  const skip = useCallback(() => setState((q) => ({ ...q, current: null, pending: [], shown: null, recent: [] })), []);

  return { shown: current && queue.shown !== null ? queue.shown : view, current, recent: reduced ? [] : queue.recent, playing: current !== null, skip };
}
