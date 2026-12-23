import { Box3, BufferAttribute, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';

import { TILE_VERTICES, buildTile, rootTiles, tileOutline } from '../src/gelaende';
import { URACHER_KESSEL } from '../src/karten';
import { fenceGeometry } from '../src/ui/Scene';
import { TileSheet } from '../src/ui/Terrain';
import { loadUrach } from './hoehen';

beforeAll(loadUrach);

/** Hält fest, was zu je einem Zeichenaufruf zusammengelegt ist (Messwerte im Plan, „Darstellung und Leistung“). */
describe('Schneegestöber: Zeichenaufrufe', () => {
  const tile = () => buildTile(URACHER_KESSEL, 400, -800, 200);

  it('setzt jeden Eckpunkt aus Grundriss, Ort und Kantenlänge dorthin, wo ihn die Kachel hat', () => {
    const { positions } = tile();
    const outline = tileOutline();
    for (let v = 0; v < TILE_VERTICES; v += 1) {
      expect(400 + outline[v * 3]! * 200).toBeCloseTo(positions[v * 3]!, 3);
      expect(-800 + outline[v * 3 + 2]! * 200).toBeCloseTo(positions[v * 3 + 2]!, 3);
    }
  });

  it('zeichnet alle Geländekacheln als Instanzen eines einzigen Netzes', () => {
    const sheet = new TileSheet();
    const data = tile();
    const roots = rootTiles(URACHER_KESSEL);
    const list = roots.map((t) => ({ t, size: 800, slot: sheet.add(data)! }));
    expect(new Set(list.map((e) => e.slot)).size).toBe(roots.length);
    sheet.show(list);
    expect(sheet.mesh.geometry.instanceCount).toBe(roots.length);
    expect(Array.isArray(sheet.mesh.material)).toBe(false);
    expect(sheet.mesh.geometry.groups).toHaveLength(0);
    const spot = sheet.mesh.geometry.attributes.sngTile as BufferAttribute;
    expect([spot.getX(3), spot.getY(3), spot.getZ(3), spot.getW(3)]).toEqual([roots[3]!.x0, roots[3]!.z0, 800, list[3]!.slot]);
    sheet.dispose();
  });

  it('meldet einen vollen Speicher und nimmt frei gewordene Zeilen wieder', () => {
    const sheet = new TileSheet();
    const data = tile();
    let last = 0;
    for (let slot = sheet.add(data); slot !== null; slot = sheet.add(data)) last = slot;
    sheet.remove(last);
    expect(sheet.add(data)).toBe(last);
    expect(sheet.add(data)).toBeNull();
    sheet.dispose();
  });

  it('fasst die vier Grenzwände des Ausschnitts zu einem Netz', () => {
    const g = fenceGeometry({ w: 2000, d: 1000 }, 420);
    expect(g.index!.count).toBe(4 * 6);
    expect(new Box3().setFromBufferAttribute(g.attributes.position as BufferAttribute).getSize(new Vector3()).toArray()).toEqual([2000, 420, 1000]);
  });
});
