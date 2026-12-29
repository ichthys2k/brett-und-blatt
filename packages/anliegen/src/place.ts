/** Der Platz eines Anliegens in der Welt: rechnet Punkte des Auftrags in Rasterpunkte um und liest das Gelände dort. */
import type { Cm, HeightField, Tree } from '@brett-und-blatt/gelaende';
import type { Area, Goods, Point } from './types';

/** Ecke `(i, j)` und Drehung in Vierteln: So liegt der Platz auch an einem Hang richtig, der nach Westen fällt. */
export interface Spot { i: number; j: number; turn: 0 | 1 | 2 | 3 }

/** Was die Prüfung von der Welt wissen muss. Sie liest nur. */
export interface Scene {
  field: Pick<HeightField, 'cm' | 'surface'>;
  /** Festgeschriebene Höhe vor dem ersten Stich. */
  ground(i: number, j: number): Cm;
  /** Wuchs am Punkt, `null` = keiner. */
  tree(i: number, j: number): Pick<Tree, 'species' | 'stage'> | null;
  /** Bisher für dieses Anliegen gebracht. */
  brought: Goods;
}

export function toWorld({ i, j, turn }: Spot, [x, y]: Point): { i: number; j: number } {
  if (turn === 0) return { i: i + x, j: j + y };
  if (turn === 1) return { i: i - y, j: j + x };
  if (turn === 2) return { i: i - x, j: j - y };
  return { i: i + y, j: j - x };
}

export function pointsOf([[x0, y0], [x1, y1]]: Area): Point[] {
  const out: Point[] = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.push([x, y]);
  return out;
}
