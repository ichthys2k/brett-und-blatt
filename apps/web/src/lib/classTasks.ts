import type { ClassPack, ClassTask } from '@brett-und-blatt/online';
import { setHintsLocked, setPendingLearnChoice } from '@brett-und-blatt/ui';
import { adoptClassPack, classPackLinks } from './classLearning';
import { navigate, paths } from './router';

export { classTaskLocked, classTaskProgressText, classTaskText } from './classTaskText';

/**
 * Aufgabe starten (#1178): das Paket der Klasse bei Bedarf auf dieses Gerät holen, als Lernstoff vormerken und die Einrichtung des Spiels öffnen.
 * Gibt einen Fehlertext zurück, wenn das nicht geht (Paket nicht mehr in der Klasse oder nicht ladbar), sonst `null` nach dem Navigieren.
 */
export async function startClassTask(code: string, pack: ClassPack | undefined, game: string, hints?: boolean): Promise<string | null> {
  if (!pack) return 'Das Paket ist gerade nicht in der Klasse sichtbar. Frag deine Lehrkraft.';
  let local: string | undefined = classPackLinks(code)[pack.id];
  if (!local) {
    const result = await adoptClassPack(code, pack);
    if (result === 'missing') return 'Das Paket gibt es nicht mehr.';
    if (result === 'error') return 'Das Paket konnte nicht geöffnet werden.';
    local = result;
  }
  // Hinweise gesperrt (#1902): gilt für dieses Browser-Fenster, bis die nächste Aufgabe gestartet wird.
  setHintsLocked(hints === false);
  setPendingLearnChoice(`apkg:${local}`);
  navigate(paths.setup(game, { einrichten: '1' }));
  return null;
}
