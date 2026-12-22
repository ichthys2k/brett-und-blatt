import { isTextImage, stemFromChoice, typedFieldsOf, type ChoiceItem, type TypedFields } from '@brett-und-blatt/engine';

/*
 * Der Fragenkatalog selbst liegt nicht hier, sondern in `content/bibelquiz/fragen.txt` (Anki-Text, #792).
 * Er kommt vom Spieleserver (`GET /bibelquiz/fragen`), damit er nicht im Browser-Bundle
 * steckt und sich ohne neuen Web-Build ändern lässt; ohne Server greift die gleichnamige
 * Datei neben dem JS-Paket (`prepare` in `index.ts`). Deshalb ist der Katalog ein
 * veränderlicher Speicher: Die Regeln selbst bleiben rein und deterministisch, sobald
 * irgendwo – im Browser, im Bot-Worker, auf dem Server – derselbe Katalog gesetzt ist.
 */

export const QUESTION_CATEGORIES = [
  'Altes Testament',
  'Neues Testament',
  'Gleichnisse',
  'Personen',
  'Verse',
] as const;

export type QuestionCategory = (typeof QUESTION_CATEGORIES)[number];

export type QuestionDifficulty = 1 | 2 | 3;

export interface BibleQuestion extends TypedFields {
  id: number;
  category: QuestionCategory;
  difficulty: QuestionDifficulty;
  emojis: string;
  options: readonly [string, string, string, string];
  info: string;
  bibleLink?: string;
  /** Eigener Lernstoff (#793): die Frage als Satz; die Bibelfragen haben nur Emojis. */
  prompt?: string;
  /** Eigener Lernstoff (#2216): Zeichnung (`figur:…`) oder Bilddatei; Emoji stehen in `emojis`. */
  image?: string;
}

/** Taugt ein Eintrag eigenen Stoffs? Beim Wählen braucht er drei verschiedene Falschantworten. */
export function usableForQuiz(item: ChoiceItem, typed: boolean): boolean {
  const options = [item.correct, ...item.wrong.slice(0, 3)];
  return new Set(options).size === options.length && (typed ? item.correct !== '' : options.length === 4);
}

/**
 * Auswahlfragen aus eigenem Stoff (Option `lern`, #793) als Fragen des Bibel-Quiz: Nummer = Platz im Stoff, Schwierigkeit aus dem Feld
 * „Schwierigkeit“ (1–3), sonst aus der Stufe (1–2 leicht, 3 mittel, 4–5 schwer), sonst mittel. Ohne drei Falschantworten fällt eine
 * Frage weg. Die Kategorie ist frei (die Oberfläche zeigt unbekannte Kategorien neutral).
 */
export function questionsFromLearn(items: readonly ChoiceItem[], typed = false): BibleQuestion[] {
  return items
    // Beim Tippen braucht es keine drei Falschantworten.
    .filter((item) => usableForQuiz(item, typed))
    .map((item, index) => {
      const difficulty = (item.difficulty !== undefined ? Math.min(3, Math.max(1, Math.round(item.difficulty))) : item.level !== undefined ? (item.level <= 2 ? 1 : item.level === 3 ? 2 : 3) : 2) as QuestionDifficulty;
      const stem = stemFromChoice(item);
      return {
        id: index + 1,
        category: (item.category ?? 'Eigener Stoff') as QuestionCategory,
        difficulty,
        emojis: isTextImage(stem.image) ? stem.image! : '',
        ...(stem.image && !isTextImage(stem.image) ? { image: stem.image } : {}),
        options: [item.correct, ...item.wrong.slice(0, 3)] as unknown as BibleQuestion['options'],
        ...(typed ? typedFieldsOf(stem) : {}),
        info: item.info ?? '',
        ...(item.source ? { bibleLink: item.source } : {}),
        prompt: stem.question || 'Was zeigt das Bild?',
      };
    });
}

let catalog: readonly BibleQuestion[] = [];
let byId = new Map<number, BibleQuestion>();

/** Setzt den Katalog – vom Server, aus der mitgelieferten Datei oder im Test. */
export function setQuestionCatalog(questions: readonly BibleQuestion[]): void {
  catalog = questions;
  byId = new Map(questions.map((question) => [question.id, question]));
}

/** Der geladene Katalog; leer, solange `prepare` ihn nicht geholt hat. */
export function questionCatalog(): readonly BibleQuestion[] {
  return catalog;
}

export function hasQuestionCatalog(): boolean {
  return catalog.length > 0;
}

export function questionById(id: number): BibleQuestion | undefined {
  return byId.get(id);
}

function isQuestion(value: unknown, index: number): value is BibleQuestion {
  if (typeof value !== 'object' || value === null) return false;
  const q = value as Record<string, unknown>;
  const where = `Frage ${index + 1}`;
  if (!Number.isInteger(q.id) || (q.id as number) < 1) throw new Error(`${where}: ungültige id`);
  if (!QUESTION_CATEGORIES.includes(q.category as QuestionCategory)) throw new Error(`${where}: unbekannte Kategorie`);
  if (q.difficulty !== 1 && q.difficulty !== 2 && q.difficulty !== 3) throw new Error(`${where}: ungültige Schwierigkeit`);
  if (typeof q.emojis !== 'string' || q.emojis.length === 0) throw new Error(`${where}: keine Emojis`);
  if (typeof q.info !== 'string' || q.info.length === 0) throw new Error(`${where}: keine Erklärung`);
  if (!Array.isArray(q.options) || q.options.length !== 4) throw new Error(`${where}: es müssen vier Antworten sein`);
  if (!q.options.every((option) => typeof option === 'string' && option.length > 0)) throw new Error(`${where}: leere Antwort`);
  if (q.bibleLink !== undefined && typeof q.bibleLink !== 'string') throw new Error(`${where}: ungültiger Bibellink`);
  return true;
}

/**
 * Prüft rohe Daten (Serverantwort oder Datei) und gibt sie als Katalog zurück.
 * Wirft bei kaputten Daten mit einer klaren Meldung, statt später im Spiel zu straucheln.
 */
export function parseQuestionCatalog(data: unknown): BibleQuestion[] {
  const list = Array.isArray(data) ? data : (data as { questions?: unknown } | null)?.questions;
  if (!Array.isArray(list) || list.length === 0) throw new Error('Fragenkatalog: keine Fragen gefunden');
  const questions = list.filter(isQuestion);
  const ids = new Set(questions.map((q) => q.id));
  if (ids.size !== questions.length) throw new Error('Fragenkatalog: doppelte Frage-ids');
  return questions;
}
