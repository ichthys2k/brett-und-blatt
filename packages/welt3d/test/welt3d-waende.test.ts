import { BoxGeometry, Group, Mesh, MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { extractLevelFromScene } from '../src/level/LevelLoader';
import { parseLevelNodeName, parseWallName, parseWallUserData, resolveWall } from '../src/light';

describe('welt3d #1761 M2: Wand-Tags im Levelformat', () => {
  it('wall_run_* und wall_nojump_* ergeben die Tags', () => {
    expect(parseWallName('wall_run_turm')).toEqual({ tag: 'turm', wall: { run: true } });
    expect(parseWallName('wall_nojump_glatt.001')).toEqual({ tag: 'glatt', wall: { noJump: true } });
    expect(parseWallName('wall_mauer')).toEqual({ tag: 'mauer', wall: null });
    expect(parseWallName('col_box_x')).toBeNull();
    expect(parseLevelNodeName('wall_run_turm')).toMatchObject({ role: 'wall', tag: 'turm', wall: { run: true } });
  });

  it('userData ergänzt den Namen; noWallJump gewinnt vor wallRun', () => {
    expect(parseWallUserData({ wallRun: true })).toEqual({ run: true });
    expect(parseWallUserData({ wallRun: 'ja', noWallJump: false })).toBeNull();
    expect(resolveWall('col_box_wand', { wallRun: true })).toEqual({ run: true });
    expect(resolveWall('wall_run_x', { noWallJump: true })).toEqual({ noJump: true });
    expect(resolveWall('col_box_x', {})).toBeNull();
  });

  it('extractLevelFromScene liest Wand-Tags an Quader- und Netz-Collidern', () => {
    const mat = new MeshBasicMaterial();
    const root = new Group();
    const add = (name: string, userData: Record<string, unknown> = {}) => {
      const m = new Mesh(new BoxGeometry(1, 4, 6), mat);
      m.name = name;
      m.userData = userData;
      root.add(m);
    };
    add('wall_run_turm');
    add('wall_nojump_glatt');
    add('wall_mauer');
    add('col_box_wand', { wallRun: true });
    add('col_mesh_rund', { noWallJump: true });
    const { meta } = extractLevelFromScene(root);
    const byId = (id: string) => meta.boxColliders.find((b) => b.id === id)!;
    expect(byId('wall_run_turm').wall).toEqual({ run: true });
    expect(byId('wall_nojump_glatt').wall).toEqual({ noJump: true });
    expect(byId('wall_mauer').wall).toBeUndefined();
    expect(byId('col_box_wand').wall).toEqual({ run: true });
    expect(meta.meshColliders[0]!.wall).toEqual({ noJump: true });
  });
});
