import { CELL_M, TILE_M, type Region } from '@brett-und-blatt/gelaende';
import { describe, expect, it } from 'vitest';
import { ForestSource, openForest, slopeTreeAt, treePlace } from '../src/forst';
import { traufWald } from '../src/trauf';

/** Kachel mit den meisten Bäumen des Hangwalds. */
const kronen = traufWald();
const zahl = new Map<string, number>();
for (const k of kronen) {
  const key = `${Math.floor(k.x / TILE_M)},${Math.floor(k.z / TILE_M)}`;
  zahl.set(key, (zahl.get(key) ?? 0) + 1);
}
const [[key, dicht]] = [...zahl].sort((a, b) => b[1] - a[1]) as [[string, number]];
const [tx, tz] = key.split(',').map(Number) as [number, number];
const region: Region = { id: 'hang', layer: 'group', owner: 'g', tx: tx - 1, tz: tz - 1, tw: 3, th: 3 };

describe('Hangwald zum Fällen', () => {
  it('übernimmt fast jeden Baum des Hangwalds auf seinen Platz', () => {
    const { forest } = openForest(region, () => true);
    expect(forest.trees(tx, tz, 0).length).toBeGreaterThan(dicht * 0.8);
    expect(forest.trees(tx, tz, 0).every((t) => t.stage === 3 && slopeTreeAt(t.i, t.j) === t.species)).toBe(true);
  });

  it('gilt nach dem Öffnen als Abschrift und lädt den Stand', () => {
    const { forest, natural } = openForest(region, () => true);
    const [t] = forest.trees(tx, tz, 0);
    forest.apply({ kind: 'chop', region: 'hang', tick: 1, seq: 0, i: t!.i, j: t!.j, power: 200 });
    const wieder = openForest(region, () => true, { natural, state: forest.state() }).forest;
    expect(wieder.at(t!.i, t!.j, 2)?.stage).toBe(0);
    expect(wieder.trees(tx, tz, 2)).toEqual(forest.trees(tx, tz, 2));
  });

  it('zeichnet Bäume nahe ihrem Platz, Setzlinge klein', () => {
    const gross = treePlace({ i: 10, j: -6, species: 1, stage: 3 });
    expect(Math.hypot(gross.x - 10 * CELL_M, gross.z + 6 * CELL_M)).toBeLessThan(1.6);
    expect(treePlace({ i: 10, j: -6, species: 1, stage: 1 }).r).toBeLessThan(gross.r / 3);
  });

  it('ersetzt die Bäume der Welt nur im offenen Gebiet', () => {
    const source = new ForestSource();
    const [x, z] = [(tx + 0.5) * TILE_M, (tz + 0.5) * TILE_M];
    expect(source.covers(x, z)).toBe(false);
    source.set(openForest(region, () => true).forest, () => 7);
    expect([source.covers(x, z), source.covers(x + 3 * TILE_M, z), source.now, source.epoch]).toEqual([true, false, 7, 1]);
    source.set(null);
    expect([source.covers(x, z), source.epoch]).toEqual([false, 2]);
  });
});

describe('Bauplätze im Wald', () => {
  it('blendet Ursprüngliches und Nachgewachsenes aus, Gepflanztes nicht', () => {
    const source = new ForestSource();
    const { forest } = openForest(region, () => true);
    source.set(forest);
    const [a, b] = forest.trees(tx, tz, 0);
    const day = 30 * 20 * 60 * 60;
    forest.apply({ kind: 'chop', region: 'hang', tick: 1, seq: 0, i: a!.i, j: a!.j, power: 200 });
    forest.apply({ kind: 'chop', region: 'hang', tick: 1, seq: 1, i: b!.i, j: b!.j, power: 200 });
    forest.apply({ kind: 'plant', region: 'hang', tick: 2, seq: 2, i: b!.i, j: b!.j, species: 1 });
    source.clear([{ x0: -1e5, z0: -1e5, x1: 1e5, z1: 1e5 }]);
    expect(source.hides(forest.at(a!.i, a!.j, day)!)).toBe(true);
    expect(source.hides(forest.at(b!.i, b!.j, day)!)).toBe(false);
    source.clear([]);
    expect(source.hides(forest.at(a!.i, a!.j, day)!)).toBe(false);
  });
});
