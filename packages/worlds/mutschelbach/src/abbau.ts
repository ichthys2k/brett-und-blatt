import { CELL_M, TILE_CELLS, TILE_M, heightAt, locate, nearestPoint, tileKey, toCm, type Cm, type FirmBand, type HeightField, type LiveField, type MaterialId, type Strata } from '@brett-und-blatt/gelaende';
import type { Relief } from './relief';
import type { TeilFeld } from './stadtNeu/grabfeld';
import { bodenAt } from './umland';
import { seedNumber } from './rng';
import { WELT_SEED } from './spec';
import { WASSER_Y } from './geo/hoehe';
import { NEUE_LANDSCHAFT } from './geo/landschaft';
import { inHochalb } from './geo/hochalb';
import { inDerAlb, traufAnteil } from './geo/trauf';
import type { Kollision } from './kollision';
import { TRAUF_STELLEN } from './trauf';
import { inWueste, mitVorkommen } from './vorkommen';
import { aufSchauplatz } from './schauplaetze';

/*
 * Anschluss des abbaubaren Geländes (`packages/gelaende`) an Mutschelbach: das Grundgelände als Höhenfeld, das Gestein der Heimat,
 * wo gegraben werden darf, und ein Relief, das in offenen Gebieten die Höhen eines austauschbaren Felds zeigt. Rein, ohne three.
 */

/** Hält das Feld, das Bühne und Physik gerade zeigen. `null` = die Welt ohne Abbau. */
export class TerrainSource {
  private current: LiveField | null = null;
  private swaps = 0;

  get field(): LiveField | null {
    return this.current;
  }

  /** Zählt Wechsel des Felds, damit auch gleiche `revision`-Werte zweier Felder als Änderung gelten. */
  get epoch(): number {
    return this.swaps;
  }

  set(field: LiveField | null): void {
    if (field === this.current) return;
    this.current = field;
    this.swaps += 1;
  }
}

/** Das Feld der gespielten Welt. */
export const terrainSource = new TerrainSource();

/** Abstand zweier Feldwechsel in `stand`; so oft ändert sich keine Kachel. */
const EPOCH_STEP = 2 ** 32;

/** Farben der Stoffe (sRGB): gewachsen und, etwas heller, locker. */
const STOFF_FARBEN: Readonly<Record<MaterialId, readonly [number, number, number]>> = {
  1: [0x6e, 0x4f, 0x35],
  2: [0xa8, 0x74, 0x4a],
  3: [0xd2, 0xbd, 0x88],
  4: [0xdc, 0xd6, 0xc0],
  5: [0x4a, 0x4a, 0x50],
  6: [0x8a, 0x45, 0x2c],
  7: [0xf0, 0xdc, 0xae],
  8: [0x3f, 0x8a, 0x72],
  9: [0xe8, 0xdd, 0xe0],
};
/** Kalkstein und Ölschiefer stehen als Fels an, in der neuen Landschaft auch Erze und Salz; alles andere als Erde. */
const HART: ReadonlySet<MaterialId> = new Set(NEUE_LANDSCHAFT ? [4, 5, 6, 8, 9] : [4, 5]);
const LOCKER_FARBEN = Object.fromEntries(Object.entries(STOFF_FARBEN).map(([id, f]) => [id, f.map((v) => Math.round(v + (255 - v) * 0.14))])) as unknown as typeof STOFF_FARBEN;

/** Das Relief, das in den offenen Gebieten von `source` deren Höhen zeigt und sonst genau `grund` ist. */
export function withTerrain(grund: Relief, source: TerrainSource = terrainSource): Relief {
  const offen = (tx: number, tz: number): boolean => source.field?.covers(tx, tz) ?? false;
  const stand = (tx: number, tz: number): number => {
    const field = source.field;
    return field?.covers(tx, tz) ? source.epoch * EPOCH_STEP + field.revision(tx, tz) : 0;
  };
  const y = (x: number, z: number): number => {
    const field = source.field;
    return field?.covers(Math.floor(x / TILE_M), Math.floor(z / TILE_M)) && !(field as TeilFeld).hides?.(x, z) ? heightAt(field, x, z) : grund.y(x, z);
  };
  return {
    ...grund,
    y,
    steigung: (x, z) => (offen(Math.floor(x / TILE_M), Math.floor(z / TILE_M)) ? Math.hypot(y(x + 1, z) - y(x - 1, z), y(x, z + 1) - y(x, z - 1)) / 2 : grund.steigung(x, z)),
    // Mit einem Feld zählt die Welt als veränderlich: Der Zeichner prüft dann öfter. Was sich geändert hat, sagt `stand`.
    get version() {
      return grund.version ?? (source.field ? 0 : undefined);
    },
    stand(x0, z0, x1, z1) {
      let n = grund.stand?.(x0, z0, x1, z1) ?? grund.version ?? 0;
      if (!source.field) return n;
      for (let tx = Math.floor(x0 / TILE_M); tx * TILE_M < x1; tx += 1) for (let tz = Math.floor(z0 / TILE_M); tz * TILE_M < z1; tz += 1) n += stand(tx, tz);
      return n;
    },
    abbau: {
      grund,
      offen,
      stand,
      stoff(x, z) {
        const field = source.field;
        const { i, j } = nearestPoint(x, z);
        const { tx, tz } = locate(i, j);
        const s = field?.covers(tx, tz) ? field.surface(i, j) : null;
        // Ganz Zugewachsenes zählt wieder als unberührt: Dann kommen auch Grasbüschel und Brocken zurück.
        return s && !((s.grown ?? 0) >= 1) ? { farbe: (s.loose ? LOCKER_FARBEN : STOFF_FARBEN)[s.material], hart: !s.loose && HART.has(s.material), grown: s.grown } : null;
      },
    },
  };
}

/** So viel Boden (m) darf unter etwas Gewachsenem fehlen, bevor es verschwindet. */
const HALT_M = 0.5;

/** Ist der Boden bei `(x, z)` so weit abgetragen, dass eine Pflanze oder ein Fels dort in der Luft hinge? */
export function bodenFehlt(relief: Pick<Relief, 'y' | 'abbau'>, x: number, z: number): boolean {
  const { abbau } = relief;
  return Boolean(abbau?.offen(Math.floor(x / TILE_M), Math.floor(z / TILE_M))) && abbau!.grund.y(x, z) - relief.y(x, z) > HALT_M;
}

/** Das unveränderliche Grundgelände auf dem Abbauraster; rechnet jede Kachel erst beim ersten Lesen. */
export function groundField(relief: Pick<Relief, 'y'>): HeightField {
  const tiles = new Map<string, Int16Array>();
  return {
    cm(i, j) {
      const { tx, tz, index } = locate(i, j);
      const key = tileKey(tx, tz);
      let tile = tiles.get(key);
      if (!tile) {
        tile = new Int16Array(TILE_CELLS * TILE_CELLS);
        for (let b = 0; b < TILE_CELLS; b += 1) for (let a = 0; a < TILE_CELLS; a += 1) tile[b * TILE_CELLS + a] = toCm(relief.y((tx * TILE_CELLS + a) * CELL_M, (tz * TILE_CELLS + b) * CELL_M));
        tiles.set(key, tile);
      }
      return tile[index]!;
    },
    surface: () => null,
    revision: () => 0,
  };
}

const SEED = seedNumber(WELT_SEED);

/** Oberboden überall gleich dick, darunter je nach Lage Lehm oder Hangschutt und das Gestein. */
const OBERBODEN: Cm = 60;
const LEHM_TAL: Cm = 400;
const LEHM_ALB: Cm = 80;
/** Unter dieser Höhe steht im Albvorland Ölschiefer an (Schwarzer Jura), darüber Kalk. */
const SCHIEFER_BIS: Cm = 3_000;

/**
 * Gestein der Heimat, einfach geschichtet: Oberboden, Lehm, darunter Kalk auf Alb und Zeugenbergen, im Tal Ölschiefer. In der
 * neuen Landschaft (Fassung 4) ist die Alb vom Fuß des Traufs an durchgehend Kalk, die Hochalb ganz aus Erz und die Wüste ganz
 * aus Quarzsand; dazu kommen die einzelnen Lager aus `vorkommen.ts`. Jede Änderung erhöht `version`.
 */
export const HOME_STRATA: Strata = {
  version: NEUE_LANDSCHAFT ? 9 : 1,
  bands: (i, j, ground) => (NEUE_LANDSCHAFT ? mitVorkommen(i, j, ground, gestein(i * CELL_M, j * CELL_M, ground)) : fruehere(i * CELL_M, j * CELL_M, ground)),
};

/** Das Gestein der neuen Landschaft ohne die einzelnen Lager. */
function gestein(x: number, z: number, ground: Cm): FirmBand[] {
  const soil = ground - OBERBODEN;
  // Die Wüste ist Quarzsand von oben bis unten.
  if (inWueste(x, z)) return [{ material: 7, bottom: -5_000 }];
  // Der Albtrauf ist vom Fuß im Tal bis zur Hochfläche ganz aus Kalk, die Hochalb ganz aus Erz.
  const fels = inHochalb(SEED, x, z) ? 6 : inDerAlb(x, z) ? 4 : null;
  if (fels) return [{ material: 1, bottom: soil }, { material: 2, bottom: soil - LEHM_ALB }, { material: fels, bottom: -5_000 }];
  return vorland(ground, ground > SCHIEFER_BIS);
}

const fruehere = (x: number, z: number, ground: Cm): FirmBand[] => vorland(ground, ground > SCHIEFER_BIS || traufAnteil(x, z) >= 1);

function vorland(ground: Cm, kalk: boolean): FirmBand[] {
  const soil = ground - OBERBODEN;
  return [
    { material: 1, bottom: soil },
    { material: 2, bottom: soil - (kalk ? LEHM_ALB : LEHM_TAL) },
    ...(kalk ? [{ material: 4 as const, bottom: Math.min(SCHIEFER_BIS, soil - LEHM_ALB - 1) }] : []),
    { material: 5, bottom: -5_000 },
  ];
}

/** Warum hier nicht gegraben werden darf. */
export type DigRefusal = 'building' | 'path' | 'water';

/** So weit hält das Graben Abstand von Bauten und Bäumen (Meter): eine Säule und ihre halbe Diagonale. */
const BAU_ABSTAND = 2.5;

/** Halbe Breite der Steintreppe mit Rand (Meter). */
const TREPPE_HALB = 4;

/** Abfrage „darf hier gegraben werden“ je Rasterpunkt; `null` = ja. `fest` sind alle Hindernisse der Welt. */
export function digRefusal(grund: Relief, fest: readonly Pick<Kollision, 'blocked'>[]): (i: number, j: number) => DigRefusal | null {
  const seed = seedNumber(WELT_SEED);
  const { treppe } = TRAUF_STELLEN;
  return (i, j) => {
    const [x, z] = [i * CELL_M, j * CELL_M];
    const h = grund.y(x, z);
    // Die Steintreppe auf die Alb liegt lose auf dem Gelände, ist also weder Bau noch gemalter Weg.
    if (Math.abs(x - treppe.x) < TREPPE_HALB && z > treppe.kante - 116 && z < treppe.kante + 4) return 'path';
    if (h < WASSER_Y + 0.5) return 'water';
    if (aufSchauplatz(x, z) || fest.some((k) => k.blocked(x, z, BAU_ABSTAND))) return 'building';
    return (grund.boden?.(x, z) ?? bodenAt(seed, x, z, h, grund.steigung(x, z))) === 'weg' ? 'path' : null;
  };
}
