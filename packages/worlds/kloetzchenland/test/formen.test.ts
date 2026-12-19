import { bindingsFor, hintFor } from '@brett-und-blatt/hud/light';
import {
  BLOCK_AIR,
  BLOCK_FALLTUER_HOLZ,
  BLOCK_HALBSTUFE_PLANKEN,
  BLOCK_STONE,
  BLOCK_TREPPE_BACKSTEIN,
  BLOCK_TUER_HOLZ,
  BLOCK_ZAUNTOR_HOLZ,
  DEFAULT_VOXEL_WORLD_BOUNDS,
  META_OPEN,
  META_TOP,
  VoxelWorldGrid,
  makeMeta,
  metaOpen,
} from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';
import { FORM_NOTICE_BLOCKED, FORM_NOTICE_DOOR_ROOM, doorPartner, operateLabel, planBreakExtras, planPlacement, planUse } from '../src/formen';
import { KLOETZCHEN_HUD } from '../src/hud';
import { ITEM_BLOCK, craft, createKreislaufState, dropsOf, hardnessOf, isMineable, swingsNeeded, toolGroupOf } from '../src/kreislauf';
import { appendDeltaToDoc, createStarterKloetzchenDoc, parseKloetzchenDoc, serializeKloetzchenDoc } from '../src/storage';

/** Freier Bauplatz hoch über dem Gelände (y = 24..27 ist überall Luft). */
function emptyGrid(): VoxelWorldGrid {
  return new VoxelWorldGrid('formen-test', DEFAULT_VOXEL_WORLD_BOUNDS);
}
const Y = 24;

function apply(grid: VoxelWorldGrid, cells: readonly { x: number; y: number; z: number; block: number; meta: number }[]) {
  for (const c of cells) grid.setBlock(c.x, c.y, c.z, c.block, c.meta);
}

describe('Blockformen im Klötzchenland (#1843)', () => {
  it('Tür: zwei Zellen, obere mit „oben“, ohne Platz darüber abgelehnt', () => {
    const grid = emptyGrid();
    const plan = planPlacement(grid, [2, Y, 2], BLOCK_TUER_HOLZ, -Math.PI / 2, null);
    expect(plan).toEqual({
      ok: true,
      cells: [
        { x: 2, y: Y, z: 2, block: BLOCK_TUER_HOLZ, meta: makeMeta(1) },
        { x: 2, y: Y + 1, z: 2, block: BLOCK_TUER_HOLZ, meta: makeMeta(1) | META_TOP },
      ],
    });
    grid.setBlock(5, Y + 1, 5, BLOCK_STONE);
    expect(planPlacement(grid, [5, Y, 5], BLOCK_TUER_HOLZ, 0, null)).toEqual({ ok: false, reason: FORM_NOTICE_DOOR_ROOM });
  });

  it('Halbstufe und Treppe richten sich nach Treffer und Blick; ganze Blöcke bleiben ohne Zustand', () => {
    const grid = emptyGrid();
    const top = planPlacement(grid, [1, Y, 1], BLOCK_HALBSTUFE_PLANKEN, 0, { normal: [0, -1, 0], point: [1.5, Y + 1, 1.5] });
    expect(top.ok && top.cells[0]!.meta).toBe(META_TOP);
    const stairs = planPlacement(grid, [1, Y, 1], BLOCK_TREPPE_BACKSTEIN, Math.PI, { normal: [0, 1, 0], point: [1.5, Y, 1.5] });
    expect(stairs.ok && stairs.cells[0]!.meta).toBe(makeMeta(2));
    const stone = planPlacement(grid, [1, Y, 1], BLOCK_STONE, 1, null);
    expect(stone.ok && stone.cells).toEqual([{ x: 1, y: Y, z: 1, block: BLOCK_STONE, meta: 0 }]);
  });

  it('Benutzen öffnet und schließt beide Türhälften, Zauntor und Falltür einzeln', () => {
    const grid = emptyGrid();
    const placed = planPlacement(grid, [2, Y, 2], BLOCK_TUER_HOLZ, 0, null);
    if (!placed.ok) throw new Error('Tür');
    apply(grid, placed.cells);
    expect(doorPartner(grid, 2, Y + 1, 2)).toEqual([2, Y, 2]);
    expect(operateLabel(grid, 2, Y, 2)).toBe('Tür: öffnen');
    const open = planUse(grid, 2, Y + 1, 2);
    expect(open?.ok && open.cells.length).toBe(2);
    if (!open?.ok) throw new Error('auf');
    apply(grid, open.cells);
    expect(metaOpen(grid.getMeta(2, Y, 2))).toBe(true);
    expect(metaOpen(grid.getMeta(2, Y + 1, 2))).toBe(true);
    expect(operateLabel(grid, 2, Y, 2)).toBe('Tür: schließen');
    const shut = planUse(grid, 2, Y, 2);
    if (!shut?.ok) throw new Error('zu');
    apply(grid, shut.cells);
    expect(grid.getMeta(2, Y, 2)).toBe(makeMeta(0));
    expect(grid.getMeta(2, Y + 1, 2)).toBe(makeMeta(0) | META_TOP);

    grid.setBlock(6, Y, 6, BLOCK_ZAUNTOR_HOLZ, makeMeta(1));
    const gate = planUse(grid, 6, Y, 6);
    expect(gate?.ok && gate.cells).toEqual([{ x: 6, y: Y, z: 6, block: BLOCK_ZAUNTOR_HOLZ, meta: makeMeta(1) | META_OPEN }]);
    grid.setBlock(8, Y, 8, BLOCK_FALLTUER_HOLZ, 0);
    expect(planUse(grid, 8, Y, 8)?.ok).toBe(true);
    expect(planUse(grid, 9, Y, 9)).toBeNull(); // Luft ist nicht benutzbar
  });

  it('Türen klemmen niemanden ein: steht jemand im Blatt, bleibt die Tür offen', () => {
    const grid = emptyGrid();
    // Blick nach Norden: Blatt am Südrand der Zelle (z 2,81..3)
    grid.setBlock(2, Y, 2, BLOCK_TUER_HOLZ, makeMeta(0) | META_OPEN);
    grid.setBlock(2, Y + 1, 2, BLOCK_TUER_HOLZ, makeMeta(0, true) | META_OPEN);
    expect(planUse(grid, 2, Y, 2, [[2.5, Y, 2.9]])).toEqual({ ok: false, reason: FORM_NOTICE_BLOCKED });
    // Wer daneben steht, hält die Tür nicht auf
    expect(planUse(grid, 2, Y, 2, [[2.5, Y, 2.3]])?.ok).toBe(true);
    // Öffnen geht immer
    grid.setBlock(2, Y, 2, BLOCK_TUER_HOLZ, makeMeta(0));
    grid.setBlock(2, Y + 1, 2, BLOCK_TUER_HOLZ, makeMeta(0, true));
    expect(planUse(grid, 2, Y, 2, [[2.5, Y, 2.9]])?.ok).toBe(true);
  });

  it('Abbauen einer Türhälfte nimmt die andere mit, gibt aber nur eine Tür', () => {
    const grid = emptyGrid();
    grid.setBlock(3, Y, 3, BLOCK_TUER_HOLZ, makeMeta(2));
    grid.setBlock(3, Y + 1, 3, BLOCK_TUER_HOLZ, makeMeta(2, true));
    expect(planBreakExtras(grid, 3, Y, 3)).toEqual([{ x: 3, y: Y + 1, z: 3, block: BLOCK_AIR, meta: 0 }]);
    expect(planBreakExtras(grid, 3, Y + 1, 3)).toEqual([{ x: 3, y: Y, z: 3, block: BLOCK_AIR, meta: 0 }]);
    expect(planBreakExtras(grid, 4, Y, 4)).toEqual([]);
    expect(dropsOf(BLOCK_TUER_HOLZ, [3, Y, 3])).toEqual([{ item: 'tuer-holz', count: 1 }]);
  });

  it('Formblöcke sind schürfbar, haben Werkzeuggruppen und lassen sich aus dem Beutel setzen', () => {
    for (const key of ['halbstufe-planken', 'treppe-pflaster', 'zaun-holz', 'zauntor-holz', 'tuer-holz', 'falltuer-holz'] as const) {
      const id = ITEM_BLOCK[key];
      expect(id).toBeDefined();
      expect(isMineable(id!)).toBe(true);
      expect(Number.isFinite(swingsNeeded(id!))).toBe(true);
    }
    expect(toolGroupOf(ITEM_BLOCK['treppe-backstein']!)).toBe('spitzhacke');
    expect(toolGroupOf(ITEM_BLOCK['zaun-holz']!)).toBe('axt');
    expect(hardnessOf(ITEM_BLOCK['halbstufe-pflaster']!)).toBeLessThan(hardnessOf(BLOCK_STONE));
  });

  it('Rezepte: Halbstufe 3 Planken → 6, Treppe 3 → 4, Dunkelholz aus Holz, Zaun mit Zweigen', () => {
    const s = { ...createKreislaufState(), beutel: { planken: 6, holz: 3, zweig: 2 } };
    const slab = craft(s, 'halbstufe-planken')!;
    expect(slab.beutel.planken).toBe(3);
    expect(slab.beutel['halbstufe-planken']).toBe(6);
    const stairs = craft(slab, 'treppe-planken')!;
    expect(stairs.beutel['treppe-planken']).toBe(4);
    expect(craft(stairs, 'treppe-planken')).toBeNull();
    expect(craft(s, 'halbstufe-dunkelholz')!.beutel['halbstufe-dunkelholz']).toBe(6);
    expect(craft(s, 'zaun-holz')!.beutel['zaun-holz']).toBe(4);
    expect(craft(s, 'tuer-holz')!.beutel['tuer-holz']).toBe(2);
  });

  it('Speicher: Deltas mit Zustand bleiben, ein altes Dokument (v1, nur 5er-Deltas) lädt weiter', () => {
    let doc = createStarterKloetzchenDoc('formen');
    doc = appendDeltaToDoc(doc, [0, 1, 0, 5, BLOCK_TUER_HOLZ, makeMeta(1) | META_OPEN]);
    doc = appendDeltaToDoc(doc, [0, 1, 0, 6, BLOCK_STONE]);
    const back = parseKloetzchenDoc(serializeKloetzchenDoc(doc));
    expect(back.deltas).toEqual([
      [0, 1, 0, 5, BLOCK_TUER_HOLZ, makeMeta(1) | META_OPEN],
      [0, 1, 0, 6, BLOCK_STONE],
    ]);
    const old = parseKloetzchenDoc(JSON.stringify({ v: 1, rev: 3, seed: 'alt', allowGuestsBuild: true, deltas: [[0, 0, 0, 300, 3]] }));
    expect(old.deltas).toEqual([[0, 0, 0, 300, 3]]);
  });

  it('HUD: „Benutzen“ liegt auf O, am Controller auf LT, und steht als Knopf im Ereignisband', () => {
    const action = KLOETZCHEN_HUD.actions.find((a) => a.id === 'benutzen');
    expect(action?.prompt).toBe(true);
    for (const mode of ['laufen', 'bauen']) {
      expect(bindingsFor(KLOETZCHEN_HUD, mode, 'keyboard').find((b) => b.input === 'key:KeyO')?.action).toBe('benutzen');
      expect(bindingsFor(KLOETZCHEN_HUD, mode, 'gamepad').find((b) => b.input === 'pad:lt')?.action).toBe('benutzen');
      expect(bindingsFor(KLOETZCHEN_HUD, mode, 'gamepad').find((b) => b.input === 'pad:select')?.action).toBe('map');
      // A bleibt Springen (benutzt nur beim Blick auf eine Tür, das entscheidet die Bühne)
      expect(bindingsFor(KLOETZCHEN_HUD, mode, 'gamepad').find((b) => b.input === 'pad:a')?.action).toBe('jump');
    }
    expect(hintFor(KLOETZCHEN_HUD, 'benutzen', 'keyboard')).toBeTruthy();
  });
});
