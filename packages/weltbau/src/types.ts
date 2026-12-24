import type { Stimmung, Wirkung } from './atmosphaere';
import type { Flaeche } from './flaechen';
import type { GelaendeDoc } from './gelaende';
import type { Wesen } from './wesen';
import type { WeltAuftrag } from './auftraege';
import type { KenneyPlacement, KenneyRotY, KenneyVec3 } from '@brett-und-blatt/kenney3d/light';

/*
 * Welt-Editor (#2116): Das Änderungsdokument `WeltBau v1` liegt über dem erzeugten Ergebnis einer Welt (Teile + Blocker).
 * Die Welt bleibt Code; gespeichert wird nur, was sich geändert hat. Längen in Metern, y nach oben.
 */

/** Ein Teil der erzeugten Welt (strukturell wie `WeltTeil` der Welten). */
export interface BasisTeil extends KenneyPlacement {
  from: string;
  solid?: boolean;
  /** Höhe für die Kennung, falls sie nicht `pos[1]` ist. */
  kennungY?: number;
  /** Unter Wasser: nur zeichnen, wenn das Dokument das Teil verändert. */
  versunken?: boolean;
}

/** Achsparalleler Blocker im Grundriss (strukturell wie `Blocker` der Welten). */
export interface BasisBlocker {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  from: string;
}

export type Skala = number | KenneyVec3;

/** Ein neues Teil im Dokument. */
export interface BauTeil {
  id: string;
  kit: string;
  model: string;
  pos: KenneyVec3;
  rotY: KenneyRotY;
  scale?: Skala;
  solid?: boolean;
  /** Kennung einer Gruppe in `gruppen` (Haus, Vorlage). */
  gruppe?: string;
}

/** Änderung an einem erzeugten Teil (oder an einem neuen, wenn dessen Kennung gemeint ist): nur gesetzte Felder gelten. */
export interface BewegtTeil {
  id: string;
  pos?: KenneyVec3;
  rotY?: KenneyRotY;
  kit?: string;
  model?: string;
  scale?: Skala;
  solid?: boolean;
}

export interface BauGruppe {
  id: string;
  name: string;
  teile: string[];
}

export interface WeltBau {
  v: 1;
  welt: string;
  /** Generator-Version der Welt (Seed); bei Abweichung zeigt die Oberfläche einen Hinweis. */
  basis: string;
  neu: BauTeil[];
  weg: string[];
  bewegt: BewegtTeil[];
  gruppen: BauGruppe[];
  /** Terraforming: Änderungen am Gelände (optional, ältere Dokumente haben es nicht). */
  gelaende?: GelaendeDoc;
  /** Gemalte Gebiete (Pflanzen, Felder, Steine); daraus werden die Teile gerechnet. */
  flaechen?: Flaeche[];
  /**
   * Stand des Bodens, für den `alt` berechnet ist (2 = schwimmbare Echaz, #2249). Fehlt er beim Lesen, ist das
   * Dokument älter, und `lesen` berechnet `alt` einmal (`grund.ts`).
   */
  grund?: 2;
  /** Zellen mit Bestandsschutz: Dort bleibt der alte Boden. */
  alt?: [number, number][];
  /**
   * Zweite Stufe, Klimakranz: `kranz` = 1, wenn `altKranz` berechnet ist; fehlt es beim Lesen, stammt das Dokument von davor.
   * Eigenes Feld statt `grund: 3`, damit ein älterer Client den bisherigen Schutz (`grund: 2`) weiter versteht.
   */
  kranz?: 1;
  /** Zellen (8 m), an denen der Boden von vor dem Klimakranz bleibt. */
  altKranz?: [number, number][];
  /** Tageszeit und Wetter der ganzen Stadt; fehlt = heller, klarer Tag. */
  stimmung?: Stimmung;
  /** Gesetzte Wirkungen (Punkt mit Radius): Wetter am Ort, Teilchen, Licht, Klänge. */
  wirkungen?: Wirkung[];
  /** Bewohner und Tiere: je ein Revier; die Bewegung wird daraus gerechnet. */
  wesen?: Wesen[];
  /** Aufträge mit ihren Stationen. */
  auftraege?: WeltAuftrag[];
  /** Nur beim gemeinsamen Bauen (nie gespeichert): Vorsilbe neuer Kennungen, damit sich zwei Personen nicht in die Quere kommen. */
  praefix?: string;
}

/** Teil ohne Kennung, wie es Werkzeuge erzeugen (Hausbau, Vorlagen, Stempel). */
export type TeilSpec = Omit<BauTeil, 'id' | 'gruppe'>;

/** Ein Teil der bearbeiteten Welt samt Kennung (für Antippen, Auswahl und Zeichnen). */
export interface AufgeloestesTeil extends BasisTeil {
  id: string;
  /** true, wenn das Teil aus dem Dokument stammt (nicht aus dem Generator). */
  neuImDokument: boolean;
  gruppe?: string;
}

export interface Angewendet {
  teile: AufgeloestesTeil[];
  blocker: BasisBlocker[];
  /** Kennungen aus `weg`/`bewegt`/`gruppen`, die es in der Welt nicht mehr gibt. */
  verwaist: string[];
}

export const LIMITS = {
  neu: 3000,
  weg: 30000,
  bewegt: 3000,
  gruppen: 300,
  /** Gebietszellen (je 16 m²). */
  flaechen: 2500,
  gruppeTeile: 400,
  radius: 1400,
  zeichen: 600_000,
  /** Zusätzlich für den Bestandsschutz (`ALT_MAX` Zellen zu je höchstens 12 Zeichen). */
  altZeichen: 150_000,
  scaleMin: 0.05,
  scaleMax: 60,
  yMin: -25,
  yMax: 200,
} as const;

export function leeresBau(welt: string, basis: string): WeltBau {
  return { v: 1, welt, basis, grund: 2, kranz: 1, neu: [], weg: [], bewegt: [], gruppen: [] };
}

export function istLeer(doc: WeltBau): boolean {
  return doc.neu.length === 0 && doc.weg.length === 0 && doc.bewegt.length === 0 && doc.gelaende === undefined && (doc.flaechen?.length ?? 0) === 0 && doc.stimmung === undefined && (doc.wirkungen?.length ?? 0) === 0 && (doc.wesen?.length ?? 0) === 0 && (doc.auftraege?.length ?? 0) === 0;
}
