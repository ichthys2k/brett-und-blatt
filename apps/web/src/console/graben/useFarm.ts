/** Zäune, Äcker, Saat und Tiere der Probe: eigene Einträge auf dem Gerät, ohne Bezug zum Pass oder zum Werkort. */
import { EMPTY_HERD, EMPTY_PLOT, prunePlot, validFarm, validHerd, validPlot, type FarmArea, type FarmCells, type Herd, type Plot, type WildSpot } from '@brett-und-blatt/farmen';
import { useCallback, useRef, useState } from 'react';

const KEY = 'brett-und-blatt:graben-farm';
const PLOT_KEY = 'brett-und-blatt:graben-saat';
const HERD_KEY = 'brett-und-blatt:graben-tiere';
/** Wo auf der Probewiese die wilden Tiere stehen. */
export const WILD: readonly WildSpot[] = [
  { kind: 'chicken', x: -4, z: 7 },
  { kind: 'sheep', x: 4, z: 6 },
  { kind: 'goat', x: -9, z: 11 },
  { kind: 'cow', x: 9, z: 10 },
];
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
  const [herd, currentHerd, changeHerd] = useStored<Herd>(HERD_KEY, () => {
    const stored: unknown = (() => {
      try {
        return JSON.parse(localStorage.getItem(HERD_KEY) ?? 'null');
      } catch {
        return null;
      }
    })();
    return validHerd(stored) ? stored : EMPTY_HERD;
  });
  const change = useCallback((next: FarmCells) => {
    changeCells(next);
    changePlot(prunePlot(currentPlot.current, next));
  }, [changeCells, changePlot, currentPlot]);
  const restart = useCallback(() => {
    changeCells({});
    changePlot(EMPTY_PLOT);
    changeHerd(EMPTY_HERD);
  }, [changeCells, changePlot, changeHerd]);
  return { cells, current, change, plot, currentPlot, changePlot, herd, currentHerd, changeHerd, restart };
}
