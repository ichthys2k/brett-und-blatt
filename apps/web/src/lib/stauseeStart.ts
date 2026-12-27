/*
 * Turmbau spielt man in 3D am Stausee Glems in Mutschelbach (Wunsch 27.12.2026): Das ist der Standard, die bisherige
 * Oberfläche gibt es nur noch in 2D. Die Wahl 2D/3D liegt wie bei anderen Spielen unter `brett-und-blatt:brett-3d:<spiel>`.
 */
import { setBoard3D } from '@brett-und-blatt/ui';

export const STAUSEE_GAME = 'tower-climb';

/** Ohne gespeicherte Wahl gilt 3D, unabhängig vom Brettstil. */
function wants3D(): boolean {
  try {
    return window.localStorage.getItem(`brett-und-blatt:brett-3d:${STAUSEE_GAME}`) !== '0';
  } catch {
    return true;
  }
}

function canRender3D(): boolean {
  try {
    return Boolean(document.createElement('canvas').getContext('webgl2'));
  } catch {
    return false;
  }
}

/** Soll die Spielseite gleich an den Stausee führen? Links mit eigenen Einstellungen bleiben auf der Spielseite. */
export const startsAtStausee = (gameId: string, params?: Record<string, string>): boolean => gameId === STAUSEE_GAME && !params && wants3D() && canRender3D();

export const chooseStausee = (on: boolean): void => setBoard3D(STAUSEE_GAME, on);
