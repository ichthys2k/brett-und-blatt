/**
 * Das Brett von Rübenacker: ein Weg, der sich als Spirale um den Rübenhügel windet, mit der
 * Riesenrübe in der Mitte. Unter dem Hügel liegt die Drehscheibe. Einige Felder sind Fenster
 * (Lochfelder): Durch sie sieht man die Scheibe. Liegt eine Öffnung der Scheibe unter einem
 * Fenster, ist dort ein Loch.
 *
 * Diese Datei enthält nur Daten und reine Rechnungen; Regeln und Oberfläche nutzen beide.
 */

/** Felder 1 … 26 auf dem Weg; 0 ist die Wiese am Start, 27 die Rübe. */
export const TRACK_LENGTH = 26;

/** Lochfelder: Fenster zur Drehscheibe (im Maulwurf-Spiel die Löcher des Maulwurfs). */
export const HOLE_FIELDS = [3, 6, 9, 12, 15, 17, 19, 21, 23, 25] as const;

/** Raststellen der Drehscheibe; eine volle Umdrehung hat so viele Stellen (je 30°). */
export const DISC_STEPS = 12;

/**
 * Welche Lochfelder an welcher Stelle der Scheibe offen sind (Index = Stelle). Jede Stelle öffnet
 * zwei oder drei Löcher, nie zwei benachbarte Fenster; am Anfang (Stelle 0) liegen die offenen
 * Löcher weit oben am Hügel.
 */
export const DISC_OPENINGS: readonly (readonly number[])[] = [
  [19, 25],
  [17, 21],
  [6, 15],
  [9, 21],
  [19, 23],
  [12, 23],
  [3, 9, 17],
  [17, 23],
  [3, 12],
  [15, 21, 25],
  [6, 17, 21],
  [15, 19, 23],
];

/** Stelle der Scheibe (0 … 11) zu einer Zahl gedrehter Raststellen. */
export function discPosition(turned: number): number {
  return ((turned % DISC_STEPS) + DISC_STEPS) % DISC_STEPS;
}

/** Offene Löcher bei so vielen gedrehten Raststellen. */
export function openHoles(turned: number): readonly number[] {
  return DISC_OPENINGS[discPosition(turned)]!;
}

/** Stellen der Scheibe, an denen ein Lochfeld offen ist (für die Zeichnung der Öffnungen). */
export function openingsOf(field: number): number[] {
  const list: number[] = [];
  DISC_OPENINGS.forEach((open, position) => {
    if (open.includes(field)) list.push(position);
  });
  return list;
}

// ---------------------------------------------------------------------------------------------
// Geometrie (Bildpunkte im Zeichenraum des Bretts)

export const BOARD_WIDTH = 720;
export const BOARD_HEIGHT = 900;
/** Mitte des Hügels und Drehpunkt der Scheibe. */
export const HILL_CENTER = { x: 360, y: 335 } as const;
export const MEADOW_CENTER = { x: 360, y: 838 } as const;

const SPIRAL = { outer: 300, inner: 118, turns: 1.62, start: Math.PI * 0.5 + 0.32 };

export interface Point {
  x: number;
  y: number;
}

/** Mitten der Felder 1 … TRACK_LENGTH, gleichmäßig auf der Spirale verteilt (im Uhrzeigersinn nach innen). */
export const FIELD_POINTS: readonly Point[] = (() => {
  const samples = 4000;
  const points: Point[] = [];
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const angle = SPIRAL.start + t * SPIRAL.turns * 2 * Math.PI;
    const radius = SPIRAL.outer + (SPIRAL.inner - SPIRAL.outer) * t;
    points.push({ x: HILL_CENTER.x + radius * Math.cos(angle), y: HILL_CENTER.y + radius * Math.sin(angle) });
  }
  const lengths = [0];
  for (let i = 1; i < points.length; i++) {
    lengths.push(lengths[i - 1]! + Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.y - points[i - 1]!.y));
  }
  const total = lengths[lengths.length - 1]!;
  const fields: Point[] = [];
  let index = 0;
  for (let k = 0; k < TRACK_LENGTH; k++) {
    const target = (total * k) / (TRACK_LENGTH - 1);
    while (index < lengths.length - 1 && lengths[index]! < target) index++;
    fields.push({ x: Math.round(points[index]!.x * 10) / 10, y: Math.round(points[index]!.y * 10) / 10 });
  }
  return fields;
})();

/** Winkel (Grad, im Uhrzeigersinn ab rechts) und Abstand eines Punkts zur Hügelmitte. */
export function polarOf(point: Point): { angle: number; radius: number } {
  const dx = point.x - HILL_CENTER.x;
  const dy = point.y - HILL_CENTER.y;
  return { angle: (Math.atan2(dy, dx) * 180) / Math.PI, radius: Math.hypot(dx, dy) };
}
