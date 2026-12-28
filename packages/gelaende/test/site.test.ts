import { describe, expect, it } from 'vitest';
import {
  DigSite, HEIGHT_MIN, MATERIALS, SLIDE_BUDGET, SLIDE_STEP, diagonalStep, freezeGround, validColumn, validCommand,
  type MaterialId, type Region, type Strata, type TerrainCommand,
} from '../src';

const REGION: Region = { id: 'berg', layer: 'shared', owner: '', tx: -1, tz: 0, tw: 2, th: 2 };
const SOIL = 1;
const CLAY = 2;
const SAND = 3;
const LIME = 4;

const only = (material: MaterialId): Strata => ({ version: 1, bands: () => [{ material, bottom: HEIGHT_MIN }] });
/** Zwei Meter Erde, drei Meter Lehm, darunter Kalk. */
const MIXED: Strata = { version: 1, bands: (_i, _j, g) => [{ material: SOIL, bottom: g - 200 }, { material: CLAY, bottom: g - 500 }, { material: LIME, bottom: HEIGHT_MIN }] };
const FLAT = freezeGround(REGION, () => 10);
const HILL = freezeGround(REGION, (x, z) => Math.max(0, 40 - Math.hypot(x, z - 64) * 0.7));

let seq = 0;
const dig = (i: number, j: number, units: number): TerrainCommand => ({ kind: 'dig', tick: 0, seq: seq++, region: 'berg', i, j, units });
const dump = (i: number, j: number, units: number, material: MaterialId): TerrainCommand => ({ ...dig(i, j, units), kind: 'dump', material });

/** Menge je Stoff im ganzen Gebiet; gewachsener Boden zählt über sein Gestein. */
function amounts(site: DigSite, ground: typeof FLAT, strata: Strata): number[] {
  const out = MATERIALS.map(() => 0);
  for (const [index, column] of site.state().columns) {
    for (const [m, n] of column.loose) out[m - 1]! += n;
    let from = ground.cm[index]!;
    for (const { material, bottom } of strata.bands(0, 0, from)) {
      const to = Math.max(bottom, column.firm);
      if (to < from) out[material - 1]! -= from - to;
      from = Math.min(from, to);
    }
  }
  return out;
}

function steepestLoose(site: DigSite): void {
  const { tx, tz, tw, th } = REGION;
  for (let j = tz * 32 + 1; j < (tz + th) * 32 - 1; j++) for (let i = tx * 32 + 1; i < (tx + tw) * 32 - 1; i++) {
    const top = site.surface(i, j);
    if (!top?.loose) continue;
    const { looseStep } = MATERIALS[top.material - 1]!;
    for (const [di, dj] of [[-1, 0], [1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]] as const) {
      const [a, b] = [i + di, j + dj];
      if (a <= tx * 32 || a >= (tx + tw) * 32 - 1 || b <= tz * 32 || b >= (tz + th) * 32 - 1) continue;
      expect(site.cm(i, j) - site.cm(a, b)).toBeLessThanOrEqual(di && dj ? diagonalStep(looseStep) : looseStep);
    }
  }
}

describe('Abbaugebiet: gehaltene Punkte', () => {
  it('bleiben beim Rutschen stehen, auch aus einem geladenen Stand, und nichts geht verloren', () => {
    const holds = (i: number, j: number) => Math.abs(i - 4) <= 1 && Math.abs(j - 32) <= 1;
    const site = new DigSite(REGION, FLAT, only(LIME), undefined, holds);
    for (let k = 0; k < 12; k++) site.apply(dump(0, 32, 1000, SAND));
    site.slide(50);
    const again = new DigSite(REGION, FLAT, only(LIME), JSON.parse(JSON.stringify(site.state())), holds);
    for (const s of [site, again]) {
      s.settle();
      for (let j = 31; j <= 33; j++) for (let i = 3; i <= 5; i++) expect(s.cm(i, j)).toBe(1000);
      expect(amounts(s, FLAT, only(LIME))[SAND - 1]).toBe(12_000);
    }
    expect(again.state()).toEqual(site.state());
    // Ohne den Halt läge dort Sand.
    const free = new DigSite(REGION, FLAT, only(LIME));
    for (let k = 0; k < 12; k++) free.apply(dump(0, 32, 1000, SAND));
    free.settle();
    expect(free.cm(4, 32)).toBeGreaterThan(1000);
  });
});

describe('Abbaugebiet: Rutschen', () => {
  it.each(MATERIALS.map((m) => [m.name, m.id] as const))('%s bildet eine Halde mit seiner Böschung, ohne Verlust', (_name, id) => {
    const site = new DigSite(REGION, FLAT, only(LIME));
    for (let k = 0; k < 12; k++) {
      expect(site.apply(dump(0, 32, 1000, id))).toEqual([[id, 1000]]);
      site.slide();
    }
    site.settle();
    steepestLoose(site);
    expect(amounts(site, FLAT, only(LIME))[id - 1]).toBe(12_000);
  });

  it('ein Graben im Kalk bleibt senkrecht stehen, im Sand läuft er zu', () => {
    const depth = (material: MaterialId) => {
      const site = new DigSite(REGION, FLAT, only(material));
      site.apply(dig(0, 32, 900));
      site.settle();
      return 1000 - site.cm(0, 32);
    };
    expect(depth(LIME)).toBe(900);
    expect(depth(SAND)).toBeLessThan(300);
  });

  it('nur der oberste Stoff rutscht: Die Kalkwand unter dem Lehm bleibt', () => {
    const site = new DigSite(REGION, FLAT, MIXED);
    for (let k = 0; k < 3; k++) site.apply(dig(0, 32, 1000));
    site.settle();
    expect(site.column(1, 32).firm).toBeGreaterThanOrEqual(500);
    steepestLoose(site);
  });

  it('ein unberührter Steilhang bleibt liegen, wenn am Fuß ein Spatenstich fällt', () => {
    const cliff = freezeGround(REGION, (x) => (x > 0 ? 60 - Math.max(0, 12 - x) * 4 : 12));
    const site = new DigSite(REGION, cliff, only(SOIL));
    site.apply(dig(0, 32, 200));
    site.settle();
    const touched = site.state().columns.length;
    expect(touched).toBeGreaterThan(1);
    expect(touched).toBeLessThan(40);
  });

  it('hält sich an Budget und Schrittgröße', () => {
    const site = new DigSite(REGION, FLAT, only(LIME));
    for (let i = -20; i < 20; i++) for (let j = 10; j < 50; j++) site.apply(dump(i, j, ((i * 7 + j * 13) & 7) * 90 + 1, SAND));
    expect(site.waiting).toBeGreaterThan(SLIDE_BUDGET);
    expect(site.slide()).toBe(SLIDE_BUDGET);
    const single = new DigSite(REGION, FLAT, only(LIME));
    single.apply(dump(0, 32, 1000, SAND));
    single.slide(1);
    expect(single.cm(0, 32)).toBe(2000 - SLIDE_STEP);
  });
});

describe('Abbaugebiet: Befehle und Stand', () => {
  /** Buntes Graben und Schütten; `budget` ändert nur, in welchen Portionen gerutscht wird. */
  function play(site: DigSite, from: number, to: number): void {
    for (let k = from; k < to; k++) {
      const i = ((k * 7919) % 50) - 25;
      const j = 6 + ((k * 104_729) % 50);
      const command = k % 3 ? dig(i, j, 1 + ((k * 31) % 200)) : dump(i, j, 1 + ((k * 17) % 300), 1 + (k % 6));
      expect(validCommand(command)).toBe(true);
      site.apply(command);
      site.slide();
    }
  }

  it('was verschwindet, ist gegraben; je Stoff geht die Rechnung auf', () => {
    const site = new DigSite(REGION, HILL, MIXED);
    const balance = MATERIALS.map(() => 0);
    for (let k = 0; k < 1500; k++) {
      const i = ((k * 7919) % 40) - 20;
      const j = 12 + ((k * 104_729) % 40);
      const command = k % 4 ? dig(i, j, 90) : dump(i, j, 200, 1 + (k % 6));
      for (const [m, n] of site.apply(command)) balance[m - 1]! += command.kind === 'dig' ? -n : n;
      site.slide();
    }
    site.settle();
    expect(amounts(site, HILL, MIXED)).toEqual(balance);
    steepestLoose(site);
    for (const [index, column] of site.state().columns) expect(validColumn(column, HILL.cm[index]!)).toBe(true);
  });

  it('gleiche Befehle ergeben denselben Stand, auch wenn dazwischen gespeichert und geladen wird', () => {
    const whole = new DigSite(REGION, HILL, MIXED);
    play(whole, 0, 1200);
    const first = new DigSite(REGION, HILL, MIXED);
    play(first, 0, 700);
    expect(first.waiting).toBeGreaterThan(0);
    const second = new DigSite(REGION, HILL, MIXED, JSON.parse(JSON.stringify(first.state())));
    play(second, 700, 1200);
    expect(second.state()).toEqual(whole.state());
  });

  it('das Budget ändert am Endstand nichts', () => {
    const ends = [7, SLIDE_BUDGET, 100_000].map((budget) => {
      const site = new DigSite(REGION, HILL, MIXED);
      for (let k = 0; k < 40; k++) site.apply(dig(k % 5, 32, 400));
      while (site.waiting) site.slide(budget);
      return site.state();
    });
    expect(ends[1]).toEqual(ends[0]);
    expect(ends[2]).toEqual(ends[0]);
  });

  it('der Rand, fremde Gebiete und die Höhengrenzen bleiben unangetastet', () => {
    const site = new DigSite(REGION, FLAT, only(LIME));
    expect(site.apply(dig(-32, 10, 50))).toEqual([]);
    expect(site.apply({ ...dig(0, 32, 50), region: 'anders' })).toEqual([]);
    for (let k = 0; k < 10; k++) site.apply(dig(0, 32, 1000));
    expect(site.cm(0, 32)).toBe(HEIGHT_MIN);
    expect(site.apply(dig(0, 32, 10))).toEqual([]);
    expect(() => site.cm(99, 0)).toThrow();
  });

  it('Grabkraft: Lockeres kostet 1, Gewachsenes seine Härte', () => {
    const site = new DigSite(REGION, FLAT, MIXED);
    expect(site.unitsFor(0, 32, 200)).toBe(200);
    expect(site.unitsFor(0, 32, 210)).toBe(205);
    expect(site.unitsFor(0, 32, 200 + 600 + 41)).toBe(510);
    site.apply(dump(0, 32, 30, SAND));
    expect(site.unitsFor(0, 32, 31)).toBe(31);
    expect(site.apply(dig(0, 32, 31))).toEqual([[SAND, 30], [SOIL, 1]]);
  });

  it('meldet geänderte Kacheln, auch die Nachbarn an der Naht, und Unberührtes als Gras', () => {
    const site = new DigSite(REGION, FLAT, only(LIME));
    expect(site.surface(10, 10)).toBeNull();
    site.apply(dig(10, 10, 5));
    expect(site.surface(10, 10)).toEqual({ material: LIME, loose: false });
    expect([site.revision(0, 0), site.revision(-1, 0), site.revision(0, 1)]).toEqual([1, 0, 0]);
    site.apply(dig(0, 10, 5));
    expect([site.revision(0, 0), site.revision(-1, 0)]).toEqual([2, 1]);
    site.apply(dig(10, 31, 5));
    expect([site.revision(0, 0), site.revision(0, 1)]).toEqual([3, 1]);
  });
});
