/**
 * Ein gemeinsamer Abbauberg als Daten: ein Stück der Landschaft, das sich bis auf eine Sohle abtragen lässt. Er gehört zur Schicht
 * `shared`; ob dort ein Rücken, ein Hang oder eine Hochfläche steht, bestimmt allein das Grundgelände.
 */
import { CELL_M, HEIGHT_MIN, TILE_CELLS, TILE_M, editable, freezeGround, type Cm, type FirmBand, type FrozenGround, type MaterialId, type Region, type Strata } from '@brett-und-blatt/gelaende';

export interface MineSpec {
  /** Feste Kennung, zugleich die des Gebiets. */
  id: string;
  name: string;
  /** Umriss in Metern, Ecke für Ecke rundherum. Außerhalb wird nicht gegraben. */
  outline: readonly (readonly [x: number, z: number])[];
  /** Tiefer als bis auf diese Höhe geht es nirgends. */
  sole: Cm;
  /** Gestein unter dem Oberboden, durchgehend bis zur Sohle. */
  rock: MaterialId;
  /**
   * So tief (cm) ist das Gestein verwittert: gleich unter einer dünnen Grasnarbe dünne Platten mit Erde dazwischen, darunter der
   * feste Fels. Fehlt es, liegen gewöhnlicher Oberboden und dann sofort Fels.
   */
  weathered?: Cm;
}

const SOIL: Cm = 60;
const SOIL_ID: MaterialId = 1;
/** Verwittertes Gestein: Dicke der Grasnarbe, der Platten und der Erde dazwischen. */
const TURF: Cm = 20;
const PLATE: Cm = 20;
const CRUMB: Cm = 10;
/** So steil fällt die leergeräumte Grube vom Umriss zur Sohle ab (cm je Meter), damit am Rand keine Wand stehen bleibt. */
const RIM = 150;

/** Fassung von Form und Gestein der Berge. Jede Änderung erhöht sie. */
export const MINE_VERSION = 3;
/**
 * Seit dieser Fassung ist die Form gleich. Ältere Stände ab hier lädt der Server weiter, mit allem, was schon abgebaut ist: Gespeichert
 * sind nur Höhen und Loses, das Gestein darunter wird gerechnet. Nur wer Umriss, Sohle oder `RIM` ändert, hebt auch diese Zahl;
 * dann legt der Server die Berge neu an.
 */
export const MINE_SHAPE_VERSION = 2;

/** Alle Kacheln, die der Umriss berührt. */
export function mineRegion({ id, outline }: MineSpec): Region {
  const [xs, zs] = [outline.map(([x]) => x), outline.map(([, z]) => z)];
  const [tx, tz] = [Math.floor(Math.min(...xs) / TILE_M), Math.floor(Math.min(...zs) / TILE_M)];
  return { id, layer: 'shared', owner: '', tx, tz, tw: Math.floor(Math.max(...xs) / TILE_M) - tx + 1, th: Math.floor(Math.max(...zs) / TILE_M) - tz + 1 };
}

/** Grundgelände, einmal festgeschrieben. `groundM`: Höhenfunktion der Welt in Metern. */
export const freezeMine = (spec: MineSpec, groundM: (x: number, z: number) => number): FrozenGround => freezeGround(mineRegion(spec), groundM);

/** Abstand zum Umriss in Metern, außerhalb 0. */
export function mineInside(outline: MineSpec['outline'], x: number, z: number): number {
  let within = false;
  let nearest = Infinity;
  outline.forEach(([ax, az], n) => {
    const [bx, bz] = outline[(n + 1) % outline.length]!;
    if (az > z !== bz > z && x < ax + ((z - az) * (bx - ax)) / (bz - az)) within = !within;
    const [dx, dz] = [bx - ax, bz - az];
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    nearest = Math.min(nearest, (x - ax - t * dx) ** 2 + (z - az - t * dz) ** 2);
  });
  return within ? Math.sqrt(nearest) : 0;
}

/** So viel lässt sich an jedem Punkt des Gebiets abtragen (cm); außerhalb des Umrisses und unter der Sohle 0. */
export function mineDepths(spec: MineSpec, ground: FrozenGround): Int16Array {
  const region = mineRegion(spec);
  return ground.cm.map((cm, index) => {
    const i = region.tx * TILE_CELLS + (index % ground.width);
    const j = region.tz * TILE_CELLS + Math.floor(index / ground.width);
    const most = cm - spec.sole;
    return most <= 0 || !editable(region, i, j) ? 0 : Math.min(most, Math.round(RIM * mineInside(spec.outline, i * CELL_M, j * CELL_M)));
  });
}

/** Oberboden oder verwittertes Gestein, darunter bis unten derselbe Fels. */
export const mineStrata = ({ rock, weathered }: MineSpec): Strata => ({
  version: MINE_VERSION,
  bands: (_i, _j, ground) => {
    const bands: FirmBand[] = [{ material: SOIL_ID, bottom: ground - (weathered ? TURF : SOIL) }];
    for (let depth = TURF + PLATE; weathered && depth + CRUMB <= weathered; depth += PLATE + CRUMB) {
      bands.push({ material: rock, bottom: ground - depth }, { material: SOIL_ID, bottom: ground - depth - CRUMB });
    }
    bands.push({ material: rock, bottom: HEIGHT_MIN });
    return bands;
  },
});
