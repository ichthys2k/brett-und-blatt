import { describe, expect, it } from 'vitest';
import {
  DigSite, HEIGHT_MIN, Land, TILE_CELLS, editable, editableIn, freezeGround, isLandId, landId,
  type LandPiece, type Region, type Strata, type TerrainCommand,
} from '../src';

const SOIL = 1;
const SOILS: Strata = { version: 1, bands: () => [{ material: SOIL, bottom: HEIGHT_MIN }] };
const piece = (tx: number, tz: number, m = 10): LandPiece => {
  const region: Region = { id: landId(tx, tz), layer: 'group', owner: 'a', tx, tz, tw: 1, th: 1 };
  return { region, ground: freezeGround(region, () => m), columns: [], sliding: [] };
};
let seq = 0;
const command = (land: Land, kind: 'dig' | 'dump', i: number, j: number, units: number): number => {
  const site = land.siteAt(i, j)!;
  const base = { tick: 0, seq: seq++, region: site.region.id, i, j, units };
  return site.apply(kind === 'dig' ? { ...base, kind } : { ...base, kind, material: SOIL }).reduce((sum, [, n]) => sum + n, 0);
};
const make = (...pieces: LandPiece[]): Land => {
  const land = new Land(SOILS);
  land.add(pieces);
  return land;
};
/** Zwei Kacheln hoch, damit rings um die Naht gegraben werden kann. */
const block = (): LandPiece[] => [piece(0, 0), piece(1, 0), piece(0, 1), piece(1, 1)];

describe('Offenes Land', () => {
  it('erlaubt in einem einzelnen Rechteck dieselben Punkte wie bisher', () => {
    const r: Region = { id: 'x', layer: 'group', owner: 'a', tx: -1, tz: 0, tw: 2, th: 1 };
    const open = (a: number, b: number): boolean => a >= r.tx && a < r.tx + r.tw && b >= r.tz && b < r.tz + r.th;
    for (let j = -3; j < TILE_CELLS + 3; j++) for (let i = -TILE_CELLS - 3; i < TILE_CELLS + 3; i++) expect(editableIn(open, i, j)).toBe(editable(r, i, j));
  });

  it('gräbt ohne Stufe über eine Kachelgrenze', () => {
    const land = make(...block());
    for (let i = TILE_CELLS - 4; i < TILE_CELLS + 4; i++) for (let j = 8; j < 16; j++) expect(command(land, 'dig', i, j, 100)).toBe(100);
    land.settle();
    expect(land.cm(TILE_CELLS - 1, 11)).toBe(land.cm(TILE_CELLS, 11));
    expect(land.cm(TILE_CELLS, 11)).toBe(900);
  });

  it('lässt über die Grenze rutschen und verliert dabei nichts', () => {
    const land = make(...block());
    const added = command(land, 'dump', TILE_CELLS - 1, 16, 900);
    land.settle();
    expect(land.cm(TILE_CELLS, 16)!).toBeGreaterThan(1000);
    let extra = 0;
    for (const { columns } of land.states()) for (const [, column] of columns) extra += column.loose.reduce((s, [, n]) => s + n, 0);
    expect(extra).toBe(added);
  });

  it('wächst: Was am Rand lag, rutscht in die neue Kachel weiter', () => {
    const land = make(piece(0, 0));
    for (let n = 0; n < 6; n++) command(land, 'dump', TILE_CELLS - 2, 16, 500);
    land.settle();
    expect(land.canEdit(TILE_CELLS - 1, 16)).toBe(false);
    const before = land.revision(0, 0);
    land.add([piece(1, 0)]);
    expect(land.waiting).toBeGreaterThan(0);
    land.settle();
    expect(land.cm(TILE_CELLS - 1, 16)!).toBeGreaterThan(1000);
    expect(land.cm(TILE_CELLS, 16)!).toBeGreaterThan(1000);
    expect(land.revision(0, 0)).toBeGreaterThan(before);
  });

  it('rechnet nach dem Speichern genauso weiter, auch mitten im Rutschen', () => {
    const a = make(...block());
    for (let n = 0; n < 8; n++) command(a, 'dump', TILE_CELLS + (n % 3) - 1, TILE_CELLS + (n % 2) - 1, 1000);
    a.slide(40);
    const b = new Land(SOILS);
    // In anderer Reihenfolge geladen: Der Stand braucht keine.
    b.load([...a.states()].reverse());
    for (let tick = 0; tick < 400; tick++) {
      a.slide(40);
      b.slide(40);
    }
    expect(b.states()).toEqual(a.states());
  });

  it('kommt Stück für Stück geöffnet zum selben Boden wie auf einmal', () => {
    const at = block();
    const one = make(...at);
    const grown = make(at[0]!);
    for (const p of at.slice(1)) grown.add([p]);
    expect(grown.states()).toEqual(one.states());
  });

  it('nimmt eine Kachel nicht zweimal und hält Entferntes getrennt', () => {
    const land = make(piece(0, 0), piece(20, 0));
    expect(land.add([piece(0, 0)])).toEqual([]);
    expect(land.sites).toHaveLength(2);
    expect(land.cm(10 * TILE_CELLS, 0)).toBeNull();
    expect(isLandId(landId(-3, 4))).toBe(true);
    expect(landId(-3, 4)).toBe('land-m3-4');
    expect(isLandId('landung')).toBe(false);
  });

  it('lässt ein einzelnes Rechteck ohne offenes Land rechnen wie bisher', () => {
    const p = piece(0, 0);
    const site = new DigSite(p.region, p.ground, SOILS);
    site.apply({ kind: 'dump', tick: 0, seq: 0, region: p.region.id, i: 10, j: 10, units: 800, material: SOIL });
    site.slide(1);
    // Die Warteschlange bleibt in ihrer Reihenfolge, nicht nach Lage sortiert.
    const { sliding } = site.state();
    expect(sliding).not.toEqual([...sliding].sort((x, y) => x - y));
  });
});
