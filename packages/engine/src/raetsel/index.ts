import type { ChoiceItem } from '../anki/learnItems';
import { MEHR_KLASSE_0 } from './mehr-klasse-0';
import { MEHR_KLASSE_1 } from './mehr-klasse-1';
import { MEHR_KLASSE_10 } from './mehr-klasse-10';
import { MEHR_KLASSE_11 } from './mehr-klasse-11';
import { MEHR_KLASSE_12 } from './mehr-klasse-12';
import { MEHR_KLASSE_13 } from './mehr-klasse-13';
import { MEHR_KLASSE_2 } from './mehr-klasse-2';
import { MEHR_KLASSE_3 } from './mehr-klasse-3';
import { MEHR_KLASSE_4 } from './mehr-klasse-4';
import { MEHR_KLASSE_5 } from './mehr-klasse-5';
import { MEHR_KLASSE_6 } from './mehr-klasse-6';
import { MEHR_KLASSE_7 } from './mehr-klasse-7';
import { MEHR_KLASSE_8 } from './mehr-klasse-8';
import { MEHR_KLASSE_9 } from './mehr-klasse-9';
import { RAETSEL_OBEN } from './pool-oben';
import { RAETSEL_UNTEN, type RaetselZeile } from './pool-unten';

/*
 * Eingebaute Rätsel nach Klassenstufe, vom Kindergarten (Stufe 0) bis zum Abitur (13). Sie greifen, wenn kein eigener Lernstoff
 * gewählt ist. Jede Stufe hat mindestens 200 Fragen; eine Partie bekommt daraus eine gemischte Auswahl.
 * Im Kindergarten wird vorgelesen, die Antworten sind Emojis oder Ziffern.
 */

export { CLASS_LEVELS, classLevelName, type ClassLevel } from './levels';

const MEHR: Readonly<Record<number, readonly RaetselZeile[]>> = {
  0: MEHR_KLASSE_0, 1: MEHR_KLASSE_1, 2: MEHR_KLASSE_2, 3: MEHR_KLASSE_3, 4: MEHR_KLASSE_4, 5: MEHR_KLASSE_5, 6: MEHR_KLASSE_6,
  7: MEHR_KLASSE_7, 8: MEHR_KLASSE_8, 9: MEHR_KLASSE_9, 10: MEHR_KLASSE_10, 11: MEHR_KLASSE_11, 12: MEHR_KLASSE_12, 13: MEHR_KLASSE_13,
};
const ERSTE: Readonly<Record<number, readonly RaetselZeile[]>> = { ...RAETSEL_UNTEN, ...RAETSEL_OBEN };
// Die weiteren Fragen kommen hinten dran, damit die Kennungen der ersten gleich bleiben.
const POOL: Readonly<Record<number, readonly RaetselZeile[]>> = Object.fromEntries(Object.entries(ERSTE).map(([level, rows]) => [level, [...rows, ...(MEHR[Number(level)] ?? [])]]));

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
