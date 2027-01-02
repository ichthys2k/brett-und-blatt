/*
 * Regie: Wie eine Zeile gespielt wird. Jede Zeile eines Gesprächs hat in `regie-gespraeche.ts` eine eigene Anweisung;
 * alles andere (Zugsprüche, Marotten) bekommt sie aus dem Ton des Satzes.
 *
 * Kurzschrift einer Anweisung: `geste miene @blick | figur:miene figur:geste`
 *   `@du` sieht dich an, `@wolf` die genannte Figur, `@karten` auf den Tisch. Hinter `|` reagieren die Zuhörer.
 */
import type { GuestGesture, GuestMood } from '@brett-und-blatt/figur3d/gaeste';
import { GESTURES, MOODS } from '@brett-und-blatt/figur3d/gaeste';
import { CONVERSATIONS } from '@brett-und-blatt/ui';
import { GESPRAECH_REGIE } from './regie-gespraeche';

export interface Reaktion {
  gesture?: GuestGesture;
  mood?: GuestMood;
}

export interface Anweisung {
  gesture: GuestGesture;
  mood: GuestMood;
  /** `du`, `karten` oder eine Figur; ohne Angabe schweift der Blick über den Tisch. */
  blick?: string;
  reaktionen?: Readonly<Record<string, Reaktion>>;
}

const isGesture = (w: string): w is GuestGesture => (GESTURES as readonly string[]).includes(w);
const isMood = (w: string): w is GuestMood => (MOODS as readonly string[]).includes(w);

export function liesRegie(kurz: string): Anweisung {
  const [eigen = '', andere = ''] = kurz.split('|');
  const words = eigen.trim().split(/\s+/);
  const reaktionen: Record<string, Reaktion> = {};
  for (const part of andere.trim().split(/\s+/).filter(Boolean)) {
    const [who = '', what = ''] = part.split(':');
    const r = (reaktionen[who] ??= {});
    // Manche Wörter (staunen, lachen, unschuldig) sind Geste und Miene zugleich.
    if (isGesture(what)) r.gesture = what;
    if (isMood(what)) r.mood = what;
  }
  // Feste Reihenfolge: erst die Geste, dann die Miene.
  const [gesture = '', mood = ''] = words;
  return {
    gesture: isGesture(gesture) ? gesture : 'still',
    mood: isMood(mood) ? mood : 'ruhig',
    blick: words.find((w) => w.startsWith('@'))?.slice(1),
    ...(andere.trim() ? { reaktionen } : {}),
  };
}

let byText: Map<string, Anweisung> | null = null;
function gespraeche(): Map<string, Anweisung> {
  if (!byText) {
    byText = new Map();
    for (const c of CONVERSATIONS) c.lines.forEach((line, i) => {
      const kurz = GESPRAECH_REGIE[c.id]?.[i];
      if (kurz) byText!.set(line.text, liesRegie(kurz));
    });
  }
  return byText;
}

const REGELN: readonly [RegExp, string][] = [
  [/\*[^*]*(seufz|traurig|hängt|schnieft)/i, 'haengen traurig @karten'],
  [/\*[^*]*(knurrt|stampft|schnaubt)/i, 'verschraenken finster @du'],
  [/\*[^*]*(lach|kicher|hüpf|klatsch)/i, 'lachen lachen'],
  [/\*[^*]*(grins)/i, 'vorbeugen schelmisch @du'],
  [/\*[^*]*(murmelt|rechnet|grübel|kratzt|zupft|zwirbelt)/i, 'kinn skeptisch @karten'],
  [/\*[^*]*(zwinkert)/i, 'kopfschief zwinkern @du'],
  [/\*[^*]*(klopft)/i, 'klopfen eifer @karten'],
  [/^\s*(hallo|grüß|griaß|guten|willkommen|servus)/i, 'winken froh @du'],
  [/\b(haha|hihi|hehe)\b/i, 'lachen lachen'],
  [/(hanoi|oh nein|leider|mist|verloren|oje|ach!)/i, 'haengen traurig @karten'],
  [/(gewonnen|gold|wunderbar)[^.?]*!/i, 'jubeln lachen'],
  [/\?/, 'kopfschief skeptisch'],
  [/!/, 'vorbeugen eifer'],
];

export function regieFuer(text: string): Anweisung {
  return gespraeche().get(text) ?? liesRegie(REGELN.find(([pattern]) => pattern.test(text))?.[1] ?? 'nicken ruhig');
}
