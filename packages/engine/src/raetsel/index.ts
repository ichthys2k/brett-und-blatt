import type { ChoiceItem } from '../anki/learnItems';
import { RAETSEL_OBEN } from './pool-oben';
import { RAETSEL_UNTEN, type RaetselZeile } from './pool-unten';

/*
 * Eingebaute Rätsel nach Klassenstufe, vom Kindergarten (Stufe 0) bis zum Abitur (13). Sie greifen, wenn kein eigener Lernstoff
 * gewählt ist. Jede Stufe hat 40 Fragen; im Kindergarten wird vorgelesen, die Antworten sind Emojis oder Ziffern.
 */

export { CLASS_LEVELS, classLevelName, type ClassLevel } from './levels';

const POOL: Readonly<Record<number, readonly RaetselZeile[]>> = { ...RAETSEL_UNTEN, ...RAETSEL_OBEN };

/** Die Rätsel einer Stufe als Auswahlfragen; Schwierigkeit 1–3 steht zugleich als Stufe 1, 3 oder 5 da. */
export function classRiddles(level: number): ChoiceItem[] {
  return (POOL[level] ?? []).map(([question, correct, a, b, c, category, difficulty, image], i) => ({
    kind: 'choice',
    id: `bub:raetsel:${level}:${i + 1}`,
    question,
    correct,
    wrong: [a, b, c],
    category,
    difficulty,
    level: difficulty * 2 - 1,
    ...(image ? { image } : {}),
  }));
}
