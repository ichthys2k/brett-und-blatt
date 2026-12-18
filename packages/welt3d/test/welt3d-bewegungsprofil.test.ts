import { describe, expect, it } from 'vitest';
import {
  GROUND_MARKER_BASE_RADIUS,
  GROUND_MARKER_PLUMB_FROM,
  groundMarkerLook,
  parseLevelCharacterProfile,
} from '../src/light';

describe('welt3d #1759 M0: Bewegungsprofil im Level und Bodenkreis', () => {
  it('Levelprofil ist optional und fällt auf precise zurück', () => {
    expect(parseLevelCharacterProfile(undefined)).toBe('precise');
    expect(parseLevelCharacterProfile({})).toBe('precise');
    expect(parseLevelCharacterProfile({ characterProfile: 'soft' })).toBe('soft');
    expect(parseLevelCharacterProfile({ profil: 'soft' })).toBe('soft');
    expect(parseLevelCharacterProfile({ characterProfile: 'quatsch' })).toBe('precise');
  });

  it('Bodenkreis wird mit der Höhe kleiner und blasser, die Lotlinie erscheint erst in der Luft', () => {
    const boden = groundMarkerLook(0);
    const hoch = groundMarkerLook(3);
    expect(boden.radius).toBeCloseTo(GROUND_MARKER_BASE_RADIUS, 5);
    expect(hoch.radius).toBeLessThan(boden.radius);
    expect(hoch.opacity).toBeLessThan(boden.opacity);
    expect(boden.plumbLength).toBe(0);
    expect(groundMarkerLook(GROUND_MARKER_PLUMB_FROM + 0.1).plumbLength).toBeGreaterThan(0);
    expect(groundMarkerLook(Number.NaN).opacity).toBe(0);
    expect(groundMarkerLook(-1).radius).toBeCloseTo(boden.radius, 5);
  });
});
