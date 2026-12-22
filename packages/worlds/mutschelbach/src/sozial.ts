import { isPhraseId } from '@brett-und-blatt/online';
import { isEmoteId } from '@brett-und-blatt/welt3d/sozial/emotes';
import { bubbleDistance, bubbleOpacity, inBubble } from '@brett-und-blatt/welt3d/sozial/schutzblase';

/*
 * Soziale Ereignisse und Schutz in Mutschelbach (Lobby-HUD, #2161): Schnellsätze und Emotes laufen wie im Dorf als feste
 * Kennungen über die Welt-Ereignisse des Raums, nie als Freitext (`docs/jugendschutz.md`). Der Server prüft Form und Absender
 * zusätzlich (`worldEventAllowed`, `phraseTake`); hier die Seite des Empfängers. Reine Logik ohne three, React und DOM.
 */

/** Ereignisse, die Mutschelbach sendet und liest. */
export type MutschelEvent = { type: 'emote'; id: string; by: string } | { type: 'phrase'; id: number; by: string };

export const emoteEvent = (id: string, by: string): MutschelEvent => ({ type: 'emote', id, by });
export const phraseEvent = (id: number, by: string): MutschelEvent => ({ type: 'phrase', id, by });

/** Prüft ein ankommendes Ereignis: bekannte Art, feste Kennung, und `by` stimmt mit dem Absender überein (nie fälschbar). */
export function isValidMutschelEvent(ev: unknown, from: string): ev is MutschelEvent {
  if (!ev || typeof ev !== 'object' || Array.isArray(ev)) return false;
  const e = ev as { type?: unknown; id?: unknown; by?: unknown };
  if (e.by !== from) return false;
  if (e.type === 'emote') return isEmoteId(e.id);
  if (e.type === 'phrase') return isPhraseId(e.id);
  return false;
}

export interface FremdeEingabe {
  /** Waagerechter Abstand zur eigenen Figur in Metern. */
  distance: number;
  /** Schutzblase eingeschaltet. */
  blase: boolean;
  /** Ruhemodus: fremde Blasen und Emotes entfallen. */
  ruhe: boolean;
  /** Lokal ausgeblendet. */
  versteckt: boolean;
}

export interface FremdeDarstellung {
  /** Deckkraft der Figur (1 = voll). */
  opacity: number;
  /** Ob die Figur überhaupt gezeichnet wird. */
  sichtbar: boolean;
  /** Ob ihre Emotes (Hinweis und Bewegung) gezeigt werden. */
  emotes: boolean;
  /** Ob ihre Schnellsätze als Blase und Hinweis gezeigt werden. */
  saetze: boolean;
}

/**
 * Wie eine fremde Figur für mich erscheint: Ausgeblendete verschwinden samt Emotes und Sätzen; in der Schutzblase
 * (näher als 2,5 m) wird sie durchsichtig und ihre Emotes entfallen; der Ruhemodus nimmt Emotes und Sätze aller Fremden.
 */
export function fremdeDarstellung({ distance, blase, ruhe, versteckt }: FremdeEingabe): FremdeDarstellung {
  if (versteckt) return { opacity: 0, sichtbar: false, emotes: false, saetze: false };
  return {
    opacity: bubbleOpacity(distance, blase),
    sichtbar: true,
    emotes: !ruhe && !inBubble(distance, blase),
    saetze: !ruhe,
  };
}

/*
 * Namensschilder über den Figuren der anderen: nur die selbst gewählten Namen, die das Leuteband ohnehin zeigt
 * (`docs/jugendschutz.md`). Ausgeblendete stehen nicht mehr im Raum und bekommen darum auch kein Schild.
 */

/** Bis zu diesem Abstand (Meter) steht ein Name über der Figur. */
export const NAMEN_REICHWEITE = 25;
/** So viele Schilder höchstens, die nächsten zuerst. */
export const NAMEN_MAX = 16;
/** Schlüssel im localStorage (je Gerät). */
export const NAMEN_STORAGE_KEY = 'brett-und-blatt:welt:namen';

/** Wessen Name gezeigt wird: die nächsten `NAMEN_MAX` innerhalb der Reichweite. */
export function namenAuswahl(eigene: readonly number[], andere: readonly { id: string; pos: readonly number[] }[]): string[] {
  return andere
    .map((a) => ({ id: a.id, d: bubbleDistance(a.pos, eigene) }))
    .filter((a) => a.d <= NAMEN_REICHWEITE)
    .sort((a, b) => a.d - b.d)
    .slice(0, NAMEN_MAX)
    .map((a) => a.id);
}

/** Gespeicherte Einstellung; ohne Eintrag oder bei Fehlern gilt „an“. */
export function readNamenPref(storage: Pick<Storage, 'getItem'> | null): boolean {
  try {
    return storage?.getItem(NAMEN_STORAGE_KEY) !== '0';
  } catch {
    return true;
  }
}

export function writeNamenPref(storage: Pick<Storage, 'setItem'> | null, on: boolean): void {
  try {
    storage?.setItem(NAMEN_STORAGE_KEY, on ? '1' : '0');
  } catch {
    // Speicher gesperrt: die Einstellung gilt nur bis zum Neuladen.
  }
}
