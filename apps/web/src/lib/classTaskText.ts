import type { ClassTask } from '@brett-und-blatt/online';

const LEVELS = { g: 'grundlegend', m: 'mittel', e: 'erweitert' } as const;

function dayText(ms: number): string {
  const midnight = new Date(ms).getHours() === 0 && new Date(ms).getMinutes() === 0;
  return new Date(ms).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' }) + (midnight ? '' : `, ${new Date(ms).getHours()}:${String(new Date(ms).getMinutes()).padStart(2, '0')} Uhr`);
}

/** Noch nicht freigeschaltet (Aufgabenpaket, #1901)? */
export function classTaskLocked(task: Pick<ClassTask, 'from'>, now: number): boolean {
  return task.from !== undefined && task.from > now;
}

/** Kurzer Text zur Aufgabe: „bis Fr., 5.12.“ bzw. „abgelaufen“, mit Hinweis der Leitung. Frist um 0 Uhr zählt als ganzer Vortag. */
export function classTaskText(task: Pick<ClassTask, 'due' | 'note'> & Partial<Pick<ClassTask, 'from' | 'count' | 'level' | 'hints'>>, now: number): string {
  const midnight = new Date(task.due).getHours() === 0 && new Date(task.due).getMinutes() === 0;
  const at = new Date(midnight ? task.due - 1 : task.due);
  const day = at.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' });
  const when = midnight ? day : `${day}, ${at.getHours()}:${String(at.getMinutes()).padStart(2, '0')} Uhr`;
  const parts = [task.due <= now ? `Abgelaufen (bis ${when})` : `bis ${when}`];
  if (task.from !== undefined && task.from > now) parts.unshift(`ab ${dayText(task.from)}`);
  if (task.count) parts.push(`${task.count} Aufgaben`);
  if (task.level) parts.push(`Niveau ${LEVELS[task.level]}`);
  if (task.hints === false) parts.push('ohne Hinweise');
  if (task.note) parts.push(task.note);
  return parts.join(' · ');
}

/** „7 von 20 richtig“ bzw. „7 richtig“ (ohne Ziel); leer, solange nichts gezählt ist. */
export function classTaskProgressText(progress: { answers: number; target?: number }): string {
  if (progress.answers === 0 && !progress.target) return '';
  return progress.target ? `${Math.min(progress.answers, progress.target)} von ${progress.target} richtig` : `${progress.answers} richtig`;
}
