import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PointLight } from 'three';
import { describe, expect, it } from 'vitest';
import { parseLevelNodeName, type VoxelBlueprint } from '../src/light';
import { extractLevelFromScene } from '../src/level/LevelLoader';
import { buildVoxelBlueprint, buildVoxelInstances } from '../src/voxel/BoxBuilder';

describe('welt3d W2: Level-Namenskonventionen & LevelLoader', () => {
  it('parseLevelNodeName erkennt alle 8 Konventionen inkl. Blender-.001-Suffix', () => {
    expect(parseLevelNodeName('col_box_boden')).toEqual({ role: 'col_box', tag: 'boden' });
    expect(parseLevelNodeName('col_mesh_fels.002')).toEqual({ role: 'col_mesh', tag: 'fels' });
    expect(parseLevelNodeName('spawn_haupt')).toEqual({ role: 'spawn', tag: 'haupt' });
    expect(parseLevelNodeName('Goal_Gipfel.001')).toEqual({ role: 'goal', tag: 'Gipfel' });
    expect(parseLevelNodeName('trigger_checkpoint_turm')).toEqual({
      role: 'trigger',
      triggerKind: 'checkpoint',
      rawType: 'checkpoint',
      tag: 'turm',
    });
    expect(parseLevelNodeName('trigger_lerntor_brueche')).toEqual({
      role: 'trigger',
      triggerKind: 'gate',
      rawType: 'lerntor',
      tag: 'brueche',
    });
    expect(parseLevelNodeName('trigger_sprungfeder_01')).toEqual({
      role: 'trigger',
      triggerKind: 'spring',
      rawType: 'sprungfeder',
      tag: '01',
    });
    expect(parseLevelNodeName('plat_updown_aufzug.001')).toEqual({
      role: 'platform',
      pathKind: 'updown',
      tag: 'aufzug',
    });
    expect(parseLevelNodeName('deco_baum')).toEqual({ role: 'deco', tag: 'baum' });
    expect(parseLevelNodeName('light_laterne')).toEqual({ role: 'light', tag: 'laterne' });
    expect(parseLevelNodeName('Bergwand')).toEqual({ role: 'visual', tag: 'Bergwand' });
  });

  it('extractLevelFromScene trennt Collider, TriMeshes, Trigger, Plattformen, Deko und Lichtbudget (<= 4)', () => {
    const root = new Group();
    const mat = new MeshBasicMaterial();

    const colBox = new Mesh(new BoxGeometry(4, 1, 4), mat);
    colBox.name = 'col_box_boden';
    colBox.position.set(0, -0.5, 0);
    root.add(colBox);

    const colMesh = new Mesh(new BoxGeometry(2, 2, 2), mat);
    colMesh.name = 'col_mesh_stein';
    colMesh.position.set(5, 1, 0);
    root.add(colMesh);

    const spawn = new Group();
    spawn.name = 'spawn_start';
    spawn.position.set(0, 0.1, 2);
    root.add(spawn);

    const goal = new Group();
    goal.name = 'goal_fahne';
    goal.position.set(10, 2, -5);
    root.add(goal);

    const gate = new Group();
    gate.name = 'trigger_lerntor_01';
    gate.position.set(3, 1, 0);
    root.add(gate);

    const plat = new Mesh(new BoxGeometry(3, 0.4, 3), mat);
    plat.name = 'plat_pingpong_floß';
    plat.position.set(2, 2, 0);
    root.add(plat);

    const deco = new Mesh(new BoxGeometry(1, 3, 1), mat);
    deco.name = 'deco_fahnenmast';
    deco.position.set(-2, 1.5, 0);
    root.add(deco);

    // 6 Lichter -> max. 4 aktiv + Budget-Warnung.
    for (let i = 1; i <= 6; i += 1) {
      const l = new PointLight('#fff3dc', 1.5);
      l.name = `light_fackel_${i}`;
      l.position.set(i, 3, 0);
      root.add(l);
    }

    const extracted = extractLevelFromScene(root);
    const { meta, platformObjects } = extracted;

    expect(meta.boxColliders).toHaveLength(1);
    expect(meta.boxColliders[0]!.half).toEqual([2, 0.5, 2]);
    expect(colBox.visible).toBe(false);

    expect(meta.meshColliders).toHaveLength(1);
    expect(meta.meshColliders[0]!.vertices.length).toBeGreaterThan(20);
    expect(colMesh.visible).toBe(false);

    expect(meta.spawns).toHaveLength(1);
    expect(meta.spawns[0]!.position).toEqual([0, 0.1, 2]);
    expect(spawn.visible).toBe(false);

    expect(meta.triggers.map((t) => t.kind)).toEqual(['goal', 'gate']);
    expect(meta.triggers[0]!.half[0]).toBeGreaterThanOrEqual(0.35);

    expect(meta.platforms).toHaveLength(1);
    expect(meta.platforms[0]!.pathKind).toBe('pingpong');
    expect(platformObjects.get(meta.platforms[0]!.id)).toBe(plat);

    expect(meta.decoIds).toEqual(['deco_fahnenmast']);
    expect(deco.visible).toBe(true);

    expect(meta.activeLightCount).toBe(4);
    expect(meta.droppedLightCount).toBe(2);
    expect(meta.warnings.some((w) => w.includes('6 Lichter'))).toBe(true);
  });
});

describe('welt3d W2: BoxBuilder (merged & instanced)', () => {
  const sampleBlueprint: VoxelBlueprint = {
    id: 'test-brunnen',
    bounds: [4, 3, 4],
    boxes: [
      ...Array.from({ length: 26 }, (_, i) => ({
        at: [(i % 5) - 2, Math.floor(i / 5) * 0.5, 0] as const,
        size: [0.48, 0.48, 0.48] as const,
        color: i % 2 === 0 ? '#5cb85c' : '#8a5a3b',
      })),
      { at: [0, 3, 0], size: [0.4, 0.4, 0.4], color: '#f2c84b', glow: true },
      { at: [1, 3, 0], size: [0.4, 0.4, 0.4], color: '#2f9e8f', glow: true },
      { at: [-1, 3, 0], size: [0.4, 0.4, 0.4], color: '#3b82d8', outline: false },
      { at: [2, 3, 0], size: [0.4, 0.4, 0.4], color: '#e2574c' },
    ],
  };

  it('merged: baut 30 Boxen (inkl. Leuchten & Umriss) in maximal 3 Draw Calls und exakten Bounds', () => {
    const built = buildVoxelBlueprint(sampleBlueprint, { mode: 'merged' });
    expect(built.boxCount).toBe(30);
    expect(built.drawCalls).toBeGreaterThanOrEqual(1);
    expect(built.drawCalls).toBeLessThanOrEqual(3);
    expect(built.triangleCount).toBeGreaterThanOrEqual(30 * 12);
    expect(built.bounds.isEmpty()).toBe(false);
    expect(built.bounds.max.y).toBeGreaterThan(3.1);
    built.dispose();
    expect(built.group.children).toHaveLength(0);
  });

  it('instanced: baut 30 Boxen über InstancedMesh in maximal 3 Draw Calls ohne Vertex-Colors-Fehler', () => {
    const built = buildVoxelInstances(sampleBlueprint);
    expect(built.boxCount).toBe(30);
    expect(built.drawCalls).toBeLessThanOrEqual(3);
    expect(built.bounds.isEmpty()).toBe(false);
    expect(built.bounds.max.x).toBeGreaterThan(2);
    built.dispose();
    expect(built.group.children).toHaveLength(0);
  });
});
