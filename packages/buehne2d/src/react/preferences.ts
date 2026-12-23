/** Darstellung der Bühne (Papiertheater oder 3D), je Gerät gemerkt, und der Wunsch nach wenig Bewegung. */
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { FIGURE_STYLES, type FigureStyle } from '../types';

export type StageDimension = '2d' | '3d';

export const STAGE_DIMENSION_KEY = 'brett-und-blatt:buehne-darstellung';

function stored(): StageDimension {
  try {
    return window.localStorage.getItem(STAGE_DIMENSION_KEY) === '3d' ? '3d' : '2d';
  } catch {
    return '2d';
  }
}

export function useStageDimension(): [StageDimension, (next: StageDimension) => void] {
  const [dimension, setDimension] = useState<StageDimension>(stored);
  const choose = useCallback((next: StageDimension) => {
    setDimension(next);
    try {
      window.localStorage.setItem(STAGE_DIMENSION_KEY, next);
    } catch {
      // Ohne Speicher gilt die Wahl nur jetzt.
    }
  }, []);
  return [dimension, choose];
}

export function useReducedMotion(): boolean {
  const query = '(prefers-reduced-motion: reduce)';
  const [reduced, setReduced] = useState(() => typeof window !== 'undefined' && Boolean(window.matchMedia?.(query).matches));
  useEffect(() => {
    const list = window.matchMedia?.(query);
    if (!list) return undefined;
    const change = () => setReduced(list.matches);
    list.addEventListener('change', change);
    return () => list.removeEventListener('change', change);
  }, []);
  return reduced;
}

/** Zeichenstil der Gegenüber, je Gerät; ohne Wahl „kantig“. Alle Anzeigen folgen sofort. */
export const FIGURE_STYLE_KEY = 'brett-und-blatt:figurenstil';
const listeners = new Set<() => void>();
let chosen: FigureStyle | undefined;

export function figureStyle(): FigureStyle {
  if (chosen) return chosen;
  try {
    const value = window.localStorage.getItem(FIGURE_STYLE_KEY) as FigureStyle;
    return FIGURE_STYLES.includes(value) ? value : 'kantig';
  } catch {
    return 'kantig';
  }
}

export function setFigureStyle(next: FigureStyle): void {
  chosen = next;
  try {
    window.localStorage.setItem(FIGURE_STYLE_KEY, next);
  } catch {
    // Ohne Speicher gilt die Wahl nur jetzt.
  }
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  const fromOtherTab = () => {
    chosen = undefined;
    listener();
  };
  listeners.add(listener);
  window.addEventListener('storage', fromOtherTab);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', fromOtherTab);
  };
};

export function useFigureStyle(): FigureStyle {
  return useSyncExternalStore(subscribe, figureStyle, () => 'kantig');
}
