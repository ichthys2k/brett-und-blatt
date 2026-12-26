/**
 * Die Aufträge als Daten. Nummern der festen Gebäude: 1, 2, … in der Reihenfolge von `fixed`.
 * `solutions` sind die Musterlösungen der Ergebniskarte; der Bot baut eine davon Zug für Zug nach.
 */
import { WARE, type BuildingKey, type WareKey } from '@brett-und-blatt/fabrik';
import type { BuildMove } from './rules';
import { SOLUTIONS } from './solutions';

export const WIDTH = 8;
export const HEIGHT = 10;
export const cellAt = (x: number, y: number): number => y * WIDTH + x;

export interface FixedBuilding {
  part: BuildingKey;
  at: number;
  /** Nur Ziele: Welche Ware zählt. */
  filter?: number;
}

export interface Goal {
  /** Nummer des festen Ziels. */
  target: number;
  ware: number;
  perMinute: number;
}

export interface Puzzle {
  id: string;
  name: string;
  task: string;
  fixed: readonly FixedBuilding[];
  blocked: readonly number[];
  /** Was man selbst setzen darf (Bahnen und Brücken gehen immer). */
  parts: readonly BuildingKey[];
  goals: readonly Goal[];
  /** Drei geprüfte Musterlösungen: einfach, gut, sehr knapp. */
  solutions: readonly (readonly BuildMove[])[];
}

const source = (part: BuildingKey, x: number, y: number): FixedBuilding => ({ part, at: cellAt(x, y) });
const target = (ware: WareKey, x: number, y: number): FixedBuilding => ({ part: 'target', at: cellAt(x, y), filter: WARE[ware] });
const row = (y: number, from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => cellAt(from + i, y));

export const PUZZLES: readonly Puzzle[] = [
  {
    id: 'first-belt',
    name: 'Erste Bahn',
    task: 'Bring 30 Korn je Minute zum Müller.',
    fixed: [source('field', 0, 0), target('grain', 6, 8)],
    blocked: [...row(3, 0, 4), ...row(6, 3, 7)],
    parts: [],
    goals: [{ target: 2, ware: WARE.grain, perMinute: 30 }],
    solutions: SOLUTIONS['first-belt'],
  },
  {
    id: 'first-mutschel',
    name: 'Mahlen und Backen',
    task: 'Backe 6 Mutscheln je Minute.',
    fixed: [source('field', 0, 0), source('well', 6, 0), source('woodlot', 0, 8), target('mutschel', 6, 8)],
    blocked: [],
    parts: ['mill', 'kneading-room', 'oven'],
    goals: [{ target: 4, ware: WARE.mutschel, perMinute: 6 }],
    solutions: SOLUTIONS['first-mutschel'],
  },
  {
    id: 'split-and-cross',
    name: 'Teilen und Kreuzen',
    task: 'Ein Holzplatz für beide: 12 Bretter und 6 Holz je Minute. Der Müller will außerdem 30 Korn.',
    fixed: [source('woodlot', 0, 0), source('field', 6, 0), target('grain', 0, 8), target('board', 6, 8), target('wood', 6, 4)],
    // Vom Holzplatz führt nur eine Bahn weg. Sonst ginge es mit zwei Bahnen auch ohne Weiche.
    blocked: [cellAt(2, 0), cellAt(2, 1), cellAt(0, 2)],
    parts: ['sawmill', 'splitter', 'merger'],
    goals: [
      { target: 3, ware: WARE.grain, perMinute: 30 },
      { target: 4, ware: WARE.board, perMinute: 12 },
      { target: 5, ware: WARE.wood, perMinute: 6 },
    ],
    solutions: SOLUTIONS['split-and-cross'],
  },
];

export const puzzleOf = (id: string): Puzzle => PUZZLES.find((p) => p.id === id) ?? PUZZLES[0]!;
