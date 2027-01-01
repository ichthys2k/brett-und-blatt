/*
 * Von Hand gewählte Häuser für die leeren Viertel der neuen Stadt (`stadt=neu`, #2577): mindestens 1 m Abstand, Türen und
 * Wege frei. `haeuser.ts` hängt sie an die Trennzeilen an; Begrünung und andere Streuung halten diese Flächen frei.
 */
import type { ZeilenHaus } from './haeuser';

export const WUNSCH_HAEUSER: readonly ZeilenHaus[] = [
  { cx: -99.25, cz: 45, w: 7.5, d: 5.5, front: 'n', etagen: 2, from: 'stadtneu-wunsch-0' },
  { cx: -90.55, cz: 45, w: 7.5, d: 5.5, front: 'n', etagen: 2, from: 'stadtneu-wunsch-1' },
  { cx: -64, cz: 99, w: 8, d: 5.5, front: 'n', etagen: 2, from: 'stadtneu-wunsch-2' },
  { cx: -54.8, cz: 99, w: 8, d: 5.5, front: 'n', etagen: 2, from: 'stadtneu-wunsch-3' },
  { cx: -45.6, cz: 99, w: 8, d: 5.5, front: 'n', etagen: 2, from: 'stadtneu-wunsch-4' },
  { cx: -36.4, cz: 99, w: 8, d: 5.5, front: 'n', etagen: 2, from: 'stadtneu-wunsch-5' },
  { cx: -106, cz: 59, w: 5.5, d: 8, front: 'o', etagen: 2, from: 'stadtneu-wunsch-6' },
  { cx: -106, cz: 68.2, w: 5.5, d: 8, front: 'o', etagen: 2, from: 'stadtneu-wunsch-7' },
  { cx: -38, cz: 57, w: 5.5, d: 8, front: 'w', etagen: 2, from: 'stadtneu-wunsch-8' },
  { cx: -38, cz: 82.2, w: 5.5, d: 8, front: 'w', etagen: 2, from: 'stadtneu-wunsch-9' },
  { cx: -104, cz: -41, w: 8, d: 5.5, front: 's', etagen: 2, from: 'stadtneu-wunsch-10' },
  { cx: -94.8, cz: -41, w: 8, d: 5.5, front: 's', etagen: 2, from: 'stadtneu-wunsch-11' },
  { cx: -85.6, cz: -41, w: 8, d: 5.5, front: 's', etagen: 2, from: 'stadtneu-wunsch-12' },
  { cx: -76.4, cz: -41, w: 8, d: 5.5, front: 's', etagen: 2, from: 'stadtneu-wunsch-13' },
  { cx: -105, cz: -26, w: 5.5, d: 8, front: 'o', etagen: 2, from: 'stadtneu-wunsch-14' },
  { cx: -105, cz: -16.8, w: 5.5, d: 8, front: 'o', etagen: 2, from: 'stadtneu-wunsch-15' },
  { cx: -105, cz: -7.6, w: 5.5, d: 8, front: 'o', etagen: 2, from: 'stadtneu-wunsch-16' },
  { cx: -105, cz: 1.6, w: 5.5, d: 8, front: 'o', etagen: 2, from: 'stadtneu-wunsch-17' },
  { cx: -5, cz: 66.5, w: 5.5, d: 8, front: 'o', etagen: 2, from: 'stadtneu-wunsch-18' },
  { cx: -5, cz: 75.7, w: 5.5, d: 8, front: 'o', etagen: 2, from: 'stadtneu-wunsch-19' },
  { cx: -5, cz: 84.9, w: 5.5, d: 8, front: 'o', etagen: 2, from: 'stadtneu-wunsch-20' },
  { cx: -5, cz: 94.1, w: 5.5, d: 8, front: 'o', etagen: 2, from: 'stadtneu-wunsch-21' },
  { cx: 18, cz: 70, w: 5.5, d: 8, front: 'w', etagen: 2, from: 'stadtneu-wunsch-22' },
  { cx: 18, cz: 79.2, w: 5.5, d: 8, front: 'w', etagen: 2, from: 'stadtneu-wunsch-23' },
  { cx: 18, cz: 88.4, w: 5.5, d: 8, front: 'w', etagen: 2, from: 'stadtneu-wunsch-24' },
  { cx: 18, cz: 97.6, w: 5.5, d: 8, front: 'w', etagen: 2, from: 'stadtneu-wunsch-25' },
  { cx: 64.5, cz: 84.4, w: 5.5, d: 8, front: 'w', etagen: 2, from: 'stadtneu-wunsch-28' },
  { cx: 64.5, cz: 93.6, w: 5.5, d: 8, front: 'w', etagen: 2, from: 'stadtneu-wunsch-29' },
  { cx: 87.2, cz: 52, w: 8, d: 5.5, front: 'n', etagen: 2, from: 'stadtneu-wunsch-31' },
  { cx: 96.4, cz: 52, w: 8, d: 5.5, front: 'n', etagen: 2, from: 'stadtneu-wunsch-32' },
  { cx: 78, cz: 78, w: 8, d: 5.5, front: 's', etagen: 2, from: 'stadtneu-wunsch-33' },
  { cx: 87.2, cz: 78, w: 8, d: 5.5, front: 's', etagen: 2, from: 'stadtneu-wunsch-34' },
  { cx: 78, cz: 30, w: 8, d: 5.5, front: 'n', etagen: 2, from: 'stadtneu-wunsch-35' },
  { cx: 86, cz: -42, w: 8, d: 5.5, front: 's', etagen: 2, from: 'stadtneu-wunsch-37' },
  { cx: 95.2, cz: -42, w: 8, d: 5.5, front: 's', etagen: 2, from: 'stadtneu-wunsch-38' },
  { cx: 18, cz: -100, w: 5.5, d: 8, front: 'o', etagen: 2, from: 'stadtneu-wunsch-39' },
  { cx: 18, cz: -90.8, w: 5.5, d: 8, front: 'o', etagen: 2, from: 'stadtneu-wunsch-40' },
  { cx: 18, cz: -81.6, w: 5.5, d: 8, front: 'o', etagen: 2, from: 'stadtneu-wunsch-41' },
  { cx: 18, cz: -72.4, w: 5.5, d: 8, front: 'o', etagen: 2, from: 'stadtneu-wunsch-42' },
];

/** Plätze, die leer bleiben, weil ein Haus dort Wege versperrt hätte; auch die Begrünung hält sie frei. */
export const FREIE_PLAETZE: readonly Pick<ZeilenHaus, 'cx' | 'cz' | 'w' | 'd' | 'front'>[] = [
  { cx: 64.5, cz: 66, w: 5.5, d: 8, front: 'w' },
  { cx: 64.5, cz: 75.2, w: 5.5, d: 8, front: 'w' },
  { cx: 78, cz: 52, w: 8, d: 5.5, front: 'n' },
  { cx: 87.2, cz: 30, w: 8, d: 5.5, front: 'n' },
];
