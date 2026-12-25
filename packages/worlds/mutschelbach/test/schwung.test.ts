import { describe, expect, it } from 'vitest';
import { NACHSCHAUEN_MS, TREFF_MS, ausholWinkel, schwungWinkel } from '../src/golf/schwung';

describe('Abschlag im Minigolf', () => {
  it('holt mit mehr Kraft weiter aus', () => {
    expect(ausholWinkel(100)).toBeGreaterThan(ausholWinkel(20));
  });
  it('geht von oben durch den Ball ins Ausschwingen', () => {
    const von = ausholWinkel(70);
    expect(schwungWinkel(0, von)).toBeCloseTo(von);
    expect(schwungWinkel(TREFF_MS, von)).toBeCloseTo(0);
    expect(schwungWinkel(NACHSCHAUEN_MS, von)).toBeLessThan(-von);
    // Am Ball am schnellsten.
    expect(schwungWinkel(TREFF_MS - 40, von)).toBeGreaterThan(schwungWinkel(40, von) - schwungWinkel(0, von));
  });
});
