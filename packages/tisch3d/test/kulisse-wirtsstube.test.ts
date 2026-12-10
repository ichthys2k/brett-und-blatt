/** Kulisse „Wirtsstube“ (#1498 K4): Tischgröße, Zuordnung, keine VR-Fassung. */
import { describe, expect, it } from 'vitest';
import { BACKDROPS, backdropFor } from '../src/kulissen';
import { tavernSpread, tavernTableRadius } from '../src/kulissen/wirtsstube/Wirtsstube';
import type { Footprint } from '../src/kulissen/types';

const rund = (radius: number): Footprint => ({ halfWidth: radius, halfDepth: radius, radius, shape: 'round' });

describe('Wirtsstube', () => {
  it('ist für Würfel- und Kartenspiele eingetragen und der Standard beider Tischarten', () => {
    expect(BACKDROPS.wirtsstube?.kinds).toEqual(['wuerfel', 'karten']);
    expect(backdropFor({ gameId: 'mau-mau', kind: 'karten', footprint: rund(0.25) }).backdrop.id).toBe('wirtsstube');
    expect(backdropFor({ gameId: 'ludo', kind: 'wuerfel', footprint: rund(0.446) }).backdrop.id).toBe('wirtsstube');
  });
  it('hat keine VR-Fassung (dort bleibt der Tavernentisch)', () => {
    expect(backdropFor({ gameId: 'mau-mau', kind: 'karten', footprint: rund(0.25), vr: true }).backdrop.id).toBe('schlicht');
  });
  it('Tisch mindestens so groß wie der bisherige Holztisch, bei großen Grundflächen größer', () => {
    expect(tavernTableRadius(rund(0.25))).toBe(0.62);
    expect(tavernSpread(rund(0.25))).toBe(1);
    expect(tavernTableRadius(rund(0.6))).toBeCloseTo(0.72);
    expect(tavernSpread(rund(0.6))).toBeGreaterThan(1);
  });
  it('bleibt im Lichtbudget', () => {
    expect(BACKDROPS.wirtsstube?.budget?.pointLights).toBe(3);
  });
});
