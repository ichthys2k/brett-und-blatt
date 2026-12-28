/** Zäune, Äcker und Saat der Probe: eigene Einträge auf dem Gerät, ohne Bezug zum Pass oder zum Werkort. */
import { EMPTY_PLOT, prunePlot, validFarm, validPlot, type FarmArea, type FarmCells, type Plot } from '@brett-und-blatt/farmen';
import { useCallback, useRef, useState } from 'react';

const KEY = 'brett-und-blatt:graben-farm';
const PLOT_KEY = 'brett-und-blatt:graben-saat';
/** Die Grube der Probewiese (2 × 2 Kacheln um den Ursprung). */
export const FARM_AREA: FarmArea = { x: -64, z: -64, w: 128, d: 128 };

function load<T>(key: string, valid: (v: unknown, area: FarmArea) => v is T, fallback: T): T {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
    return valid(value, FARM_AREA) ? value : fallback;
  } catch {
    return fallback;
  }
}

function useStored<T>(key: string, initial: () => T): [T, { current: T }, (next: T) => void] {
  const [value, setValue] = useState(initial);
  const current = useRef(value);
  const change = useCallback((next: T) => {
    if (next === current.current) return;
    current.current = next;
    setValue(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Ohne Speicher bleibt es bis zum Neuladen; die Grube meldet das schon.
    }
  }, [key]);
  return [value, current, change];
}

export function useFarm() {
  const [cells, current, changeCells] = useStored<FarmCells>(KEY, () => load(KEY, validFarm, {}));
  const [plot, currentPlot, changePlot] = useStored<Plot>(PLOT_KEY, () => prunePlot(load(PLOT_KEY, validPlot, EMPTY_PLOT), current.current));
  const change = useCallback((next: FarmCells) => {
    changeCells(next);
    changePlot(prunePlot(currentPlot.current, next));
  }, [changeCells, changePlot, currentPlot]);
  const restart = useCallback(() => {
    changeCells({});
    changePlot(EMPTY_PLOT);
  }, [changeCells, changePlot]);
  return { cells, current, change, plot, currentPlot, changePlot, restart };
}
