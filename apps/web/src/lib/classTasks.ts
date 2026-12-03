import type { ClassTask } from '@brett-und-blatt/online';

/** Kurzer Text zur Aufgabe: „bis Fr., 5.12.“ bzw. „abgelaufen“, mit Hinweis der Leitung. Frist um 0 Uhr zählt als ganzer Vortag. */
export function classTaskText(task: Pick<ClassTask, 'due' | 'note'>, now: number): string {
  const midnight = new Date(task.due).getHours() === 0 && new Date(task.due).getMinutes() === 0;
  const at = new Date(midnight ? task.due - 1 : task.due);
  const day = at.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' });
  const when = midnight ? day : `${day}, ${at.getHours()}:${String(at.getMinutes()).padStart(2, '0')} Uhr`;
  const text = task.due <= now ? `Abgelaufen (bis ${when})` : `bis ${when}`;
  return task.note ? `${text} · ${task.note}` : text;
}
