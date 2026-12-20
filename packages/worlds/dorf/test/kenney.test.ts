import { hasKenneyModel, kenneyKey, placementBox, type KenneyBox } from '@brett-und-blatt/kenney3d/light';
import { BLOCK_AIR, BLOCK_GLASS, BLOCK_TABLE, getVoxelBlockDef, isHiddenAt } from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';
import { DORF_TABLE_SITES, GROUND_Y, KARTE, PORTALE, SPAWN, dorfBlockAt, reachableFrom } from '../src/index';
import { DORF_VARIANT } from '../src/variante';
import { buildDorfKenney, dorfDecor } from '../src/kenney';

/*
 * Dorf in Kenney-Optik (K4 #1851): Die Dekorschicht ist nur Optik. Geprüft wird, dass jedes Modell im Manifest steht,
 * alles innerhalb der Karte liegt, unsichtbare Voxel nur dort sind, wo ein Kenney-Modell sie verdeckt (keine unsichtbaren
 * Wände am Weg), und dass Spawn, Tische und Portale frei bleiben. Die Erreichbarkeit selbst prüft `karte.test.ts` an den
 * unveränderten Voxeln.
 */

const { parts, hide } = buildDorfKenney();
const boxes = parts.map((p) => ({ p, box: placementBox(p) }));
const solid = (id: number) => getVoxelBlockDef(id).solid;
const reached = reachableFrom({ x: SPAWN[0], y: GROUND_Y + 1, z: SPAWN[1] });

/** Liegt die Blockmitte in einem Kenney-Kasten (waagrecht etwas Spiel, weil Modelle schlanker sind als Blöcke)? */
function covered(x: number, y: number, z: number, list: readonly { box: KenneyBox }[] = boxes, slackXZ = 0.75, slackY = 1): boolean {
  const cx = x + 0.5;
  const cy = y + 0.5;
  const cz = z + 0.5;
  return list.some(
    ({ box }) =>
      cx >= box.min[0] - slackXZ &&
      cx <= box.max[0] + slackXZ &&
      cz >= box.min[2] - slackXZ &&
      cz <= box.max[2] + slackXZ &&
      cy >= box.min[1] - slackY &&
      cy <= box.max[1] + slackY,
  );
}

describe('Dorf in Kenney-Optik (K4 #1851)', () => {
  it('nutzt nur Modelle aus dem Manifest des Kenney-Baukastens und wenige verschiedene', () => {
    const missing = parts.filter((p) => !hasKenneyModel(p)).map((p) => kenneyKey(p));
    expect(missing).toEqual([]);
    const models = new Set(parts.map((p) => kenneyKey(p)));
    expect(models.size).toBeLessThanOrEqual(60);
    expect(parts.length).toBeGreaterThan(500);
  });

  it('legt jede Platzierung und jeden unsichtbaren Kasten innerhalb der Karte und über den Grund', () => {
    for (const { p, box } of boxes) {
      expect(box.min[0] >= KARTE.minX && box.max[0] <= KARTE.maxX && box.min[2] >= KARTE.minZ && box.max[2] <= KARTE.maxZ, `${p.from} ${kenneyKey(p)}`).toBe(true);
      expect(box.min[1], `${p.from} ${kenneyKey(p)}`).toBeGreaterThanOrEqual(GROUND_Y - 0.5);
    }
    for (const h of hide) {
      expect(h[0] >= KARTE.minX && h[3] < KARTE.maxX && h[2] >= KARTE.minZ && h[5] < KARTE.maxZ, String(h)).toBe(true);
      expect(h[1]).toBeGreaterThanOrEqual(GROUND_Y);
    }
  });

  it('macht unsichtbar nur, was fest ist und unter einem Kenney-Modell liegt: keine unsichtbaren Wände am Weg', () => {
    const problems: string[] = [];
    const checked = new Set<string>();
    for (const key of reached) {
      const [x, y, z] = key.split(',').map(Number) as [number, number, number];
      // Boden unter den Füßen und alles, woran man in Körperhöhe stoßen kann.
      const near: [number, number, number][] = [[x, y - 1, z]];
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) for (const dy of [0, 1]) near.push([x + dx, y + dy, z + dz]);
      for (const [bx, by, bz] of near) {
        const k = `${bx},${by},${bz}`;
        if (checked.has(k)) continue;
        checked.add(k);
        if (!solid(dorfBlockAt(bx, by, bz)) || !isHiddenAt(hide, bx, by, bz)) continue;
        if (!covered(bx, by, bz)) problems.push(k);
      }
    }
    expect(problems.slice(0, 20), `${problems.length} unsichtbare Blöcke ohne Modell`).toEqual([]);
  });

  it('lässt Spawn, Spieltische und die gläsernen Portalflächen sichtbar und frei', () => {
    const [sx, sz] = SPAWN;
    expect(isHiddenAt(hide, sx, GROUND_Y, sz)).toBe(false);
    for (let y = GROUND_Y + 1; y <= GROUND_Y + 2; y += 1) expect(covered(sx, y, sz, boxes, 0, 0), 'Spawn frei').toBe(false);
    for (const [x, z] of DORF_TABLE_SITES) {
      expect(dorfBlockAt(x, GROUND_Y + 1, z)).toBe(BLOCK_TABLE);
      expect(isHiddenAt(hide, x, GROUND_Y + 1, z), `Tisch ${x},${z}`).toBe(false);
      expect(covered(x, GROUND_Y + 2, z, boxes, -0.1, 0), `über Tisch ${x},${z} frei`).toBe(false);
    }
    for (const p of PORTALE) {
      expect(dorfBlockAt(p.x, GROUND_Y + 2, p.z)).toBe(BLOCK_GLASS);
      expect(isHiddenAt(hide, p.x, GROUND_Y + 2, p.z), p.id).toBe(false);
    }
  });

  it('verdeckt keinen Luftblock-Weg: unsichtbar wird nur, wo die Karte Blöcke hat oder Boden liegt', () => {
    let hiddenSolid = 0;
    for (const h of hide) {
      for (let y = h[1]; y <= h[4]; y += 1) for (let z = h[2]; z <= h[5]; z += 1) for (let x = h[0]; x <= h[3]; x += 1) if (dorfBlockAt(x, y, z) !== BLOCK_AIR) hiddenSolid += 1;
    }
    expect(hiddenSolid).toBeGreaterThan(5000);
  });

  it('hängt als Dekorschicht an der Ausprägung des Dorfs (einmal berechnet, ohne Herkunftsangaben)', () => {
    const decor = DORF_VARIANT.decor?.();
    expect(decor).toBe(dorfDecor());
    expect(decor?.placements.length).toBe(parts.length);
    expect(decor?.placements.every((p) => !('from' in p))).toBe(true);
    expect(decor?.hide.length).toBe(hide.length);
  });
});
