/** Kenney-Dekor der Kulissen (K3 #1851): Schalter, Modelle im Manifest, Platzierungen innerhalb der Kulisse. */
import { hasKenneyModel, placementBox } from '@brett-und-blatt/kenney3d/light';
import { describe, expect, it } from 'vitest';
import { BACKDROPS } from '../src/kulissen';
import {
  KENNEY_KULISSEN,
  MARKTPLATZ_KENNEY,
  MARKTPLATZ_RAUM,
  WIRTSSTUBE_KENNEY,
  WIRTSSTUBE_RAUM,
  kenneyKulisseAn,
} from '../src/kulissen/kenney/platzierungen';

describe('Kenney-Kulissen', () => {
  it('Schalter: Standard aus (original), ?kenneykulisse=1 oder gespeichert 1 schaltet an', () => {
    expect(kenneyKulisseAn(undefined)).toBe(false);
    expect(kenneyKulisseAn({ search: '', hash: '' })).toBe(false);
    expect(kenneyKulisseAn({ search: '?kenneykulisse=1', hash: '' })).toBe(true);
    expect(kenneyKulisseAn({ search: '', hash: '#/spiel?kenneykulisse=1' })).toBe(true);
    expect(kenneyKulisseAn({ search: '?kenneykulisse=0', hash: '' }, '1')).toBe(false);
    expect(kenneyKulisseAn({ search: '', hash: '' }, '1')).toBe(true);
  });

  it('gehört nur zu bestehenden Kulissen und jedes Modell steht im Manifest', () => {
    for (const [id, list] of Object.entries(KENNEY_KULISSEN)) {
      expect(BACKDROPS[id], id).toBeDefined();
      expect(list.length, id).toBeGreaterThan(0);
      for (const p of list) expect(hasKenneyModel(p), `${id}: ${p.kit}/${p.model}`).toBe(true);
    }
  });

  it('Wirtsstube: alle Teile liegen im Raum, höchstens wenige Modelle (Zeichenaufrufe)', () => {
    const r = WIRTSSTUBE_RAUM;
    for (const p of WIRTSSTUBE_KENNEY) {
      const b = placementBox(p);
      const name = `${p.kit}/${p.model}@${p.pos}`;
      expect(b.min[0], name).toBeGreaterThanOrEqual(-r.wallX - 0.02);
      expect(b.max[0], name).toBeLessThanOrEqual(r.wallX + 0.02);
      expect(b.min[2], name).toBeGreaterThanOrEqual(r.wallZBack - 0.05);
      expect(b.max[2], name).toBeLessThanOrEqual(r.wallZFront);
      expect(b.min[1], name).toBeGreaterThanOrEqual(r.floor - 0.001);
      expect(b.max[1], name).toBeLessThanOrEqual(r.ceiling);
    }
    expect(new Set(WIRTSSTUBE_KENNEY.map((p) => `${p.kit}/${p.model}`)).size).toBeLessThanOrEqual(12);
  });

  it('Wirtsstube: nichts im Kreis um den Tisch (Stühle bis etwa 1,2 m)', () => {
    for (const p of WIRTSSTUBE_KENNEY) {
      const b = placementBox(p);
      const nearX = Math.max(b.min[0], Math.min(0, b.max[0]));
      const nearZ = Math.max(b.min[2], Math.min(0, b.max[2]));
      // nur Teile unterhalb der Tischplatte zählen (Banner hängen weit hinten)
      if (b.min[1] < 0.2) expect(Math.hypot(nearX, nearZ), `${p.model}@${p.pos}`).toBeGreaterThan(1.2);
    }
  });

  it('Marktplatz: auf der Platzscheibe, außerhalb des freien Kreises, Gasse vorn frei, niedrig', () => {
    const r = MARKTPLATZ_RAUM;
    for (const p of MARKTPLATZ_KENNEY) {
      const b = placementBox(p);
      const name = `${p.kit}/${p.model}@${p.pos}`;
      for (const [x, z] of [
        [b.min[0], b.min[2]],
        [b.min[0], b.max[2]],
        [b.max[0], b.min[2]],
        [b.max[0], b.max[2]],
      ] as const) expect(Math.hypot(x, z), name).toBeLessThanOrEqual(r.radius + 0.02);
      const nearX = Math.max(b.min[0], Math.min(0, b.max[0]));
      const nearZ = Math.max(b.min[2], Math.min(0, b.max[2]));
      expect(Math.hypot(nearX, nearZ), name).toBeGreaterThan(r.freeRadius);
      expect(b.max[0] > -0.32 && b.min[0] < 0.32 && b.max[2] > 0.4, `${name} in der Gasse`).toBe(false);
      expect(b.max[1], name).toBeLessThanOrEqual(0.3);
      expect(b.min[1], name).toBeGreaterThanOrEqual(r.y - 0.001);
    }
  });
});
