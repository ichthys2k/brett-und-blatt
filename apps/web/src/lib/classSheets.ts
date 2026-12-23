import { checkMatchRow, checkSolution, answerKeys, solveTasks, type RenderedVersion, type SolveAnswers, type Worksheet } from '@brett-und-blatt/engine';
import type { ClassView } from '@brett-und-blatt/online';
import { ensureLeadKeys, loadLeadKeys } from './classLearning';
import { MAX_PASS_LEADS, openProgress, sealProgress } from './classCrypto';
import { classAct, classData, type ClassReply } from './classes';
import { shareWorksheet } from './worksheetShare';

/*
 * Antworten zum digitalen Arbeitsblatt an die Klassenleitung abgeben (#2247, Weg C; Schalter `blatt-abgabe`). Gesendet wird nur auf
 * ausdrücklichen Knopfdruck: je Aufgabe die Antwort und richtig oder noch nicht, ohne Zeiten, Versuche, Noten oder Notizen. Der
 * Block wird im Browser für die Schlüssel der Leitungen verschlüsselt. Die Leitung hält Entschlüsseltes nur im Speicher der Seite.
 */

export const SHEET_NOTICE =
  'Die Leitung deiner Klasse sieht dann unter deinem Namen in der Klasse, was du bei jeder Aufgabe geantwortet hast und ob es richtig ist. Zeiten, Versuche, Noten und deine Notizen gehen nicht mit. Die Antworten werden auf deinem Gerät verschlüsselt: Der Server kann sie nicht lesen, er merkt sich nur, dass und wann du abgegeben hast. Du kannst die Abgabe zurückziehen; spätestens nach 90 Tagen wird sie gelöscht. Kinder: bitte gemeinsam mit den Eltern lesen.';

export const SHEET_CONSENT_KEY = 'brett-und-blatt:blatt-abgabe';
/** Eigener Verwendungszweck: Eine Abgabe lässt sich nie als Lernstand oder Ausweis-Block unterschieben. */
const SHEET_INFO = new TextEncoder().encode('brett-und-blatt/klasse/arbeitsblatt');

const readConsent = (): Record<string, boolean> => {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(SHEET_CONSENT_KEY) ?? '{}');
    return value && typeof value === 'object' ? (value as Record<string, boolean>) : {};
  } catch {
    return {};
  }
};
export const hasSheetConsent = (code: string): boolean => readConsent()[code] === true;
export function setSheetConsent(code: string): void {
  try {
    window.localStorage.setItem(SHEET_CONSENT_KEY, JSON.stringify({ ...readConsent(), [code]: true }));
  } catch {
    // ohne Speicher wird beim nächsten Mal wieder gefragt
  }
}

// ---------------------------------------------------------------- Inhalt einer Abgabe

/** `self-…`: nur selbst vergleichbar, mit dem eigenen Urteil des Kindes (`self` ohne Urteil). */
export type TaskResult = 'right' | 'wrong' | 'empty' | 'self' | 'self-yes' | 'self-no';
const RESULTS: readonly TaskResult[] = ['right', 'wrong', 'empty', 'self', 'self-yes', 'self-no'];
export interface SubmittedTask {
  /** Schlüssel der Aufgabe aus `solveTasks` (ändert sich mit ihrem Inhalt). */
  k: string;
  /** Bezeichnung wie auf dem Blatt, z. B. „2 b)“. */
  l: string;
  /** Die Antwort als Text. */
  a: string;
  r: TaskResult;
}
export interface Submission {
  v: 1;
  tasks: SubmittedTask[];
}

const MAX_TASKS = 600;
const MAX_ANSWER = 4000;
const letter = (no: number) => (no <= 26 ? String.fromCharCode(96 + no) : String(no));
/** Prüfsummen der Satz-Werkzeuge gehören nicht in die Anzeige. */
const shown = (text: string) => text.replace(/\s*⟨[0-9a-f]+⟩/g, '').slice(0, MAX_ANSWER);

export interface SheetTask {
  key: string;
  label: string;
  prompt: string;
}
/** Alle Aufgaben einer gerenderten Fassung mit Antwort und Ergebnis, in der Reihenfolge des Blatts. */
function walk(rendered: RenderedVersion, answers: SolveAnswers, self: Readonly<Record<string, 'yes' | 'no'>>): (SheetTask & { answer: string; result: TaskResult })[] {
  return rendered.blocks.flatMap((block) => {
    if (block.type !== 'exercise') return [];
    const { questions, match } = solveTasks(block);
    return [
      ...questions.map((item) => {
        const verdict = checkSolution(item, answers);
        const mark = self[item.key];
        const values = answerKeys(item).map((key) => (answers[key] ?? '').trim());
        return {
          key: item.key,
          label: questions.length > 1 ? `${block.no} ${letter(item.question.no)})` : String(block.no),
          prompt: item.question.prompt,
          answer: values.some(Boolean) ? shown(values.join('; ')) : '',
          result: (verdict === 'self' && mark ? `self-${mark}` : verdict) as TaskResult,
        };
      }),
      ...match.map((row, i) => ({ key: row.key, label: `${block.no}, ${i + 1}.`, prompt: row.left.text, answer: shown(answers[row.key] ?? ''), result: checkMatchRow(row, answers) as TaskResult })),
    ];
  });
}

export const sheetTasks = (rendered: RenderedVersion): SheetTask[] => walk(rendered, {}, {}).map(({ key, label, prompt }) => ({ key, label, prompt }));

export function buildSubmission(rendered: RenderedVersion, value: { answers: SolveAnswers; self: Readonly<Record<string, 'yes' | 'no'>> }): Submission {
  return { v: 1, tasks: walk(rendered, value.answers, value.self).slice(0, MAX_TASKS).map((t) => ({ k: t.key, l: t.label, a: t.answer, r: t.result })) };
}

/** Fremde Daten aus einem entschlüsselten Block: nur, was die Form hat. */
export function cleanSubmission(value: unknown): Submission | null {
  const data = value as Partial<Submission> | null;
  if (!data || data.v !== 1 || !Array.isArray(data.tasks)) return null;
  const tasks = data.tasks.slice(0, MAX_TASKS).filter((t): t is SubmittedTask => !!t && typeof t.k === 'string' && typeof t.l === 'string' && typeof t.a === 'string' && RESULTS.includes(t.r));
  return { v: 1, tasks: tasks.map((t) => ({ k: t.k.slice(0, 80), l: t.l.slice(0, 20), a: t.a.slice(0, MAX_ANSWER), r: t.r })) };
}

export const sealSubmission = (submission: Submission, leads: ClassView['leadKeys']): Promise<string> => sealProgress(submission, leads, { info: SHEET_INFO, max: MAX_PASS_LEADS });
export const openSubmission = async (blob: string, leadId: string, priv: JsonWebKey): Promise<Submission | null> => cleanSubmission(await openProgress(blob, leadId, priv, SHEET_INFO));

// ---------------------------------------------------------------- Überblick der Leitung

export interface TaskOverview extends SheetTask {
  /** Abgaben, die diese Aufgabe enthalten. */
  total: number;
  right: number;
  empty: number;
  /** Nur selbst vergleichbar, und wie viele davon fanden ihre Antwort passend. */
  self: number;
  selfYes: number;
}

/** Je Aufgabe, wie viele richtig sind: erst die Aufgaben des Blatts, dann solche, die es seither nicht mehr gibt. Keine Zählung je Kind. */
export function taskOverview(tasks: readonly SheetTask[], submissions: readonly Submission[]): TaskOverview[] {
  const rows = new Map<string, TaskOverview>(tasks.map((t) => [t.key, { ...t, total: 0, right: 0, empty: 0, self: 0, selfYes: 0 }]));
  for (const submission of submissions)
    for (const task of submission.tasks) {
      const row = rows.get(task.k) ?? { key: task.k, label: task.l, prompt: '', total: 0, right: 0, empty: 0, self: 0, selfYes: 0 };
      rows.set(task.k, row);
      row.total++;
      if (task.r === 'right') row.right++;
      if (task.r === 'empty') row.empty++;
      if (task.r.startsWith('self')) row.self++;
      if (task.r === 'self-yes') row.selfYes++;
    }
  return [...rows.values()].filter((row) => row.total > 0);
}

export const RESULT_LABELS: Record<TaskResult, string> = {
  right: 'richtig',
  wrong: 'noch nicht richtig',
  empty: 'nicht beantwortet',
  self: 'selbst zu vergleichen',
  'self-yes': 'selbst verglichen: passt',
  'self-no': 'selbst verglichen: fehlt noch',
};

// ---------------------------------------------------------------- Aufrufe

/** Leitung: das Blatt verschlüsselt ablegen (oder den Stand ersetzen), den eigenen Schlüssel hinterlegen und an die Klasse geben. */
export async function giveSheetToClass(code: string, sheet: Worksheet, version: 'A' | 'B'): Promise<ClassReply> {
  const key = await shareWorksheet(sheet);
  const keys = await ensureLeadKeys();
  const stored = await classAct(code, 'leadKey', { key: keys.pub });
  if (!stored.ok) return stored;
  return classAct(code, 'sheetAdd', { name: sheet.title || 'Arbeitsblatt', key, version });
}

export async function submitSheet(code: string, id: string, leads: ClassView['leadKeys'], submission: Submission): Promise<ClassReply> {
  if (leads.length === 0) return { ok: false, status: 0, error: 'Deine Klasse hat noch keinen Schlüssel der Leitung.' };
  return classAct(code, 'sheetSubmit', { id, blob: await sealSubmission(submission, leads) });
}

export const withdrawSheet = (code: string, id: string): Promise<ClassReply> => classAct(code, 'sheetWithdraw', { id });

export interface MemberSubmission {
  id: string;
  /** `null`: für einen anderen Schlüssel verschlüsselt. */
  data: Submission | null;
}

/** Leitung: die Abgaben holen und mit dem eigenen Schlüssel öffnen. Nichts davon wird gespeichert. */
export async function loadSubmissions(code: string, leadId: string, id: string): Promise<MemberSubmission[] | null> {
  const reply = await classData<{ submissions?: { id: string; blob: string }[] }>(code, 'sheetAnswers', { id });
  if (!reply || !Array.isArray(reply.submissions)) return null;
  const keys = loadLeadKeys();
  return Promise.all(reply.submissions.map(async (entry) => ({ id: entry.id, data: keys ? await openSubmission(entry.blob, leadId, keys.priv) : null })));
}
