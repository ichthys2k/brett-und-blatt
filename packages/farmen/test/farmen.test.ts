import { describe, expect, it } from 'vitest';
import { DigSite, freezeGround, type Region } from '@brett-und-blatt/gelaende';
import { animalRoom, cellGround, cellKey, findFarms, place, remove, validFarm, type FarmArea, type FarmCells, type FarmGround, type Piece } from '../src';

const ground = (cm: (i: number, j: number) => number = () => 1000, material?: number): FarmGround =>
  ({ field: { cm, surface: () => (material ? { material, loose: false } : null) }, waterCm: -45 });
const area: FarmArea = { x: 0, z: 0, w: 40, d: 40 };

/** Zeichnung nach Feldern: # Zaun, T Tor, a Acker, . frei. */
function draw(rows: string[], at = { x: 2, z: 2 }): FarmCells {
  const cells: Record<`${number},${number}`, Piece> = {};
  rows.forEach((row, z) => [...row].forEach((c, x) => {
    const piece = ({ '#': 'fence', T: 'gate', a: 'field' } as const)[c as '#' | 'T' | 'a'];
    if (piece) cells[cellKey(at.x + x, at.z + z)] = piece;
  }));
  return cells;
}
const ring = ['#####', '#...#', '#...T', '#...#', '#####'];

describe('Gehege', () => {
  it('erkennt einen geschlossenen Ring mit Tor', () => {
    const { pens, openEnds } = findFarms(draw(ring), area, ground());
    expect(pens).toHaveLength(1);
    expect(pens[0]).toMatchObject({ id: '3,3', gates: 1, flat: 9, hillside: 9 });
    expect(openEnds).toEqual([]);
  });

  it('meldet bei einer Lücke kein Gehege, sondern die offenen Enden', () => {
    const open = findFarms(remove(draw(ring), 4, 2).cells, area, ground());
    expect(open.pens).toEqual([]);
    expect(open.openEnds).toEqual(['3,2', '5,2']);
  });

  it('braucht die Ecken nicht, denn schräg schlüpft kein Tier durch', () => {
    expect(findFarms(draw(['.###.', '#...#', '.#T#.']), area, ground()).pens[0]?.cells).toHaveLength(3);
  });

  it('trennt zwei Gehege mit gemeinsamem Zaun und gibt beiden das gemeinsame Tor', () => {
    const { pens } = findFarms(draw(['#######', '#..#..#', '#..T..#', '#######']), area, ground());
    expect(pens.map((p) => [p.id, p.gates, p.flat])).toEqual([['3,3', 1, 4], ['6,3', 1, 4]]);
  });

  it('schließt auch am Rand der Baufläche', () => {
    expect(findFarms(draw(ring, { x: 0, z: 0 }), { x: 0, z: 0, w: 5, d: 5 }, ground()).pens).toHaveLength(1);
  });

  it('begrenzt die Tiere durch Fläche und Tor', () => {
    const wide = draw(['########', '#......#', '#......T', '#......#', '########']);
    const pen = findFarms(wide, area, ground()).pens[0]!;
    expect([animalRoom(pen, 'chicken'), animalRoom(pen, 'sheep'), animalRoom(pen, 'cow')]).toEqual([9, 3, 0]);
    expect(animalRoom({ ...pen, gates: 0 }, 'chicken')).toBe(0);
  });

  it('zählt Äcker im Gehege nicht als Weide, am Hang stehen nur Ziegen', () => {
    const cells = draw(['########', '#aa....#', '#......T', '#......#', '########']);
    // 75 cm Anstieg je Meter nach Osten: zu steil für Schafe, nicht für Ziegen.
    const pen = findFarms(cells, area, ground((i) => 1000 + i * 150)).pens[0]!;
    expect(pen).toMatchObject({ flat: 0, hillside: 16 });
    expect([animalRoom(pen, 'sheep'), animalRoom(pen, 'goat')]).toEqual([0, 2]);
  });
});

describe('Felder', () => {
  it('fasst zusammenhängende Äcker zusammen', () => {
    const { fields } = findFarms(draw(['aa.a', '.a.a', 'a...']), area, ground());
    expect(fields.map((f) => [f.id, f.cells.length, f.usable])).toEqual([['2,2', 3, 3], ['5,2', 2, 2], ['2,4', 1, 1]]);
  });

  it('zählt nach dem Graben nur noch, was trägt', () => {
    const cells = draw(['aaaa']);
    const dug = findFarms(cells, area, ground((i) => (i >= 3 ? 900 : 1000))).fields[0]!;
    expect(dug.cells).toHaveLength(4);
    expect(dug.usable).toBe(2);
    expect(findFarms(cells, area, ground(undefined, 4)).fields[0]!.usable).toBe(0);
  });
});

describe('Setzen', () => {
  it('lehnt Belegtes, Nasses, Steiles, Fels und alles außerhalb ab', () => {
    const at = (g: FarmGround, piece: Piece = 'field', cells: FarmCells = {}, x = 4) => place(cells, area, g, x, 4, piece).refusal;
    expect(at(ground())).toBeNull();
    expect(at(ground(), 'fence', { '4,4': 'field' })).toBe('occupied');
    expect(at(ground(), 'gate', { '4,4': 'fence' })).toBeNull();
    expect(at(ground(), 'fence', {}, 40)).toBe('outside');
    expect(at(ground(() => -45))).toBe('wet');
    expect(at(ground((i) => i * 60))).toBe('steep');
    expect(at(ground((i) => i * 60), 'fence')).toBeNull();
    expect(at(ground(undefined, 4))).toBe('soil');
    expect(at(ground(undefined, 4), 'fence')).toBeNull();
  });

  it('gibt beim Wegnehmen das Stück zurück', () => {
    expect(remove({ '1,1': 'gate' }, 1, 1)).toEqual({ cells: {}, taken: 'gate' });
    expect(remove({}, 1, 1).taken).toBeNull();
  });

  it('prüft Stände aus dem Speicher', () => {
    expect(validFarm(draw(ring), area)).toBe(true);
    for (const bad of [null, [], { '1,1': 'wall' }, { '01,1': 'fence' }, { '99,1': 'fence' }]) expect(validFarm(bad, area)).toBe(false);
  });
});

describe('auf dem Höhenvertrag', () => {
  it('rechnet Feldecken auf den Dreiecken eines Abbaugebiets und merkt, wenn gegraben wird', () => {
    const region: Region = { id: 'r', layer: 'group', owner: 'a', tx: 0, tz: 0, tw: 1, th: 1 };
    const site = new DigSite(region, freezeGround(region, () => 10), { version: 1, bands: () => [{ material: 4, bottom: -5000 }] });
    const g: FarmGround = { field: site, waterCm: -45 };
    expect(cellGround(g, 8, 8)).toEqual({ rise: 0, wet: false, soil: true });
    site.apply({ kind: 'dig', tick: 0, seq: 0, region: 'r', i: 4, j: 4, units: 80 });
    expect(cellGround(g, 8, 8)).toEqual({ rise: 80, wet: false, soil: false });
    expect(cellGround(g, 12, 12).soil).toBe(true);
  });
});
