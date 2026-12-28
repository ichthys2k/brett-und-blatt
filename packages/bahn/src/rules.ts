/**
 * Regeln und Preise je Streckenart. Alle Zahlen sind Startwerte, noch von niemandem erspielt. Waren heißen wie im Techbaum;
 * ein Teil davon (Schotter, Schwelle, Schiene, Quader) kommt erst mit dem neuen Rechenkern in den Katalog der Fabrik.
 */
import type { TrackKind } from './track';

export type Price = Readonly<Record<string, number>>;

export interface TrackRules {
  name: string;
  /** Größte Steigung in Promille. */
  grade: number;
  /** Größte Steigung mit Zahnstange; `null` = keine Zahnstange. */
  rackGrade: number | null;
  /** Kleinster Bogenhalbmesser in Zentimetern. */
  radius: number;
  /** Je 10 m Strecke. */
  way: Price;
  /** Zusätzlich je 10 m Zahnstange. */
  rack: Price;
  /** Je 10 m Brücke. */
  deck: Price;
  /** Brückenpfeiler: je 10 m² (Länge × Höhe über Grund). */
  pier: Price;
  /** Stützmauer: je 10 m² Mauerfläche. */
  wall: Price;
}

export const TRACK_RULES: Readonly<Record<TrackKind, TrackRules>> = {
  path: {
    name: 'Karrenweg', grade: 120, rackGrade: null, radius: 600,
    way: { limestone: 2 }, rack: {}, deck: { board: 30 }, pier: { wood: 4 }, wall: { limestone: 8 },
  },
  wood: {
    name: 'Holzgleis', grade: 60, rackGrade: null, radius: 1_200,
    way: { board: 8 }, rack: {}, deck: { board: 40 }, pier: { wood: 5 }, wall: { limestone: 8 },
  },
  rail: {
    name: 'Eisenbahn', grade: 40, rackGrade: 150, radius: 4_000,
    way: { rail: 2, sleeper: 5, gravel: 8 }, rack: { rail: 1, 'iron-gear': 1 }, deck: { ashlar: 40 }, pier: { ashlar: 5 }, wall: { ashlar: 5 },
  },
};

/**
 * Halbe Breite des ebenen Planums. Sie muss die Diagonale eines Rasterfelds (283 cm) erreichen, sonst läge das Netz unter dem
 * Gleis nicht auf Gleishöhe.
 */
export const HALF_WIDTH = 300;
/** Höchster Damm und tiefster Einschnitt; darüber braucht es eine Brücke oder einen anderen Weg (Tunnel gibt es nicht). */
export const MAX_EARTH = 1_500;
export const MAX_BRIDGE = 3_000;
/** Böschung im gewachsenen Fels, der sonst senkrecht stehen bliebe (Zentimeter Höhe je 2 m). */
export const ROCK_STEP = 500;
/** Stoff, aus dem Dämme geschüttet werden (Erde). */
export const FILL_MATERIAL = 1;
