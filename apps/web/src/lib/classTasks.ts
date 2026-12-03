import type { ClassPack, ClassTask } from '@brett-und-blatt/online';
import { setPendingLearnChoice } from '@brett-und-blatt/ui';
import { adoptClassPack, classPackLinks } from './classLearning';
import { navigate, paths } from './router';

/** Kurzer Text zur Aufgabe: „bis Fr., 5.12.“ bzw. „abgelaufen“, mit Hinweis der Leitung. Frist um 0 Uhr zählt als ganzer Vortag. */
export function classTaskText(task: Pick<ClassTask, 'due' | 'note'>, now: number): string {
  const midnight = new Date(task.due).getHours() === 0 && new Date(task.due).getMinutes() === 0;
  const at = new Date(midnight ? task.due - 1 : task.due);
  const day = at.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' });
  const when = midnight ? day : `${day}, ${at.getHours()}:${String(at.getMinutes()).padStart(2, '0')} Uhr`;
  const text = task.due <= now ? `Abgelaufen (bis ${when})` : `bis ${when}`;
  return task.note ? `${text} · ${task.note}` : text;
}

/**
 * Aufgabe starten (#1178): das Paket der Klasse bei Bedarf auf dieses Gerät holen, als Lernstoff vormerken und die Einrichtung des Spiels öffnen.
 * Gibt einen Fehlertext zurück, wenn das nicht geht (Paket nicht mehr in der Klasse oder nicht ladbar), sonst `null` nach dem Navigieren.
 */
export async function startClassTask(code: string, pack: ClassPack | undefined, game: string): Promise<string | null> {
  if (!pack) return 'Das Paket ist gerade nicht in der Klasse sichtbar. Frag deine Lehrkraft.';
  let local: string | undefined = classPackLinks(code)[pack.id];
  if (!local) {
    const result = await adoptClassPack(code, pack);
    if (result === 'missing') return 'Das Paket gibt es nicht mehr.';
    if (result === 'error') return 'Das Paket konnte nicht geöffnet werden.';
    local = result;
  }
  setPendingLearnChoice(`apkg:${local}`);
  navigate(paths.setup(game, { einrichten: '1' }));
  return null;
}
