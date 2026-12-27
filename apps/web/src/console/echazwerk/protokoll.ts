/*
 * Echazwerk (A1, #2577): Nachrichten zwischen Oberfläche und Arbeitsfaden. Rein, ohne DOM und three.
 * Der Bau reist nur nach einem Umbau, die Waren höchstens zehnmal je Sekunde und nur für sichtbare Stücke.
 */

import type { Zug } from './zug';

/** Kantenlänge eines Stücks in Feldern, wie im Speicherformat des Kerns. */
export const STUECK = 16;

/** `echazwerk`: die Vorführfabrik des Geräts. `stufe`: die erste Spielstufe, eigener Stand. `gross`: voller Werkort zum Messen, wird nie gesichert. */
export type Platz = 'echazwerk' | 'stufe' | 'gross';

/** Was man selbst trägt. */
export interface Hand {
  ware: number;
  n: number;
}

/** Stand der ersten Spielstufe, neben der Fabrik. */
export interface StufenStand {
  hand: Hand | null;
  /** Selbst gebrachte Zutaten. */
  korn: number;
  mehl: number;
  /** Mutscheln am Ziel in der letzten Spielminute. */
  rate: number;
  geschafft: boolean;
  /** Verbindungen über Bahnen als `von>nach` mit Gebäudeschlüsseln. */
  verbunden: string[];
}

export interface GebaeudeBau {
  id: number;
  type: number;
  /** Feld oben links. */
  at: number;
  /** Gewählte Ware, sonst -1. */
  filter: number;
}

export interface StrangBau {
  taktJeFeld: number;
  /** Richtung, aus der Waren ins erste Feld kommen. */
  eintritt: number;
  spuren: number[];
}

/** Alles, was steht. Die Stränge zählen in fester Reihenfolge; `Lauf` und `Puls` nennen nur ihre Nummer. */
export interface Bau {
  fassung: number;
  breite: number;
  hoehe: number;
  /** Je Spur 0 oder der Wert aus dem Kern (Richtung und Bahnart). */
  spuren: Uint8Array;
  straenge: StrangBau[];
  gebaeude: GebaeudeBau[];
}

/**
 * So weit darf die Bilduhr hinter einem Stand liegen, ohne dass Waren zurückspringen (sie springt selbst ab 10 Takten
 * Abstand, dazu ihr Rückstand). Alter und Zeit seit dem letzten Austritt werden erst so viel später gekappt.
 */
export const NACHLAUF = 20;

/** Waren auf den sichtbaren Strängen: je Strang `[Nummer, Anzahl, Takte seit dem letzten Austritt, dann je Ware Alter * 256 + Ware]`. */
export interface Lauf {
  fassung: number;
  takt: number;
  zeilen: Int32Array;
}

/** Zustand für die mittlere Stufe, zweimal je Sekunde. */
export interface Puls {
  fassung: number;
  /** Je Strang 0 leer, sonst 1 + Ware; dazu `STAU`, wenn vorn nichts abfließt. */
  straenge: Uint8Array;
  waren: number;
  geliefert: number;
  /** So viele Umbauten lassen sich zurücknehmen und wiederholen. Gilt nur, bis die Seite neu lädt. */
  zurueck: number;
  vor: number;
  /** Rechenzeit je Spielsekunde und längster Block in Millisekunden, seit dem letzten Puls. */
  msJeSekunde: number;
  laengster: number;
}
export const STAU = 128;

export type AnWerk =
  | { art: 'start'; platz: Platz }
  | { art: 'sicht'; stuecke: number[] }
  | { art: 'baue'; zug: Zug }
  | { art: 'zurueck' }
  | { art: 'vor' }
  | { art: 'sichern' }
  /** Nur in der Stufe: auf diesem Feld etwas holen, bringen oder ablegen. */
  | { art: 'hand'; feld: number }
  /** Nur in der Stufe: leer anfangen. */
  | { art: 'neu' }
  | { art: 'ruhe'; an: boolean };

/** `fremd`: Ein anderes Fenster hat die Fabrik offen. `neuer`/`kaputt`: Der Stand ließ sich nicht lesen und bleibt unberührt. */
export type Hinweis = 'fremd' | 'neuer' | 'kaputt' | 'speicher';

export type VomWerk =
  | { art: 'bau'; bau: Bau }
  | { art: 'lauf'; lauf: Lauf }
  | { art: 'uhr'; takt: number }
  | { art: 'puls'; puls: Puls }
  /** Der letzte Umbau ging nicht, mit Grund für die Anzeige. */
  | { art: 'abgelehnt'; grund: string }
  | { art: 'gesichert'; takt: number }
  | { art: 'stufe'; stufe: StufenStand }
  /** Was beim Tragen geschah, für die Anzeige. */
  | { art: 'meldung'; text: string }
  | { art: 'hinweis'; hinweis: Hinweis };
