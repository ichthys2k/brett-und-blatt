import { BUILDING, type BuildingNode } from '@brett-und-blatt/fabrik';
import { digPlace, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { Hill, SIDE, exampleHill, type Ground, type Trouble } from '@brett-und-blatt/fabrik-gelaende/hill';
import type { InstancedBufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { LAMP, lampOf } from '../src/console/fabrikGelaende/lamps';
import { LampLayer } from '../src/console/fabrikGelaende/scene';

const ground: Ground = digPlace(holeSpielWelt());
const cell = (x: number, y: number): number => y * SIDE + x;
const house = (hill: Hill, key: keyof typeof BUILDING, x: number, y: number): string | null => hill.build({ art: 'haus', type: BUILDING[key], feld: cell(x, y), ware: -1 });
const of = (hill: Hill, key: string): BuildingNode => [...hill.site.buildings.values()].find((b) => b.type.key === key)!;

/** Was die Schicht zeichnet: je Lampe x, y, z und Art. */
function drawn(layer: LampLayer): number[][] {
  const geometry = layer.mesh.geometry as InstancedBufferGeometry;
  const list = Array.from(geometry.getAttribute('aLamp').array);
  return Array.from({ length: geometry.instanceCount }, (_, i) => list.slice(i * 4, i * 4 + 4));
}

describe('Statuslampen über den Häusern', () => {
  it('zeigt Gelb fürs Warten und Rot fürs Stehen', () => {
    const quarry = of(exampleHill(ground), 'quarry');
    const lamps = (['starved', 'dry', 'blocked', 'full', 'missing', 'empty', 'noheap'] as Trouble[]).map((trouble) => lampOf({ trouble: () => trouble }, quarry));
    expect(lamps).toEqual([LAMP.waits, LAMP.waits, LAMP.stands, LAMP.stands, LAMP.stands, LAMP.stands, LAMP.stands]);
    expect(lampOf({ trouble: () => null }, quarry)).toBe(LAMP.runs);
  });

  it('gibt Lagern, Zielen und Kippen kein grünes Licht', () => {
    const hill = exampleHill(ground);
    for (const key of ['store', 'target']) expect(lampOf(hill, of(hill, key))).toBeNull();
    expect(lampOf({ trouble: () => null }, { ...of(hill, 'store'), type: { ...of(hill, 'store').type, kind: 'tip' } })).toBeNull();
  });

  it('liest aus der laufenden Fabrik: der gestaute Steinbruch steht, die anderen laufen, eine leere Mühle wartet', () => {
    const hill = exampleHill(ground);
    expect(house(hill, 'mill', 80, 80)).toBeNull();
    hill.skip(20 * 15);
    const layer = new LampLayer(hill);
    layer.read();
    expect(drawn(layer).map(([, , , lamp]) => lamp).sort()).toEqual([LAMP.runs, LAMP.runs, LAMP.waits, LAMP.stands]);
    const mill = drawn(layer).find(([, , , lamp]) => lamp === LAMP.waits)!;
    expect([mill[0], mill[2]]).toEqual([81, 81]);
    expect(mill[1]! - hill.site.heights![cell(80, 80)]! / 100).toBeCloseTo(3.3, 1);
    layer.dispose();
  });

  it('bleibt ein einziges Netz und lädt nur Änderungen hoch', () => {
    const hill = exampleHill(ground);
    const layer = new LampLayer(hill);
    const { mesh } = layer;
    const { geometry } = mesh;
    const lamps = geometry.getAttribute('aLamp') as unknown as { version: number };
    expect(mesh.visible).toBe(false);
    layer.read();
    const first = lamps.version;
    expect([mesh.visible, first]).toEqual([true, 1]);
    layer.read();
    expect(lamps.version).toBe(first);
    expect(house(hill, 'mill', 80, 80)).toBeNull();
    layer.read();
    expect(lamps.version).toBe(first + 1);
    expect([layer.mesh, mesh.geometry, mesh.children.length]).toEqual([mesh, geometry, 0]);
    // Abgerissen: Die Lampe geht mit.
    const before = drawn(layer).length;
    expect(hill.undo()).toBeNull();
    layer.read();
    expect(drawn(layer)).toHaveLength(before - 1);
    layer.dispose();
  });
});
