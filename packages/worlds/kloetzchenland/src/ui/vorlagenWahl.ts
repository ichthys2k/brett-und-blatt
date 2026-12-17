import type { Vorlage } from '@brett-und-blatt/welt3d/light';

/**
 * Gewählte Bauvorlage („Stempel“). Die Bedienung (Katalog, Taste R) schreibt hierher, die 3D-Bühne
 * liest beim Setzen; so müssen keine weiteren Eigenschaften durch die Bühne gereicht werden.
 */
export const vorlagenWahl: { vorlage: Vorlage | null; viertel: number } = { vorlage: null, viertel: 0 };

/** Schalter: `?katalog=0` oder `localStorage` `brett-und-blatt:katalog` = `0` schaltet den Katalog ab. */
export function katalogEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const q = new URLSearchParams(window.location.search + '&' + window.location.hash.split('?')[1]);
    if (q.get('katalog') === '0') return false;
    return window.localStorage.getItem('brett-und-blatt:katalog') !== '0';
  } catch {
    return true;
  }
}
