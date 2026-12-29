/** Der öffentliche Raum der Stadt, in dem sich alle am gemeinsamen Berg sehen: dieselben Räume wie beim gewöhnlichen Besuch. */
import { useEffect, useState } from 'react';
import { enterMutschelbach, mutschelbachOeffentlich } from '../../lib/mutschelbachInstanz';

/** Danach geht es allein los; graben kann man trotzdem gemeinsam. */
const WAIT_MS = 6_000;

export interface CityRoom {
  code: string;
  /** So viele Leute sind im Raum, man selbst mitgezählt. */
  count: number;
}

/** `wait`: Der Server wird noch gefragt. `null`: allein, weil es keinen Raum gibt oder alle voll sind. */
export function useCityRoom(on: boolean): CityRoom | 'wait' | null {
  const [room, setRoom] = useState<CityRoom | 'wait' | null>(() => (on && mutschelbachOeffentlich() && navigator.onLine !== false ? 'wait' : null));
  const asks = room === 'wait';
  useEffect(() => {
    if (!asks) return undefined;
    // Wer zuerst antwortet, gilt: Ein Raum, der erst später käme, setzte die Welt noch einmal neu auf.
    const settle = (next: CityRoom | null) => setRoom((now) => (now === 'wait' ? next : now));
    const timer = window.setTimeout(() => settle(null), WAIT_MS);
    enterMutschelbach().then(({ code, count }) => settle({ code, count }), () => settle(null));
    return () => window.clearTimeout(timer);
  }, [asks]);
  return room;
}
