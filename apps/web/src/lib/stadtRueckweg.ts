import { STADT_ANKUNFT_KEY } from './mutschelbachPortale';
import { weltAdresse } from './grabenWeg';
import { LOBBY_WORLD_ID } from './worlds';

/*
 * Rückweg in die Stadt (Refs #2161, Paket D1), reine Logik mit sessionStorage: Wer die Stadt verlässt (Portal, Tisch, Seite
 * aus einem Fenster, Party-Folgen), merkt sich die Stadt als Rückweg und den Ort, an dem er wieder ankommen will. Der Schlüssel
 * `WORLD_RETURN_KEY` gehört der Konsole (`console/ConsoleFrame.tsx`); `apps/web/test/stadtRueckweg.test.ts` hält beide gleich.
 */

export const STADT_RUECKWEG_KEY = 'brett-und-blatt:welt-rueckweg';

/** Die Adresse der Stadt als Rückweg. */
export const STADT_ADRESSE = `#/welt/${LOBBY_WORLD_ID}`;

/** Merkt Rückweg (`weltAdresse`, sonst die Stadt) und optional den Ankunftsort. */
export function stadtRueckwegMerken(ankunftOrt: string | null, hash: string = globalThis.location?.hash ?? ''): void {
  try {
    const ziel = weltAdresse(hash);
    globalThis.sessionStorage?.setItem(STADT_RUECKWEG_KEY, ziel.startsWith('#/welt/') ? ziel : STADT_ADRESSE);
    if (ankunftOrt) globalThis.sessionStorage?.setItem(STADT_ANKUNFT_KEY, ankunftOrt);
  } catch {
    /* ohne Speicher kein Rückweg */
  }
}
