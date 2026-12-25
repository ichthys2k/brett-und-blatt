/**
 * Spielmodule bei Bedarf: nur gelesen, was die Lobby im Fenster braucht (Zeitvorgaben, Optionen,
 * Regelpakete). Sie werden erst nachgeladen, wenn die Raumleitung ein Spiel gewählt hat.
 */
import { baseGameId, isQuizHullId, withQuiz, type AnyGameModule } from '@brett-und-blatt/engine';

const MODULES = import.meta.glob<AnyGameModule>(['../../../packages/games/*/src/index.ts', '!../../../packages/games/quiz-*/src/index.ts'], { import: 'gameModule' });

/** `null`, wenn das Modul nicht geladen werden kann; „Mit Fragen“ ist die Quiz-Hülle um das Grundspiel. */
export async function loadGameModule(gameId: string): Promise<AnyGameModule | null> {
  const load = MODULES[`../../../packages/games/${baseGameId(gameId)}/src/index.ts`];
  if (!load) return null;
  try {
    const module = await load();
    return isQuizHullId(gameId) ? (withQuiz(module) as unknown as AnyGameModule) : module;
  } catch {
    return null;
  }
}
