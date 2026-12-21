import { RESIDENTS } from '../packages/brezelbach/src';
import { STATION_HELPERS } from '../packages/hof/src';
import { describe, expect, it } from 'vitest';

describe('Helfer des Hofs gibt es in Mutschelbach (#988)', () => {
  it('jeder Helfer ist ein bekannter Bewohner mit gleichem Namen', () => {
    for (const helper of Object.values(STATION_HELPERS)) {
      const resident = RESIDENTS.find((r) => r.id === helper.resident);
      expect(resident, helper.resident).toBeDefined();
      expect(resident!.name).toBe(helper.name);
    }
  });
});
