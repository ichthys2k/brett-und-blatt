import { beforeEach, describe, expect, it, vi } from 'vitest';
import { standortArt, standortLesen, standortMerken, standortVergessen } from '@brett-und-blatt/world-mutschelbach/standort';

describe('Standort in der Stadt', () => {
  beforeEach(() => {
    const werte = new Map<string, string>();
    vi.stubGlobal('sessionStorage', {
      getItem: (k: string) => werte.get(k) ?? null,
      setItem: (k: string, v: string) => void werte.set(k, v),
      removeItem: (k: string) => void werte.delete(k),
    });
  });

  it('gilt in jedem Raum derselben Stadt, der Grabplatz hat einen eigenen', () => {
    const stadt = standortArt('#/welt/mutschelbach/ABCD');
    standortMerken(stadt, { x: 120, y: 3, z: -40, yaw: 1 });
    expect(standortLesen(standortArt('#/welt/mutschelbach?allein=1'))).toEqual({ x: 120, y: 3, z: -40, yaw: 1 });
    expect(standortLesen(standortArt('#/welt/mutschelbach?graben=1'))).toBeNull();
    expect(standortArt('#/welt/mutschelbach?aufbau=1')).toBe(standortArt('#/welt/mutschelbach?graben=1'));
    standortVergessen();
    expect(standortLesen(stadt)).toBeNull();
  });
});
