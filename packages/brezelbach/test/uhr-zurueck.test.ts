import { describe, expect, it } from 'vitest';
import { BUILDINGS, buy, click, createBrezelbach, tick } from '../src';

const H = 3600_000;

describe('Uhr zurück und wieder vor (ANK-5)', () => {
  it('schreibt schon gutgeschriebene Zeit nicht erneut als Abwesenheit gut', () => {
    const t0 = Date.UTC(2026, 5, 10, 12);
    let s = tick(createBrezelbach(), 'a', t0).state;
    for (let i = 0; i < 400; i++) s = click(s, 'a', t0);
    s = buy(s, 'a', BUILDINGS[0]!.id, 5);
    s = tick(s, 'a', t0 + 10 * 60_000).state;
    // Vergleich: eine Minute echte Zeit ohne Uhrenspiel.
    const control = tick(s, 'a', t0 + 11 * 60_000).gained;
    s = tick(s, 'a', t0 - 3 * H).state;
    const forward = tick(s, 'a', t0 + 11 * 60_000);
    expect(control).toBeGreaterThan(0);
    expect(forward.gained).toBeLessThanOrEqual(control * 1.01);
  });
});
