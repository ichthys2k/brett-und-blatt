import { DISCOVERIES } from '@brett-und-blatt/brezelbach';
import { describe, expect, it } from 'vitest';
import { mapLayout } from '../src/console/brezelbach/DiscoveryMap';

describe('Karte der Entdeckungen (#985)', () => {
  const layout = mapLayout();

  it('jede Entdeckung hat genau einen Platz auf der Karte', () => {
    expect(layout.spots.map((s) => s.id).sort()).toEqual(DISCOVERIES.map((d) => d.id).sort());
  });

  it('keine zwei Symbole liegen übereinander, alle innerhalb der Karte', () => {
    const seen = new Set<string>();
    for (const s of layout.spots) {
      expect(s.col).toBeGreaterThan(0);
      expect(s.col).toBeLessThan(layout.cols);
      expect(s.row).toBeGreaterThanOrEqual(1);
      expect(s.row).toBeLessThanOrEqual(layout.rows);
      const key = `${s.col}:${s.row}`;
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }
  });

  it('die Ebene bestimmt die Reihe, Voraussetzungen liegen darüber', () => {
    const spot = new Map(layout.spots.map((s) => [s.id, s]));
    for (const d of DISCOVERIES) {
      expect(spot.get(d.id)!.row).toBe(d.tier);
      for (const req of d.requires) expect(spot.get(req)!.row).toBeLessThan(d.tier);
    }
  });

  it('jede Voraussetzung ist ein Strich', () => {
    expect(layout.edges.length).toBe(DISCOVERIES.reduce((n, d) => n + d.requires.length, 0));
  });

  it('die Äste liegen als Streifen nebeneinander ohne Lücke', () => {
    let at = 0;
    for (const b of layout.branches) {
      expect(b.start).toBe(at);
      at += b.width;
    }
    expect(at).toBe(layout.cols);
  });
});
