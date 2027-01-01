/*
 * Die Häuser der Trennzeilen der neuen Stadt (`stadt=neu`, #2577), eine Quelle für Darstellung (`ui/Fachwerk.tsx`),
 * Kollision und Sichtsieb. Schönere Häuser lesen diese Liste (Form wie `BRETTGASSE_HAEUSER` in `orte.ts`). Sie ist aus
 * Plan und freizuhaltenden Flächen gerechnet (`zeilenBau`); ändert sich dort etwas, meldet es `test/stadtNeu.test.ts`.
 */
import type { Seite } from '../bau';
import { WUNSCH_HAEUSER } from './wunsch';

/** Grundriss des Erdgeschosses (Mitte, Breite x, Tiefe z in Metern), Türseite, Stockwerke und Herkunft. */
export interface ZeilenHaus {
  cx: number;
  cz: number;
  w: number;
  d: number;
  front: Seite;
  etagen: 2;
  from: string;
}

/** Die gerechneten Häuser der Trennzeilen. */
export const TRENNZEILEN_HAEUSER: readonly ZeilenHaus[] = [
  { cx: 1.25, cz: -28, w: 5.5, d: 5.5, front: 's', etagen: 2, from: 'stadtneu-haus-0' },
  { cx: 7.25, cz: -28, w: 6.5, d: 5.5, front: 'n', etagen: 2, from: 'stadtneu-haus-1' },
  { cx: 28, cz: -28, w: 4, d: 5.5, front: 's', etagen: 2, from: 'stadtneu-haus-2' },
  { cx: -40, cz: -9.25, w: 5.5, d: 6.5, front: 'w', etagen: 2, from: 'stadtneu-haus-3' },
  { cx: -40, cz: -2.75, w: 5.5, d: 6.5, front: 'o', etagen: 2, from: 'stadtneu-haus-4' },
  { cx: 30, cz: -24.707, w: 5.5, d: 6.585, front: 'w', etagen: 2, from: 'stadtneu-haus-5' },
  { cx: 30, cz: -18.122, w: 5.5, d: 6.585, front: 'o', etagen: 2, from: 'stadtneu-haus-6' },
  { cx: 30, cz: -2.45, w: 5.5, d: 5.9, front: 'w', etagen: 2, from: 'stadtneu-haus-7' },
  { cx: 30, cz: 11.25, w: 5.5, d: 7.5, front: 'o', etagen: 2, from: 'stadtneu-haus-8' },
  { cx: 40, cz: -2.917, w: 5.5, d: 6.967, front: 'w', etagen: 2, from: 'stadtneu-haus-9' },
  { cx: 40, cz: 4.05, w: 5.5, d: 6.967, front: 'o', etagen: 2, from: 'stadtneu-haus-10' },
  { cx: 40, cz: 11.017, w: 5.5, d: 6.967, front: 'w', etagen: 2, from: 'stadtneu-haus-11' },
  { cx: 1.45, cz: 40, w: 9.1, d: 5.5, front: 's', etagen: 2, from: 'stadtneu-haus-12' },
  { cx: 10.55, cz: 40, w: 9.1, d: 5.5, front: 'n', etagen: 2, from: 'stadtneu-haus-13' },
  { cx: -110.675, cz: -55, w: 6.45, d: 5.5, front: 's', etagen: 2, from: 'stadtneu-haus-14' },
  { cx: -104.225, cz: -55, w: 6.45, d: 5.5, front: 'n', etagen: 2, from: 'stadtneu-haus-15' },
  { cx: -90.125, cz: -55, w: 9.75, d: 5.5, front: 's', etagen: 2, from: 'stadtneu-haus-16' },
  { cx: -80.375, cz: -55, w: 9.75, d: 5.5, front: 'n', etagen: 2, from: 'stadtneu-haus-17' },
  { cx: -64.469, cz: -55, w: 8.063, d: 5.5, front: 's', etagen: 2, from: 'stadtneu-haus-18' },
  { cx: -56.406, cz: -55, w: 8.063, d: 5.5, front: 'n', etagen: 2, from: 'stadtneu-haus-19' },
  { cx: -48.344, cz: -55, w: 8.063, d: 5.5, front: 's', etagen: 2, from: 'stadtneu-haus-20' },
  { cx: -40.281, cz: -55, w: 8.063, d: 5.5, front: 'n', etagen: 2, from: 'stadtneu-haus-21' },
  { cx: -32.219, cz: -55, w: 8.063, d: 5.5, front: 's', etagen: 2, from: 'stadtneu-haus-22' },
  { cx: -24.156, cz: -55, w: 8.063, d: 5.5, front: 'n', etagen: 2, from: 'stadtneu-haus-23' },
  { cx: -16.094, cz: -55, w: 8.063, d: 5.5, front: 's', etagen: 2, from: 'stadtneu-haus-24' },
  { cx: -8.031, cz: -55, w: 8.063, d: 5.5, front: 'n', etagen: 2, from: 'stadtneu-haus-25' },
  { cx: -77.75, cz: -65, w: 9.5, d: 5.5, front: 's', etagen: 2, from: 'stadtneu-haus-26' },
  { cx: -68.25, cz: -65, w: 9.5, d: 5.5, front: 'n', etagen: 2, from: 'stadtneu-haus-27' },
  { cx: 7, cz: -104.55, w: 5.5, d: 8.7, front: 'o', etagen: 2, from: 'stadtneu-haus-28' },
  { cx: 7, cz: -95.85, w: 5.5, d: 8.7, front: 'w', etagen: 2, from: 'stadtneu-haus-29' },
  { cx: 7, cz: -80.812, w: 5.5, d: 7.375, front: 'o', etagen: 2, from: 'stadtneu-haus-30' },
  { cx: 7, cz: -73.437, w: 5.5, d: 7.375, front: 'w', etagen: 2, from: 'stadtneu-haus-31' },
  { cx: 7, cz: -66.062, w: 5.5, d: 7.375, front: 'o', etagen: 2, from: 'stadtneu-haus-32' },
  { cx: 7, cz: -58.687, w: 5.5, d: 7.375, front: 'w', etagen: 2, from: 'stadtneu-haus-33' },
  { cx: 7, cz: -49.75, w: 5.5, d: 10.5, front: 'o', etagen: 2, from: 'stadtneu-haus-34' },
  { cx: 7, cz: -32.75, w: 5.5, d: 9.5, front: 'w', etagen: 2, from: 'stadtneu-haus-35' },
  { cx: -3, cz: -49.1, w: 5.5, d: 4.8, front: 'o', etagen: 2, from: 'stadtneu-haus-36' },
  { cx: 33.375, cz: -28, w: 6.75, d: 5.5, front: 'n', etagen: 2, from: 'stadtneu-haus-37' },
  { cx: 40.125, cz: -28, w: 6.75, d: 5.5, front: 's', etagen: 2, from: 'stadtneu-haus-38' },
  { cx: 61.5, cz: -28, w: 10, d: 5.5, front: 'n', etagen: 2, from: 'stadtneu-haus-39' },
  { cx: 75.75, cz: -28, w: 4.5, d: 5.5, front: 's', etagen: 2, from: 'stadtneu-haus-40' },
  { cx: 87.5, cz: -28, w: 7, d: 5.5, front: 'n', etagen: 2, from: 'stadtneu-haus-41' },
  { cx: 94.5, cz: -28, w: 7, d: 5.5, front: 's', etagen: 2, from: 'stadtneu-haus-42' },
  { cx: 101.5, cz: -28, w: 7, d: 5.5, front: 'n', etagen: 2, from: 'stadtneu-haus-43' },
  { cx: 108.5, cz: -28, w: 7, d: 5.5, front: 's', etagen: 2, from: 'stadtneu-haus-44' },
  { cx: 62.5, cz: -18, w: 6, d: 5.5, front: 'n', etagen: 2, from: 'stadtneu-haus-45' },
  { cx: 68.5, cz: -18, w: 6, d: 5.5, front: 's', etagen: 2, from: 'stadtneu-haus-46' },
  { cx: -110.1, cz: 20, w: 7.6, d: 5.5, front: 'n', etagen: 2, from: 'stadtneu-haus-47' },
  { cx: -102.5, cz: 20, w: 7.6, d: 5.5, front: 's', etagen: 2, from: 'stadtneu-haus-48' },
  { cx: -94.9, cz: 20, w: 7.6, d: 5.5, front: 'n', etagen: 2, from: 'stadtneu-haus-49' },
  { cx: -87.3, cz: 20, w: 7.6, d: 5.5, front: 's', etagen: 2, from: 'stadtneu-haus-50' },
  { cx: -72.433, cz: 20, w: 8.133, d: 5.5, front: 'n', etagen: 2, from: 'stadtneu-haus-51' },
  { cx: -64.3, cz: 20, w: 8.133, d: 5.5, front: 's', etagen: 2, from: 'stadtneu-haus-52' },
  { cx: -56.167, cz: 20, w: 8.133, d: 5.5, front: 'n', etagen: 2, from: 'stadtneu-haus-53' },
  { cx: -87, cz: 30, w: 7, d: 5.5, front: 's', etagen: 2, from: 'stadtneu-haus-54' },
  { cx: -80, cz: 30, w: 7, d: 5.5, front: 'n', etagen: 2, from: 'stadtneu-haus-55' },
  { cx: -73, cz: 30, w: 7, d: 5.5, front: 's', etagen: 2, from: 'stadtneu-haus-56' },
  { cx: -20, cz: 56.2, w: 5.5, d: 8.2, front: 'w', etagen: 2, from: 'stadtneu-haus-57' },
  { cx: -20, cz: 64.4, w: 5.5, d: 8.2, front: 'o', etagen: 2, from: 'stadtneu-haus-58' },
  { cx: -20, cz: 79.35, w: 5.5, d: 7.7, front: 'w', etagen: 2, from: 'stadtneu-haus-59' },
  { cx: -20, cz: 87.05, w: 5.5, d: 7.7, front: 'o', etagen: 2, from: 'stadtneu-haus-60' },
  { cx: -20, cz: 94.75, w: 5.5, d: 7.7, front: 'w', etagen: 2, from: 'stadtneu-haus-61' },
  { cx: -20, cz: 102.45, w: 5.5, d: 7.7, front: 'o', etagen: 2, from: 'stadtneu-haus-62' },
  { cx: -20, cz: 110.15, w: 5.5, d: 7.7, front: 'w', etagen: 2, from: 'stadtneu-haus-63' },
  { cx: -30, cz: 65, w: 5.5, d: 7, front: 'o', etagen: 2, from: 'stadtneu-haus-64' },
  { cx: -30, cz: 72, w: 5.5, d: 7, front: 'w', etagen: 2, from: 'stadtneu-haus-65' },
  { cx: -30, cz: 79, w: 5.5, d: 7, front: 'o', etagen: 2, from: 'stadtneu-haus-66' },
  { cx: 30, cz: 56.665, w: 5.5, d: 3.67, front: 'w', etagen: 2, from: 'stadtneu-haus-67' },
  { cx: 30, cz: 69.542, w: 5.5, d: 8.083, front: 'o', etagen: 2, from: 'stadtneu-haus-68' },
  { cx: 30, cz: 77.625, w: 5.5, d: 8.083, front: 'w', etagen: 2, from: 'stadtneu-haus-69' },
  { cx: 30, cz: 85.708, w: 5.5, d: 8.083, front: 'o', etagen: 2, from: 'stadtneu-haus-70' },
  { cx: 30, cz: 93.792, w: 5.5, d: 8.083, front: 'w', etagen: 2, from: 'stadtneu-haus-71' },
  { cx: 30, cz: 101.875, w: 5.5, d: 8.083, front: 'o', etagen: 2, from: 'stadtneu-haus-72' },
  { cx: 30, cz: 109.958, w: 5.5, d: 8.083, front: 'w', etagen: 2, from: 'stadtneu-haus-73' },
  { cx: 40, cz: 59.247, w: 5.5, d: 8.835, front: 'o', etagen: 2, from: 'stadtneu-haus-74' },
  { cx: 40, cz: 68.082, w: 5.5, d: 8.835, front: 'w', etagen: 2, from: 'stadtneu-haus-75' },
  { cx: 62, cz: 18.9, w: 5.5, d: 8.6, front: 'o', etagen: 2, from: 'stadtneu-haus-76' },
  { cx: 62, cz: 27.5, w: 5.5, d: 8.6, front: 'w', etagen: 2, from: 'stadtneu-haus-77' },
  { cx: 62, cz: 36.1, w: 5.5, d: 8.6, front: 'o', etagen: 2, from: 'stadtneu-haus-78' },
  { cx: 62, cz: 48.7, w: 5.5, d: 6.2, front: 'w', etagen: 2, from: 'stadtneu-haus-79' },
  { cx: 62, cz: 54.9, w: 5.5, d: 6.2, front: 'o', etagen: 2, from: 'stadtneu-haus-80' },
  { cx: 15.8, cz: 57.5, w: 7.6, d: 5.5, front: 'n', etagen: 2, from: 'stadtneu-haus-81' },
  { cx: 23.4, cz: 57.5, w: 7.6, d: 5.5, front: 's', etagen: 2, from: 'stadtneu-haus-82' },
];

/** Alle Häuser; neue nur hinten anhängen, die Stelle in der Liste legt Aussehen und Stube fest. */
export const NEUE_HAEUSER: readonly ZeilenHaus[] = [...TRENNZEILEN_HAEUSER, ...WUNSCH_HAEUSER];
