/*
 * Nebenwelten von Mutschelbach (#2258, Etappe 10 der Tier-Biome): kleine eigene Szenen hinter einem Tor, nicht Teil des
 * großen Geländes. Jede liegt weit östlich der Stadt (x = 3600) und damit außerhalb dessen, was Geräte mit altem Stand
 * als Lage annehmen (±3200 m, `WORLD_NET_RADIUS`): Sie sehen Reisende am Tor warten statt an falscher Stelle. In welcher
 * Szene jemand ist, folgt allein aus der Lage. Ebener Boden bei y = 0; nichts wird gespeichert. Rein, ohne three und DOM.
 */
import type { Landschaft, Wirkung, ZierWesen } from '@brett-und-blatt/weltbau';
import type { BiomTeil } from '../biome';
import type { Schild } from '../schilder';
import type { Blocker } from '../spec';

/** `stube`: die Räume hinter den Haustüren (`stuben.ts`), viele Szenen unter einer Kennung. */
export type NebenweltId = 'hoehlen' | 'miniatur' | 'stube';
/** Die Szenen hinter einem Tor. */
export type TorWeltId = Exclude<NebenweltId, 'stube'>;

/** Ein leuchtendes oder kleines Ding, das die Bühne selbst zeichnet (instanziert). */
export interface Kleinding {
  x: number;
  y: number;
  z: number;
  /** Größe als Faktor auf die Grundform. */
  s: number;
  farbe: string;
}

/** Eine Kreisbahn für fliegende oder krabbelnde Tiere aus Grundformen; die Lage folgt allein aus der Uhr. */
export interface Bahn {
  x: number;
  z: number;
  /** Höhe über dem Boden. */
  y: number;
  r: number;
  /** Umläufe je Sekunde; negativ: andersherum. */
  tempo: number;
  phase: number;
}

export interface Nebenwelt {
  id: NebenweltId;
  name: string;
  /** Mitte in Metern. */
  mitte: readonly [number, number];
  /** Halbe Kantenlänge, in der man sich bewegen darf. */
  halb: number;
  /** Ankunft hinter dem Tor und Kamerawinkel (`yaw` zeigt von der Figur zur Kamera). */
  ankunft: readonly [number, number, number];
  /** Rücktor (Mitte), dort erscheint „Hinausgehen“. */
  ausgang: readonly [number, number];
  /** Stelle und Kamerawinkel draußen, wenn kein Tor zurückführt. */
  zurueck?: readonly [number, number, number];
  /** Nummer des Hauses, dessen Stube das ist. */
  stube?: number;
  /** Höhe der Höhlendecke; fehlt unter freiem Himmel. */
  decke?: number;
  landschaft: Landschaft;
  /** Bodenfarbe. */
  boden: string;
  teile: BiomTeil[];
  blocker: Blocker[];
  wirkungen: Wirkung[];
  wesen: ZierWesen[];
  schilder: Schild[];
  /** Benannte Plätze für die Ortsanzeige und die Karte. */
  orte: readonly { id: string; name: string; x: number; z: number; r: number }[];
  /** Ein Ding, das in ein eigenes Spiel führt (#2259): „Benutzen“ in Reichweite `r`; `ankunft` ist der Platz daneben für den Rückweg. */
  spiel?: { id: string; x: number; z: number; r: number; ankunft: readonly [number, number]; titel: string; text: string; knopf: string };
  /** Flache Wasserflächen (nur Farbe, man watet hindurch). */
  wasser: readonly { x: number; z: number; r: number; farbe: string }[];
  kristalle: readonly Kleinding[];
  /** Leuchtpilze (Höhle). */
  glimmen: readonly Kleinding[];
  /** Tropfsteine an der Decke. */
  zapfen: readonly Kleinding[];
  /** Tautropfen (Miniaturwelt). */
  tropfen: readonly Kleinding[];
  fledermaeuse: readonly Bahn[];
  kaefer: readonly Bahn[];
  libellen: readonly Bahn[];
  /** Geschlossener Weg der Ameisen und ihre Zahl. */
  ameisen?: { weg: readonly (readonly [number, number])[]; zahl: number };
  /** Farbige Punktlichter (höchstens zwei je Szene, für die Brille). */
  lichter: readonly { x: number; y: number; z: number; farbe: string; weite: number; stark: number }[];
}
