/*
 * Schnellsätze der öffentlichen Welt-Lobby (Vorhaben #1865, L0 #1867): eine feste, geschlossene Liste.
 * Im Netz geht nur die Satz-Nummer, nie Text; so kann niemand etwas anderes als diese Sätze sagen.
 * Neue Sätze nur ANHÄNGEN (Nummern bleiben stabil), nichts Persönliches, keine Treffen, keine Kontaktdaten.
 * Reine Daten und Regeln, ohne DOM; die Oberfläche (Rad, Blasen) folgt in L1.
 */

export type PhraseGroup = 'gruss' | 'spiel' | 'hilfe' | 'danke';

export interface PhraseDef {
  group: PhraseGroup;
  text: string;
}

export const LOBBY_PHRASE_GROUPS: readonly { id: PhraseGroup; label: string }[] = [
  { id: 'gruss', label: 'Grüßen' },
  { id: 'spiel', label: 'Spielen' },
  { id: 'hilfe', label: 'Hilfe' },
  { id: 'danke', label: 'Danke' },
];

export const LOBBY_PHRASES: readonly PhraseDef[] = [
  { group: 'gruss', text: 'Hallo!' },
  { group: 'gruss', text: 'Tschüss!' },
  { group: 'gruss', text: 'Guten Morgen!' },
  { group: 'gruss', text: 'Schön, dass du da bist!' },
  { group: 'gruss', text: 'Bis bald!' },
  { group: 'gruss', text: 'Gute Nacht!' },
  { group: 'spiel', text: 'Wollen wir spielen?' },
  { group: 'spiel', text: 'Gutes Spiel!' },
  { group: 'spiel', text: 'Gut gemacht!' },
  { group: 'spiel', text: 'Nochmal!' },
  { group: 'spiel', text: 'Du bist dran!' },
  { group: 'spiel', text: 'Viel Glück!' },
  { group: 'hilfe', text: 'Kannst du mir helfen?' },
  { group: 'hilfe', text: 'Ich bin neu hier.' },
  { group: 'hilfe', text: 'Wo geht es zum Marktplatz?' },
  { group: 'hilfe', text: 'Ich weiß nicht weiter.' },
  { group: 'hilfe', text: 'Bitte warte kurz.' },
  { group: 'hilfe', text: 'Ich muss gleich los.' },
  { group: 'danke', text: 'Danke!' },
  { group: 'danke', text: 'Bitte!' },
  { group: 'danke', text: 'Tut mir leid!' },
  { group: 'danke', text: 'Das war lustig!' },
  { group: 'danke', text: 'Toll gemacht!' },
  { group: 'danke', text: 'Kein Problem!' },
];

export const PHRASE_COUNT = LOBBY_PHRASES.length;

/** Ist `v` die Nummer eines Schnellsatzes? */
export function isPhraseId(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < PHRASE_COUNT;
}

export function phraseText(id: number): string | null {
  return isPhraseId(id) ? LOBBY_PHRASES[id].text : null;
}

/** Frühester Abstand zweier Sätze eines Absenders (ms). */
export const PHRASE_MIN_INTERVAL_MS = 1500;
/** Höchstens so viele Sätze je Fenster (Spam-Bremse). */
export const PHRASE_PER_WINDOW = 8;
export const PHRASE_WINDOW_MS = 30_000;
/** Nur Spieler in diesem Umkreis (Blöcke) bekommen den Satz. */
export const PHRASE_RADIUS = 25;

/**
 * Ratenbegrenzung je Absender: `take(now)` ist `true`, wenn der Satz durchgehen darf, und merkt ihn dann vor.
 * `times` gehört dem Aufrufer (eine Liste je Verbindung).
 */
export function phraseTake(times: number[], now: number): boolean {
  while (times.length > 0 && now - times[0] >= PHRASE_WINDOW_MS) times.shift();
  const last = times[times.length - 1];
  if (last !== undefined && now - last < PHRASE_MIN_INTERVAL_MS) return false;
  if (times.length >= PHRASE_PER_WINDOW) return false;
  times.push(now);
  return true;
}
