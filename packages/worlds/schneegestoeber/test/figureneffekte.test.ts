import { describe, expect, it } from 'vitest';
import { hitBlink, stepFrost } from '../src/ui/Scene';
import { FLASH_SECONDS } from '../src/ui/store';

describe('schneegestoeber: Figuren-Effekte', () => {
  it('Treffer: zwei kurze Blitze, dann Ruhe', () => {
    const at = (age: number) => hitBlink(FLASH_SECONDS - age);
    expect(at(0)).toBe(1);
    expect(at(0.17)).toBe(0);
    expect(at(0.25)).toBeGreaterThan(0);
    expect(at(0.6)).toBe(0);
    expect(hitBlink(0)).toBe(0);
  });

  it('Raureif: eingeschneit ganz, danach taut er ab; bei letzter Wärme bleibt ein Rest', () => {
    expect(stepFrost(0, true, undefined, 0.1)).toBe(1);
    expect(stepFrost(1, false, 3, 0.6)).toBeLessThan(1);
    expect(stepFrost(0.05, false, 3, 1)).toBe(0);
    expect(stepFrost(0, false, 1, 0.1)).toBeGreaterThan(0.3);
  });
});
