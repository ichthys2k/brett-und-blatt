/** Darstellung der Bühne (Papiertheater oder 3D), je Gerät gemerkt, und der Wunsch nach wenig Bewegung. */
import { useCallback, useEffect, useState } from 'react';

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
