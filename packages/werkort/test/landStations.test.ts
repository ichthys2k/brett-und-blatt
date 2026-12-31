import { TILE_CELLS, landId, toCm } from '@brett-und-blatt/gelaende';
import { describe, expect, it } from 'vitest';
import { createWorksite, loadWorksite, openPit, saveWorksite, type Station } from '../src';

const WORLD = { ground: 1, strata: 1 };
const tile = (id: string, tx: number) =>
  openPit({ id, layer: 'group', owner: 's', tx, tz: 0, tw: 1, th: 1 }, { width: TILE_CELLS, height: TILE_CELLS, cm: new Int16Array(TILE_CELLS * TILE_CELLS).fill(toCm(10)) }, WORLD);
const bench = (i: number, j = 8): Station => ({ kind: 'bench', i, j, turn: 0, load: 0, since: 0 });

describe('Werkbank und Ofen im offenen Land', () => {
  const land = { ...createWorksite('s'), pits: [tile(landId(0, 0), 0), tile(landId(1, 0), 1)] };

  const loads = (worksite: Parameters<typeof saveWorksite>[0], station: Station) => {
    const saved = saveWorksite({ ...worksite, stations: [station] });
    const read = loadWorksite(saved, WORLD);
    if (read.ok) expect(saveWorksite(read.worksite)).toEqual(saved);
    return read.ok;
  };

  it('lädt sie auf einer Kachelgrenze und am Rand, ohne den Stand zu ändern', () => {
    for (const station of [bench(8), bench(TILE_CELLS - 1), bench(TILE_CELLS), bench(2 * TILE_CELLS - 1), bench(8, 0)]) {
      expect(loads(land, station), `bei ${station.i}, ${station.j}`).toBe(true);
    }
  });

  it('lädt sie über der Naht zu einem Bauplatz, auch wenn eine Seite fehlt', () => {
    const plot = tile('fabrik-1-0', 1);
    for (const pits of [[land.pits[0]!, plot], [land.pits[0]!], [plot]]) expect(loads({ ...land, pits }, bench(TILE_CELLS - 1))).toBe(true);
  });

  it('weist sie fern vom Land und auf dem Rand einer festen Grube weiter ab', () => {
    expect(loads(land, bench(3 * TILE_CELLS))).toBe(false);
    expect(loads({ ...createWorksite('s'), pits: [tile('mitte', 0)] }, bench(TILE_CELLS - 1))).toBe(false);
  });
});
