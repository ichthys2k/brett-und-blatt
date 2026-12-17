import { PASS_PET_IDS } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import {
  ANIMAL_HOME_RADIUS,
  ANIMAL_KINDS,
  ANIMAL_MIN_GROUND,
  AnimalWorld,
  MAX_ANIMALS,
  animalsEnabled,
  animalsOfChunk,
  stepAnimal,
  type SurfaceAt,
} from '../src/tiere';

const flat: SurfaceAt = () => 10;
const lake: SurfaceAt = (x) => (x > 20 ? null : 10);

describe('Tiere (#1689)', () => {
  it('nutzt nur vorhandene Passtiere', () => {
    for (const k of ANIMAL_KINDS) expect(PASS_PET_IDS).toContain(k);
  });

  it('erzeugt je Chunk immer dieselben Tiere (deterministisch)', () => {
    for (let cx = -3; cx <= 3; cx += 1) {
      for (let cz = -3; cz <= 3; cz += 1) {
        expect(animalsOfChunk('seed', cx, cz, flat)).toEqual(animalsOfChunk('seed', cx, cz, flat));
      }
    }
    const a = JSON.stringify(animalsOfChunk('a', 1, 1, flat));
    const some = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => JSON.stringify(animalsOfChunk('b', i, 0, flat)));
    expect(some.some((s) => s !== a)).toBe(true);
  });

  it('setzt Tiere nur an Land und innerhalb des Chunks', () => {
    let total = 0;
    for (let cx = 0; cx < 12; cx += 1) {
      const list = animalsOfChunk('seed', cx, 0, flat);
      total += list.length;
      expect(list.length).toBeLessThanOrEqual(2);
      for (const a of list) {
        expect(a.x).toBeGreaterThanOrEqual(cx * 16);
        expect(a.x).toBeLessThan(cx * 16 + 16);
        expect(a.y).toBeGreaterThanOrEqual(ANIMAL_MIN_GROUND);
      }
    }
    expect(total).toBeGreaterThan(0);
    expect(animalsOfChunk('seed', 0, 0, () => 5)).toEqual([]);
    expect(animalsOfChunk('seed', 0, 0, () => null)).toEqual([]);
  });

  it('bewegt sich reproduzierbar und bleibt in Heimatnähe', () => {
    const start = animalsOfChunk('seed', 0, 0, flat)[0] ?? animalsOfChunk('seed', 1, 0, flat)[0]!;
    const run = () => {
      let a = start;
      let moved = false;
      for (let i = 0; i < 4000; i += 1) {
        a = stepAnimal(a, 0.05, flat);
        if (a.x !== start.x || a.z !== start.z) moved = true;
        expect(Math.hypot(a.x - a.homeX, a.z - a.homeZ)).toBeLessThanOrEqual(ANIMAL_HOME_RADIUS + 0.2);
      }
      return { a, moved };
    };
    const one = run();
    expect(one.moved).toBe(true);
    expect(run().a).toEqual(one.a);
  });

  it('geht nicht ins Wasser und nicht über hohe Stufen', () => {
    const a = { ...animalsOfChunk('seed', 0, 0, flat)[0] ?? animalsOfChunk('seed', 1, 0, flat)[0]!, x: 19.5, z: 8.5, homeX: 19.5, homeZ: 8.5 };
    let cur = a;
    for (let i = 0; i < 3000; i += 1) {
      cur = stepAnimal(cur, 0.05, lake);
      expect(cur.x).toBeLessThanOrEqual(20);
    }
    const step: SurfaceAt = (x) => (x > 5 ? 13 : 10);
    cur = { ...a, x: 4.5, homeX: 4.5 };
    for (let i = 0; i < 3000; i += 1) {
      cur = stepAnimal(cur, 0.05, step);
      expect(cur.x).toBeLessThanOrEqual(5);
    }
  });

  it('belebt Chunks im Umkreis, begrenzt die Anzahl und verwirft Ferne', () => {
    const w = new AnimalWorld('seed');
    const created = w.sync(0, 0, flat);
    expect(created.length).toBeGreaterThan(0);
    expect(w.count()).toBeLessThanOrEqual(MAX_ANIMALS);
    expect(w.sync(0, 0, flat)).toEqual([]);
    const before = w.list().map((a) => a.id);
    w.step(0.1, flat);
    expect(w.list().map((a) => a.id)).toEqual(before);
    w.sync(40, 40, flat);
    for (const a of w.list()) expect(a.id.startsWith('t0_0')).toBe(false);
  });

  it('Schalter ist standardmäßig aus', () => {
    expect(animalsEnabled({ search: '', hash: '' })).toBe(false);
    expect(animalsEnabled({ search: '?tiere=1', hash: '' })).toBe(true);
    expect(animalsEnabled({ search: '', hash: '#/welt/kloetzchenland?tiere=1' })).toBe(true);
    expect(animalsEnabled({ search: '', hash: '' }, '1')).toBe(true);
    expect(animalsEnabled({ search: '?tiere=0', hash: '' }, '1')).toBe(false);
  });
});
