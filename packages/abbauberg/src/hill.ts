/**
 * Ein gemeinsamer Abbauberg als Daten: ein Hügel, der auf dem Grundgelände steht. Er gehört zur Schicht `shared`, nicht zur
 * Landschaft. Abgetragen wird nur der Hügel; auf dem Grundgelände darunter ist Schluss.
 */
import { TILE_CELLS, HEIGHT_MIN, UNITS_PER_WARE, freezeGround, toCm, type Cm, type FrozenGround, type MaterialId, type Region, type Strata } from '@brett-und-blatt/gelaende';

export interface MineSpec {
  /** Feste Kennung, zugleich die des Gebiets. */
  id: string;
  name: string;
  /** Erste Kachel; ein Berg belegt `MINE_TILES` × `MINE_TILES`. */
  tx: number;
  tz: number;
  /** Gestein unter dem Oberboden. */
  rock: MaterialId;
}

export const MINE_TILES = 3;
/** Zusammen rund 360.000 Waren je Berg (Masterplan). Startwerte. */
const RADIUS = 46;
const TOP: Cm = 4_060;
const SOIL: Cm = 60;
const SOIL_ID: MaterialId = 1;

/** Fassung von Form und Gestein der Berge. Jede Änderung erhöht sie; der Server legt die Berge dann neu an. */
export const MINE_VERSION = 1;

export const mineRegion = ({ id, tx, tz }: MineSpec): Region => ({ id, layer: 'shared', owner: '', tx, tz, tw: MINE_TILES, th: MINE_TILES });

const WIDTH = MINE_TILES * TILE_CELLS;

/** Höhe des Hügels über dem Grundgelände, für jeden Punkt des Gebiets; am Rand überall 0. */
export const HILL: readonly Cm[] = Array.from({ length: WIDTH * WIDTH }, (_, index) => {
  const a = (index % WIDTH) - WIDTH / 2;
  const b = Math.floor(index / WIDTH) - WIDTH / 2;
  const share = Math.max(0, RADIUS * RADIUS - a * a - b * b) / (RADIUS * RADIUS);
  return Math.round(TOP * share * share);
});

export const MINE_UNITS = HILL.reduce((sum, h) => sum + h, 0);
export const MINE_WARES = Math.floor(MINE_UNITS / UNITS_PER_WARE);

/** Grundgelände samt Hügel, einmal festgeschrieben. `groundM`: Höhenfunktion der Welt in Metern. */
export function freezeMine(spec: MineSpec, groundM: (x: number, z: number) => number): FrozenGround {
  const ground = freezeGround(mineRegion(spec), groundM);
  return { ...ground, cm: ground.cm.map((h, index) => toCm((h + HILL[index]!) / 100)) };
}

/** Oberboden, darunter bis unten dasselbe Gestein. */
export const mineStrata = ({ rock }: MineSpec): Strata => ({
  version: MINE_VERSION,
  bands: (_i, _j, ground) => [{ material: SOIL_ID, bottom: ground - SOIL }, { material: rock, bottom: HEIGHT_MIN }],
});
