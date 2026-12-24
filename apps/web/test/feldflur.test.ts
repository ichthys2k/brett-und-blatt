import { createHof, earnWater, harvest, plantById, sow, water } from '@brett-und-blatt/hof';
import { describe, expect, it } from 'vitest';
import { feldBeet } from '../src/console/welten/useFeldflur';

const nichts = () => {};
const beet = (state: ReturnType<typeof createHof>, now: number) => feldBeet(state, 0, now, 'weizen', nichts, nichts);

describe('Feldflur: Beete aus dem Hofstand', () => {
  const t0 = 1_000_000;
  const weizen = plantById('weizen')!;

  it('geht von leer über wachsend und durstig zu reif und wieder leer', () => {
    let s = createHof();
    expect(beet(s, t0).knoepfe.map((k) => k.label)).toEqual(['Weizen säen', 'Andere Pflanze']);
    s = sow(s, 'hof', 0, 'weizen', t0);
    expect(beet(s, t0)).toMatchObject({ stand: 'waechst', stufe: 1, knoepfe: [] });
    s = earnWater(s, 'hof', t0, weizen.water).state;
    expect(beet(s, t0).knoepfe.map((k) => k.label)).toEqual(['Gießen']);
    expect(beet(s, t0 + weizen.growMs).stand).toBe('durstig');
    for (let i = 0; i < weizen.water; i += 1) s = water(s, 'hof', 0, t0);
    expect(beet(s, t0 + weizen.growMs)).toMatchObject({ stand: 'reif', stufe: 3 });
    s = harvest(s, 'hof', 0, t0 + weizen.growMs);
    expect(beet(s, t0 + weizen.growMs).stand).toBe('leer');
  });
});
