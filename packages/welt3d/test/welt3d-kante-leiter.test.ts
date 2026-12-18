import { BoxGeometry, Group, Mesh, MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { extractLevelFromScene } from '../src/level/LevelLoader';
import { parseLadderNormal, parseLevelNodeName, parseWallName, parseWallUserData, resolveWall } from '../src/light';

describe('welt3d #1762 M3: Kante und Leiter im Levelformat', () => {
  it('wall_noledge_* ergibt das Tag noLedge; userData noLedge ergänzt', () => {
    expect(parseWallName('wall_noledge_glatt')).toEqual({ tag: 'glatt', wall: { noLedge: true } });
    expect(parseWallName('wall_keinekante_x.001')).toEqual({ tag: 'x', wall: { noLedge: true } });
    expect(parseWallUserData({ noLedge: true })).toEqual({ noLedge: true });
    expect(parseWallUserData({ noLedge: 'ja' })).toBeNull();
    expect(resolveWall('wall_run_turm', { noLedge: true })).toEqual({ run: true, noLedge: true });
    expect(resolveWall('wall_nojump_x', { noLedge: true })).toEqual({ noJump: true, noLedge: true });
  });

  it('trigger_ladder_*, trigger_leiter_* und trigger_ranke_* sind Leiter-Zonen', () => {
    expect(parseLevelNodeName('trigger_ladder_turm')).toMatchObject({ role: 'trigger', triggerKind: 'ladder', tag: 'turm' });
    expect(parseLevelNodeName('trigger_leiter_keller')).toMatchObject({ triggerKind: 'ladder', tag: 'keller' });
    expect(parseLevelNodeName('trigger_ranke_baum')).toMatchObject({ triggerKind: 'ladder', tag: 'baum' });
  });

  it('Leiter-Richtung: userData ladderOut gewinnt vor der Gierung; ohne beides keine Richtung', () => {
    expect(parseLadderNormal({ ladderOut: [0, -2] }, 1)).toEqual([0, 0, -1]);
    const n = parseLadderNormal({}, Math.PI / 2)!;
    expect(n[0]).toBeCloseTo(1, 6);
    expect(n[2]).toBeCloseTo(0, 6);
    expect(parseLadderNormal({}, 0)).toBeNull();
    expect(parseLadderNormal({ ladderOut: ['a', 1] }, 0)).toBeNull();
  });

  it('extractLevelFromScene liest noLedge-Collider und Leiter-Zonen', () => {
    const mat = new MeshBasicMaterial();
    const root = new Group();
    const add = (name: string, userData: Record<string, unknown> = {}) => {
      const m = new Mesh(new BoxGeometry(1, 4, 6), mat);
      m.name = name;
      m.userData = userData;
      root.add(m);
    };
    add('wall_noledge_glatt');
    add('col_box_wand', { noLedge: true });
    add('trigger_ladder_turm', { ladderOut: [-1, 0] });
    add('trigger_ladder_rohr');
    const { meta } = extractLevelFromScene(root);
    const byId = (id: string) => meta.boxColliders.find((b) => b.id === id)!;
    expect(byId('wall_noledge_glatt').wall).toEqual({ noLedge: true });
    expect(byId('col_box_wand').wall).toEqual({ noLedge: true });
    const turm = meta.triggers.find((t) => t.tag === 'turm')!;
    expect(turm.kind).toBe('ladder');
    expect(turm.normal).toEqual([-1, 0, 0]);
    expect(meta.triggers.find((t) => t.tag === 'rohr')).toMatchObject({ kind: 'ladder' });
    expect(meta.triggers.find((t) => t.tag === 'rohr')!.normal).toBeUndefined();
  });
});
