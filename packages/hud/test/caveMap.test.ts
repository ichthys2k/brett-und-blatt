import { describe, expect, it } from 'vitest';
import {
  CAVE_SURFACE,
  addWaypoint,
  caveColumn,
  caveKnown,
  caveLevelsOf,
  caveMerge,
  caveSet,
  caveTilePixels,
  layerLevel,
  layerStep,
  newCaveSection,
  parseWaypointBook,
  stepCaveView,
  type CaveView,
} from '../src/light';
import { caveSheet } from '../src/mapSheet';
import { CaveBook } from '../src/caveStore';

const AIR = 0;
const STONE = 3;
const WATER = 8;
const rules = { open: (b: number) => b === AIR || b === WATER, water: (b: number) => b === WATER };

/** Spalte aus Bodenhöhen: Luft von `f` bis `f + 2`, darunter Stein. */
const column = (floors: number[], known = () => true) => (y: number) => {
  if (!known()) return -1;
  return floors.some((f) => y >= f && y <= f + 2) ? AIR : STONE;
};

describe('Höhenebenen', () => {
  it('zeigt den Boden auf der Ebene und bis vier darunter, sonst blass darüber oder darunter', () => {
    expect(caveColumn(column([10]), 10, rules)).toMatchObject({ kind: 'floor', y: 10, block: STONE });
    expect(caveColumn(column([6]), 10, rules)).toMatchObject({ kind: 'floor', y: 6 });
    expect(caveColumn(column([15]), 10, rules)).toMatchObject({ kind: 'above', y: 15 });
    expect(caveColumn(column([1]), 10, rules)).toMatchObject({ kind: 'below', y: 1 });
    expect(caveColumn(column([30]), 10, rules)).toMatchObject({ kind: 'wall' });
    expect(caveColumn(column([10], () => false), 10, rules)).toMatchObject({ kind: 'unknown' });
    expect(caveColumn((y) => (y === 10 ? WATER : y < 10 ? STONE : AIR), 10, rules)).toMatchObject({ kind: 'water' });
    expect(caveColumn((y) => (y >= 9 ? AIR : -1), 12, rules)).toMatchObject({ kind: 'shaft' });
  });

  it('malt nur Bekanntes', () => {
    expect(caveTilePixels(() => -1, 0, 0, 10, rules, () => [100, 100, 100])).toBeNull();
    const pixels = caveTilePixels((x, y, z) => (x === 2 && z === 1 ? column([10])(y) : -1), 0, 0, 10, rules, () => [100, 100, 100])!;
    expect(pixels[(16 + 2) * 4 + 3]).toBe(255);
    expect(pixels[3]).toBe(0);
  });

  it('merkt Zellen als Bitmaske, Frisches hat Vorrang vor Gespeichertem', () => {
    const fresh = newCaveSection();
    expect(caveSet(fresh, 9, AIR)).toBe(true);
    expect(caveSet(fresh, 9, AIR)).toBe(false);
    const old = newCaveSection();
    caveSet(old, 9, STONE);
    caveSet(old, 4095, STONE);
    caveMerge(fresh, old);
    expect([fresh.blocks[9], fresh.blocks[4095], caveKnown(fresh, 4095), caveKnown(fresh, 10)]).toEqual([AIR, STONE, true, false]);
  });

  it('fasst Bodenhöhen zu entdeckten Ebenen zusammen', () => {
    expect(caveLevelsOf(new Map([[4, 50], [5, 20], [13, 40], [20, 3]]))).toEqual([13, 4]);
  });

  it('schaltet die Automatik mit Tiefe, Dach und Hysterese', () => {
    const run = (state: CaveView, depth: number, roofed: boolean, y: number, n = 1) => {
      for (let i = 0; i < n; i += 1) state = stepCaveView(state, { depth, roofed, y });
      return state;
    };
    // Haus, Baum, kleiner Überhang: kein Umschalten
    expect(run(CAVE_SURFACE, 0, true, 24, 20).level).toBeNull();
    expect(run(CAVE_SURFACE, 12, false, 12, 20).level).toBeNull();
    let state = run(CAVE_SURFACE, 10, true, 14, 1);
    expect(state.level).toBeNull();
    state = run(state, 10, true, 14);
    expect(state.level).toBe(14);
    // kurz ohne Dach: bleibt
    state = run(state, 10, false, 14, 3);
    expect(state.level).toBe(14);
    // Sprung: bleibt; dauerhaft eine Stufe tiefer: folgt; zwei Stufen sofort
    state = run(run(state, 10, true, 15), 10, true, 14);
    expect(state.level).toBe(14);
    expect(run(state, 11, true, 13, 3).level).toBe(13);
    expect(run(state, 13, true, 11).level).toBe(11);
    expect(run(state, 0, false, 24, 4).level).toBeNull();
  });

  it('wählt die Ebene von Hand und merkt Höhen an Wegpunkten; alte bleiben gültig', () => {
    expect(layerLevel('auto', 7, 20)).toBe(7);
    expect(layerLevel('surface', 7, 20)).toBeNull();
    expect(layerLevel('me', null, 20.02)).toBe(20);
    expect(layerStep(null, 20, -1, 1, 63)).toBe(19);
    expect(layerStep(63, 20, 1, 1, 63)).toBe(63);
    const made = addWaypoint({ points: [], active: null }, 1, 2, 'a', 12.4)!;
    const book = parseWaypointBook(JSON.stringify({ w: made.set, alt: { points: [{ id: 'b', x: 1, z: 2, name: 'mine', symbol: 'berg', color: 'rot' }], active: null } }));
    expect(book.w!.points[0]!.y).toBe(12);
    expect(book.alt!.points[0]).not.toHaveProperty('y');
  });

  it('führt das Höhlenbuch ohne IndexedDB im Speicher', () => {
    const book = new CaveBook('test');
    expect(book.reveal([-1, 12, 5, STONE, -1, 13, 5, AIR])).toBe(true);
    expect(book.reveal([-1, 13, 5, AIR])).toBe(false);
    expect([book.cell(-1, 13, 5), book.cell(-1, 12, 5), book.cell(0, 13, 5)]).toEqual([AIR, STONE, -1]);
    const sheet = caveSheet(book, 13, rules, () => [90, 90, 90]);
    const first = sheet.pixels(-1, 0);
    expect(first).not.toBeNull();
    expect(sheet.pixels(-1, 0)).toBe(first);
    expect(sheet.pixels(3, 3)).toBeNull();
    book.reveal([-2, 12, 5, STONE, -2, 13, 5, AIR]);
    expect(sheet.pixels(-1, 0)).not.toBe(first);
    void book.clear();
    expect(book.cell(-1, 13, 5)).toBe(-1);
  });
});
