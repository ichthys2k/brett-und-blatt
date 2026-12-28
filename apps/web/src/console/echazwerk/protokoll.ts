/*
 * Echazwerk (A1, #2577): Nachrichten zwischen Oberfläche und Arbeitsfaden. Rein, ohne DOM und three.
 * Der Bau reist nur nach einem Umbau, die Waren höchstens zehnmal je Sekunde und nur für sichtbare Stücke.
 */

import type { Fold } from '@brett-und-blatt/fabrik';
import type { HelferTeil } from './bauplan';
import type { Zug } from './zug';

/** Kantenlänge eines Stücks in Feldern, wie im Speicherformat des Kerns. */
export const STUECK = 16;

/** `echazwerk`: Platz 1, die Vorführfabrik des Geräts. `platz2` und `platz3` beginnen mit leerer Wiese. `stufe`: die Spielstufen, eigener Stand. `gross`: voller Werkort zum Messen, wird nie gesichert. */
export type Platz = 'echazwerk' | 'platz2' | 'platz3' | 'stufe' | 'gross';

/** Die drei Speicherplätze der freien Fabrik. Platz 1 ist der Stand, den es vorher schon gab. */
export const PLAETZE = ['echazwerk', 'platz2', 'platz3'] as const satisfies readonly Platz[];
export type Speicherplatz = (typeof PLAETZE)[number];
export const platzName = (platz: Speicherplatz): string => `Platz ${PLAETZE.indexOf(platz) + 1}`;

/** Was in der Abwesenheit geschah. */
export interface Rueckkehr {
  /** So lange war niemand da, in Millisekunden. */
  ms: number;
  geliefert: number;
  /** Lager, die jetzt voll sind. */
  volleLager: number;
  /** Mindestens ein Teil der Fabrik ist geschätzt. */
  geschaetzt: boolean;
  /** Nur in der Stufe: Das Ziel ist noch nicht erreicht. */
  zielOffen: boolean;
}

/** Was man selbst trägt. */
export interface Hand {
  ware: number;
  n: number;
}

/** Der Esel holt an einem Haus und bringt zum anderen. Im Stand sind `von` und `nach` Kennungen, in der Anzeige Felder. */
export interface Esel {
  von: number;
  nach: number;
  phase: 'holen' | 'bringen' | 'rast' | 'zurueck';
  /** Beginn und Ende des Wegs oder der Rast in Takten. */
  seit: number;
  bis: number;
  ware: number;
  n: number;
}

/** Stand der Spielstufen, neben der Fabrik. */
export interface StufenStand {
  epoche: number;
  hand: Hand | null;
  /** Selbst gebrachte Zutaten. */
  korn: number;
  mehl: number;
  /** Am Ziel angekommen in der letzten Spielminute, je Ziel der Stufe; beim Neuaufbau alles, was je ankam. */
  raten: number[];
  geschafft: boolean;
  /** Ab Stufe 6: Hier wurde schon einmal gefaltet, und eine schnelle Bahn liegt. */
  gefaltet: boolean;
  schnell: boolean;
  /** Verbindungen über Bahnen als `von>nach` mit Gebäudeschlüsseln. */
  verbunden: string[];
  /** Je Verbindungsart, wie viele verschiedene Häuser links und rechts daran hängen. */
  getrennt: Record<string, [number, number]>;
  /** Vorrat für Werkstätten. */
  bretter: number;
  /** Felder der Werkstätten mit Wasserkraft. */
  angetrieben: number[];
  esel: Esel | null;
  /** Ab Stufe 4. `raten` je Eintrag von `ZUENFTE`, `gemischt`: Eine Sortierweiche trennt zwei Waren. */
  /** Häuser, die der Bauhelfer noch bauen will. */
  helfer?: HelferTeil[];
  zunft?: { rot: boolean; siegel: string[]; wahl: string | null; raten: number[]; gemischt: boolean };
  /** Der angezeigte Werkort. `bretter`, `angetrieben` und `helfer` gelten für ihn. */
  ort: number;
  /** Ab Stufe 7: beide Werkorte und die Güterbahn. */
  stadt?: StadtStand;
}

export interface OrtStand {
  ort: number;
  /** Verbindungen und Häuser wie oben, je Ort. */
  verbunden: string[];
  getrennt: Record<string, [number, number]>;
  typen: number[];
  /** Waren, die Werkhöfe hier ausgeben. */
  hoefe: number[];
  bestand: number[];
  /** Was die Güterbahn von hier zum anderen Ort bringt, -1: nichts. */
  ware: number;
}

export interface StadtStand {
  /** Aus Eningen angekommen (Wolle, Garn, Tuch). */
  fracht: number;
  orte: OrtStand[];
  /** Fahrende Züge, `leer` auf dem Rückweg. `ab` und `an` in Takten. */
  zuege: { von: number; nach: number; ware: number; load: number; leer: boolean; wartet: boolean; ab: number; an: number }[];
}

export interface GebaeudeBau {
  id: number;
  type: number;
  /** Feld oben links. */
  at: number;
  /** Gewählte Ware, sonst -1. */
  filter: number;
  /** Nur bei gefalteten Häusern: was darin steckt, ohne ruhende Waren. */
  fold?: Fold;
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
  /** Kennung des Werkorts. */
  ort: number;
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
  /** Gefaltete Häuser, die warten, weil ein Produkt nicht abfließt. */
  voll: number[];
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
  /** Ab Stufe 2: Bretter am Sägebock, Weg des Esels, nächste Stufe. */
  | { art: 'saege' }
  | { art: 'esel'; von: number; nach: number }
  | { art: 'weiter' }
  /** Ab Stufe 7: an den anderen Werkort, und was die Güterbahn von hier mitnimmt (-1: nichts). */
  | { art: 'ort'; ort: number }
  | { art: 'gueter'; ware: number }
  /** Ab Stufe 4: Diesem Zunftauftrag soll die Anleitung helfen. */
  | { art: 'zunft'; key: string | null }
  /** Der Bauhelfer soll nicht weiter warten. */
  | { art: 'abbestellen' }
  /** Leer anfangen; räumt Platz oder Stufe ab. */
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
  | { art: 'rueckkehr'; rueckkehr: Rueckkehr }
  | { art: 'hinweis'; hinweis: Hinweis | null };
