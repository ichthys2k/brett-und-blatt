import { describe, expect, it } from 'vitest';
import { KnockStore, stepSpringGrab, type V3 } from '../src/knock';

describe('Physik-Greifen im Browser (P4, #1458)', () => {
  it('Feder-Nachführung bewegt die Figur weich zum Ziel und bremst sauber ab', () => {
    let s = { x: 0, z: 0, vx: 0, vz: 0 };
    for (let i = 0; i < 60; i++) {
      s = stepSpringGrab(s, 0.2, -0.1, 1 / 60);
    }
    expect(s.x).toBeCloseTo(0.2, 2);
    expect(s.z).toBeCloseTo(-0.1, 2);
    expect(Math.hypot(s.vx, s.vz)).toBeLessThan(0.05);
  });

  it('knockNearby stößt nahe stehende Figuren an und schont die gegriffene sowie ferne Figuren', () => {
    const store = new KnockStore();
    const hits: { id: string; linear: V3; angular: V3 }[] = [];
    store.pieces.set('held', (l, a) => hits.push({ id: 'held', linear: l, angular: a }));
    store.positions.set('held', () => [0, 0, 0]);

    store.pieces.set('near', (l, a) => hits.push({ id: 'near', linear: l, angular: a }));
    store.positions.set('near', () => [0.02, 0, 0.01]);

    store.pieces.set('far', (l, a) => hits.push({ id: 'far', linear: l, angular: a }));
    store.positions.set('far', () => [0.25, 0, 0]);

    const count = store.knockNearby(0, 0, 0.6, 0.1, 0.04, 'held');
    expect(count).toBe(1);
    expect(hits).toHaveLength(1);
    expect(hits[0]!.id).toBe('near');
    expect(hits[0]!.linear[0]).toBeGreaterThan(0);
    expect(hits[0]!.linear[1]).toBeGreaterThan(0.2);
  });

  it('knockNearby tut nichts bei stillstehender Hand', () => {
    const store = new KnockStore();
    let knocked = false;
    store.pieces.set('near', () => {
      knocked = true;
    });
    store.positions.set('near', () => [0.01, 0, 0]);
    expect(store.knockNearby(0, 0, 0.01, 0, 0.04)).toBe(0);
    expect(knocked).toBe(false);
  });
});
