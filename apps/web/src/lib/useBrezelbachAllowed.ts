import { useEffect, useSyncExternalStore } from 'react';
import { brezelbachAllowed, onClassFlags, refreshClassFlags } from './classes';

/**
 * Darf der aktive Pass Brezelbach spielen (#856)? `false`, wenn die Leitung einer seiner Klassen es abgeschaltet hat.
 * Fragt beim Einhängen (höchstens alle fünf Minuten) bei den Klassen nach.
 */
export function useBrezelbachAllowed(): boolean {
  useEffect(() => {
    void refreshClassFlags();
  }, []);
  return useSyncExternalStore(onClassFlags, brezelbachAllowed, () => true);
}
