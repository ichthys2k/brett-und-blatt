/**
 * Öffentliches Dorf (Etappe D1, #1837): Das Dorf Brezelbach ist ohne Raumcode und ohne Konto
 * betretbar. Wie die öffentliche Taverne (`tavern.ts`, #916) gibt es feste, reservierte Raumcodes
 * („Dorf 1“, „Dorf 2“ …); wer eintritt, bekommt die erste Instanz mit freiem Platz. Fremde sehen
 * nur Fantasienamen aus Tier und Zahl, es gibt keine Sprache, kein Bauen, nur Melden und Ausblenden.
 * Der Raum merkt sich nichts über Besuchende, sobald sie gegangen sind.
 */
import { ROOM_EMOJIS } from './codes';

/** Höchstzahl je öffentlicher Dorf-Instanz (Richtwert; der Welt-Raum fasst bis zu 64). */
export const DORF_CAPACITY = 32;
/** So viele öffentliche Dorf-Instanzen gibt es höchstens. */
export const DORF_COUNT = 7;

/**
 * Reservierte Raumcodes der Dorf-Instanzen: vier gleiche Emojis aus dem Teil der Raum-Bilder, den die
 * Tavernen nicht belegen („🍌🍌🍌🍌“ = Dorf 1). Zufällige Raumcodes meiden sie (`isDorfCode`).
 */
export const DORF_CODES: readonly string[] = ROOM_EMOJIS.slice(ROOM_EMOJIS.length - DORF_COUNT).map((e) => e.repeat(4));

export const isDorfCode = (code: string): boolean => DORF_CODES.includes(code);

/** Nummer der Dorf-Instanz (1 …) zu einem Code, sonst null. */
export function dorfNumber(code: string): number | null {
  const i = DORF_CODES.indexOf(code);
  return i < 0 ? null : i + 1;
}

/** Anzeigename einer Instanz: „Dorf 2“. */
export const dorfLabel = (number: number): string => `Dorf ${number}`;

/** Füllstand einer Dorf-Instanz. */
export interface DorfInstance {
  code: string;
  number: number;
  /** Wie viele gerade da sind. */
  count: number;
  capacity: number;
}

/** Füllstand als Text: „Dorf 1 · 12/32“. */
export const dorfFill = (i: Pick<DorfInstance, 'number' | 'count' | 'capacity'>): string => `${dorfLabel(i.number)} · ${i.count}/${i.capacity}`;

/**
 * Wählt die Instanz zum Betreten: die erste mit freiem Platz (Lücken werden zuerst gefüllt), sonst null,
 * wenn alle voll sind. `counts[i]` ist die Besetzung von „Dorf i+1“ (0 oder fehlend = leer).
 */
export function pickDorf(counts: readonly (number | null | undefined)[], capacity = DORF_CAPACITY): number | null {
  for (let i = 0; i < DORF_COUNT; i++) {
    if ((counts[i] ?? 0) < capacity) return i + 1;
  }
  return null;
}

/** Die Instanzen mit Füllstand aus den Besetzungszahlen. */
export function dorfInstances(counts: readonly (number | null | undefined)[], capacity = DORF_CAPACITY): DorfInstance[] {
  return DORF_CODES.map((code, i) => ({ code, number: i + 1, count: counts[i] ?? 0, capacity }));
}
