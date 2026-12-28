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
  /** Darf ohne jeden Bau dem Gelände folgen. */
  ground: boolean;
  /** Höchste Brücke in Zentimetern über Grund. */
  bridgeHeight: number;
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
  trail: {
    name: 'Erdweg', grade: 250, rackGrade: null, radius: 200, ground: true, bridgeHeight: 600,
    way: {}, rack: {}, deck: { board: 10 }, pier: { wood: 2 }, wall: { limestone: 8 },
  },
  path: {
    name: 'Schotterweg', grade: 120, rackGrade: null, radius: 600, ground: false, bridgeHeight: 1_200,
    way: { limestone: 2 }, rack: {}, deck: { board: 30 }, pier: { wood: 4 }, wall: { limestone: 8 },
  },
  road: {
    name: 'Pflasterstraße', grade: 100, rackGrade: null, radius: 800, ground: false, bridgeHeight: 2_000,
    way: { limestone: 6, gravel: 8 }, rack: {}, deck: { ashlar: 30 }, pier: { ashlar: 4 }, wall: { limestone: 8 },
  },
  wood: {
    name: 'Holzgleis', grade: 60, rackGrade: null, radius: 1_200, ground: false, bridgeHeight: 1_500,
    way: { board: 8 }, rack: {}, deck: { board: 40 }, pier: { wood: 5 }, wall: { limestone: 8 },
  },
  rail: {
    name: 'Eisenbahn', grade: 40, rackGrade: 150, radius: 4_000, ground: false, bridgeHeight: 3_000,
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
/** Größte Stufe, wo ein Weg auf dem Gelände an Erdbau, Mauer oder Brücke anschließt. */
export const MAX_STEP = 50;
/** Über diese Länge wird die Steigung eines Wegs auf dem Gelände gemessen, damit ein einzelner Buckel nicht zählt. */
export const GRADE_SPAN = 400;
/** Böschung im gewachsenen Fels, der sonst senkrecht stehen bliebe (Zentimeter Höhe je 2 m). */
export const ROCK_STEP = 500;
/** Stoff, aus dem Dämme geschüttet werden (Erde). */
export const FILL_MATERIAL = 1;
