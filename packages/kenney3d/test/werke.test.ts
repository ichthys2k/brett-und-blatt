import { describe, expect, it } from 'vitest';
import { hasKenneyModel, kenneyModelBox, WERK_KIT, WERK_NAMEN } from '../src/light';
import { werkNetz } from '../src/werke';

describe('Eigene Wahrzeichen-Modelle', () => {
  for (const name of WERK_NAMEN) {
    it(`${name}: sparsam genug für schwache Geräte und auf dem Boden`, () => {
      const { netz } = werkNetz(name);
      expect(netz.p.length / 9).toBeLessThan(9000);
      expect(netz.p.every(Number.isFinite)).toBe(true);
      expect(hasKenneyModel({ kit: WERK_KIT, model: name })).toBe(true);
      expect(kenneyModelBox({ kit: WERK_KIT, model: name }).min[1]).toBeGreaterThanOrEqual(name === 'neckarfront' ? -4.5 : -0.2); // die Neckarfront bringt ihre Ufermauer bis ins Flussbett mit
    });
  }
});
