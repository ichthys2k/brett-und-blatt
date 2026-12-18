import { BoxGeometry, Group, Mesh, MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { extractLevelFromScene } from '../src/level/LevelLoader';
import { parseLevelNodeName } from '../src/light';

describe('welt3d #1823: Wasser-, Gleit- und Auftriebszonen im Levelformat', () => {
  it('trigger_water_*, _schwimmen_*, _becken_* sind Wasserbecken; trigger_wasser_* bleibt eine Gefahr', () => {
    expect(parseLevelNodeName('trigger_water_see')).toMatchObject({ role: 'trigger', triggerKind: 'water', tag: 'see' });
    expect(parseLevelNodeName('trigger_schwimmen_teich')).toMatchObject({ triggerKind: 'water', tag: 'teich' });
    expect(parseLevelNodeName('trigger_becken_a')).toMatchObject({ triggerKind: 'water', tag: 'a' });
    expect(parseLevelNodeName('trigger_wasser_graben')).toMatchObject({ triggerKind: 'hazard', tag: 'graben' });
  });

  it('Gleit- und Auftriebszonen mit Aliasen', () => {
    expect(parseLevelNodeName('trigger_glide_huegel')).toMatchObject({ triggerKind: 'glide', tag: 'huegel' });
    expect(parseLevelNodeName('trigger_gleiter_a')).toMatchObject({ triggerKind: 'glide' });
    expect(parseLevelNodeName('trigger_gleiten_b')).toMatchObject({ triggerKind: 'glide' });
    expect(parseLevelNodeName('trigger_fly_wolken')).toMatchObject({ triggerKind: 'fly', tag: 'wolken' });
    expect(parseLevelNodeName('trigger_flug_a')).toMatchObject({ triggerKind: 'fly' });
    expect(parseLevelNodeName('trigger_auftrieb_b')).toMatchObject({ triggerKind: 'fly' });
  });

  it('der Level-Lader liefert die Zonen als Sensoren der neuen Arten', () => {
    const scene = new Group();
    const add = (name: string, x: number) => {
      const mesh = new Mesh(new BoxGeometry(2, 2, 2), new MeshBasicMaterial());
      mesh.name = name;
      mesh.position.set(x, 1, 0);
      scene.add(mesh);
    };
    add('trigger_water_see', 0);
    add('trigger_glide_a', 5);
    add('trigger_fly_b', 10);
    const { meta } = extractLevelFromScene(scene);
    expect(meta.triggers.map((t) => t.kind)).toEqual(['water', 'glide', 'fly']);
  });
});
