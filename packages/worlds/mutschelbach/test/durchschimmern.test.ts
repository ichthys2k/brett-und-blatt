import { describe, expect, it } from 'vitest';
import { ZEICHEN, brockenUm, schimmerAn, toene } from '../src/durchschimmern';
import { NEUE_LANDSCHAFT } from '../src/geo/landschaft';
import { VORKOMMEN, vorkommenRadius } from '../src/vorkommen';

const WIESE = [110, 170, 80] as const;

describe('Rohstoffe schimmern durch den Boden', () => {
  it('jeder Rohstoff eines Lagers hat eine eigene Farbe und Brockenform', () => {
    for (const v of VORKOMMEN) expect(ZEICHEN[v.stoff], v.id).toBeDefined();
    const formen = Object.values(ZEICHEN).map((z) => z.form);
    expect(new Set(formen).size).toBe(formen.length);
  });

  it.each(VORKOMMEN)('$id färbt seine Mitte und zeigt Brocken', (v) => {
    expect(schimmerAn(v.x, v.z)?.stoff).toBe(v.stoff);
    expect(toene(WIESE, v.x, v.z)).not.toEqual([...WIESE]);
    const brocken = brockenUm(v.x, v.z, 40);
    expect(brocken.length).toBeGreaterThan(10);
    expect(brocken).toEqual(brockenUm(v.x, v.z, 40));
    for (const b of brocken) expect(Math.hypot(b.x - v.x, b.z - v.z)).toBeLessThan(vorkommenRadius(v) * 1.17);
  });

  it.runIf(NEUE_LANDSCHAFT)('am Schieferberg schaut der Schiefer in Flecken heraus, an den anderen Bergen nicht', () => {
    let [an, alle] = [0, 0];
    for (let x = -930; x < -650; x += 5) for (let z = -80; z < 80; z += 5) {
      const s = schimmerAn(x, z);
      alle += 1;
      if (s) expect(s.stoff).toBe(5);
      if (s && s.staerke > 0.45) an += 1;
    }
    expect(an / alle).toBeGreaterThan(0.25);
    expect(an / alle).toBeLessThan(0.75);
    expect(brockenUm(-800, 0, 40).length).toBeGreaterThan(10);
    expect(schimmerAn(500, 480)).toBeNull();
  });

  it('fern von jedem Lager bleibt alles, wie es war', () => {
    expect(schimmerAn(0, 0)).toBeNull();
    expect(toene(WIESE, 0, 0)).toEqual([...WIESE]);
    expect(brockenUm(0, 0, 40)).toEqual([]);
  });
});
