import { describe, expect, it } from 'vitest';
import { claimTischLive, isCrowdedError, releaseTischLive } from '../src/lib/tischLive';

describe('Zuschauen am Tisch (lib)', () => {
  it('hält höchstens eine Verbindung je Gerät', () => {
    const a = Symbol('a');
    const b = Symbol('b');
    expect(claimTischLive(a)).toBe(true);
    expect(claimTischLive(a)).toBe(true);
    expect(claimTischLive(b)).toBe(false);
    releaseTischLive(b);
    expect(claimTischLive(b)).toBe(false);
    releaseTischLive(a);
    expect(claimTischLive(b)).toBe(true);
    releaseTischLive(b);
  });

  it('erkennt die Meldung „Tisch umringt“', () => {
    expect(isCrowdedError('Es sind schon genug Tisch-Bildschirme verbunden.')).toBe(true);
    expect(isCrowdedError(null)).toBe(false);
  });
});
