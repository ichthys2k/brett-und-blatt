import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { mergeStaticMeshes } from '../src/merge';

describe('Zuschauertisch: Netze zusammenfassen', () => {
  it('fasst gleiche unbewegte Netze je Material zusammen und macht es rückgängig', () => {
    const root = new Group();
    const materials = [new MeshStandardMaterial({ color: '#fff' }), new MeshStandardMaterial({ color: '#000' })];
    for (let i = 0; i < 64; i++) root.add(new Mesh(new BoxGeometry(), materials[i % 2]!.clone()));
    const undo = mergeStaticMeshes(root);
    expect(root.children.filter((c) => c.visible)).toHaveLength(2);
    undo();
    expect(root.children).toHaveLength(64);
    expect(root.children.every((c) => c.visible)).toBe(true);
  });
});
