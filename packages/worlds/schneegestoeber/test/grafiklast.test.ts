import { Box3, BufferAttribute, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';

import { TILE_VERTICES, buildTile, rootTiles, tileOutline } from '../src/gelaende';
import { ACHALM, LICHTENSTEIN, URACHER_KESSEL } from '../src/karten';
import { buildingsOf } from '../src/map';
import { fenceGeometry } from '../src/ui/Scene';
import { TileSheet } from '../src/ui/Terrain';
import { loadAchalm, loadLichtenstein, loadUrach } from './hoehen';

beforeAll(async () => { await loadUrach(); await loadAchalm(); await loadLichtenstein(); });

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

  it.each([URACHER_KESSEL, ACHALM, LICHTENSTEIN])('zeichnet alle Geländekacheln von $name als Instanzen eines einzigen Netzes', (map) => {
    const sheet = new TileSheet();
    const data = buildTile(map, 0, 0, 200);
    const roots = rootTiles(map);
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

  it('hält Lichtenstein bei höchstens einem Ortsnetz mehr als den Uracher Kessel und das Schloss unter 400 Bauteilen', () => {
    const places = (map: typeof LICHTENSTEIN) => new Set(buildingsOf(map).map((b) => b.place)).size;
    expect(places(LICHTENSTEIN)).toBeLessThanOrEqual(places(URACHER_KESSEL) + 1);
    expect(buildingsOf(LICHTENSTEIN).find((b) => b.kit === 'schloss')!.parts.length).toBeLessThan(400);
  });
});
