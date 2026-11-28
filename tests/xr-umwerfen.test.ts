/** VR-Taverne T7 (#914): Umwerfen, Tisch hauen, Ruhe, Speicher für umgeworfene Figuren. */
import { describe, expect, it } from 'vitest';
import { KNOCK_SPEED, atRest, bumpVelocity, handKnocks, knockStore, knockVelocity } from '../apps/xr/src/knock';

const piece = (id: string) => ({ id, object: {} as never, position: [0, 0.8, 0] as [number, number, number], quaternion: [0, 0, 0, 1] as [number, number, number, number], scale: [1, 1, 1] as [number, number, number], linear: [0, 1, 0] as [number, number, number], angular: [0, 0, 0] as [number, number, number] });

describe('Umwerfen (T7)', () => {
  it('nur eine schnelle Hand in der Nähe wirft um', () => {
    expect(handKnocks([0, 0.8, 0], [1, 0, 0], [0.03, 0.8, 0])).toBe(true);
    expect(handKnocks([0, 0.8, 0], [KNOCK_SPEED * 0.5, 0, 0], [0.03, 0.8, 0])).toBe(false);
    expect(handKnocks([0, 0.8, 0], [1, 0, 0], [0.2, 0.8, 0])).toBe(false);
  });

  it('Schwung folgt der Hand und geht etwas nach oben', () => {
    const v = knockVelocity([1, -2, 0]);
    expect(v[0]).toBeCloseTo(0.8, 9);
    expect(v[1]).toBeGreaterThan(0);
  });

  it('Tisch hauen: jede Figur hüpft nach oben, gleiche Nummer gleicher Sprung', () => {
    for (let i = 0; i < 40; i += 1) {
      const v = bumpVelocity(i);
      expect(v.linear[1]).toBeGreaterThan(1);
      expect(Math.hypot(v.linear[0], v.linear[2])).toBeLessThan(0.6);
      expect(bumpVelocity(i)).toEqual(v);
    }
    expect(bumpVelocity(1)).not.toEqual(bumpVelocity(2));
  });

  it('Ruhe erst, wenn sich nichts mehr bewegt', () => {
    expect(atRest([0.01, 0.02])).toBe(true);
    expect(atRest([0.01, 0.2])).toBe(false);
    expect(atRest([])).toBe(true);
  });

  it('Speicher: umwerfen, aufräumen, zurück; hauen trifft alle angemeldeten Figuren', () => {
    const seen: number[] = [];
    const off = knockStore.subscribe(() => seen.push(knockStore.knocked.size));
    knockStore.add(piece('a'));
    knockStore.add(piece('a'));
    expect(knockStore.knocked.size).toBe(1);
    const before = knockStore.tidyRequest;
    knockStore.tidy();
    expect(knockStore.tidyRequest).toBe(before + 1);
    knockStore.remove('a');
    expect(knockStore.knocked.size).toBe(0);
    const hits: string[] = [];
    knockStore.pieces.set('x', () => hits.push('x'));
    knockStore.pieces.set('y', () => hits.push('y'));
    knockStore.bump();
    expect(hits).toEqual(['x', 'y']);
    knockStore.pieces.clear();
    knockStore.add(piece('b'));
    knockStore.clear();
    expect(knockStore.knocked.size).toBe(0);
    off();
    expect(seen.length).toBeGreaterThan(2);
  });
});
