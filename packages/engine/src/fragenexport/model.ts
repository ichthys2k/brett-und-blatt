import { findClozes, replaceClozes } from '../anki/clozeParse';
import { deriveItems, withTextImage, type LearnItem } from '../anki/learnItems';
import { mathToPlain } from '../anki/math';
import { formatYear } from '../anki/years';
import { Rng } from '../random';

/*
 * Lernpaket ausgeben (Refs #1767): Das neutrale Fragenmodell, in das alle Lerneinträge vor dem Schreiben übersetzt werden. Die Schreiber
 * (`writers.ts`) kennen nur dieses Modell, nie Anki-Notizen. Texte sind reiner Text in einer Zeile; Formeln stehen über `mathToPlain` als
 * lesbarer Text (kein Zielformat außer Anki kann `\(…\)`). Reine Logik, ohne Browser.
 */

export type ExportQuestion =
  | { kind: 'choice'; question: string; correct: string; wrong: string[]; info?: string }
  | { kind: 'truefalse'; question: string; answer: boolean; info?: string }
  /** Frage mit getippter Antwort; `answers[0]` ist die Hauptantwort, weitere gelten ebenfalls. */
  | { kind: 'short'; question: string; answers: string[]; info?: string }
  /** Lückentext in Anki-Schreibweise `{{c1::Antwort}}`. */
  | { kind: 'cloze'; text: string; info?: string }
  | { kind: 'pair'; a: string; b: string };

export type ExportKind = ExportQuestion['kind'];

export const EXPORT_KIND_LABEL: Record<ExportKind, string> = {
  choice: 'Auswahlfragen',
  truefalse: 'Wahr/Falsch',
  short: 'Kurzantworten',
  cloze: 'Lückentexte',
  pair: 'Paare',
};

export interface ExportNote {
  title: string;
  reason: string;
}

export interface QuestionExport {
  questions: ExportQuestion[];
  /** Nicht ausgebbare Einträge, je mit Grund. */
  skipped: ExportNote[];
  /** Ausgegeben, aber mit Einschränkung (zusammengefasst). */
  notices: ExportNote[];
}

/** Reiner Text in einer Zeile, Formeln lesbar. */
export const plain = (text: string | undefined): string => mathToPlain(text ?? '').replace(/\s*\n+\s*/g, ' ').replace(/[ \t]+/g, ' ').trim();

const TRUE_WORDS = ['wahr', 'richtig', 'true', 'ja'];
const FALSE_WORDS = ['falsch', 'false', 'nein'];
const lower = (text: string): string => text.trim().toLowerCase();

/** Ist die Auswahlfrage in Wahrheit „Wahr oder falsch“? */
function asTrueFalse(correct: string, wrong: readonly string[]): boolean | null {
  if (wrong.length !== 1) return null;
  const [c, w] = [lower(correct), lower(wrong[0]!)];
  if (TRUE_WORDS.includes(c) && FALSE_WORDS.includes(w)) return true;
  if (FALSE_WORDS.includes(c) && TRUE_WORDS.includes(w)) return false;
  return null;
}

/** Eine Wahr/Falsch-Frage als Auswahlfrage (für Formate, die nur Auswahl kennen). */
export const trueFalseAsChoice = (q: Extract<ExportQuestion, { kind: 'truefalse' }>): Extract<ExportQuestion, { kind: 'choice' }> => ({
  kind: 'choice',
  question: q.question,
  correct: q.answer ? 'Wahr' : 'Falsch',
  wrong: [q.answer ? 'Falsch' : 'Wahr'],
  ...(q.info ? { info: q.info } : {}),
});

const withUnit = (value: number, unit: string): string => `${String(value).replace('.', ',')}${unit ? ` ${unit}` : ''}`;

/** Der Lückentext mit allen Lücken aufgedeckt, jede durch `fn` ersetzt. */
export const clozeMap = (text: string, fn: (answer: string, n: number) => string): string => replaceClozes(text, (c) => fn(plain(c.answer), c.n));
export const clozeNumbers = (text: string): number[] => [...new Set(findClozes(text).filter((c) => plain(c.answer)).map((c) => c.n))];

export interface ExportOptions {
  /**
   * Das Zielformat kennt nur Auswahlfragen (Kahoot, Blooket, Aiken): Paare, Begriffe, Lücken usw. werden mit Ablenkern aus dem übrigen
   * Stoff zu Auswahlfragen.
   */
  asChoices?: boolean;
  seed?: string;
}

/**
 * Übersetzt Lerneinträge in Fragen zum Ausgeben. Aufgabenvorlagen (Lernart „task“) werden zu je drei konkreten Aufgaben mit festem
 * Startwert (jede Ausgabe gleich), Steckbriefe und Umfragen haben keine Entsprechung und werden mit Grund gemeldet.
 */
export function questionsForExport(source: readonly LearnItem[], options: ExportOptions = {}): QuestionExport {
  // Die Formate tragen kein Bildfeld: Emoji kommen in den Fragetext.
  const items = source.map(withTextImage);
  const questions: ExportQuestion[] = [];
  const skipped: ExportNote[] = [];
  const skip = (title: string, reason: string): void => void skipped.push({ title: plain(title).slice(0, 80) || 'Eintrag', reason });
  let withMedia = 0;
  let tasks = 0;
  const own = new Set<string>();
  const rng = Rng.fromSeed(options.seed ?? 'lernpaket-ausgeben', 'export');

  const direct = (item: LearnItem): void => {
    switch (item.kind) {
      case 'choice': {
        const question = plain(item.question);
        const correct = plain(item.correct);
        const wrong = item.wrong.map(plain).filter(Boolean);
        const info = plain(item.info) || undefined;
        if (!question) return skip(item.correct, 'Frage nur als Bild');
        if (wrong.length === 0) {
          questions.push({ kind: 'short', question, answers: [correct], ...(info ? { info } : {}) });
          return;
        }
        const tf = asTrueFalse(correct, wrong);
        questions.push(tf === null ? { kind: 'choice', question, correct, wrong, ...(info ? { info } : {}) } : { kind: 'truefalse', question, answer: tf, ...(info ? { info } : {}) });
        own.add(item.id);
        return;
      }
      case 'pair':
        questions.push({ kind: 'pair', a: plain(item.a), b: plain(item.b) });
        return;
      case 'cloze':
        questions.push({ kind: 'cloze', text: mathToPlain(item.text).replace(/\s*\n+\s*/g, ' ').trim(), ...(item.info ? { info: plain(item.info) } : {}) });
        return;
      case 'term': {
        const question = plain(item.explanation ?? item.hints[0]);
        if (!question) return skip(item.term, 'Begriff ohne Erklärung (keine Frage daraus)');
        questions.push({ kind: 'short', question, answers: [item.term, ...(item.aliases ?? [])].map(plain).filter(Boolean) });
        return;
      }
      case 'estimate':
        questions.push({ kind: 'short', question: plain(item.question), answers: [withUnit(item.value, item.unit)], ...(item.info ? { info: plain(item.info) } : {}) });
        return;
      case 'event':
        if (item.year === undefined) return skip(item.event, 'Ereignis nur mit Platz in einer Reihe, ohne Jahr');
        questions.push({ kind: 'short', question: `Wann war das: ${plain(item.event)}?`, answers: [formatYear(item.year)], ...(item.info ? { info: plain(item.info) } : {}) });
        return;
      case 'profile':
        return skip(item.name, 'Steckbriefe (Werte zum Vergleichen) gibt es in keinem anderen Format');
      case 'poll':
        return skip(item.question, 'Umfragen ohne richtige Antwort gibt es in keinem anderen Format');
      case 'task': {
        const made = deriveItems([item], 'choice', rng);
        if (made.length === 0) return skip(item.prompt, 'Aufgabenvorlage lässt sich nicht berechnen');
        tasks += made.length;
        for (const c of made) questions.push({ kind: 'choice', question: plain(c.question), correct: plain(c.correct), wrong: c.wrong.map(plain).filter(Boolean), ...(c.info ? { info: plain(c.info) } : {}) });
      }
    }
  };

  const mediaCount = items.filter((i) => (i.media?.length ?? 0) > 0).length;
  const notes = (converted: number): ExportNote[] => {
    const out: ExportNote[] = [];
    if (converted > 0) out.push({ title: `${converted} Einträge`, reason: 'Das Format kennt nur Auswahlfragen: Paare, Begriffe und Lücken wurden zu Auswahlfragen mit Falschantworten aus dem übrigen Stoff' });
    if (tasks > 0) out.push({ title: 'Aufgabenvorlagen', reason: `Aus Vorlagen wurden ${tasks} konkrete Aufgaben mit festen Zahlen gezogen (die Vorlage selbst gibt es nur in Brett & Blatt)` });
    if (mediaCount > 0) out.push({ title: `${mediaCount} Einträge mit Bild oder Ton`, reason: 'Bilder und Töne werden in diesem Format nicht mitgegeben (nur im Anki-Paket)' });
    return out;
  };

  if (options.asChoices) {
    // Eigene Auswahlfragen mit Falschantworten bleiben, wie sie sind; alles andere bekommt Ablenker aus dem ganzen Stoff.
    for (const item of items) if (item.kind === 'choice' && item.wrong.length > 0) direct(item);
    const derived = deriveItems(items, 'choice', rng).filter((c) => !own.has(c.id));
    let thin = 0;
    let converted = 0;
    for (const c of derived) {
      const wrong = c.wrong.map(plain).filter(Boolean);
      const question = plain(c.question);
      if (!question || wrong.length === 0) {
        thin++;
        continue;
      }
      converted++;
      questions.push({ kind: 'choice', question, correct: plain(c.correct), wrong, ...(c.info ? { info: plain(c.info) } : {}) });
    }
    if (thin > 0) skip(`${thin} Einträge`, 'zu wenig weiterer Stoff für Falschantworten');
    const loose = items.filter((i) => i.kind === 'profile' || i.kind === 'poll').length;
    if (loose > 0) skip(`${loose} Steckbriefe/Umfragen`, 'haben keine Entsprechung als Auswahlfrage');
    return { questions, skipped, notices: notes(converted - tasks > 0 ? converted - tasks : 0) };
  }

  for (const item of items) direct(item);
  return { questions, skipped, notices: notes(0) };
}
