import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_TERRAIN_PREFS, TERRAIN_PREFS_KEY, parseTerrainPrefs, type TerrainPrefs } from './light/terrainMap';

/* Ansicht der Geländekarte (Zoom, Drehung, Form) je Gerät; alle Stellen sehen Änderungen sofort. */

const EVENT = 'bub-terrain-prefs';

function load(): TerrainPrefs {
  try {
    return parseTerrainPrefs(window.localStorage.getItem(TERRAIN_PREFS_KEY));
  } catch {
    return DEFAULT_TERRAIN_PREFS;
  }
}

export function useTerrainPrefs(): [TerrainPrefs, (change: (prev: TerrainPrefs) => Partial<TerrainPrefs>) => void] {
  const [prefs, setPrefs] = useState<TerrainPrefs>(load);
  useEffect(() => {
    const update = () => setPrefs(load());
    window.addEventListener(EVENT, update);
    return () => window.removeEventListener(EVENT, update);
  }, []);
  const set = useCallback((change: (prev: TerrainPrefs) => Partial<TerrainPrefs>) => {
    const next = load();
    const merged = { ...next, ...change(next) };
    try {
      window.localStorage.setItem(TERRAIN_PREFS_KEY, JSON.stringify(merged));
    } catch {
      // Speicher gesperrt: gilt nur bis zum Neuladen.
    }
    setPrefs(merged);
    window.dispatchEvent(new CustomEvent(EVENT));
  }, []);
  return [prefs, set];
}
