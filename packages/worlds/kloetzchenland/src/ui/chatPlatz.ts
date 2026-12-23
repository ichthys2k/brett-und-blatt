/*
 * Platz für den Knopf „Klassenchat“: am linken Rand, so weit unten wie möglich, ohne einen HUD-Baustein zu verdecken
 * (Tastenleiste, Reaktionen, Ereignisband und Sticks liegen je nach Bildschirm verschieden hoch).
 */

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const KNOPF = { width: 140, height: 44 };
const RAND = 8;

/** Obere linke Ecke des Knopfs; `null`, wenn am linken Rand nichts frei ist (dann gilt das Stylesheet). */
export function chatPlatz(stage: { width: number; height: number }, rects: readonly Rect[]): { left: number; top: number } | null {
  let top = stage.height - KNOPF.height - RAND;
  while (top >= RAND) {
    const hit = rects.filter((r) => r.x < RAND + KNOPF.width && r.x + r.width > RAND && r.y < top + KNOPF.height && r.y + r.height > top);
    if (!hit.length) return { left: RAND, top };
    top = Math.min(...hit.map((r) => r.y)) - KNOPF.height - RAND;
  }
  return null;
}
