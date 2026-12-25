/** Zeitvorgaben (`timePresets`) eines Spiels für die Lobby im Fenster. */
import { timePresetsOf, type Options, type TimePresets } from '@brett-und-blatt/engine';
import { loadGameModule } from '../game-module';

/** `null`, wenn das Modul nicht geladen werden kann. */
export async function loadTimePresets(gameId: string, options: Options): Promise<TimePresets | null> {
  const module = await loadGameModule(gameId);
  return module ? timePresetsOf(module, options) : null;
}
