import { describe, expect, it } from 'vitest';
import { KNOCK_SPEED, KnockStore, REST_MS, TIDY_SECONDS, atRest, bumpVelocity, handKnocks, knockStore, knockVelocity, type Knocked } from '../src/knock';

const piece = (id: string): Knocked => ({
  id,
  object: {} as never,
  position: [0, 0.8, 0],
  quaternion: [0, 0, 0, 1],
  scale: [1, 1, 1],
  linear: [0, 1, 0],
  angular: [0, 0, 0],
});

describe('physik3d: Umwerfen und Aufräumen', () => {
  it('nur eine schnelle Hand in der Nähe wirft um', () => {
    expect(handKnocks([0, 0.8, 0], [1, 0, 0], [0.03, 0.8, 0])).toBe(true);
    expect(handKnocks([0, 0.8, 0], [KNOCK_SPEED * 0.5, 0, 0], [0.03, 0.8, 0])).toBe(false);
    expect(handKnocks([0, 0.8, 0], [1, 0, 0], [0.2, 0.8, 0])).toBe(false);
    expect(handKnocks([0, 0.8, 0], [1, 0, 0], [0.055, 0.8, 0], 0.5)).toBe(false);
  });

  it('Schwung folgt der Hand und geht leicht nach oben', () => {
    const v = knockVelocity([1, -2, -0.5]);
    expect(v[0]).toBeCloseTo(0.8, 9);
    expect(v[1]).toBeGreaterThan(0);
    expect(v[2]).toBeCloseTo(-0.4, 9);
  });

  it('Tisch hauen: jede Figur hüpft reproduzierbar nach oben', () => {
    for (let i = 0; i < 40; i += 1) {
      const v = bumpVelocity(i);
      expect(v.linear[1]).toBeGreaterThan(1);
      expect(Math.hypot(v.linear[0], v.linear[2])).toBeLessThan(0.6);
      expect(bumpVelocity(i)).toEqual(v);
    }
    expect(bumpVelocity(1)).not.toEqual(bumpVelocity(2));
  });

  it('Ruhe-Erkennung erst unterhalb des Limits', () => {
    expect(atRest([0.01, 0.02])).toBe(true);
    expect(atRest([0.01, 0.03])).toBe(false);
    expect(atRest([0.01, 0.2])).toBe(false);
    expect(atRest([])).toBe(true);
    expect(REST_MS).toBe(3000);
    expect(TIDY_SECONDS).toBe(0.6);
  });

  it('KnockStore verwaltet umgestoßene Figuren, Aufräumen und Hauen sauber', () => {
    const store = new KnockStore();
    const events: number[] = [];
    const off = store.subscribe(() => events.push(store.knocked.size));

    store.add(piece('a'));
    store.add(piece('a'));
    expect(store.knocked.size).toBe(1);

    const beforeTidy = store.tidyRequest;
    store.tidy();
    expect(store.tidyRequest).toBe(beforeTidy + 1);

    // Leeres tidy() zählt nicht hoch.
    store.returning.add('a');
    store.remove('a');
    expect(store.knocked.size).toBe(0);
    expect(store.returning.size).toBe(0);
    store.tidy();
    expect(store.tidyRequest).toBe(beforeTidy + 1);

    const hits: string[] = [];
    store.pieces.set('x', (linear) => hits.push(`x:${linear[1] > 0}`));
    store.pieces.set('y', (linear) => hits.push(`y:${linear[1] > 0}`));
    store.bump(1.5);
    expect(hits).toEqual(['x:true', 'y:true']);

    store.add(piece('b'));
    store.add(piece('c'));
    store.returning.add('b');
    store.clear();
    expect(store.knocked.size).toBe(0);
    expect(store.returning.size).toBe(0);
    off();
    expect(events.length).toBeGreaterThanOrEqual(4);
    expect(knockStore).toBeInstanceOf(KnockStore);
  });
});
