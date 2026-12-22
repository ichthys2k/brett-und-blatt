/*
 * Der Fragenkatalog liegt nicht hier, sondern im Kompendium unter `content/kompendium/*.txt` (Anki-Text, #792/#1088)
 * (CC BY-SA 4.0). Er kommt zur Laufzeit über `prepare` (siehe `index.ts`), damit er nicht im
 * JS-Bundle steckt. Wie beim Bibel-Quiz ist der Katalog deshalb ein veränderlicher Speicher;
 * die Regeln bleiben rein, sobald überall derselbe Katalog gesetzt ist.
 */

import { compendiumGradeOf, type TypingRule } from '@brett-und-blatt/engine';

/** Die sechs Kategorien, in der Reihenfolge der Ecken auf dem Rad. */
export const CATEGORIES = [
  { id: 'orte', name: 'Länder & Orte', short: 'Orte', icon: '🧭' },
  { id: 'geschichte', name: 'Geschichte', short: 'Geschichte', icon: '🏛️' },
  { id: 'natur', name: 'Natur & Technik', short: 'Natur', icon: '🔬' },
  { id: 'kunst', name: 'Kunst & Sprache', short: 'Kunst', icon: '🎨' },
  { id: 'sport', name: 'Sport & Spiel', short: 'Sport', icon: '⚽' },
  { id: 'alltag', name: 'Alltag & Unterhaltung', short: 'Alltag', icon: '🎬' },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]['id'];
export type Difficulty = 1 | 2 | 3;

export interface WheelQuestion {
  id: number;
  category: CategoryId;
  difficulty: Difficulty;
  /** Klassenstufe (3–7) aus dem Kompendium; fehlt bei eigenem Stoff. */
  grade?: number;
  question: string;
  /** Vier Antworten, die erste ist richtig (die Regeln mischen sie). */
  options: readonly [string, string, string, string];
  /** Kurze Lösung für den offenen Modus (später); fehlt sie, gilt die erste Antwort. */
  answer?: string;
  /** Ein, zwei Sätze Hintergrund für die Auflösung. */
  info: string;
  /** Beleg, meist ein Wikipedia-Artikel. */
  source?: string;
  /** Getippte Antworten müssen wie die Lösung geschrieben sein (#1129, eigener Stoff). */
  strict?: boolean;
  /** Strenge Prüfung getippter Antworten dieser Karte (Schlagwort `tippen::…`), nur bei eigenem Stoff. */
  typing?: TypingRule;
  /** Alternativen aus „Auch richtig“, die getippt auch zählen; nur bei eigenem Stoff und nur im Spielstand. */
  aliases?: readonly string[];
  /** Optionaler Bilddateiname aus dem Kompendium oder Emoji-Hinweis. */
  image?: string;
  /** Antwort-Werkzeug (#1775) mit eingesetzten Zahlen, nur bei eigenem Stoff. */
  tool?: string;
}

let catalog: readonly WheelQuestion[] = [];
let byId = new Map<number, WheelQuestion>();

export function setQuestionCatalog(questions: readonly WheelQuestion[]): void {
  catalog = questions;
  byId = new Map(questions.map((question) => [question.id, question]));
}

export function questionCatalog(): readonly WheelQuestion[] {
  return catalog;
}

export function hasQuestionCatalog(): boolean {
  return catalog.length > 0;
}

export function questionById(id: number): WheelQuestion | undefined {
  return byId.get(id);
}

export function categoryIndex(id: CategoryId): number {
  return CATEGORIES.findIndex((category) => category.id === id);
}

const CATEGORY_IDS: readonly string[] = CATEGORIES.map((category) => category.id);

function checkQuestion(value: unknown, index: number): WheelQuestion {
  const where = `Frage ${index + 1}`;
  if (typeof value !== 'object' || value === null) throw new Error(`${where}: kein Objekt`);
  const q = value as Record<string, unknown>;
  if (!Number.isInteger(q.id) || (q.id as number) < 1) throw new Error(`${where}: ungültige id`);
  if (!CATEGORY_IDS.includes(q.category as string)) throw new Error(`${where}: unbekannte Kategorie`);
  if (q.difficulty !== 1 && q.difficulty !== 2 && q.difficulty !== 3) throw new Error(`${where}: ungültige Schwierigkeit`);
  if (q.grade !== undefined && (!Number.isInteger(q.grade) || (q.grade as number) < 1)) throw new Error(`${where}: ungültige Klassenstufe`);
  if (typeof q.question !== 'string' || q.question.trim().length === 0) throw new Error(`${where}: keine Frage`);
  if (typeof q.info !== 'string' || q.info.trim().length === 0) throw new Error(`${where}: keine Erklärung`);
  if (!Array.isArray(q.options) || q.options.length !== 4) throw new Error(`${where}: es müssen vier Antworten sein`);
  if (!q.options.every((option) => typeof option === 'string' && option.trim().length > 0)) throw new Error(`${where}: leere Antwort`);
  if (new Set(q.options).size !== 4) throw new Error(`${where}: doppelte Antwort`);
  if (q.answer !== undefined && typeof q.answer !== 'string') throw new Error(`${where}: ungültige Kurzlösung`);
  if (q.source !== undefined && typeof q.source !== 'string') throw new Error(`${where}: ungültige Quelle`);
  if (q.image !== undefined && typeof q.image !== 'string') throw new Error(`${where}: ungültiges Bild`);
  const grade =
    typeof q.grade === 'number'
      ? q.grade
      : Array.isArray(q.tags)
        ? compendiumGradeOf(q.tags.filter((t): t is string => typeof t === 'string'))
        : undefined;
  const image = typeof q.image === 'string' && q.image.trim().length > 0 ? q.image.trim() : undefined;
  return {
    ...(value as WheelQuestion),
    ...(grade !== undefined ? { grade } : {}),
    ...(image !== undefined ? { image } : {}),
  };
}

/** Prüft rohe Daten (Serverantwort oder Datei) und gibt sie als Katalog zurück; wirft bei kaputten Daten. */
export function parseQuestionCatalog(data: unknown): WheelQuestion[] {
  const list = Array.isArray(data) ? data : (data as { questions?: unknown } | null)?.questions;
  if (!Array.isArray(list) || list.length === 0) throw new Error('Fragenkatalog: keine Fragen gefunden');
  const questions = list.map(checkQuestion);
  if (new Set(questions.map((q) => q.id)).size !== questions.length) throw new Error('Fragenkatalog: doppelte Frage-ids');
  for (const category of CATEGORY_IDS) {
    if (!questions.some((q) => q.category === category)) throw new Error(`Fragenkatalog: keine Fragen für ${category}`);
  }
  return questions;
}
