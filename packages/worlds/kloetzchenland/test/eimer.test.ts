import {
  BLOCK_AIR,
  BLOCK_STONE,
  BLOCK_WATER,
  CHUNK_SIZE,
  DEFAULT_VOXEL_WORLD_BOUNDS,
  VoxelWorldGrid,
  collectLightRegion,
  flowLevels,
  fluidLevelAt,
} from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';
import { KLOETZCHEN_HUD, KLOETZCHEN_ITEMS } from '../src/hud';
import { ITEM_BLOCK, canCraft, craft, createKreislaufState, missingOf, parseKreislauf, repairTools, RECIPES, serializeKreislauf, swapBucket, wearToolSwing, type KreislaufState } from '../src/kreislauf';
import { ITEM_EIMER, ITEM_EIMER_WASSER, aimPourCell, aimWaterSource, bucketLabel, isBucketItem, planBucketFill, planBucketPour } from '../src/eimer';
import { STATION_WERKBANK, WEAR_MAX, needsRepair, toolLabel, wearStageOf } from '../src/werkzeug';

/** Freier Platz über dem Gelände: Steinboden bei y = 23, darüber (y = 24..) Luft. */
function flatGrid(): VoxelWorldGrid {
  const grid = new VoxelWorldGrid('eimer', DEFAULT_VOXEL_WORLD_BOUNDS);
  for (let x = -4; x <= 14; x += 1) for (let z = -4; z <= 14; z += 1) for (let y = 20; y <= 23; y += 1) grid.setBlock(x, y, z, BLOCK_STONE);
  for (let x = -4; x <= 14; x += 1) for (let z = -4; z <= 14; z += 1) for (let y = 24; y <= 30; y += 1) grid.setBlock(x, y, z, BLOCK_AIR);
  return grid;
}

function flowAt(grid: VoxelWorldGrid, x: number, y: number, z: number): number {
  const coord: [number, number, number] = [Math.floor(x / CHUNK_SIZE), Math.floor(y / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE)];
  const region = collectLightRegion(coord, (c) => grid.getChunk(c), grid.bounds.minCy, grid.bounds.maxCy);
  return fluidLevelAt(flowLevels(region).field, x - coord[0] * CHUNK_SIZE, y - coord[1] * CHUNK_SIZE, z - coord[2] * CHUNK_SIZE);
}

describe('Wasser-Eimer (3.W2)', () => {
  it('zwei Gegenstände, nicht setzbar, ein Stück je Zustand; Rezept nur an der Werkbank', () => {
    for (const id of [ITEM_EIMER, ITEM_EIMER_WASSER] as const) {
      const def = KLOETZCHEN_ITEMS.find((i) => i.id === id)!;
      expect(def.maxStack).toBe(1);
      expect(def.tags).toContain('werkzeug');
      expect(ITEM_BLOCK[id]).toBeUndefined();
      expect(isBucketItem(id)).toBe(true);
    }
    const recipe = RECIPES.find((r) => r.id === 'eimer')!;
    expect(recipe.station).toBe(STATION_WERKBANK);
    const s0 = { ...createKreislaufState(), beutel: { erz: 2, planken: 1 } };
    expect(craft(s0, 'eimer')).toBeNull();
    expect(canCraft(s0, recipe, [STATION_WERKBANK])).toBe(true);
    expect(missingOf(s0, recipe, [])).toContain('eine Werkbank in der Nähe');
    const s1 = craft(s0, 'eimer', [STATION_WERKBANK])!;
    expect(s1.beutel).toMatchObject({ erz: 0, planken: 0, eimer: 1 });
    // Einen zweiten Eimer zu basteln brächte nichts, auch nicht mit vollem Eimer
    const reich = { ...s1, beutel: { ...s1.beutel, erz: 2, planken: 1 } };
    expect(canCraft(reich, recipe, [STATION_WERKBANK])).toBe(false);
    expect(canCraft({ ...reich, beutel: { ...reich.beutel, eimer: 0, 'eimer-wasser': 1 } }, recipe, [STATION_WERKBANK])).toBe(false);
  });

  it('Aufnehmen: aus der Quelle wird Luft, der Eimer voll; nur Quellen, nur in der Welt', () => {
    const grid = flatGrid();
    grid.setBlock(5, 24, 5, BLOCK_WATER);
    const plan = planBucketFill(grid, [5, 24, 5]);
    expect(plan).toEqual({ ok: true, cells: [{ x: 5, y: 24, z: 5, block: BLOCK_AIR, meta: 0 }], to: ITEM_EIMER_WASSER });
    expect(planBucketFill(grid, [6, 24, 5]).ok).toBe(false); // Luft
    expect(planBucketFill(grid, [5, 23, 5]).ok).toBe(false); // Stein
    expect(planBucketFill(grid, null).ok).toBe(false);
    expect(planBucketFill(grid, [5, 99, 5]).ok).toBe(false); // außerhalb
  });

  it('Ausgießen: aus Luft wird eine Quelle; nicht in Stein, Wasser oder auf eine Person', () => {
    const grid = flatGrid();
    expect(planBucketPour(grid, [3, 24, 3])).toEqual({ ok: true, cells: [{ x: 3, y: 24, z: 3, block: BLOCK_WATER, meta: 0 }], to: ITEM_EIMER });
    expect(planBucketPour(grid, [3, 23, 3]).ok).toBe(false);
    grid.setBlock(3, 24, 3, BLOCK_WATER);
    expect(planBucketPour(grid, [3, 24, 3]).ok).toBe(false);
    expect(planBucketPour(grid, [4, 24, 4], [[4.5, 24, 4.5]]).ok).toBe(false);
    expect(planBucketPour(grid, [4, 24, 4], [[8.5, 24, 8.5]]).ok).toBe(true);
    expect(planBucketPour(grid, [4, 60, 4]).ok).toBe(false);
  });

  it('Zielen: leerer Eimer findet die Quelle (auch durch Wasser hindurch zuerst), Ausgießen die freie Zelle vor dem Block', () => {
    const grid = flatGrid();
    grid.setBlock(5, 24, 2, BLOCK_WATER);
    // Spielerfuß (5,24,5), Blick nach −Z (yaw 0) und leicht nach unten: der Strahl startet auf Augenhöhe 25,5
    const query = grid.blockQuery();
    expect(aimWaterSource(query, [5.5, 24, 5.5], 0, -0.2)).toEqual([5, 24, 2]);
    expect(aimWaterSource(query, [5.5, 24, 5.5], Math.PI, -0.2)).toBeNull(); // in die andere Richtung nur Boden und Luft
    expect(aimPourCell(query, [5.5, 24, 5.5], Math.PI, -0.6)).not.toBeNull();
  });

  it('das Wasser bleibt erhalten: Ausgießen und Aufnehmen tauschen nur den Eimer, nichts geht verloren', () => {
    const s = { ...createKreislaufState(), beutel: { eimer: 1 } };
    const voll = swapBucket(s, 'eimer-wasser')!;
    expect(voll.beutel).toMatchObject({ eimer: 0, 'eimer-wasser': 1 });
    const leer = swapBucket(voll, 'eimer')!;
    expect(leer.beutel).toMatchObject({ eimer: 1, 'eimer-wasser': 0 });
    expect(swapBucket(leer, 'eimer')).toBeNull(); // schon leer: nichts zum Ausgießen
    expect(swapBucket(createKreislaufState(), 'eimer-wasser')).toBeNull(); // ohne Eimer geht nichts
  });

  it('eine ausgegossene Quelle fließt nach dem berechneten Gleichgewicht und verschwindet mit dem Aufnehmen wieder', () => {
    const grid = flatGrid();
    const pour = planBucketPour(grid, [5, 24, 5]);
    if (!pour.ok) throw new Error('Ausgießen abgelehnt');
    for (const c of pour.cells) grid.setBlock(c.x, c.y, c.z, c.block, c.meta);
    expect(flowAt(grid, 5, 24, 5)).toBe(8); // Quelle
    expect(flowAt(grid, 6, 24, 5)).toBe(7); // Fließwasser daneben
    expect(flowAt(grid, 9, 24, 5)).toBe(4); // vier Schritte weiter: 7 − 3
    const fill = planBucketFill(grid, [5, 24, 5]);
    if (!fill.ok) throw new Error('Aufnehmen abgelehnt');
    for (const c of fill.cells) grid.setBlock(c.x, c.y, c.z, c.block, c.meta);
    expect(flowAt(grid, 6, 24, 5)).toBe(0); // ohne Quelle kein Fließwasser
    expect(grid.getBlock(5, 24, 5)).toBe(BLOCK_AIR);
  });

  it('Abnutzung wie bei Werkzeugen: nur Anzeige, nie Verlust; die Werkbank macht ihn wie neu', () => {
    let s: KreislaufState = { ...createKreislaufState(), beutel: { 'eimer-wasser': 1 } };
    for (let i = 0; i < WEAR_MAX + 50; i += 1) s = wearToolSwing(s, 'eimer');
    expect(s.abnutzung.eimer).toBe(WEAR_MAX); // wächst nicht über die Grenze
    expect(wearStageOf(s.abnutzung.eimer ?? 0)).toBe(3);
    expect(toolLabel('eimer', s.abnutzung)).toBe('Eimer (braucht Pflege)');
    expect(s.beutel['eimer-wasser']).toBe(1); // nichts ging verloren
    // Auch voll und leer teilen sich den Zähler
    expect(swapBucket(s, 'eimer')!.abnutzung.eimer).toBe(WEAR_MAX);
    expect(needsRepair(s.abnutzung, s.beutel)).toBe(true);
    expect(repairTools(s, [])).toBeNull();
    const repaired = repairTools(s, [STATION_WERKBANK])!;
    expect(repaired.abnutzung).toEqual({});
    expect(repaired.beutel['eimer-wasser']).toBe(1);
    // Ohne Eimer im Beutel gibt es nichts zu pflegen
    expect(needsRepair({ eimer: 10 }, {})).toBe(false);
  });

  it('die Abnutzung des Eimers übersteht Speichern und Laden', () => {
    let s = createKreislaufState();
    for (let i = 0; i < 160; i += 1) s = wearToolSwing(s, 'eimer');
    const back = parseKreislauf(serializeKreislauf(s));
    expect(back.abnutzung.eimer).toBe(160);
    expect(wearStageOf(160)).toBe(1);
  });

  it('Hinweis im Ereignisband', () => {
    const grid = flatGrid();
    grid.setBlock(5, 24, 5, BLOCK_WATER);
    expect(bucketLabel(ITEM_EIMER, grid, [5, 24, 5])).toBe('Eimer: Wasser aufnehmen');
    expect(bucketLabel(ITEM_EIMER, grid, [6, 24, 5])).toBeNull();
    expect(bucketLabel(ITEM_EIMER_WASSER, grid, null)).toBe('Eimer: Wasser ausgießen');
    expect(bucketLabel('holz', grid, [5, 24, 5])).toBeNull();
  });

  it('die HUD-Beschreibung bleibt gültig (Rezepte kennen nur Gegenstände der Liste)', () => {
    const ids = new Set(KLOETZCHEN_ITEMS.map((i) => i.id as string));
    for (const r of KLOETZCHEN_HUD.recipes ?? []) {
      for (const n of r.needs) expect(ids.has(n.item)).toBe(true);
      for (const m of r.makes) expect(ids.has(m.item)).toBe(true);
    }
  });
});
