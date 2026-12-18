import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BUBBLE_CORE,
  BUBBLE_MIN_OPACITY,
  BUBBLE_RADIUS,
  BUBBLE_STORAGE_KEY,
  bubbleBlocksPush,
  bubbleDistance,
  bubbleOpacity,
  getBubblePref,
  inBubble,
  readBubblePref,
  resetBubblePrefCache,
  setBubblePref,
  subscribeBubblePref,
  writeBubblePref,
} from '../src/schutzblase';
import { DORF_VARIANT } from '../../dorf/src/variante';
import { KLOETZCHEN_VARIANT } from '../src/variante';

describe('Schutzblase (#1837)', () => {
  it('misst waagerecht und ignoriert die Höhe', () => {
    expect(bubbleDistance([0, 5, 0], [3, 0, 4])).toBe(5);
  });

  it('Deckkraft: außen 1, im Kern Minimum, dazwischen linear und monoton', () => {
    expect(bubbleOpacity(BUBBLE_RADIUS, true)).toBe(1);
    expect(bubbleOpacity(10, true)).toBe(1);
    expect(bubbleOpacity(BUBBLE_CORE, true)).toBe(BUBBLE_MIN_OPACITY);
    expect(bubbleOpacity(0, true)).toBe(BUBBLE_MIN_OPACITY);
    const mid = bubbleOpacity((BUBBLE_RADIUS + BUBBLE_CORE) / 2, true);
    expect(mid).toBeGreaterThan(BUBBLE_MIN_OPACITY);
    expect(mid).toBeLessThan(1);
    expect(bubbleOpacity(2, true)).toBeGreaterThan(bubbleOpacity(1.6, true));
  });

  it('ohne Blase ändert sich nichts', () => {
    expect(bubbleOpacity(0.5, false)).toBe(1);
    expect(inBubble(0.5, false)).toBe(false);
    expect(bubbleBlocksPush(false)).toBe(false);
  });

  it('erfasst nur Nähe unter dem Radius', () => {
    expect(inBubble(2.4, true)).toBe(true);
    expect(inBubble(2.5, true)).toBe(false);
    expect(bubbleBlocksPush(true)).toBe(true);
  });

  it('Einstellung: Standard an, gespeichert je Gerät', () => {
    const mem = new Map<string, string>();
    const st = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
    expect(readBubblePref(st)).toBe(true);
    writeBubblePref(false, st);
    expect(mem.get(BUBBLE_STORAGE_KEY)).toBe('0');
    expect(readBubblePref(st)).toBe(false);
    writeBubblePref(true, st);
    expect(readBubblePref(st)).toBe(true);
    expect(readBubblePref({ getItem: () => { throw new Error('gesperrt'); } })).toBe(true);
  });

  describe('Speicher mit Abo', () => {
    beforeEach(() => resetBubblePrefCache());
    it('meldet Änderungen', () => {
      const fn = vi.fn();
      const off = subscribeBubblePref(fn);
      setBubblePref(false);
      expect(getBubblePref()).toBe(false);
      expect(fn).toHaveBeenCalledTimes(1);
      off();
      setBubblePref(true);
      expect(fn).toHaveBeenCalledTimes(1);
    });
  });

  it('nur das Dorf trägt die Blase, Klötzchenland bleibt unverändert', () => {
    expect(DORF_VARIANT.schutzblase).toBe(true);
    expect(KLOETZCHEN_VARIANT.schutzblase).toBeFalsy();
  });
});
