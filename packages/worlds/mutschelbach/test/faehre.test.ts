import { describe, expect, it } from 'vitest';
import { BOOT_SITZ_Y, FAEHRSTELLEN, anFaehre, bootsLage, bootsSchritt, faehren, holeSpielWelt, imBoot, aufFaehrlinie } from '../src';

const welt = holeSpielWelt();

describe('Fähren', () => {
  const alle = faehren(welt);

  it('fahren an jeder Stelle in beide Richtungen, von Land zu Land', () => {
    expect(alle).toHaveLength(FAEHRSTELLEN.length * 2);
    for (const f of alle) {
      expect(f.laenge).toBeGreaterThan(4);
      expect(anFaehre(alle, f.steg[0], f.steg[2])?.steg).toEqual(f.steg);
      expect(anFaehre(alle, f.ziel[0], f.ziel[2])?.steg).toEqual(f.ziel);
      const fahrt = { runde: f, s: 0 };
      let n = 0;
      while (!bootsSchritt(fahrt, 0.1) && n < 2000) n += 1;
      const da = bootsLage(fahrt);
      expect(Math.hypot(da.x - f.ziel[0], da.z - f.ziel[2])).toBeLessThan(8);
      const mitte = bootsLage({ runde: f, s: f.laenge / 2 });
      expect(imBoot([mitte.x, BOOT_SITZ_Y, mitte.z], true, (x, z) => aufFaehrlinie(alle, x, z))).toBe(true);
    }
  });
});
