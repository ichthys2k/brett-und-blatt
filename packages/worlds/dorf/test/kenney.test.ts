import { hasKenneyModel, kenneyKey, placementBox, type KenneyBox } from '@brett-und-blatt/kenney3d/light';
import { BLOCK_AIR, BLOCK_GLASS, BLOCK_TABLE, BLOCK_WOLLE_BLAU, BLOCK_WOLLE_GRUEN, BLOCK_WOLLE_ROT, getVoxelBlockDef, isHiddenAt } from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';
import { BAENKE, DORF_TABLE_SITES, GROUND_Y, KARTE, MAUER, PORTALE, RATHAUS, SPAWN, dorfBlockAt, reachableFrom } from '../src/index';
import { DORF_VARIANT } from '../src/variante';
import { buildDorfKenney, dorfDecor, portalFahne } from '../src/kenney';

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

describe('Dorf in Kenney-Optik: Nachbesserung (Refs #1851)', () => {
  const floor = GROUND_Y + 1;

  it('Rathaustür: offener Bogen statt Türblatt, Halle und Tür bleiben sichtbar', () => {
    const turm = parts.filter((p) => p.from === 'rathaus-turm');
    expect(turm.some((p) => p.model === 'tower-square-mid-door')).toBe(false);
    const arch = turm.find((p) => p.model === 'tower-square-arch');
    expect(arch).toBeDefined();
    const box = placementBox(arch!);
    const [dx0, dx1] = [7, 9];
    const tz = RATHAUS.turm!.box[3];
    // Der Bogen deckt den ganzen Turmgrundriss und die Öffnung die Voxel-Tür (3 breit, 3 hoch).
    expect(box.min[0]).toBeLessThanOrEqual(RATHAUS.turm!.box[0]);
    expect(box.max[0]).toBeGreaterThanOrEqual(RATHAUS.turm!.box[2] + 1);
    expect(box.min[1]).toBeCloseTo(floor, 1);
    expect(box.max[1]).toBeGreaterThanOrEqual(floor + 4.9);
    for (let x = dx0; x <= dx1; x += 1) for (let y = floor; y < floor + 3; y += 1) expect(dorfBlockAt(x, y, tz), `Tür ${x},${y}`).toBe(BLOCK_AIR);
    // Tür und Halle (Erdgeschoss des Turms) werden nicht unsichtbar gemacht, erst das Obergeschoss.
    for (let x = dx0; x <= dx1; x += 1) for (let y = floor; y < floor + 3; y += 1) expect(isHiddenAt(hide, x, y, tz)).toBe(false);
    expect(isHiddenAt(hide, 8, floor + 6, RATHAUS.turm!.box[1] + 1)).toBe(true);
  });

  it('Portalfarben: je Portal Fahnen der Pfeilerfarbe an beiden Pfeilern und Seiten, Pfeiler bleiben nur ohne Fahne sichtbar', () => {
    const expected: Record<number, string> = { [BLOCK_WOLLE_ROT]: 'banner-red', [BLOCK_WOLLE_BLAU]: 'flag-banner-long', [BLOCK_WOLLE_GRUEN]: 'banner-green' };
    expect(new Set(PORTALE.map((p) => p.farbe)).size).toBe(PORTALE.length);
    for (const p of PORTALE) {
      expect(portalFahne(p.farbe), p.id).toBe(true);
      const banners = parts.filter((q) => q.from === p.id && q.model === expected[p.farbe]);
      expect(banners.length, p.id).toBe(4);
      expect(new Set(banners.map((q) => q.pos[0])).size, p.id).toBe(2);
      expect(new Set(banners.map((q) => q.pos[2] > p.z + 1)).size, p.id).toBe(2);
      for (const q of banners) {
        const box = placementBox(q);
        expect(box.min[1], p.id).toBeGreaterThan(floor + 1);
        expect(box.max[1], p.id).toBeLessThan(floor + 6);
      }
    }
    // Keine Fahne eines Portals hängt an einem anderen (jede Farbe nur an ihrem Portal).
    for (const q of parts.filter((x) => Object.values(expected).includes(x.model) && PORTALE.some((p) => p.id === x.from))) {
      expect(q.model).toBe(expected[PORTALE.find((p) => p.id === q.from)!.farbe]);
    }
  });

  it('Bänke: Sitzfläche des Modells genau auf der Oberkante des Voxel-Blocks (1 m)', () => {
    const benches = parts.filter((p) => p.from === 'bank');
    expect(benches.length).toBe(BAENKE.length);
    for (const p of benches) {
      const box = placementBox(p);
      expect(box.min[1]).toBeCloseTo(floor, 2);
      expect(box.max[1]).toBeCloseTo(floor + 1, 1);
    }
    for (const b of BAENKE) {
      expect(dorfBlockAt(b.at[0], floor, b.at[1])).not.toBe(BLOCK_AIR);
      expect(dorfBlockAt(b.at[0], floor + 1, b.at[1])).toBe(BLOCK_AIR);
    }
  });

  it('Mauerbrüstung: sichtbare Brüstung so hoch und so lang wie die feste Voxel-Brüstung', () => {
    const [x0, z0, x1, z1] = MAUER.box;
    const top = GROUND_Y + MAUER.hoehe;
    const mauerTeile = boxes.filter(({ p }) => p.from === 'mauer');
    for (let dy = 1; dy <= MAUER.bruestung; dy += 1) {
      const y = top + dy;
      for (const [x, z] of [
        ...Array.from({ length: x1 - x0 + 1 }, (_, i) => [x0 + i, z0] as const),
        ...Array.from({ length: x1 - x0 + 1 }, (_, i) => [x0 + i, z1] as const),
        ...Array.from({ length: z1 - z0 + 1 }, (_, i) => [x0, z0 + i] as const),
        ...Array.from({ length: z1 - z0 + 1 }, (_, i) => [x1, z0 + i] as const),
      ]) {
        expect(solid(dorfBlockAt(x, y, z)), `${x},${y},${z}`).toBe(true);
        expect(isHiddenAt(hide, x, y, z)).toBe(true);
        // eng gedeckt: Blockmitte liegt im Modellkasten (kaum Spiel), nicht nur „irgendwo in der Nähe“
        if (!covered(x, y, z, mauerTeile, 0.1, 0.05)) throw new Error(`Brüstung ohne Modell bei ${x},${y},${z}`);
      }
    }
    // Und die Optik reicht nicht höher als Brüstung plus Zinnenkranz (kein hoher unsichtbarer Unterschied, keine Wand im Weg).
    const kranz = mauerTeile.filter(({ p }) => p.model === 'tower-square-top' && p.pos[1] > floor + MAUER.hoehe);
    expect(kranz.length).toBeGreaterThan(100);
    for (const { box } of kranz) expect(box.max[1]).toBeLessThanOrEqual(floor + MAUER.hoehe + MAUER.bruestung + 0.7);
  });
});
