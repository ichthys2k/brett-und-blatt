/** 3D-Wettstreit ohne WebGL prüfbar: Figurenmodelle und Kamera sind reine three.js-Rechnung. */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FIELD_COLS, FIGURES, type FigureKind } from '../src/data';
import { ARENA_ROWS } from '../src/sim';
import { boardPoint, fitCamera, toScreen } from '../src/ui/three/camera';
import { buildFigure, createKit } from '../src/ui/three/models';

const shape = (group: THREE.Group): string => {
  const parts: string[] = [];
  group.updateMatrixWorld(true);
  group.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      const at = o.getWorldPosition(new THREE.Vector3());
      parts.push(`${(o.material as THREE.MeshLambertMaterial).color.getHexString()} ${o.geometry.type} ${at.x.toFixed(2)},${at.y.toFixed(2)},${at.z.toFixed(2)}`);
    }
  });
  return parts.sort().join('|');
};

describe('Tafelrunde in 3D', () => {
  const kit = createKit();

  it('baut für jede Figur ein eigenes Modell, das auf sein Feld passt', () => {
    const shapes = new Set<string>();
    const kinds = Object.keys(FIGURES) as FigureKind[];
    for (const kind of kinds) {
      const model = buildFigure(kind, kit);
      const box = new THREE.Box3().setFromObject(model);
      expect(box.min.y, kind).toBeGreaterThanOrEqual(-0.05);
      expect(box.max.y, kind).toBeGreaterThan(0.4);
      expect(box.max.y, kind).toBeLessThan(1.5);
      expect(Math.max(-box.min.x, box.max.x), kind).toBeLessThan(0.65);
      shapes.add(shape(model));
    }
    expect(shapes.size).toBe(kinds.length);
  });

  it('zeigt alle Felder im Bild, die eigene Seite unten', () => {
    for (const [width, height] of [[168, 192], [350, 400], [644, 736]] as const) {
      const camera = fitCamera(width, height);
      for (const x of [0, FIELD_COLS - 1]) {
        for (const y of [0, ARENA_ROWS - 1]) {
          const at = toScreen(camera, boardPoint(x, y), width, height);
          expect(at.left).toBeGreaterThan(0);
          expect(at.left).toBeLessThan(width);
          expect(at.top).toBeGreaterThan(0);
          expect(at.top).toBeLessThan(height);
        }
      }
      expect(toScreen(camera, boardPoint(3, ARENA_ROWS - 1), width, height).top).toBeGreaterThan(toScreen(camera, boardPoint(3, 0), width, height).top);
    }
  });
});
