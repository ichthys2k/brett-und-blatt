/*
 * Regie: Wie eine Zeile gespielt wird. Gesten in *Sternchen* und der Ton des Satzes bestimmen Bewegung und Ausdruck.
 * Einzelne Zeilen bekommen in `REGIE` eine eigene Anweisung; die geht vor.
 */
import type { GuestClip, GuestMood } from '@brett-und-blatt/figur3d/gaeste';

export interface Anweisung {
  clip: GuestClip;
  mood: GuestMood;
}

/** Eigene Anweisungen je Zeile (Wortlaut wie gesprochen). */
export const REGIE: Readonly<Record<string, Anweisung>> = {};

const REGELN: readonly [RegExp, Anweisung][] = [
  [/\*[^*]*(seufz|traurig|knurrt|hängt|schnieft)/i, { clip: 'schade', mood: 'traurig' }],
  [/\*[^*]*(lach|kicher|hüpf|klatsch|grins)/i, { clip: 'jubeln', mood: 'lachen' }],
  [/\*[^*]*(murmelt|rechnet|grübel|kratzt|zupft|zwirbelt)/i, { clip: 'nachdenken', mood: 'skeptisch' }],
  [/\*[^*]*(zwinkert)/i, { clip: 'nicken', mood: 'zwinkern' }],
  [/\*[^*]*(zeigt|schiebt|stellt)/i, { clip: 'zeigen', mood: 'eifer' }],
  [/^\s*(hallo|grüß|griaß|guten|willkommen|servus)/i, { clip: 'winken', mood: 'froh' }],
  [/\b(haha|hihi|hehe)\b/i, { clip: 'jubeln', mood: 'lachen' }],
  [/(hanoi|oh nein|leider|mist|verloren|oje|ach!)/i, { clip: 'schade', mood: 'traurig' }],
  [/(gewonnen|alles|gold|wunderbar)[^.?]*!/i, { clip: 'jubeln', mood: 'lachen' }],
  [/\?/, { clip: 'nachdenken', mood: 'skeptisch' }],
  [/!/, { clip: 'zeigen', mood: 'eifer' }],
];

export function regieFuer(text: string): Anweisung {
  return REGIE[text] ?? REGELN.find(([pattern]) => pattern.test(text))?.[1] ?? { clip: 'nicken', mood: 'ruhig' };
}
