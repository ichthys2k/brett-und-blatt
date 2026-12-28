import { describe, expect, it } from 'vitest';
import { clearArea, createExcavator, paint, stepExcavator } from '../src/console/abbauProbe/excavator';
import { SecondMeter, summarize, type Second } from '../src/console/abbauProbe/measure';
import {
  CLAY, FLOOR_CM, ROCK, SAND, SIZE, SLIDE_BUDGET, createTerrain, dig, fingerprint, isEdge, materialAt, slide, topOf, type Terrain,
} from '../src/console/abbauProbe/terrain';

const total = (t: Terrain) => t.rock.reduce((a, b) => a + b, 0) + t.clay.reduce((a, b) => a + b, 0) + t.sand.reduce((a, b) => a + b, 0);

/** Ebene Fläche mit einem Klotz aus `material` in der Mitte. */
function block(material: typeof ROCK | typeof CLAY | typeof SAND): Terrain {
  const t = createTerrain();
  for (const layer of [t.rock, t.clay, t.sand]) layer.fill(0);
  const layer = [t.rock, t.clay, t.sand][material]!;
  for (let z = 60; z < 68; z++) for (let x = 60; x < 68; x++) layer[z * SIZE + x] = 1000;
  // Ein Stich am Rand weckt das Rutschen, wie beim Graben.
  for (let z = 60; z < 68; z++) for (let x = 60; x < 68; x++) dig(t, x, z, 0, 4);
  return t;
}

function settle(t: Terrain): void {
  for (let i = 0; t.waiting > 0; i++) {
    if (i > 20_000) throw new Error('rutscht endlos');
    expect(slide(t)).toBeLessThanOrEqual(SLIDE_BUDGET);
  }
}

function steepest(t: Terrain): number {
  let max = 0;
  for (let z = 1; z < SIZE - 2; z++) for (let x = 1; x < SIZE - 2; x++) {
    const h = topOf(t, z * SIZE + x);
    max = Math.max(max, Math.abs(h - topOf(t, z * SIZE + x + 1)), Math.abs(h - topOf(t, (z + 1) * SIZE + x)));
  }
  return max;
}

describe('Abbau-Probe: Gelände', () => {
  it('Sand läuft flach aus, Lehm steht steiler, Fels bleibt stehen, und nichts geht verloren', () => {
    const slopes = ([SAND, CLAY, ROCK] as const).map((material) => {
      const t = block(material);
      const before = total(t);
      settle(t);
      expect(total(t)).toBe(before);
      return steepest(t);
    });
    expect(slopes[0]).toBeLessThanOrEqual(115);
    expect(slopes[1]).toBeGreaterThan(115);
    expect(slopes[1]).toBeLessThanOrEqual(168);
    expect(slopes[2]).toBe(999);
  });

  it('der Hügel liegt anfangs still, hat alle drei Materialien und ist bewachsen', () => {
    const t = createTerrain();
    expect(t.waiting).toBe(0);
    expect(t.bare.includes(1)).toBe(false);
    expect(Math.min(...t.clay, ...t.sand)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...Array.from(t.rock, (_, cell) => topOf(t, cell)))).toBeGreaterThan(3000);
  });

  it('gräbt schichtweise, zählt richtig und nie unter die Sohle', () => {
    const t = createTerrain();
    const before = total(t);
    for (let i = 0; i < 3000; i++) {
      dig(t, 64, 64, 2, 40);
      slide(t);
    }
    settle(t);
    expect(before - total(t)).toBe(t.dug[0] + t.dug[1] + t.dug[2]);
    expect(t.dug.every((cm) => cm > 0)).toBe(true);
    expect(topOf(t, 64 * SIZE + 64)).toBeGreaterThanOrEqual(FLOOR_CM);
    expect(Math.min(...t.clay, ...t.sand)).toBeGreaterThanOrEqual(0);
  });

  it('gleiche Befehle ergeben dasselbe Gelände', () => {
    const run = () => {
      const t = createTerrain();
      const e = createExcavator(20, 64);
      paint(e, t, 80, 64, 6);
      for (let i = 0; i < 1500; i++) {
        if (i % 3 === 0) dig(t, 50 + (i % 30), 60, 2, 12);
        stepExcavator(e, t);
        slide(t);
      }
      return fingerprint(t);
    };
    expect(run()).toBe(run());
  });
});

describe('Abbau-Probe: Bagger', () => {
  it('trägt das gemalte Gebiet bis auf die tiefste Stelle ab und hört dann auf', () => {
    const t = createTerrain();
    const e = createExcavator(20, 64);
    paint(e, t, 90, 64, 4);
    const floor = e.floor;
    for (let i = 0; i < 60_000 && (e.target >= 0 || i < 5 || t.waiting > 0); i++) {
      stepExcavator(e, t);
      slide(t);
    }
    e.area.forEach((on, cell) => {
      if (on) expect(topOf(t, cell)).toBeLessThanOrEqual(floor + 5);
      else if (isEdge(cell % SIZE, Math.floor(cell / SIZE))) expect(t.bare[cell]).toBe(0);
    });
    expect(e.target).toBe(-1);
    expect(materialAt(t, 0)).toBeDefined();
    clearArea(e, t);
    expect(e.area.includes(1)).toBe(false);
  });
});

describe('Abbau-Probe: Messung', () => {
  const second = (fps: number): Second => ({ fps, longest: 20, compute: 1, computePeak: 2, triangles: 10, drawCalls: 3 });
  it('besteht nur über die volle Zeit und ohne schwachen Abschnitt', () => {
    expect(summarize(Array.from({ length: 600 }, () => second(60))).passed).toBe(true);
    expect(summarize(Array.from({ length: 599 }, () => second(60))).passed).toBe(false);
    expect(summarize(Array.from({ length: 600 }, (_, i) => second(i >= 300 && i < 310 ? 25 : 60))).passed).toBe(false);
  });
  it('fasst Bilder zu Sekunden zusammen', () => {
    const meter = new SecondMeter();
    let out: Second | null = null;
    for (let i = 0; i < 50; i++) out = meter.add(20, 1, 5, 2) ?? out;
    expect(out?.fps).toBeCloseTo(50);
    expect(out?.compute).toBe(1);
  });
});
