import type { ClassTask } from '@brett-und-blatt/online';
import type { MemberProgress } from './classLearning';

/*
 * Unterrichtsansicht der Lehrkraft: aus den Ständen, die die Leitung entschlüsseln darf, je Aufgabe eine Zeile pro Kind. Reine
 * Rechnung; es entstehen keine neuen Daten.
 */

export type LessonState = 'done' | 'working' | 'open' | 'unknown';

export interface LessonRow {
  id: string;
  name: string;
  state: LessonState;
  /** Richtige Antworten zur Aufgabe; bei `unknown` 0. */
  answers: number;
  /** Wann das Gerät zuletzt gemeldet hat. */
  at?: number;
  /** Richtige Antworten der letzten sieben Tage zu Themen der Klasse. */
  right7?: number;
}

/** Ohne Stand (nicht zugestimmt oder noch nie gemeldet) steht `unknown`, nicht „nichts getan“. */
export function lessonRows(members: readonly { id: string; name: string; lead: boolean }[], progress: readonly MemberProgress[], task: Pick<ClassTask, 'id' | 'count'>): LessonRow[] {
  return members
    .filter((m) => !m.lead)
    .sort((a, b) => a.name.localeCompare(b.name, 'de'))
    .map(({ id, name }) => {
      const entry = progress.find((p) => p.id === id);
      if (!entry?.data) return { id, name, state: 'unknown', answers: 0 };
      const answers = entry.data.tasks?.find(([taskId]) => taskId === task.id)?.[1] ?? 0;
      const state: LessonState = task.count && answers >= task.count ? 'done' : answers > 0 ? 'working' : 'open';
      return { id, name, state, answers, at: entry.at, ...(entry.data.right7 !== undefined ? { right7: entry.data.right7 } : {}) };
    });
}

export function lessonValue(row: LessonRow, target?: number): string {
  if (row.state === 'unknown') return '– kein Stand';
  const count = target ? `${row.answers} von ${target}` : `${row.answers} richtig`;
  return `${row.state === 'done' ? '✅' : row.state === 'working' ? '✏️' : '⬜'} ${count}`;
}

export function lessonSummary(rows: readonly LessonRow[], target?: number): string {
  const n = (state: LessonState) => rows.filter((r) => r.state === state).length;
  const parts = [...(target ? [`${n('done')} fertig`] : []), `${n('working')} dabei`, `${n('open')} noch nicht`];
  if (n('unknown') > 0) parts.push(`${n('unknown')} ohne Stand`);
  return parts.join(' · ');
}
