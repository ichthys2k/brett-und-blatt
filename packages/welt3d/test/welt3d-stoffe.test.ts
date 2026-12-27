import { Color } from 'three';
import { describe, expect, it } from 'vitest';
import { HIMMEL_SPIEGEL, NACHT_LICHT, himmelLicht } from '../src/stoffe';

describe('welt3d/stoffe', () => {
  it('Himmelshelligkeit: heller Tag voll, Nacht fast dunkel, Abend dazwischen', () => {
    const tag = himmelLicht(new Color('#bfe3f2'));
    const abend = himmelLicht(new Color('#ef9d76'));
    const nacht = himmelLicht(new Color('#2a3563'));
    expect(tag).toBeCloseTo(1, 1);
    expect(nacht).toBeLessThan(0.2);
    expect(abend).toBeGreaterThan(nacht);
    expect(abend).toBeLessThan(tag);
    expect(himmelLicht(new Color(0, 0, 0))).toBe(NACHT_LICHT);
  });

  it('ohne Atmosphäre spiegelt sich ein heiterer Tag', () => {
    expect(HIMMEL_SPIEGEL.uHimmelLicht.value).toBe(1);
    expect(HIMMEL_SPIEGEL.uHimmelGrau.value).toBe(0);
  });
});
