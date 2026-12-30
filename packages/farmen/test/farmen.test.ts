import { describe, expect, it } from 'vitest';
import { DigSite, freezeGround, type Region } from '@brett-und-blatt/gelaende';
import { DIG_HUD } from '@brett-und-blatt/graben';
import { hudContractChecks } from '@brett-und-blatt/hud/light';
import { animalRoom, cellGround, cellKey, farmSummary, findFarms, nextStageAt, place, plotSummary, prunePlot, remove, stroke, tend, validFarm, validPlot, withFarm, EMPTY_PLOT, GROW_MS, HONEY_MS, WATERED_GROW_MS, type Plot, EMPTY_HERD, WILD_MS, BREED_MS, alongTrail, feed, herdSummary, settle, towards, trace, validHerd, type Beast, type Herd, type Point, type FarmArea, type FarmCells, type FarmGround, type Piece } from '../src';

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

describe('Handgriff', () => {
  const at = (cells: FarmCells, aim: { x: number; z: number }, piece: Piece = 'fence', take = false) =>
    stroke({ cells, area, ground: ground(), piece, take, aim, feet: { x: 9.5, z: 9.5 } });

  it('setzt und nimmt auf dem gezielten Feld, Wiederholen ändert nichts', () => {
    const set = at({}, { x: 4.7, z: 5.2 });
    expect(set).toEqual({ cells: { '4,5': 'fence' }, refusal: null });
    expect(at(set.cells, { x: 4.1, z: 5.9 }).cells).toBe(set.cells);
    expect(at(set.cells, { x: 4.5, z: 5.5 }, 'fence', true).cells).toEqual({});
  });

  it('zäunt niemanden auf dem eigenen Feld ein', () => {
    expect(at({}, { x: 9.2, z: 9.8 }).refusal).toBe('feet');
    expect(at({}, { x: 9.2, z: 9.8 }, 'field').refusal).toBeNull();
  });

  it('fasst den Stand in Worten zusammen', () => {
    const summary = (rows: string[]) => farmSummary(findFarms(draw(rows), area, ground()));
    expect(summary([])).toBeNull();
    expect(summary(ring)).toBe('1 Gehege: Platz für 4 Hühner oder 0 Schafe.');
    expect(summary(['###', '#.#', '###'])).toBe('Einem Gehege fehlt das Tor.');
    expect(summary(['##', '', 'aa'])).toBe('Der Zaun ist noch offen. Acker: 2 m².');
  });
});

describe('HUD-Vertrag', () => {
  for (const holding of [false, true]) {
    for (const check of hudContractChecks(withFarm(DIG_HUD, holding, 'madder'), { world: 'graben' })) it(`${check.name}${holding ? ' (mit Werkzeug)' : ''}`, check.run);
  }
});

describe('Saat und Ernte', () => {
  const cells = draw(['aa']);
  const at = (x: number, z = 2) => ({ x: x + 0.5, z: z + 0.5 });
  const hand = (plot: Plot, x: number, now: number, seed: 'grain' | 'flax' = 'grain') => tend({ cells, plot, area, ground: ground(), seed, aim: at(x), now });

  it('sät nur auf Äcker', () => {
    expect(hand(EMPTY_PLOT, 9, 0).plot).toBe(EMPTY_PLOT);
    expect(hand(EMPTY_PLOT, 2, 0).plot.crops['2,2']).toEqual({ kind: 'grain', since: 0 });
  });

  it('erntet Reifes auf den Hofstapel und lässt es nachwachsen, auch nach langer Zeit', () => {
    const sown = hand(EMPTY_PLOT, 2, 0).plot;
    expect(hand(sown, 2, GROW_MS - 1, 'flax').plot).toBe(sown);
    const once = hand(sown, 2, GROW_MS * 1000, 'flax').plot;
    expect(once.stack).toEqual({ grain: 1 });
    expect(once.crops['2,2']).toEqual({ kind: 'grain', since: GROW_MS * 1000 });
    expect(hand(once, 2, GROW_MS * 1001, 'flax').plot.stack).toEqual({ grain: 2 });
    expect(nextStageAt(once, GROW_MS * 1000)).toBe(GROW_MS * 1000 + GROW_MS / 3);
    expect(nextStageAt(once, GROW_MS * 1001)).toBeNull();
    expect(plotSummary(once, GROW_MS * 1001)).toBe('1 Feld ist reif. Hofstapel: 1 Korn.');
  });

  it('mit dem Acker verschwindet die Saat', () => {
    const sown = hand(hand(EMPTY_PLOT, 2, 0).plot, 3, 0, 'flax').plot;
    expect(Object.keys(prunePlot(sown, draw(['a'])).crops)).toEqual(['2,2']);
    expect(prunePlot(sown, cells)).toBe(sown);
  });

  it('lehnt nassen Boden ab und prüft fremde Daten', () => {
    expect(tend({ cells, plot: EMPTY_PLOT, area, ground: ground(() => -100), seed: 'grain', aim: at(2), now: 0 }).refusal).toBe('unusable');
    expect(validPlot(EMPTY_PLOT, area)).toBe(true);
    expect(validPlot({ crops: { '2,2': { kind: 'grain', since: 5 } }, stack: { flax: 2 } }, area)).toBe(true);
    for (const bad of [null, {}, { crops: { '99,0': { kind: 'grain', since: 0 } }, stack: {} }, { crops: { '2,2': { kind: 'gold', since: 0 } }, stack: {} }, { crops: {}, stack: { grain: -1 } }]) {
      expect(validPlot(bad, area)).toBe(false);
    }
  });
});

describe('Tiere', () => {
  // Innen 6 × 6 = 36 m².
  const cells = draw(['########', ...Array.from({ length: 6 }, (_, i) => (i === 2 ? '#......T' : '#......#')), '########']);
  const farms = findFarms(cells, area, ground());
  const wild = [{ kind: 'chicken' as const, x: 20, z: 20 }];
  const inside = (x: number, born = 0): Beast => ({ kind: 'chicken', x, z: 4.5, home: true, born });
  const herd = (...animals: Beast[]): Herd => ({ animals, away: {} });
  const grain = (n: number): Plot => ({ crops: {}, stack: { grain: n } });
  const give = (h: Herd, aim: { x: number; z: number }, plot = grain(9), now = 1_000_000) => feed({ herd: h, plot, farms, wild, aim, now });

  it('lockt nur mit Korn, und die Stelle braucht danach eine Weile', () => {
    expect(give(EMPTY_HERD, { x: 1, z: 1 }).done).toBe('nothing');
    expect(give(EMPTY_HERD, wild[0]!, grain(0))).toMatchObject({ done: 'refused', refusal: 'food' });
    const fed = give(EMPTY_HERD, wild[0]!);
    if (fed.done !== 'lured') throw new Error(fed.done);
    expect(fed.plot.stack.grain).toBe(8);
    expect(fed.herd.animals).toEqual([{ kind: 'chicken', x: 20, z: 20, home: false, born: 0 }]);
    expect(give(fed.herd, wild[0]!).done).toBe('nothing');
    expect(give(fed.herd, wild[0]!, grain(9), 1_000_000 + WILD_MS).done).toBe('lured');
  });

  it('bleibt im Gehege, sobald es drin ist', () => {
    const walking: Beast = { kind: 'chicken', x: 20, z: 20, home: false, born: 0 };
    expect(settle(herd(walking), farms)).toEqual(herd(walking));
    expect(settle(herd({ ...walking, x: 4.5, z: 4.5 }), farms).animals[0]!.home).toBe(true);
  });

  it('bekommt Junge nur zu zweit, nicht zu oft und nur mit Platz', () => {
    expect(give(herd(inside(4.5)), { x: 4.5, z: 4.5 })).toMatchObject({ refusal: 'alone' });
    const two = herd(inside(3.5), inside(6.5));
    const born = give(two, { x: 3.5, z: 4.5 });
    if (born.done !== 'born') throw new Error(born.done);
    expect(born.herd.animals).toHaveLength(3);
    expect(give(born.herd, { x: 6.5, z: 4.5 })).toMatchObject({ refusal: 'wait' });
    expect(give(born.herd, { x: 6.5, z: 4.5 }, grain(9), 1_000_000 + BREED_MS).done).toBe('born');
    // 36 m² tragen höchstens 18 Hühner.
    const full = herd(...Array.from({ length: 18 }, () => inside(3.5)));
    expect(give(full, { x: 3.5, z: 4.5 })).toMatchObject({ refusal: 'full' });
    expect(herdSummary(full)).toBe('Tiere: 18 Hühner.');
  });

  it('prüft fremde Daten', () => {
    expect(validHerd(EMPTY_HERD)).toBe(true);
    expect(validHerd(herd(inside(3)))).toBe(true);
    for (const bad of [null, {}, { animals: [{ kind: 'pig' }], away: {} }, { animals: [], away: { chicken: 'x' } }]) expect(validHerd(bad)).toBe(false);
  });

  it('folgt der Spur der Figur', () => {
    const trail: Point[] = [];
    for (let x = 0; x <= 5; x += 0.5) trace(trail, { x, z: 0 });
    for (let z = 0.5; z <= 2; z += 0.5) trace(trail, { x: 5, z });
    expect(alongTrail(trail, 3)).toEqual({ x: 4, z: 0 });
    expect(towards({ x: 0, z: 0 }, { x: 3, z: 4 }, 1)).toEqual({ x: 0.6, z: 0.8 });
  });
});

describe('Dung, Wasser, Bienen (L5)', () => {
  const area = { x: 0, z: 0, w: 32, d: 32 };
  const ground: FarmGround = { field: { cm: () => 0, surface: () => null }, waterCm: -5000 };
  const tendAt = (cells: FarmCells, plot: Plot, x: number, z: number, now: number, manured = false) =>
    tend({ cells, plot, area, ground, seed: 'flax', aim: { x, z }, now, manured });

  it('lässt Felder am Brunnen früher reifen und gibt mit Dung doppelt', () => {
    const cells: FarmCells = { '2,2': 'field', '20,2': 'field', '4,2': 'well' };
    let plot = tendAt(cells, tendAt(cells, EMPTY_PLOT, 2, 2, 0).plot, 20, 2, 0).plot;
    plot = tendAt(cells, tendAt(cells, plot, 2, 2, WATERED_GROW_MS).plot, 20, 2, WATERED_GROW_MS).plot;
    expect(plot.stack).toEqual({ flax: 1 });
    expect(tendAt(cells, plot, 20, 2, GROW_MS, true).plot.stack).toEqual({ flax: 3 });
  });

  it('gibt Honig und Wachs nur bei Blüten, und der Korb verschwindet mit seinem Stück', () => {
    const cells: FarmCells = { '2,2': 'hive', '4,2': 'field' };
    const empty = tendAt(cells, EMPTY_PLOT, 2, 2, 0);
    expect(empty.refusal).toBe('flowers');
    const sown = tendAt(cells, empty.plot, 4, 2, 0).plot;
    expect(tendAt(cells, sown, 2, 2, HONEY_MS - 1).plot.stack).toEqual({});
    const full = tendAt(cells, sown, 2, 2, HONEY_MS).plot;
    expect(full.stack).toEqual({ honey: 1, wax: 1 });
    expect(validPlot(JSON.parse(JSON.stringify(full)), area)).toBe(true);
    expect(validFarm(cells, area)).toBe(true);
    expect(prunePlot(full, {}).hives).toEqual({});
  });

  it('zählt Brunnen und Körbe weder als Acker noch als Weide', () => {
    const farms = findFarms({ '1,1': 'well', '3,3': 'hive' }, area, ground);
    expect(farms.fields).toEqual([]);
  });
});
