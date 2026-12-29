import { BUILDING, WARE, heightsFrom, isLevel, levelOf } from '@brett-und-blatt/fabrik';
import { UNITS_PER_WARE } from '@brett-und-blatt/gelaende';
import { digPlace, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { describe, expect, it } from 'vitest';
import { ROUTES_WITHOUT_PLACE } from '../src/console/consoleTabs';
import { parseRoute } from '../src/lib/router';
import { hausGeometrie, warenfarbe } from '../src/console/echazwerk/haeuser';
import { Bauer } from '../src/console/echazwerk/bauer';
import { heightOn, rampsOf } from '../src/console/fabrikGelaende/belts';
import { groundWeights } from '../src/console/fabrikGelaende/scene';
import { Hill, ORIGIN, REGION, SIDE, exampleHill, fullHill, type Ground } from '@brett-und-blatt/fabrik-gelaende/hill';

const place = digPlace(holeSpielWelt());
const ground: Ground = place;
const cell = (x: number, y: number): number => y * SIDE + x;
const house = (hill: Hill, key: keyof typeof BUILDING, x: number, y: number): string | null => hill.build({ art: 'haus', type: BUILDING[key], feld: cell(x, y), ware: -1 });

/** Kern und Gelände müssen immer dieselben Höhen haben, und unter keinem Haus darf es schief sein. */
function inStep(hill: Hill): void {
  expect(hill.site.heights).toEqual(heightsFrom(hill.dig, ORIGIN.i, ORIGIN.j, SIDE, SIDE));
  for (const b of hill.site.buildings.values()) expect(isLevel(hill.site, b.at, b.type)).toBe(true);
}

describe('Fabrik im Gelände', () => {
  it('liegt auf einem Hang der Welt, an dem überall gegraben werden darf', () => {
    for (let b = 0; b < 64; b++) for (let a = 0; a < 64; a++) expect(place.mayChange!(REGION.tx * 32 + a, REGION.tz * 32 + b)).toBe(true);
  });

  it('ebnet unter jedem Haus und stellt es auf die Höhe des Hangs', () => {
    const hill = new Hill(ground);
    const levels = [[10, 10], [60, 60], [100, 100], [20, 90]].map(([x, y]) => {
      const natural = hill.site.heights![cell(x!, y!)]!;
      expect(isLevel(hill.site, cell(x!, y!), { width: 2, height: 2 })).toBe(false);
      expect(house(hill, 'field', x!, y!)).toBeNull();
      const b = hill.site.buildings.get(hill.site.owner[cell(x!, y!)]!)!;
      const level = levelOf(hill.site, b.at, b.type);
      expect(Math.abs(level - natural)).toBeLessThan(100);
      return level;
    });
    expect(new Set(levels).size).toBe(4);
    expect(Math.max(...levels) - Math.min(...levels)).toBeGreaterThan(300);
    inStep(hill);
  });

  it('führt Bahnen über den Hang und nimmt sie samt Haus zurück', () => {
    const hill = new Hill(ground);
    expect(house(hill, 'woodlot', 20, 90)).toBeNull();
    expect(house(hill, 'store', 34, 100)).toBeNull();
    expect(hill.connect(cell(20, 90), cell(34, 100))).toBeNull();
    const heights = Array.from(hill.site.lanes, (v, lane) => (v ? hill.site.heights![lane >> 1]! : 0)).filter(Boolean);
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(100);
    hill.skip(20 * 120);
    expect([...hill.site.buildings.values()].find((b) => b.type.key === 'store')!.input[WARE.wood]).toBeGreaterThan(5);
    inStep(hill);
    expect([hill.undo(), hill.undo(), hill.undo()]).toEqual([null, null, null]);
    expect([hill.site.belts, hill.site.buildings.size]).toEqual([0, 0]);
    expect([hill.redo(), hill.redo(), hill.redo()]).toEqual([null, null, null]);
    expect(hill.site.buildings.size).toBe(2);
    inStep(hill);
  });

  it('legt Bahnen ohne Stufen auf den Hang, auch über die Grenze zweier Stränge', () => {
    const hill = exampleHill(ground);
    const { bau, site } = hill;
    let steepest = 0;
    for (const strand of bau.straenge) {
      const ramps = rampsOf(site, strand, bau.spuren);
      for (let i = 1; i < strand.spuren.length; i++) expect(ramps[i * 3]).toBeCloseTo(ramps[i * 3 - 1]!, 4);
      strand.spuren.forEach((lane, i) => {
        // In der Feldmitte liegt das Band knapp über dem Boden, den der Kern kennt.
        expect(heightOn(ramps, i + 0.5) - site.heights![lane >> 1]! / 100).toBeCloseTo(0.24, 4);
        steepest = Math.max(steepest, Math.abs(ramps[i * 3 + 2]! - ramps[i * 3]!));
      });
    }
    expect(steepest).toBeGreaterThan(0.1);
    expect(steepest).toBeLessThanOrEqual(0.51);
  });

  it('hat eine unverlinkte Adresse', () => {
    expect(parseRoute('#/fabrik-gelaende?technik=1')).toEqual({ name: 'hillFactory' });
    expect(ROUTES_WITHOUT_PLACE).toContain('hillFactory');
  });

  it('stellt Steinbrüche nur ans Vorkommen und ebnet nicht in der Grube', () => {
    const hill = new Hill(ground);
    expect(house(hill, 'quarry', 10, 10)).toMatch('Kalkstein');
    expect(hill.level(cell(50, 32))).toMatch('Kalkstein');
    expect(house(hill, 'quarry', 46, 40)).toBeNull();
    expect(hill.level(cell(80, 80))).toBeNull();
    expect(hill.level(cell(80, 80))).toMatch('eben');
    inStep(hill);
  });

  it('gräbt genau ab, was gefördert wurde, bis der Kalkstein zu Ende ist', () => {
    const hill = exampleHill(ground);
    inStep(hill);
    const quarry = [...hill.site.buildings.values()].find((b) => b.type.key === 'quarry')!;
    const volume = (): number => { let n = 0; for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) n += hill.dig.cm(REGION.tx * 32 + i, REGION.tz * 32 + j); return n; };
    const [before, mined] = [volume(), hill.site.deposits.get(1)!.mined];
    hill.skip(20 * 60);
    const more = hill.site.deposits.get(1)!.mined - mined;
    expect(more).toBeGreaterThan(20);
    expect(Math.abs(before - volume() - more * UNITS_PER_WARE)).toBeLessThanOrEqual(3 * UNITS_PER_WARE);
    hill.skip(20 * 60 * 90);
    expect([hill.stock, hill.trouble(quarry)]).toEqual([0, 'empty']);
    inStep(hill);
  });

  it('zeigt am vollen Lager den Stau bis zurück zum Steinbruch', () => {
    const hill = exampleHill(ground);
    const troubles = [...hill.site.buildings.values()].filter((b) => b.type.key === 'quarry').map((b) => hill.trouble(b));
    expect(troubles).toContain('blocked');
    expect(hill.ort.puls().straenge.some((v) => v & 128)).toBe(true);
    const stuck = [...hill.site.buildings.values()].find((b) => hill.trouble(b) === 'blocked')!;
    expect(hill.explain(stuck.at)).toMatch('kommt');
  });

  it('trägt eine volle Fabrik mit hunderten Häusern', () => {
    const hill = fullHill(ground);
    console.log(`Volle Fabrik: ${hill.site.buildings.size} Häuser, ${hill.site.belts} Bahnfelder, Vorkommen ${hill.stock}`);
    expect(hill.site.buildings.size).toBeGreaterThan(250);
    expect(hill.site.belts).toBeGreaterThan(2500);
    inStep(hill);
    const start = performance.now();
    hill.skip(20 * 60);
    console.log(`Kern samt Graben: ${((performance.now() - start) / 60).toFixed(2)} ms je Spielsekunde`);
  });

  it('lässt Steinmetz und Brecher am Hang aus Kalkstein Quader und Schotter machen', () => {
    const hill = new Hill(ground);
    for (const [key, x, y] of [['quarry', 46, 40], ['quarry', 54, 40], ['stonemason', 46, 60], ['crusher', 56, 60], ['store', 46, 76], ['store', 60, 76]] as const) expect(house(hill, key, x, y)).toBeNull();
    expect([hill.connect(cell(46, 40), cell(46, 60)), hill.connect(cell(54, 40), cell(56, 60)), hill.connect(cell(46, 60), cell(46, 76)), hill.connect(cell(56, 60), cell(60, 76))]).toEqual([null, null, null, null]);
    hill.skip(20 * 120);
    const stored = [...hill.site.buildings.values()].filter((b) => b.type.key === 'store');
    expect(stored.reduce((n, b) => n + (b.input[WARE.ashlar] ?? 0), 0)).toBeGreaterThan(3);
    expect(stored.reduce((n, b) => n + (b.input[WARE.gravel] ?? 0), 0)).toBeGreaterThan(3);
    inStep(hill);
  });

  it('zeichnet Steinmetz und Brecher mit eigener Gestalt und ihre Waren in eigener Farbe', () => {
    const shape = (key: keyof typeof BUILDING): string => Array.from(hausGeometrie(BUILDING[key], 0).getAttribute('position').array).join();
    expect(new Set([shape('stonemason'), shape('crusher'), shape('target')]).size).toBe(3);
    for (const ware of [WARE.limestone, WARE.ashlar, WARE.gravel]) expect(warenfarbe(ware)).not.toBe('#ffffff');
  });

  it('gibt nur dem freigelegten Boden Kalk oder Lehm, alles andere bleibt Gras', () => {
    const hill = new Hill(ground);
    const points = [ORIGIN.i + 25, ORIGIN.i + 5].map((i, n) => [i * 2, 0, (ORIGIN.j + (n === 0 ? 15 : 60)) * 2]).flat();
    expect([...groundWeights(points, (i, j) => hill.field.surface(i, j))]).toEqual([1, 0, 0, 0]);
    expect(house(hill, 'field', 10, 120 - 2)).toBeNull();
    expect([...groundWeights([(ORIGIN.i + 5) * 2, 0, (ORIGIN.j + 59) * 2], (i, j) => hill.field.surface(i, j))]).toEqual([0, 1]);
  });

  it('wählt mit Schritt und A auf der schmaleren Fläche das richtige Feld', () => {
    const hill = new Hill(ground);
    const bauer = new Bauer((zug) => void hill.build(zug));
    bauer.setzePlot(hill.plot(true));
    bauer.nimm({ art: 'haus', type: BUILDING.field, ware: -1 });
    bauer.setzeZeiger(cell(30, 90));
    bauer.schritt(0);
    bauer.schritt(1);
    expect(bauer.zeiger).toBe(cell(31, 91));
    expect(bauer.tippe(bauer.zeiger!)).toBe(true);
    expect(hill.site.owner[cell(31, 91)]).toBeGreaterThan(0);
  });
});
