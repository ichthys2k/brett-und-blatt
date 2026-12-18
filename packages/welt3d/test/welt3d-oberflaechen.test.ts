import { BoxGeometry, Group, Mesh, MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { extractLevelFromScene } from '../src/level/LevelLoader';
import { parseLevelNodeName, parseSurfaceName, parseSurfaceUserData, parseWindUserData, resolveSurface } from '../src/light';

describe('welt3d #1760 M1: Oberflächen und Wind im Levelformat', () => {
  it('surface_*-Namen ergeben Eis, Rutsche, Förderband und Trampolin', () => {
    expect(parseSurfaceName('surface_ice')?.surface).toEqual({ friction: 0.15 });
    expect(parseSurfaceName('surface_slide.001')?.surface).toEqual({ friction: 0.15, slide: 1 });
    expect(parseSurfaceName('surface_conveyor_2_0')?.surface).toEqual({ conveyor: [2, 0] });
    expect(parseSurfaceName('surface_conveyor_-1.5_0.5_halle')).toMatchObject({ surface: { conveyor: [-1.5, 0.5] }, tag: 'halle' });
    expect(parseSurfaceName('surface_conveyor')?.surface).toEqual({ conveyor: [0, 0] });
    expect(parseSurfaceName('surface_bounce')?.surface).toEqual({ bounce: 14 });
    expect(parseSurfaceName('surface_bounce_20')?.surface).toEqual({ bounce: 20 });
    expect(parseSurfaceName('surface_quatsch')?.surface).toBeNull();
    expect(parseSurfaceName('col_box_x')).toBeNull();
    expect(parseLevelNodeName('surface_ice_see')).toMatchObject({ role: 'surface', surfaceKind: 'ice', tag: 'see' });
    expect(parseLevelNodeName('trigger_wind_kamin')).toMatchObject({ role: 'trigger', triggerKind: 'wind', tag: 'kamin' });
  });

  it('userData ergänzt und überschreibt den Namen; Unbrauchbares wird ignoriert', () => {
    expect(parseSurfaceUserData({ friction: 0.3, conveyor: [1, 2], bounce: 9, slide: 2 })).toEqual({
      friction: 0.3,
      conveyor: [1, 2],
      bounce: 9,
      slide: 2,
    });
    expect(parseSurfaceUserData({ friction: 'glatt', conveyor: [1], bounce: -3 })).toBeNull();
    expect(resolveSurface('col_box_boden', { friction: 0.2 })).toEqual({ friction: 0.2 });
    expect(resolveSurface('surface_bounce_10', { bounce: 18 })).toEqual({ bounce: 18 });
    expect(resolveSurface('col_box_boden', {})).toBeNull();
    expect(parseWindUserData({ wind: [1, 2, 3] })).toEqual([1, 2, 3]);
    expect(parseWindUserData({ wind: [1, 2] })).toBeNull();
    expect(parseWindUserData(undefined)).toBeNull();
  });

  it('extractLevelFromScene liest Oberflächen an Collidern und Wind an Trigger-Zonen', () => {
    const mat = new MeshBasicMaterial();
    const root = new Group();
    const eis = new Mesh(new BoxGeometry(4, 1, 4), mat);
    eis.name = 'surface_ice_see';
    root.add(eis);
    const band = new Mesh(new BoxGeometry(2, 1, 6), mat);
    band.name = 'surface_conveyor_0_-2';
    band.position.set(10, 0, 0);
    root.add(band);
    const normal = new Mesh(new BoxGeometry(4, 1, 4), mat);
    normal.name = 'col_box_boden';
    normal.userData = { bounce: 12 };
    normal.position.set(20, 0, 0);
    root.add(normal);
    const plain = new Mesh(new BoxGeometry(4, 1, 4), mat);
    plain.name = 'col_box_gewoehnlich';
    root.add(plain);
    const rutsche = new Mesh(new BoxGeometry(4, 1, 4), mat);
    rutsche.name = 'surface_slide';
    rutsche.userData = { collider: 'mesh' };
    root.add(rutsche);
    const kaputt = new Mesh(new BoxGeometry(1, 1, 1), mat);
    kaputt.name = 'surface_lava';
    root.add(kaputt);
    const wind = new Group();
    wind.name = 'trigger_wind_kamin';
    wind.userData = { wind: [0, 30, 0] };
    wind.position.set(0, 2, 0);
    root.add(wind);
    const ohne = new Group();
    ohne.name = 'trigger_wind_leer';
    root.add(ohne);

    const { meta } = extractLevelFromScene(root);
    const byId = (id: string) => meta.boxColliders.find((b) => b.id === id)!;
    expect(byId('surface_ice_see').surface).toEqual({ friction: 0.15 });
    expect(byId('surface_conveyor_0_-2').surface).toEqual({ conveyor: [0, -2] });
    expect(byId('col_box_boden').surface).toEqual({ bounce: 12 });
    expect(byId('col_box_gewoehnlich').surface).toBeUndefined();
    expect(meta.meshColliders).toHaveLength(1);
    expect(meta.meshColliders[0]!.surface).toEqual({ friction: 0.15, slide: 1 });
    expect(meta.triggers.find((t) => t.tag === 'kamin')).toMatchObject({ kind: 'wind', wind: [0, 30, 0] });
    expect(meta.triggers.find((t) => t.tag === 'leer')!.wind).toBeUndefined();
    expect(meta.warnings.some((w) => w.includes('surface_lava'))).toBe(true);
    expect(meta.warnings.some((w) => w.includes('trigger_wind_leer'))).toBe(true);
  });
});
