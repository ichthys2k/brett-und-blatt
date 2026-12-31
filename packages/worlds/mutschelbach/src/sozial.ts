import { isPhraseId } from '@brett-und-blatt/online';
import { istFeldEreignis, type FeldEreignis } from './feldflur';
import { istGolfEreignis, type GolfEreignis } from './golf/runde';
import { istSchlittenEreignis, type SchlittenEreignis } from './schlitten/gemeinsam';
import { isEmoteId } from '@brett-und-blatt/welt3d/sozial/emotes';
import { bubbleOpacity, inBubble } from '@brett-und-blatt/welt3d/sozial/schutzblase';
import { istPferdAussehen, type PferdEreignisAussehen } from './pferd/fremd';

/*
 * Soziale Ereignisse und Schutz in Mutschelbach (Lobby-HUD, #2161): Schnellsätze und Emotes laufen wie im Dorf als feste
 * Kennungen über die Welt-Ereignisse des Raums, nie als Freitext (`docs/jugendschutz.md`). Der Server prüft Form und Absender
 * zusätzlich (`worldEventAllowed`, `phraseTake`); hier die Seite des Empfängers. Reine Logik ohne three, React und DOM.
 */

/** Ereignisse, die Mutschelbach sendet und liest. */
export type MutschelEvent = { type: 'emote'; id: string; by: string } | { type: 'phrase'; id: number; by: string } | GolfEreignis | FeldEreignis | SchlittenEreignis | PferdEreignisAussehen;

export const emoteEvent = (id: string, by: string): MutschelEvent => ({ type: 'emote', id, by });
export const phraseEvent = (id: number, by: string): MutschelEvent => ({ type: 'phrase', id, by });

/** Prüft ein ankommendes Ereignis: bekannte Art, feste Kennung, und `by` stimmt mit dem Absender überein (nie fälschbar). */
export function isValidMutschelEvent(ev: unknown, from: string): ev is MutschelEvent {
  if (!ev || typeof ev !== 'object' || Array.isArray(ev)) return false;
  const e = ev as { type?: unknown; id?: unknown; by?: unknown };
  if (e.by !== from) return false;
  if (e.type === 'emote') return isEmoteId(e.id);
  if (e.type === 'phrase') return isPhraseId(e.id);
  if (e.type === 'golf' || e.type === 'golfkarte') return istGolfEreignis(ev);
  if (e.type === 'feld') return istFeldEreignis(ev);
  if (e.type === 'pferd') return istPferdAussehen(ev);
  if (e.type === 'schlitten') return istSchlittenEreignis(ev);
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

export { NAMEN_MAX, NAMEN_REICHWEITE, NAMEN_STORAGE_KEY, namenAuswahl, readNamenPref, writeNamenPref } from '@brett-und-blatt/welt3d/sozial/namen';
