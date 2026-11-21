import { useEffect, useState } from 'react';
import { loadGame, type LoadedGame } from './registry';

export function useLoadedGame(gameId: string | null): LoadedGame | null {
  const [loaded, setLoaded] = useState<LoadedGame | null>(null);
  useEffect(() => {
    let cancelled = false;
    setLoaded(null);
    if (gameId) loadGame(gameId).then((game) => !cancelled && setLoaded(game));
    return () => {
      cancelled = true;
    };
  }, [gameId]);
  return loaded;
}
