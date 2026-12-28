import { Group, Matrix4, Vector3, type InstancedMesh } from 'three';
import { describe, expect, it } from 'vitest';
import { treePlace } from '../src/forst';
import { FallingTrees } from '../src/ui/stage/FallingTrees';

describe('Fallender Baum', () => {
  it('kippt von der Figur weg, liegt dann auf dem Hang und verschwindet', () => {
    const parent = new Group();
    const landed: [number, number, number][] = [];
    const slope = (x: number) => 10 + x * 0.2;
    const trees = new FallingTrees(parent, slope, (at) => landed.push(at));
    const tree = { i: 40, j: 20, species: 1, stage: 3 } as const;
    const { x, z } = treePlace(tree);
    trees.add(tree, { x: x - 4, z });
    const crown = () => new Vector3().setFromMatrixPosition(((m) => ((parent.children[0] as InstancedMesh).getMatrixAt(0, m), m))(new Matrix4()));
    const start = crown();
    expect(start.x).toBeCloseTo(x);
    trees.step(0.65);
    expect(crown().x).toBeGreaterThan(x + 0.5);
    expect(crown().y).toBeGreaterThan(slope(x) + 2);
    expect(landed).toEqual([]);
    trees.step(0.65);
    expect(landed).toHaveLength(1);
    expect(crown().x).toBeGreaterThan(x + 3);
    expect(crown().z).toBeCloseTo(z);
    expect(Math.abs(crown().y - slope(crown().x))).toBeLessThan(0.3);
    trees.step(2);
    expect(parent.children).toHaveLength(0);
    trees.dispose();
  });
});
