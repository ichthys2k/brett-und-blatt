/**
 * Ein Tüftelrätsel ist eine kaputte oder halbfertige Anlage auf abgestecktem Platz. Alles hier sind Daten; gerechnet wird mit
 * dem Fabrikkern (`play.ts`), geprüft mit `check.ts`. Felder sind `[x, y]`, `(0, 0)` liegt oben links.
 */
import type { BuildingKey, Dir, WareKey } from '@brett-und-blatt/fabrik';

export type Point = readonly [x: number, y: number];

/** Ein Handgriff der spielenden Person oder ein Teil der Ausgangslage. */
export type Action =
  /** Förderband entlang der Wegpunkte. `end`: Richtung des letzten Felds (0 Osten, 1 Süden, 2 Westen, 3 Norden). */
  | { do: 'belt'; path: readonly Point[]; end?: Dir; bridge?: true }
  /** `at` ist die linke obere Ecke. Weichen und Zusammenführungen dürfen auf ein liegendes Band. */
  | { do: 'place'; part: BuildingKey; at: Point; recipe?: WareKey; filter?: WareKey }
  /** Räumt die Felder: Bänder und jedes berührte Gebäude. */
  | { do: 'remove'; cells: readonly Point[] }
  /** Gräbt oder schüttet ein Rechteck auf `level` (Einheiten wie in `levels`). */
  | { do: 'dig'; from: Point; to?: Point; level: number };

export interface Fixed {
  part: BuildingKey;
  at: Point;
  recipe?: WareKey;
  filter?: WareKey;
}

export interface Goal {
  /** Nummer in `fixed`: ein `target`. */
  target: number;
  ware: WareKey;
  /** So viele Waren müssen in jedem Zeitfenster ankommen. */
  amount: number;
  /** Länge des Fensters in Minuten, ohne Angabe 1. */
  every?: number;
}

export interface Riddle {
  id: string;
  /** Kapitel 1 bis 8 aus dem Techbaum: Alles im Rätsel gibt es spätestens dann. */
  chapter: number;
  title: string;
  /** Wo in der Welt, als kurzer Ort („Am Mühlbach“). */
  place: string;
  /** Was los ist und was erreicht werden soll. Wird vorgelesen. */
  task: string;
  /** Zwei Hilfestufen: erst ein Gedanke, dann deutlicher. Wird vorgelesen. */
  hints: readonly [string, string];
  /** Satz nach dem Lösen. Wird vorgelesen. */
  done: string;
  /**
   * Der Platz, eine Zeile je Reihe: `.` frei, `#` Fels oder Mauer, `~` Bach (nichts darauf, gibt Wasser an Gräben).
   * Höchstens 32 × 32.
   */
  map: readonly string[];
  /** Höhen je Feld als Ziffern 0–9 und a–z, eine Einheit ist `LEVEL_CM`. Ohne Angabe eben. */
  levels?: readonly string[];
  /** Wasser aus allen Bachfeldern zusammen. */
  flow?: number;
  /** Auf der Alb: Windräder drehen sich überall. */
  windy?: true;
  goals: readonly Goal[];
  /** Feste Gebäude, sie lassen sich nicht abreißen. */
  fixed: readonly Fixed[];
  /** Die halbfertige oder kaputte Ausgangslage, lässt sich abreißen. */
  broken?: readonly Action[];
  /** So viele Teile liegen bereit (Gebäude, Weichen, Wellen, Gräben …). Bänder sind frei, wenn `belts` fehlt. */
  parts: Readonly<Partial<Record<BuildingKey, number>>>;
  /** Höchstzahl neuer Bandfelder. */
  belts?: number;
  /** Hier darf gegraben und geschüttet werden, je Rechteck `[von, bis]`. */
  dig?: readonly (readonly [Point, Point])[];
  /** Mindestens zwei verschiedene Wege, die erste ist die naheliegende. */
  solutions: readonly (readonly Action[])[];
}
