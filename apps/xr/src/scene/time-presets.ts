/**
 * Zeitvorgaben (`timePresets`) eines Spiels für die Lobby im Fenster. Die Spielmodule werden erst
 * nachgeladen, wenn die Raumleitung in der Lobby ein Spiel gewählt hat; gelesen wird nur die Uhr.
 */
import { baseGameId, timePresetsOf, type AnyGameModule, type Options, type TimePresets } from '@brett-und-blatt/engine';

const MODULES = import.meta.glob<AnyGameModule>(['../../../../packages/games/*/src/index.ts', '!../../../../packages/games/quiz-*/src/index.ts'], { import: 'gameModule' });

/** `null`, wenn das Modul nicht geladen werden kann; „Mit Fragen“ hat die Uhr des Grundspiels. */
export async function loadTimePresets(gameId: string, options: Options): Promise<TimePresets | null> {
  const load = MODULES[`../../../../packages/games/${baseGameId(gameId)}/src/index.ts`];
  if (!load) return null;
  try {
    return timePresetsOf(await load(), options);
  } catch {
    return null;
  }
}
