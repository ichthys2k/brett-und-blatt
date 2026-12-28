/** Zäune und Äcker der Probe: eigener Eintrag auf dem Gerät, ohne Bezug zum Pass oder zum Werkort. */
import { validFarm, type FarmArea, type FarmCells } from '@brett-und-blatt/farmen';
import { useCallback, useRef, useState } from 'react';

const KEY = 'brett-und-blatt:graben-farm';
/** Die Grube der Probewiese (2 × 2 Kacheln um den Ursprung). */
export const FARM_AREA: FarmArea = { x: -64, z: -64, w: 128, d: 128 };

function load(): FarmCells {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return validFarm(value, FARM_AREA) ? value : {};
  } catch {
    return {};
  }
}

export function useFarm(): { cells: FarmCells; current: { current: FarmCells }; change: (next: FarmCells) => void } {
  const [cells, setCells] = useState(load);
  const current = useRef(cells);
  const change = useCallback((next: FarmCells) => {
    if (next === current.current) return;
    current.current = next;
    setCells(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // Ohne Speicher bleibt der Zaun bis zum Neuladen; die Grube meldet das schon.
    }
  }, []);
  return { cells, current, change };
}
