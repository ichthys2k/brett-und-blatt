/**
 * Ein Anliegen ist ein Auftrag der Leute im Aufbauspiel: Jemand möchte einen Brunnen, einen Teich, eine Terrasse. Alles hier sind
 * Daten. Ob es fertig ist, liest `check.ts` allein aus dem Gelände, den Bäumen und den gebrachten Waren; wie jemand dorthin kommt,
 * ist frei. (Die `errand`-Aufträge der Stadt in `packages/quests` sind etwas anderes, daher der eigene Name.)
 *
 * Punkte `[x, y]` sind Rasterpunkte des Geländes (2 m) ab der Ecke des Platzes. Am geneigten Platz geht es mit wachsendem `y` bergab.
 */
import type { WareKey } from '@brett-und-blatt/fabrik';
import type { Cm, Species } from '@brett-und-blatt/gelaende';

export type Point = readonly [x: number, y: number];
/** Rechteck von Punkt bis Punkt, beide zählen mit. */
export type Area = readonly [from: Point, to: Point];
export type Goods = Readonly<Partial<Record<WareKey, number>>>;
export type MaterialKey = 'soil' | 'clay' | 'river-sand' | 'limestone';

export type Need =
  /** Alle Punkte liegen höchstens `slack` auseinander. */
  | { kind: 'flat'; area: Area; slack: Cm }
  /** Mindestens `cells` zusammenhängende Punkte liegen `depth` tiefer als früher. */
  | { kind: 'pit'; area: Area; depth: Cm; cells: number }
  /** Mindestens `cells` zusammenhängende Punkte liegen `height` höher als früher. */
  | { kind: 'mound'; area: Area; height: Cm; cells: number }
  /** Eine Rinne, überall `depth` tief, in der Wasser von `from` nach `to` läuft: nie bergauf und nirgends seitlich hinaus. */
  | { kind: 'flow'; from: Point; to: Point; depth: Cm }
  /** Wasser steht an `cells` zusammenhängenden Punkten um `at` mindestens `depth` tief. `lining`: Der ganze Grund ist aus diesem Stoff. */
  | { kind: 'pool'; at: Point; depth: Cm; cells: number; lining?: MaterialKey }
  /** Ein Weg vom einen zum anderen Punkt, der je Rasterschritt (2 m) höchstens `step` steigt oder fällt. */
  | { kind: 'way'; from: Point; to: Point; step: Cm }
  /** Oben liegt überall dieser Stoff. */
  | { kind: 'cover'; area: Area; material: MaterialKey }
  /** So viele Bäume wachsen dort; auch Setzlinge zählen, Stümpfe nicht. */
  | { kind: 'trees'; area: Area; count: number; species?: Species['key'] }
  /** Waren bringen. Sie werden verbaut und kommen nicht zurück. */
  | { kind: 'goods'; goods: Goods };

export interface Job {
  /** Fest für immer, steht später in Spielständen. */
  id: string;
  /** Kapitel 1 bis 8 aus dem Techbaum: Alle Waren gibt es spätestens dann. */
  chapter: number;
  title: string;
  /** Wer fragt. */
  giver: string;
  /** Was für ein Platz, als kurzer Ort („Am Hang“). Der genaue Ort in der Welt steht hier nicht. */
  place: string;
  /** Worum es geht und warum. Wird vorgelesen. */
  task: string;
  /** Zwei Hilfestufen: erst ein Gedanke, dann deutlicher. Wird vorgelesen. */
  hints: readonly [string, string];
  /** Satz, wenn alles stimmt. Wird vorgelesen. */
  done: string;
  /** Was danach in der Welt steht, für das spätere Modell. */
  leaves: string;
  /** Größe des Platzes in Rasterpunkten, höchstens 24 × 24. */
  size: Point;
  /** So stark fällt der Platz etwa je Rasterschritt nach `y`, in Zentimetern. Danach sucht man ihn in der Welt aus. */
  fall: Cm;
  needs: readonly Need[];
}
