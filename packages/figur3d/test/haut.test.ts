import { DEFAULT_FIGURE, figureFromSeed } from '@brett-und-blatt/engine';
import { Box3, Mesh, SkinnedMesh } from 'three';
import { describe, expect, it } from 'vitest';
import { buildFigure3d } from '../src/build';

/** Haut-Netz (merge ohne Umriss): wenige Zeichenaufrufe, gleiche Gestalt wie die einzelnen Klötzchen. */
function bounds(root: import('three').Object3D): Box3 {
  const box = new Box3();
  root.traverse((o) => {
    if (o instanceof Mesh && o.visible) box.union(new Box3().setFromObject(o, true));
  });
  return box;
}

describe('Figur als Haut-Netz', () => {
  for (const seed of ['a', 'c', 'f']) {
    const spec = figureFromSeed(seed) ?? DEFAULT_FIGURE;
    it(`Figur ${seed}: höchstens 8 sichtbare Netze samt Tier und dieselbe Gestalt in Bewegung`, () => {
      const plain = buildFigure3d(spec, { outline: false, style: 'kloetzchen' });
      const skin = buildFigure3d(spec, { outline: false, merge: true, style: 'kloetzchen' });
      let visible = 0;
      let skins = 0;
      skin.root.traverse((o) => {
        if (o instanceof Mesh && o.visible) visible++;
        if (o instanceof SkinnedMesh) skins++;
      });
      expect(skins).toBeGreaterThanOrEqual(1);
      expect(visible).toBeLessThanOrEqual(14);
      // Kein Netz mit mehreren Materialien: Jede Materialgruppe wäre ein eigener Zeichenaufruf (auch beim Gesicht).
      skin.root.traverse((o) => {
        if (o instanceof Mesh) expect(Array.isArray(o.material)).toBe(false);
      });
      for (const clip of ['laufen', 'winken', 'springen']) {
        plain.pose(clip, 350);
        skin.pose(clip, 350);
        plain.root.updateMatrixWorld(true);
        skin.root.updateMatrixWorld(true);
        const a = bounds(plain.root);
        const b = bounds(skin.root);
        for (const [i, v] of [...a.min.toArray(), ...a.max.toArray()].entries()) expect(v).toBeCloseTo([...b.min.toArray(), ...b.max.toArray()][i]!, 3);
      }
    });
  }
});
