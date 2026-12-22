import type { SoundNote } from '@brett-und-blatt/engine';
import { useEffect, useRef, useState } from 'react';
import { playTones, stopTones } from '../audio/tones';

/*
 * Abspielknopf für Notenbilder und Hörfragen (#2006). Ein gewöhnlicher Knopf: Maus, Finger, Tab und Enter, Steuerkreuz und A. Spielt nur auf
 * Druck, ein zweiter Druck hält an. Ist der Ton aus, sagt er das, statt stumm zu bleiben.
 */
export function SoundButton({ notes }: { notes: readonly SoundNote[] }) {
  const [state, setState] = useState<'idle' | 'playing' | 'muted'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const alive = useRef(true);
  const playing = useRef(false);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      clearTimeout(timer.current);
      if (playing.current) stopTones();
    };
  }, []);

  const halt = () => {
    clearTimeout(timer.current);
    playing.current = false;
    setState('idle');
  };
  const toggle = async () => {
    if (playing.current) {
      stopTones();
      halt();
      return;
    }
    playing.current = true;
    setState('playing');
    const length = await playTones(notes);
    if (!alive.current || !playing.current) {
      if (length !== null && !alive.current) stopTones();
      return;
    }
    if (length === null) {
      playing.current = false;
      setState('muted');
      return;
    }
    timer.current = setTimeout(halt, length * 1000);
  };

  return (
    <>
      <button
        type="button"
        className="bub-game-button bub-music-play"
        aria-label={state === 'playing' ? 'Anhalten' : 'Anhören'}
        onClick={(e) => {
          e.stopPropagation();
          void toggle();
        }}
      >
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" fill="currentColor">
          {state === 'playing' ? <rect x="3" y="3" width="12" height="12" rx="2" /> : <path d="M4 2.5v13l11-6.5z" />}
        </svg>
        {state === 'playing' ? 'Anhalten' : 'Anhören'}
      </button>
      {state === 'muted' && (
        <span className="bub-music-note" role="status">
          Der Ton ist aus. Du kannst ihn in den Ton-Einstellungen einschalten.
        </span>
      )}
    </>
  );
}
