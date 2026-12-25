/**
 * Zeilenumbruch für die gemalten Schilder und Knöpfe: Lange Zeilen werden umgebrochen, statt immer
 * kleiner zu werden. Reine Rechnung (die Breite misst der Aufrufer), Test `tests/xr-schrift.test.ts`.
 */

/** Breite einer Zeile in Pixeln bei dieser Schriftgröße. */
export type Measure = (text: string, size: number) => number;

/** Zeilenhöhe im Verhältnis zur Schriftgröße. */
export const LINE_FACTOR = 1.15;
/** So weit darf die Schrift schrumpfen, bevor lieber umgebrochen wird (Anteil der Wunschgröße). */
export const READABLE_RATIO = 0.68;
/** Kleiner wird auch im Notfall nicht geschrieben. */
export const FLOOR_PX = 14;

/** Eine Zeile an Wortgrenzen umbrechen; ein zu langes Wort bleibt ganz, außer `splitWords` ist gesetzt. */
export function wrapLine(line: string, width: number, size: number, measure: Measure, splitWords = true): string[] {
  if (measure(line, size) <= width) return [line];
  const out: string[] = [];
  let current = '';
  for (const word of line.split(/\s+/).filter(Boolean)) {
    const next = current ? `${current} ${word}` : word;
    if (measure(next, size) <= width) {
      current = next;
      continue;
    }
    if (current) out.push(current);
    current = word;
    if (!splitWords) continue;
    while (measure(current, size) > width) {
      const letters = [...current];
      let cut = letters.length - 1;
      while (cut > 1 && measure(letters.slice(0, cut).join(''), size) > width) cut--;
      if (cut < 1) break;
      out.push(letters.slice(0, cut).join(''));
      current = letters.slice(cut).join('');
    }
  }
  if (current) out.push(current);
  return out.length ? out : [''];
}

/** Alle Zeilen für eine feste Schriftgröße umbrechen (Fenster, deren Höhe mit den Zeilen wächst). */
export function wrapLines(lines: readonly string[], width: number, size: number, measure: Measure): string[] {
  return lines.flatMap((line) => wrapLine(line, width, size, measure));
}

export interface Fit {
  lines: string[];
  size: number;
}

/**
 * Zeilen in eine Fläche fester Größe einpassen: möglichst in der Wunschgröße, sonst umgebrochen und bis
 * zur gut lesbaren Untergrenze verkleinert; nur wenn auch das nicht reicht, noch kleiner (nie abschneiden).
 */
export function fitText(lines: readonly string[], box: { width: number; height: number; size: number }, measure: Measure): Fit {
  const readable = Math.max(FLOOR_PX, Math.round(box.size * READABLE_RATIO));
  for (let size = box.size; size > FLOOR_PX; size -= 2) {
    const split = size <= readable;
    if (!split && lines.some((line) => line.split(/\s+/).some((word) => measure(word, size) > box.width))) continue;
    const wrapped = lines.flatMap((line) => wrapLine(line, box.width, size, measure, split));
    if (wrapped.length === lines.length || wrapped.length * size * LINE_FACTOR <= box.height) return { lines: wrapped, size };
  }
  return { lines: wrapLines(lines, box.width, FLOOR_PX, measure), size: FLOOR_PX };
}
