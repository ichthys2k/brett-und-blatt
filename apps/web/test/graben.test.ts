import { heightAt, toCm, type HeightField } from '@brett-und-blatt/gelaende';
import { DigWork } from '@brett-und-blatt/graben';
import { loadWorksite, saveWorksite } from '@brett-und-blatt/werkort';
import { describe, expect, it } from 'vitest';
import { parseRoute } from '../src/lib/router';
import { PROBE_WORLD, START, meadow, meadowStrata, newProbe, walk, type Walker } from '../src/console/graben/meadow';

const slope = (rise: number): HeightField => ({ cm: (i) => toCm(Math.max(0, i * 2 * rise)), surface: () => null, revision: () => 0 });
function go(from: Walker, ground: HeightField, vx: number, seconds: number, jump = false): Walker {
  let w = from;
  for (let k = 0; k < seconds * 60; k++) w = walk(w, ground, vx, 0, jump, 1 / 60);
  return w;
}
const at = (x: number, y = 0): Walker => ({ x, y, z: 0, vy: 0, grounded: true });

describe('Probewiese fürs Graben', () => {
  it('lässt über lockere Hänge laufen, nicht über Felswände', () => {
    expect(go(at(-2), slope(0.7), 4, 2).x).toBeCloseTo(6);
    expect(go(at(-2), slope(2.5), 4, 2).x).toBeLessThan(0.1);
  });

  it('fällt, springt und landet auf dem Boden', () => {
    expect(go({ ...at(0, 5), grounded: false }, slope(0), 0, 2)).toMatchObject({ y: 0, grounded: true });
    const up = go(at(0), slope(0), 0, 0.2, true);
    expect(up.y).toBeGreaterThan(0.8);
    expect(up.grounded).toBe(false);
  });

  it('hebt die Figur, wenn der Boden unter ihr steigt', () => {
    const raised: HeightField = { ...slope(0), cm: () => 90 };
    expect(walk(at(0), raised, 0, 0, false, 1 / 60).y).toBeCloseTo(0.9);
  });

  it('gräbt an der Startstelle und behält alles beim Laden', () => {
    const work = new DigWork(newProbe(), { base: meadow, strata: meadowStrata });
    const input = { dig: true, dump: null, aim: { x: START.x, z: START.z - 3 }, feet: START };
    for (let k = 0; k < 60; k++) work.step(0.05, input);
    expect(work.bag.materials.length).toBeGreaterThan(0);
    const read = loadWorksite(saveWorksite(work.snapshot()), PROBE_WORLD);
    if (!read.ok) throw new Error(read.reason);
    const again = new DigWork(read.worksite, { base: meadow, strata: meadowStrata });
    expect(again.bag).toEqual(work.bag);
    expect(heightAt(again, START.x, START.z - 3)).toBe(heightAt(work, START.x, START.z - 3));
  });
});

describe('Graben in der offenen Welt', () => {
  it('gibt es nur mit dem Schalter und nie in einem Raum', () => {
    expect(parseRoute('#/welt/mutschelbach?aufbau=1')).toMatchObject({ name: 'world', worldId: 'mutschelbach', aufbau: true });
    expect(parseRoute('#/welt/mutschelbach?graben=1')).toMatchObject({ name: 'world', worldId: 'mutschelbach', graben: true });
    expect(parseRoute('#/welt/mutschelbach')).not.toHaveProperty('graben');
    expect(parseRoute('#/welt/mutschelbach?aufbau=1&anlieferung=1&auftrag=1')).toMatchObject({ aufbau: true, auftrag: true });
    expect(parseRoute('#/welt/mutschelbach?fabrik=1&auftrag=1')).not.toHaveProperty('auftrag');
    expect(parseRoute('#/welt/mutschelbach?graben=probe')).toMatchObject({ grabenProbe: true });
    expect(parseRoute('#/welt/mutschelbach?graben=probe')).not.toHaveProperty('graben');
    expect(parseRoute('#/welt/mutschelbach/ABCD?graben=1')).not.toHaveProperty('graben');
  });
});
