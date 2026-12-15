import { FIGURE_IDLE, figureClipFor } from '@brett-und-blatt/engine';
import { useCallback, useEffect, useRef, useState } from 'react';

/*
 * Leerlauf der Spielfigur (#1583): Hat die Figur nichts zu tun, steht sie nicht starr, sondern atmet (`stehen`) und
 * spielt ab und zu eine kleine Bewegung aus `FIGURE_IDLE` (umschauen, gähnen, strecken, schnüffeln …). Die Pausen
 * sind zufällig, damit mehrere Figuren nebeneinander nicht im Gleichtakt zappeln. Bei „Bewegung reduzieren“ oder
 * `active = false` bleibt es bei `stehen`.
 */

export interface FigureIdleOptions {
  /** Ob die Figur gerade frei ist (z. B. nicht läuft und nicht auf einen Spielzug reagiert). */
  active?: boolean;
  /** Kind oder Tier: wählt die passenden Bewegungen. */
  who?: 'person' | 'pet';
  /** Kürzeste und längste Pause zwischen zwei Bewegungen in ms (Vorgabe 6–14 s). */
  minPause?: number;
  maxPause?: number;
  /** Zufall, für Tests ersetzbar. */
  random?: () => number;
}

export interface FigureIdleState {
  /** Clip für `PlayerFigure`. */
  clip: string;
  /** Für `PlayerFigure.play`: zählt bei jeder neuen Leerlauf-Bewegung hoch. */
  play: number;
  /** An `PlayerFigure.onDone` geben: beendet die Bewegung und geht zurück zu `stehen`. */
  onDone: () => void;
}

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

/** Die nächste Leerlauf-Bewegung, nie zweimal dieselbe hintereinander. */
export function nextIdleClip(who: 'person' | 'pet', last: string | null, random: () => number = Math.random): string {
  const pool = FIGURE_IDLE[who].filter((id) => id !== last);
  return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))]!;
}

export function useFigureIdle({ active = true, who = 'pet', minPause = 6000, maxPause = 14000, random = Math.random }: FigureIdleOptions = {}): FigureIdleState {
  const [state, setState] = useState<{ clip: string; play: number }>({ clip: 'stehen', play: 0 });
  const last = useRef<string | null>(null);
  const rnd = useRef(random);
  rnd.current = random;
  const back = useCallback(() => setState((s) => (s.clip === 'stehen' ? s : { clip: 'stehen', play: s.play })), []);

  useEffect(() => {
    if (!active || reduced()) {
      back();
      return;
    }
    if (state.clip !== 'stehen') {
      // Sicherheitsnetz, falls `onDone` nicht kommt (Figur unsichtbar, Animation abgebrochen).
      const ms = figureClipFor(state.clip, who)?.ms ?? 2000;
      const timer = setTimeout(back, ms + 400);
      return () => clearTimeout(timer);
    }
    const pause = minPause + rnd.current() * Math.max(0, maxPause - minPause);
    const timer = setTimeout(() => {
      const clip = nextIdleClip(who, last.current, rnd.current);
      last.current = clip;
      setState((s) => ({ clip, play: s.play + 1 }));
    }, pause);
    return () => clearTimeout(timer);
  }, [active, who, minPause, maxPause, state.clip, back]);

  return { clip: active ? state.clip : 'stehen', play: state.play, onDone: back };
}
