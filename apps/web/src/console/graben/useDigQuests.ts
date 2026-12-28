/** Taten beim Graben für die Quests des Passes: gesammelt und höchstens alle zwei Sekunden gezählt, sonst schriebe jeder Stich. */
import { questDeeds, type Deed } from '@brett-und-blatt/graben';
import { useCallback, useEffect, useRef } from 'react';
import { countWorldEvents } from '../../lib/questStore';

const FLUSH_MS = 2_000;

export function useDigQuests(worldId: string): (deeds: readonly Deed[]) => void {
  const open = useRef(new Map<string, number>());
  const flush = useCallback(() => {
    if (open.current.size === 0) return;
    const deeds = [...open.current].map(([name, count]) => ({ name, count }));
    open.current.clear();
    countWorldEvents(worldId, deeds);
  }, [worldId]);
  useEffect(() => {
    const timer = window.setInterval(flush, FLUSH_MS);
    window.addEventListener('pagehide', flush);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [flush]);
  return useCallback((deeds) => {
    for (const { name, count } of questDeeds(deeds)) open.current.set(name, (open.current.get(name) ?? 0) + count);
  }, []);
}
