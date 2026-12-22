import { sentenceCode, sentenceDigest } from '../sentence/tool';

/*
 * Antwort-Werkzeug `formen({…})`: die Formentabelle zum Ausfüllen (#2216) in Quizspielen. Wie beim Werkzeug `satz` steht die Lösung
 * nicht im Aufruf, nur Prüfsummen je Zelle. Sind alle Zellen richtig, gibt das Werkzeug den Anfang des Getippten und die Prüfsumme der
 * Lösung ab (höchstens 40 Zeichen), sonst die Prüfsumme des Getippten – `checkTypedAnswer` vergleicht nur die Prüfsumme.
 */

/** So lang darf ein Aufruf sein (Grenze eines Feldes der Option `lern`). */
export const FORM_TABLE_TOOL_MAX = 600;
/** Kleinste und größte Zahl auszufüllender Zellen. */
export const FORM_TABLE_MIN = 3;
export const FORM_TABLE_MAX = 12;

export interface FormTableTask {
  language: string;
  title: string;
  columns: string[];
  /** Je Zeile Beschriftung und je Spalte die Prüfsummen der gültigen Formen (null: keine Zelle). */
  rows: { label: string; cells: (string[] | null)[] }[];
  /** Prüfsumme der Lösung. */
  solution: string;
}

/** Vergleichsform einer Zelle: Groß-/Kleinschreibung, Apostrophe und Leerraum zählen nicht, Akzente schon. */
const cellKey = (text: string): string => text.normalize('NFC').toLocaleLowerCase('de').replace(/[’‘`´]/g, "'").replace(/\s+/g, ' ').trim();
export const formDigest = (text: string): string => sentenceDigest(cellKey(text));

/** Die Lösung als Text: die üblichen Formen in Leserichtung. */
export const formTableAnswer = (forms: readonly string[]): string => forms.join(', ');

export function formTableToolCode(language: string, title: string, columns: readonly string[], rows: readonly { label: string; cells: readonly ({ forms: readonly string[]; also?: readonly string[] } | null)[] }[], answer: string): string {
  const packed = rows.map((r) => [r.label, ...r.cells.map((c) => (c ? [...c.forms, ...(c.also ?? [])].map(formDigest).join(' ') : 0))]);
  return `formen(${JSON.stringify([language, title, columns, packed, sentenceDigest(answer)])})`;
}

export const isFormTableTool = (spec: string | undefined): boolean => /^formen\(/.test((spec ?? '').trim());

/** Liest einen Aufruf; eine deutsche Meldung, wenn er nicht taugt. */
export function buildFormTableTask(spec: string): FormTableTask | string {
  const bad = 'Werkzeug formen: keine lesbare Tabelle.';
  const m = /^formen\(([\s\S]*)\)$/.exec(spec.trim());
  if (!m || spec.length > FORM_TABLE_TOOL_MAX) return bad;
  let data: unknown;
  try {
    data = JSON.parse(m[1]!);
  } catch {
    return bad;
  }
  if (!Array.isArray(data) || data.length !== 5) return bad;
  const [language, title, columns, rows, solution] = data as unknown[];
  if (typeof language !== 'string' || typeof title !== 'string' || typeof solution !== 'string' || !Array.isArray(columns) || !columns.every((c) => typeof c === 'string') || !Array.isArray(rows)) return bad;
  const out: FormTableTask['rows'] = [];
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== columns.length + 1 || typeof row[0] !== 'string') return bad;
    out.push({ label: row[0], cells: row.slice(1).map((c) => (typeof c === 'string' ? c.split(' ') : null)) });
  }
  const count = out.flatMap((r) => r.cells).filter(Boolean).length;
  if (count < 2 || count > FORM_TABLE_MAX) return bad;
  return { language, title, columns: columns as string[], rows: out, solution };
}

/** Was das Werkzeug abgibt; `texts` sind die Eingaben in Leserichtung. */
export function formTableSubmit(task: FormTableTask, texts: readonly string[]): string {
  const cells = task.rows.flatMap((r) => r.cells.filter((c): c is string[] => c !== null));
  const right = cells.every((accepted, i) => accepted.includes(formDigest(texts[i] ?? '')));
  const code = sentenceCode(formTableAnswer(texts.map((t) => t.trim() || '–')));
  return right ? code.replace(/⟨[0-9a-f]{8}⟩$/, `⟨${task.solution}⟩`) : code;
}
