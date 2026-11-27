// @vitest-environment node
import { GUILD_DAY_MS } from '@brett-und-blatt/brezelbach';
import { describe, expect, it } from 'vitest';
import { barShare, formatLeft } from '../src/console/brezelbach/BonusBar';

describe('Bonusleiste (#879)', () => {
  it('Restzeit als m:ss, ab einer Stunde in Worten', () => {
    expect(formatLeft(12 * 60_000 + 5_000)).toBe('12:05');
    expect(formatLeft(0)).toBe('0:00');
    expect(formatLeft(80 * 60_000)).toBe('1 Std. 20 Min.');
  });

  it('Balken leert sich in den letzten 30 Minuten und bleibt sonst voll', () => {
    expect(barShare(GUILD_DAY_MS / 2)).toBeCloseTo(0.5);
    expect(barShare(GUILD_DAY_MS)).toBe(1);
    expect(barShare(2 * GUILD_DAY_MS)).toBe(1);
    expect(barShare(-5)).toBe(0);
  });
});
