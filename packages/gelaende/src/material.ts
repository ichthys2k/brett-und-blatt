/**
 * Stoffe des Geländes. Nummern werden nie neu vergeben oder umsortiert, Neues kommt hinten an; 0 heißt „nichts“.
 */
import type { Cm } from './grid';

export type MaterialId = number;

/** Bei jeder Änderung an Stoffen oder Böschungen erhöhen. */
export const MATERIAL_VERSION = 2;

export interface Material {
  id: MaterialId;
  key: string;
  name: string;
  /** Schlüssel der Ware, die beim Abbau entsteht; `null` = Abraum ohne eigenen Nutzen. */
  ware: string | null;
  /** Locker: größter Höhenunterschied zum geraden Nachbarn (2 m) in Zentimetern, bevor es rutscht. */
  looseStep: Cm;
  /** Gewachsen: ebenso; `null` = bleibt senkrecht stehen. */
  firmStep: Cm | null;
  /** Grabkraft je Zentimeter gewachsenen Bodens; Lockeres kostet immer 1. */
  hardness: number;
}

/**
 * Obergrenze für `looseStep`. Auf jedem Dreieck des Netzes bleibt die Steigung damit unter 45°, auch wenn es in beide
 * Richtungen zugleich ansteigt (141 · √2 < 200). Lockeres Gelände ist also immer begehbar.
 */
export const LOOSE_STEP_MAX: Cm = 141;

/** Böschungen und Grabkraft sind Startwerte (Sand, Lehm und Fels aus der Abbau-Probe), nicht erprobt. */
export const MATERIALS: readonly Material[] = [
  { id: 1, key: 'soil', name: 'Erde', ware: null, looseStep: 125, firmStep: 300, hardness: 1 },
  { id: 2, key: 'clay', name: 'Lehm', ware: 'clay', looseStep: 140, firmStep: 400, hardness: 2 },
  { id: 3, key: 'river-sand', name: 'Flusssand', ware: 'river-sand', looseStep: 115, firmStep: 115, hardness: 1 },
  { id: 4, key: 'limestone', name: 'Kalkstein', ware: 'limestone', looseStep: 135, firmStep: null, hardness: 4 },
  { id: 5, key: 'oil-shale', name: 'Ölschiefer', ware: 'oil-shale', looseStep: 130, firmStep: null, hardness: 3 },
  { id: 6, key: 'bog-iron', name: 'Bohnerz', ware: 'bog-iron', looseStep: 130, firmStep: null, hardness: 4 },
  { id: 7, key: 'quartz-sand', name: 'Quarzsand', ware: 'quartz-sand', looseStep: 110, firmStep: 110, hardness: 1 },
  { id: 8, key: 'copper-ore', name: 'Kupfererz', ware: 'copper-ore', looseStep: 130, firmStep: null, hardness: 4 },
  { id: 9, key: 'salt', name: 'Salz', ware: 'salt', looseStep: 130, firmStep: null, hardness: 3 },
];

const BY_ID = new Map(MATERIALS.map((m) => [m.id, m]));

export function materialOf(id: MaterialId): Material {
  const m = BY_ID.get(id);
  if (!m) throw new Error(`Unbekannter Stoff ${id}`);
  return m;
}
export const isMaterial = (id: unknown): id is MaterialId => typeof id === 'number' && BY_ID.has(id);

/** Erlaubter Höhenunterschied zum schrägen Nachbarn (2 · √2 m), abgerundet und ohne Kommazahl gerechnet. */
export const diagonalStep = (step: Cm): Cm => Math.floor((step * 1414) / 1000);
