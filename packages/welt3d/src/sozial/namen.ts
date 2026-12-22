/*
 * Namensschilder über den Figuren der anderen in allen gemeinsamen Welten (#2210): nur die selbst gewählten Namen, die die
 * Personenliste ohnehin zeigt (`docs/jugendschutz.md`). In öffentlichen Räumen nur ganz in der Nähe (Entscheidung Cornelius
 * 22.12.2026), privat und in der Klasse weiter. Ausgeblendete bekommen kein Schild. Reine Logik ohne three, React und DOM.
 */

import { bubbleDistance } from './schutzblase';

/** Bis zu diesem Abstand (Meter) steht in privaten Räumen und Klassenräumen ein Name über der Figur. */
export const NAMEN_REICHWEITE = 25;
/** Reichweite in öffentlichen Räumen. */
export const NAMEN_REICHWEITE_OEFFENTLICH = 8;
/** So viele Schilder höchstens, die nächsten zuerst. */
export const NAMEN_MAX = 16;
/** In VR höchstens so viele (Zeichenaufrufe je Auge). */
export const NAMEN_MAX_VR = 8;
/** Schlüssel im localStorage (je Gerät). */
export const NAMEN_STORAGE_KEY = 'brett-und-blatt:welt:namen';

/** Ob ein Raum als öffentlich gilt; ohne Angaben (noch nicht geladen) vorsichtshalber ja. */
export function istOeffentlicherRaum(room: { lobby: { isPublic: boolean }; tavern?: true; dorf?: true } | null | undefined): boolean {
  if (!room) return true;
  return room.lobby.isPublic !== false || room.tavern === true || room.dorf === true;
}

/** Wessen Name gezeigt wird: die nächsten `max` innerhalb der Reichweite. */
export function namenAuswahl(
  eigene: readonly number[],
  andere: readonly { id: string; pos: readonly number[] }[],
  reichweite: number = NAMEN_REICHWEITE,
  max: number = NAMEN_MAX,
): string[] {
  return andere
    .map((a) => ({ id: a.id, d: bubbleDistance(a.pos, eigene) }))
    .filter((a) => a.d <= reichweite)
    .sort((a, b) => a.d - b.d)
    .slice(0, max)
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

/** Was über den offenen Raum gilt; die Oberfläche (`useWorldPeople`) meldet es, die Schilder lesen es je Bild. */
export interface NamenLage {
  oeffentlich: boolean;
  /** Namen der eigenen Party (Party und Raum haben verschiedene Kennungen, der Name ist die Brücke). */
  party: ReadonlySet<string>;
  /** Kennungen im Raum, die ich ausgeblendet habe. */
  versteckt: ReadonlySet<string>;
}

/** Ohne Meldung gilt vorsichtshalber „öffentlich“. */
export const NAMEN_LAGE_STANDARD: NamenLage = { oeffentlich: true, party: new Set(), versteckt: new Set() };

let lage: NamenLage = NAMEN_LAGE_STANDARD;

export const namenLage = (): NamenLage => lage;

export function setNamenLage(next: NamenLage): void {
  lage = next;
}
