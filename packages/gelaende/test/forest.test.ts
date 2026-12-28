import { describe, expect, it } from 'vitest';
import { Forest, RESPROUT, SPECIES, TILE_CELLS, freezeForest, nearestSlot, validForest, validForestCommand, validForestState, type ForestCommand, type Region } from '../src';

const region: Region = { id: 'wald', layer: 'group', owner: 'g', tx: -1, tz: 2, tw: 2, th: 1 };
const [I, J] = [-20, 80];
/** Westliche Kachel Wald, östliche leer. */
const natural = freezeForest(region, (i) => (i < 0 ? (i % 8 === 0 ? 2 : 1) : null));
let seq = 0;
const chop = (power: number, tick: number, i = I, j = J): ForestCommand => ({ kind: 'chop', region: 'wald', tick, seq: seq++, i, j, power });
const plant = (tick: number, i: number, j: number, species: 1 | 2 = 2): ForestCommand => ({ kind: 'plant', region: 'wald', tick, seq: seq++, i, j, species });

describe('Wald', () => {
  it('fällt einen Baum nach genug Schlägen, gibt Holz und lässt einen Stumpf', () => {
    const f = new Forest(region, natural);
    const { wood, work } = SPECIES[1];
    expect(f.at(I, J, 0)).toEqual({ i: I, j: J, species: 1, stage: 3 });
    expect(f.apply(chop(work - 1, 5))).toEqual({ wood: 0, felled: null, planted: false });
    expect(f.at(I, J, 5)?.stage).toBe(3);
    expect(f.apply(chop(1, 6))).toMatchObject({ wood, felled: { stage: 3 } });
    expect(f.at(I, J, 6)?.stage).toBe(0);
    // Ein Stumpf gibt nichts mehr.
    expect(f.apply(chop(200, 7)).wood).toBe(0);
  });

  it('lässt nachpflanzen; der Baum wächst allein mit der Zeit und gibt jung weniger', () => {
    const { growth, wood } = SPECIES[2];
    const f = new Forest(region, natural);
    f.apply(chop(200, 10));
    expect(f.plantRefusal(I, J, 11)).toBeNull();
    expect(f.apply(plant(20, I, J)).planted).toBe(true);
    expect(f.plantRefusal(I, J, 21)).toBe('taken');
    expect([20, 20 + growth / 2, 20 + growth].map((t) => f.at(I, J, t)?.stage)).toEqual([1, 2, 3]);
    const jung = new Forest(region, natural, undefined, f.state());
    expect(jung.apply(chop(200, 20 + growth / 2)).wood).toBe(wood / 2);
    expect(f.apply(chop(200, 20 + growth)).wood).toBe(wood);
    // Einen Setzling umzuhauen bringt nichts.
    f.apply(plant(growth * 2, I, J));
    expect(f.apply(chop(200, growth * 2 + 1)).wood).toBe(0);
  });

  it('treibt aus einem Stumpf von selbst wieder aus', () => {
    const f = new Forest(region, natural);
    f.apply(chop(200, 100));
    expect([100 + RESPROUT - 1, 100 + RESPROUT, 100 + RESPROUT + SPECIES[1].growth].map((t) => f.at(I, J, t)?.stage)).toEqual([0, 1, 3]);
  });

  it('pflanzt nur auf freiem Boden im Gebiet und nur auf Plätzen', () => {
    const f = new Forest(region, natural, (i) => i !== 10);
    expect(f.plantRefusal(8, J, 0)).toBeNull();
    expect(f.plantRefusal(10, J, 0)).toBe('soil');
    expect(f.plantRefusal(9, J, 0)).toBe('edge');
    expect(f.plantRefusal(-TILE_CELLS, J, 0)).toBe('edge');
    expect(f.plantRefusal(500, J, 0)).toBe('edge');
    expect(f.apply({ ...plant(0, 8, J), region: 'anderes' }).planted).toBe(false);
  });

  it('sperrt das Graben unter Bäumen, nicht unter Stümpfen; was weggegraben ist, bleibt weg', () => {
    const f = new Forest(region, natural);
    expect(f.blocksDigging(I + 1, J, 0)).toBe(true);
    for (const [di, dj] of [[0, 0], [2, 0]] as const) f.apply(chop(200, 1, I + di, J + dj));
    expect(f.blocksDigging(I + 1, J, 2)).toBe(false);
    f.uproot(I + 1, J, 2);
    const geladen = new Forest(region, natural, undefined, f.state());
    for (const w of [f, geladen]) expect(w.at(I, J, RESPROUT * 3)).toBeNull();
    expect(f.plantRefusal(I, J, 3)).toBeNull();
  });

  it('meldet jede sichtbare Änderung nur in ihrer Kachel', () => {
    const f = new Forest(region, natural);
    const seen = new Set([f.revision(-1, 2, 0)]);
    const neu = (now: number) => {
      const r = f.revision(-1, 2, now);
      expect(seen.has(r)).toBe(false);
      seen.add(r);
    };
    f.apply(chop(200, 1));
    neu(1);
    f.apply(plant(2, I, J));
    neu(2);
    neu(2 + SPECIES[2].growth / 2);
    neu(2 + SPECIES[2].growth);
    expect(f.revision(0, 2, 5)).toBe(0);
    expect(f.trees(-1, 2, 0).length).toBeGreaterThan(200);
    expect(f.trees(0, 2, 0)).toEqual([]);
  });

  it('ein geladener Stand läuft genau weiter, unberührter Wald kostet keinen Speicher', () => {
    const a = new Forest(region, natural);
    expect(a.state()).toEqual([]);
    a.apply(chop(20, 1));
    a.apply(plant(2, 8, J));
    const state = JSON.parse(JSON.stringify(a.state()));
    expect(validForestState(region, state)).toBe(true);
    const b = new Forest(region, natural, undefined, state);
    for (const f of [a, b]) f.apply({ ...chop(SPECIES[1].work - 20, 9), seq: 1 });
    expect(b.state()).toEqual(a.state());
    expect(b.at(I, J, 9)?.stage).toBe(0);
  });

  it('prüft fremde Daten', () => {
    expect(validForest(region, natural)).toBe(true);
    expect(validForest(region, { ...natural, width: 3 })).toBe(false);
    for (const s of [null, [[0, 3, 0, 0, 0]], [[0, 1, 0, 0.5, 0]], [[5, 1, 0, 0, 0], [5, 1, 0, 0, 0]], [[512, 1, 0, 0, 0]]]) expect(validForestState(region, s)).toBe(false);
    expect(validForestCommand(chop(10, 1))).toBe(true);
    expect(validForestCommand(plant(1, 0, 0))).toBe(true);
    for (const c of [null, chop(0, 1), chop(201, 1), chop(1, -1), { ...plant(1, 0, 0), species: 9 }]) expect(validForestCommand(c)).toBe(false);
  });

  it('findet den nächsten Baumplatz', () => {
    expect(nearestSlot(-41, 161.9)).toEqual({ i: -20, j: 80 });
    expect(Object.is(nearestSlot(-1, 0).i, 0)).toBe(true);
  });
});
