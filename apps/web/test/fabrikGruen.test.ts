import { digPlace, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { describe, expect, it } from 'vitest';
import { ORIGIN, SIDE, Hill, type Ground } from '@brett-und-blatt/fabrik-gelaende/hill';
import { GROW_TICKS, Regrowth, growthOf, type GrowStore } from '@brett-und-blatt/fabrik-gelaende/regrow';
import { BUILDING } from '@brett-und-blatt/fabrik';

const ground: Ground = digPlace(holeSpielWelt());
const MINUTE = 60 * 20;

/** Ebnet irgendwo am Hang und gibt die veränderten Punkte zurück. */
function levelled(hill: Hill): [number, number][] {
  expect(hill.level(20 * SIDE + 20)).toBeNull();
  return hill.dig.state().columns.map(([index]): [number, number] => {
    const width = hill.area.region.tw * 32;
    return [hill.area.region.tx * 32 + (index % width), hill.area.region.tz * 32 + Math.floor(index / width)];
  }).filter(([i, j]) => Math.abs(i - ORIGIN.i - 10) < 8 && Math.abs(j - ORIGIN.j - 10) < 8);
}

const memory = (): GrowStore => {
  const map = new Map<string, string>();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
};

describe('Erde wächst wieder zu', () => {
  it('beginnt nach wenigen Minuten und ist nach der Höchstzeit überall fertig', () => {
    const all = Array.from({ length: 400 }, (_, n) => [n % 20, Math.floor(n / 20)] as const);
    const share = (minutes: number): number => all.filter(([i, j]) => growthOf(minutes * MINUTE, i * 3, j * 5) > 0).length / all.length;
    expect(share(1)).toBe(0);
    expect(share(3)).toBeGreaterThan(0);
    expect(share(3)).toBeLessThan(0.9);
    expect(share(7)).toBe(1);
    expect(all.every(([i, j]) => growthOf(GROW_TICKS, i, j) === 1)).toBe(true);
  });

  it('lässt nur das Aussehen nachwachsen: Höhe und Boden des Spielstands bleiben', () => {
    const hill = new Hill(ground);
    const points = levelled(hill);
    const before = JSON.stringify(hill.dig.state().columns);
    expect(points.length).toBeGreaterThan(5);
    for (const [i, j] of points) expect(hill.field.surface(i, j)?.grown ?? 0).toBe(0);
    const [tx, tz] = [Math.floor(points[0]![0] / 32), Math.floor(points[0]![1] / 32)];
    const drawn = hill.field.revision(tx, tz);
    hill.skip(17 * MINUTE);
    for (const [i, j] of points) expect(hill.field.surface(i, j)?.grown).toBe(1);
    expect(hill.field.revision(tx, tz)).toBeGreaterThan(drawn);
    expect(JSON.stringify(hill.dig.state().columns)).toBe(before);
  });

  it('bleibt unter Häusern Erde und wächst erst nach dem Abreißen zu', () => {
    const hill = new Hill(ground);
    expect(hill.build({ art: 'haus', type: BUILDING.field, feld: 20 * SIDE + 20, ware: -1 })).toBeNull();
    hill.skip(17 * MINUTE);
    // Ein abgegrabener oder aufgefüllter Punkt an den Feldern des Hauses.
    const house = [...hill.site.buildings.values()][0]!;
    const [a, b] = [Math.floor((house.at % SIDE) / 2), Math.floor(house.at / SIDE / 2)];
    const [i, j] = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([da, db]) => [ORIGIN.i + a + da!, ORIGIN.j + b + db!] as const).find(([x, y]) => hill.field.surface(x, y))!;
    expect(hill.field.surface(i, j)?.grown ?? 0).toBe(0);
    expect(hill.build({ art: 'abreissen', felder: [house.at] })).toBeNull();
    hill.skip(MINUTE);
    expect(hill.field.surface(i, j)?.grown ?? 0).toBe(0);
    hill.skip(17 * MINUTE);
    expect(hill.field.surface(i, j)?.grown).toBe(1);
  });

  it('merkt sich das Alter auf dem Gerät; ohne Merker ist Altes zugewachsen', () => {
    const hill = new Hill(ground);
    const [[i, j]] = levelled(hill) as [[number, number]];
    const store = memory();
    const open = (now: number, from: GrowStore | null) => new Regrowth(hill.dig, hill.area.region, () => false, now, from);
    expect(open(10_000, null).grown(i, j)).toBe(1);
    const first = open(10_000, null);
    expect(first.grown(i, j)).toBe(1);
    // Ein Gerät, das beim Einebnen dabei war, merkt sich den Zeitpunkt und behält ihn nach dem Neuladen.
    store.setItem(`brett-und-blatt:fabrik:gruen:${hill.area.region.id}`, JSON.stringify({ tick: 10_000, spots: [] }));
    open(10_000, store).check(10_100);
    expect(open(10_200, store).grown(i, j)).toBe(0);
    expect(open(10_200 + GROW_TICKS + MINUTE, store).grown(i, j)).toBe(1);
  });
});
