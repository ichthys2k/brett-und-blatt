/** Rückblick nach der Partie (#2381): rechnet im Bot-Worker, damit die Siegerehrung nicht ruckelt. */
import type { AnyGameModule, ReplayData, SeatId } from '@brett-und-blatt/engine';
import { useEffect, useState } from 'react';

export interface HindsightNote {
  seat: SeatId;
  text: string | null;
}

/** Je Platz ein Satz oder nichts; ohne Worker oder ohne `module.hindsight` bleibt die Liste leer. */
export function useHindsight(module: AnyGameModule, gameId: string, data: ReplayData | null, seats: SeatId[]): HindsightNote[] {
  const [done, setDone] = useState<{ data: ReplayData; notes: HindsightNote[] } | null>(null);
  const wanted = seats.join();
  useEffect(() => {
    if (!data || !module.hindsight || !wanted || typeof Worker === 'undefined') return;
    const worker = new Worker(new URL('../bot.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<{ notes?: HindsightNote[] }>) => {
      setDone({ data, notes: event.data.notes ?? [] });
      worker.terminate();
    };
    worker.postMessage({ id: 1, hindsight: { gameId, game: data, seats: wanted.split(',').map(Number) } });
    return () => worker.terminate();
  }, [module, gameId, data, wanted]);
  return done && done.data === data ? done.notes.filter((note) => note.text !== null) : [];
}
