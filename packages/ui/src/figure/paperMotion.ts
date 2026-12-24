import type { FigureClip, FigureKey } from '@brett-und-blatt/engine';

/*
 * Bewegungen der Papierfigur (nur 2D): Watschelgang beim Gehen und Laufen und ein Nachschwingen des Kopfes, der dem
 * Körper mit kurzer Verspätung folgt. Die Clips der Engine bleiben, wie sie sind; die 3D-Figur sieht nichts davon.
 */

/** Seitliches Wiegen in Grad und Gegenwiegen des Kopfes je Gang. */
const WADDLE: Readonly<Record<string, readonly [number, number]>> = { gehen: [5, 4], laufen: [7, 5] };
/** Versatz (Anteil des Durchlaufs), mit dem der Kopf dem Körper folgt. */
const LAG = 0.08;
/** Kopfversatz in Zeichen-Einheiten je Einheit Stauchung oder Streckung des Körpers. */
const BOUNCE = 50;

/** Wiegeschritt: links in der ersten, rechts in der zweiten Hälfte; die Sohle ist der Drehpunkt. */
function waddle(body: readonly FigureKey[] | undefined, deg: number): FigureKey[] {
  const at = [0, 0.25, 0.5, 0.75, 1];
  return at.map((t, i) => ({ ...body?.find((key) => key.at === t), at: t, rot: i === 1 ? -deg : i === 3 ? deg : 0 }));
}

/** Kopf im Wiegeschritt: gegen den Körper und etwas später; Anfang und Ende passen zur Schleife. */
function followWaddle(deg: number): FigureKey[] {
  const edge = -deg * 0.5;
  return [
    { at: 0, rot: edge },
    { at: LAG, rot: 0 },
    { at: 0.25 + LAG, rot: deg },
    { at: 0.5 + LAG, rot: 0 },
    { at: 0.75 + LAG, rot: -deg },
    { at: 1, rot: edge },
  ];
}

/** Kopf nach Stauchen und Strecken (Hüpfen, Landen): sackt nach, federt nach. */
function followBounce(body: readonly FigureKey[]): FigureKey[] | undefined {
  const moved = body.filter((key) => key.sy !== undefined && key.sy !== 1 && key.at > 0 && key.at < 1);
  if (moved.length === 0) return undefined;
  const keys: FigureKey[] = [{ at: 0 }];
  for (const key of body) {
    if (key.at <= 0 || key.at >= 1) continue;
    const at = Math.min(0.98, key.at + LAG);
    keys.push({ at, y: Math.round((1 - (key.sy ?? 1)) * BOUNCE * 10) / 10 });
  }
  keys.push({ at: 1 });
  return keys.filter((key, i) => i === 0 || key.at >= keys[i - 1]!.at);
}

/** Der Clip, wie ihn die Papierfigur spielt. Hat der Clip eine eigene Kopfbewegung, bleibt sie. */
export function paperClip(clip: FigureClip): FigureClip {
  const gait = WADDLE[clip.id];
  if (gait) {
    const [body, head] = gait;
    return { ...clip, tracks: { ...clip.tracks, body: waddle(clip.tracks.body, body), head: clip.tracks.head ?? followWaddle(head) } };
  }
  const head = !clip.tracks.head && clip.tracks.body ? followBounce(clip.tracks.body) : undefined;
  return head ? { ...clip, tracks: { ...clip.tracks, head } } : clip;
}
