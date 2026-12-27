/* Sonne und Schalter für Schatten und Glitzern in Schneeball Royale. */
import { schattenRichtung } from '@brett-und-blatt/welt3d/standschatten';

/** Richtung zur Sonne (wie das gerichtete Licht der Szene). */
export const SONNE = [120, 110, 80] as const;
export const WEG = schattenRichtung(SONNE);

/** `?schnee=0` zeigt zum Vergleich den Schnee ohne Glitzern und Schatten. */
export const schneeAus = (): boolean => typeof window !== 'undefined' && /[?&]schnee=0\b/.test(window.location.href);
