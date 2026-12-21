/**
 * Altes öffentliches Dorf (Etappe D1, #1837) – seit Paket D2 (#2161) nicht mehr öffentlich: Die öffentliche Lobby ist
 * Mutschelbach (`mutschelbach.ts`), das Dorf nur noch ein Experiment mit privaten Räumen und dem Klassendorf. Geblieben
 * sind die reservierten Raumcodes („🍌🍌🍌🍌“ = Dorf 1), damit zufällige Raumcodes sie weiter meiden und alte Instanzen
 * nicht mit neuen Räumen kollidieren; wer noch in einer solchen Instanz ist, wird nicht hinausgeworfen. Der Raumtyp
 * selbst (`Room.makeDorf`, `RoomMessage.dorf`) dient jetzt den Instanzen der Stadt.
 */
import { ROOM_EMOJIS } from './codes';

/** Höchstzahl je öffentlicher Instanz (Richtwert; der Welt-Raum fasst bis zu 64). */
export const DORF_CAPACITY = 32;
/** So viele Dorf-Codes sind reserviert. */
export const DORF_COUNT = 7;

/**
 * Reservierte Raumcodes der früheren Dorf-Instanzen: vier gleiche Emojis aus dem Teil der Raum-Bilder, den die
 * Tavernen nicht belegen. Zufällige Raumcodes meiden sie (`isDorfCode`).
 */
export const DORF_CODES: readonly string[] = ROOM_EMOJIS.slice(ROOM_EMOJIS.length - DORF_COUNT).map((e) => e.repeat(4));

export const isDorfCode = (code: string): boolean => DORF_CODES.includes(code);

/** Nummer der früheren Dorf-Instanz (1 …) zu einem Code, sonst null. */
export function dorfNumber(code: string): number | null {
  const i = DORF_CODES.indexOf(code);
  return i < 0 ? null : i + 1;
}
