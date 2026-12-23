import { checkTypedAnswer } from '../math/answer';
import { sanitizeWorksheet, type ExerciseForm, type RenderedQuestion, type RenderedVersion, type Worksheet } from './worksheet';

/*
 * Ein Arbeitsblatt am Gerät lösen (#2247, Etappe 6): Eingabearten, Antwort-Schlüssel und Prüfung, allein aus der gerenderten Fassung –
 * dieselbe Rechnung wie beim Druck. Keine Punkte, keine Noten: je Aufgabe nur „richtig“, „noch nicht richtig“ oder Selbstvergleich.
 * Reine Logik ohne Browser; die Antworten selbst speichert allein die Oberfläche auf dem Gerät.
 */

/** `choice` ankreuzen, `gaps` Lücken, `typed` tippen und prüfen, `estimate` Schätzen, `self` selbst vergleichen. */
export type SolveInput = 'choice' | 'gaps' | 'typed' | 'estimate' | 'self';

/** `self`: beantwortet, aber nur selbst vergleichbar; `empty`: noch nichts eingegeben. */
export type SolveVerdict = 'right' | 'wrong' | 'empty' | 'self';

export function solveInput(form: ExerciseForm, question: RenderedQuestion): SolveInput {
  if (question.options) return question.correct === undefined ? 'self' : 'choice';
  if (question.gaps?.length) return 'gaps';
  if (form === 'term' || !question.answer) return 'self';
  return form === 'estimate' ? 'estimate' : 'typed';
}

/** Kurzer Fingerabdruck (FNV-1a): Ändert die Lehrkraft eine Aufgabe, passt die alte Antwort nicht mehr dazu. */
function fingerprint(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return hash.toString(36);
}

export interface SolveQuestion {
  key: string;
  input: SolveInput;
  question: RenderedQuestion;
}

export interface SolveMatchRow {
  key: string;
  left: { text: string; figure?: string };
  /** Der richtige Eintrag der rechten Seite; gespeichert wird der Text, nicht der Buchstabe. */
  solution: string;
}

export interface SolveBlockTasks {
  questions: SolveQuestion[];
  match: SolveMatchRow[];
}

/** Aufgaben eines Aufgaben-Bausteins mit ihren Schlüsseln. */
export function solveTasks(block: RenderedVersion['blocks'][number]): SolveBlockTasks {
  if (block.type !== 'exercise') return { questions: [], match: [] };
  const seen = new Map<string, number>();
  const key = (content: string): string => {
    const base = `${block.id}/${fingerprint(content)}`;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count ? `${base}.${count}` : base;
  };
  return {
    questions: block.questions.map((question) => ({
      key: key(JSON.stringify([block.form, question.prompt, question.figure ?? '', question.answer, [...(question.options ?? [])].sort()])),
      input: solveInput(block.form, question),
      question,
    })),
    match: (block.match?.left ?? []).map((left, i) => {
      const solution = block.match!.right[block.match!.solution[i]!]!;
      return { key: key(JSON.stringify(['match', left.text, left.figure ?? '', solution])), left, solution };
    }),
  };
}

/** Schlüssel der einzelnen Felder einer Aufgabe (bei Lücken eines je Lücke). */
export const answerKeys = (item: SolveQuestion): string[] => (item.input === 'gaps' ? item.question.gaps!.map((_, i) => `${item.key}/${i}`) : [item.key]);

export type SolveAnswers = Readonly<Record<string, string>>;

const typed = (value: string, question: RenderedQuestion, correct: string): boolean => checkTypedAnswer(value, correct, question.strict, question.tolerance);

/** Schätzen: genau getroffen zählt, die Einheit darf fehlen. */
function exactEstimate(value: string, question: RenderedQuestion): boolean {
  const number = /^\s*(-?[\d.,]+)/.exec(question.answer)?.[1];
  return typed(value, question, question.answer) || (number !== undefined && typed(value, question, number));
}

export function checkSolution(item: SolveQuestion, answers: SolveAnswers): SolveVerdict {
  const { question, input } = item;
  const values = answerKeys(item).map((key) => (answers[key] ?? '').trim());
  if (values.every((v) => !v)) return 'empty';
  const value = values[0]!;
  switch (input) {
    case 'choice':
      return value === question.options![question.correct!]!.trim() ? 'right' : 'wrong';
    case 'gaps':
      return values.every((v, i) => !!v && typed(v, question, question.gaps![i]!)) ? 'right' : 'wrong';
    case 'typed':
      return typed(value, question, question.answer) ? 'right' : 'wrong';
    case 'estimate':
      return exactEstimate(value, question) ? 'right' : 'self';
    case 'self':
      return 'self';
  }
}

/** Ist diese einzelne Lücke richtig? */
export const checkGap = (question: RenderedQuestion, index: number, value: string): boolean => typed(value.trim(), question, question.gaps?.[index] ?? '');

export function checkMatchRow(row: SolveMatchRow, answers: SolveAnswers): SolveVerdict {
  const value = answers[row.key];
  if (!value) return 'empty';
  return value === row.solution ? 'right' : 'wrong';
}

// ---------------------------------------------------------------- Blatt für Kinder

const SHARED_FORMAT = 'brett-und-blatt/geteiltes-blatt';
/** Ein Blatt hat höchstens 40 KB; alles deutlich Größere ist keines. */
export const SHARED_WORKSHEET_MAX_BYTES = 100_000;

/** Was beim Weitergeben hochgeladen wird (vor dem Verschlüsseln): nur der Blattinhalt, ohne Ordnungsangaben der Lehrkraft. */
export function sharedWorksheetText(sheet: Worksheet): string {
  const { series: _series, updatedAt: _updatedAt, ...content } = sheet;
  return JSON.stringify({ format: SHARED_FORMAT, sheet: content });
}

/** Ein empfangenes Blatt: fremde Daten, nur was `sanitizeWorksheet` durchlässt. */
export function readSharedWorksheet(text: string): Worksheet | null {
  if (text.length > SHARED_WORKSHEET_MAX_BYTES) return null;
  try {
    const file = JSON.parse(text) as { format?: unknown; sheet?: unknown } | null;
    if (file?.format !== SHARED_FORMAT) return null;
    const sheet = sanitizeWorksheet(file.sheet);
    return sheet && sheet.deletedAt === undefined && sheet.blocks.length ? sheet : null;
  } catch {
    return null;
  }
}
