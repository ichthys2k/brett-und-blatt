/** Lädt und sichert den Stand einer Probe. Gesichert wird gleich nach dem Loslassen, beim Graben jede Sekunde und beim Verlassen. */
import type { DigWork } from '@brett-und-blatt/graben';
import { useCallback, useEffect, useRef, useState } from 'react';
import { DigSaver, type DigSource, type SaveState } from './digSaver';

const SAVE_MS = 1000;

/** `null`: Das Gelände wird noch gebaut. */
export function useDigSave(source: DigSource | null): { work: DigWork | null; state: SaveState; restart: () => void } {
  const [work, setWork] = useState<DigWork | null>(null);
  const [state, setState] = useState<SaveState>('loading');
  const saver = useRef<DigSaver | null>(null);

  useEffect(() => {
    if (!source) return undefined;
    const now = new DigSaver(source, setWork, setState);
    saver.current = now;
    void now.open();
    const save = () => now.save();
    const timer = window.setInterval(save, SAVE_MS);
    // Loslassen beendet das Graben: gleich sichern, dann kostet auch ein sofortiges Neuladen nichts.
    const events = ['pointerup', 'keyup', 'pagehide'] as const;
    for (const name of events) window.addEventListener(name, save);
    document.addEventListener('visibilitychange', save);
    return () => {
      window.clearInterval(timer);
      for (const name of events) window.removeEventListener(name, save);
      document.removeEventListener('visibilitychange', save);
      saver.current = null;
      void now.leave();
    };
  }, [source]);

  const restart = useCallback(() => saver.current?.restart(), []);
  return { work, state, restart };
}
