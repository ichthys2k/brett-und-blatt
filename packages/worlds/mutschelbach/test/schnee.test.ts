import { describe, expect, it } from 'vitest';
import { landWetterAm, schneeErlaubt, WETTERLAGE_MS } from '@brett-und-blatt/weltbau';
import { LANDSCHAFTEN, STADT_WETTER } from '../src/landschaften';

const WARM = ['savanne', 'wueste', 'regenwald', 'sonnensteine'];
const mitte = (l: (typeof LANDSCHAFTEN)[number]) => [(l.gebiet.x0 + l.gebiet.x1) / 2, (l.gebiet.z0 + l.gebiet.z1) / 2] as const;
/** Höchster Schneefall am Ort über viele Winter-Wetterlagen. */
function schnee(x: number, z: number): number {
  const start = Math.ceil(Date.UTC(2027, 0, 1) / WETTERLAGE_MS);
  return Math.max(...Array.from({ length: 400 }, (_, i) => landWetterAm(LANDSCHAFTEN, STADT_WETTER, x, z, (start + i + 0.5) * WETTERLAGE_MS).schnee));
}

describe('Schnee je Land', () => {
  it('fällt im Winter in jedem kühlen Land und nie in den warmen, auch nicht an ihrem Rand', () => {
    for (const l of LANDSCHAFTEN) {
      const [x, z] = mitte(l);
      if (!WARM.includes(l.id)) {
        expect(schnee(x, z), l.id).toBeGreaterThan(0.2);
        continue;
      }
      const { x0, z0, x1, z1 } = l.gebiet;
      for (const [px, pz] of [[x, z], [x0, z], [x1, z], [x, z0], [x, z1]] as const) expect(schnee(px, pz), `${l.id} ${px}/${pz}`).toBe(0);
      expect(schneeErlaubt(LANDSCHAFTEN, x, z)).toBe(0);
    }
  });
});
