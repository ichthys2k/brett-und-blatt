import { MATERIALS, type TerrainOrder } from '@brett-und-blatt/gelaende';
import { describe, expect, it } from 'vitest';
import { WORKSITE_FORMAT, changeSoil, createWorksite, loadWorksite, orderRows, readOrders, saveWorksite, shownEntries, type SavedWorksite, type Worksite } from '../src';

const WORLD = { ground: 1, strata: 1 };
const [SOIL, CLAY] = MATERIALS.map((m) => m.id) as [number, number];

const ramp: TerrainOrder = {
  id: 'rampe-1', origin: 'manual', ref: '', by: '0a1b2c3d', prio: 2, paused: false, done: false, dumpMaterials: [SOIL, CLAY],
  targets: [{ i: -2, j: -1, cm: 900 }, { i: -1, j: -1, cm: 950 }, { i: 3, j: -1, cm: -40 }, { i: -2, j: 0, cm: 900 }],
  walled: [{ i: 3, j: -1 }, { i: -2, j: -1 }],
};
const rail: TerrainOrder = { id: 'gleis', origin: 'rail', ref: 'strecke-2', by: '', prio: 0, paused: true, done: true, dumpMaterials: [], targets: [], walled: [] };

const worksite = (): Worksite => ({ ...createWorksite('ich'), orders: [ramp, rail], soil: changeSoil(changeSoil([], 4, 2, CLAY, 30)!, 1, 2, SOIL, 5000)! });
const loaded = (saved: SavedWorksite): Worksite => {
  const read = loadWorksite(saved, WORLD);
  if (!read.ok) throw new Error(read.reason);
  return read.worksite;
};
const head = (saved: SavedWorksite, format: number): SavedWorksite => ({ ...saved, kopf: JSON.stringify({ ...(JSON.parse(saved.kopf!) as object), format }) });

describe('Geländeaufträge im Speicherstand', () => {
  it('speichert Aufträge und Erdhaufen verlustfrei', () => {
    const saved = saveWorksite(worksite());
    expect(loaded(saved)).toEqual(worksite());
    expect(saveWorksite(loaded(saved))).toEqual(saved);
  });

  it('legt ohne Aufträge und Haufen keine Einträge an und lädt ältere Stände ohne sie', () => {
    const saved = saveWorksite(createWorksite('ich'));
    expect(Object.keys(saved)).not.toContain('auftraege');
    expect(Object.keys(saved)).not.toContain('erdhaufen');
    expect(loaded(head(saved, 8))).toMatchObject({ orders: [], soil: [] });
    expect(loadWorksite(head(saveWorksite(worksite()), 8), WORLD)).toEqual({ ok: false, reason: 'broken' });
    expect(loadWorksite(head(saved, WORKSITE_FORMAT + 1), WORLD)).toEqual({ ok: false, reason: 'newer' });
  });

  it('nimmt nichts Beschädigtes an und hält Unbekanntes für neuer', () => {
    const [row] = orderRows([ramp]) as [unknown[]];
    const changed = (n: number, v: unknown): unknown[] => [row.map((old, k) => (k === n ? v : old))];
    expect(readOrders(changed(0, 'Falsch!'))).toBe('broken');
    expect(readOrders([row, row])).toBe('broken');
    expect(readOrders(changed(1, 3))).toBe('broken');
    expect(readOrders(changed(3, 'Vorname'))).toBe('broken');
    expect(readOrders(changed(8, [[0, 0, 900], [0, 0, 900]]))).toBe('broken');
    expect(readOrders(changed(8, [[0, 0, 40000]]))).toBe('broken');
    expect(readOrders(changed(9, [1]))).toBe('broken');
    expect(readOrders(changed(7, [99]))).toBe('unknown');
    const saved = saveWorksite(worksite());
    expect(loadWorksite({ ...saved, erdhaufen: JSON.stringify([[0, 0, 99, 1]]) }, WORLD)).toEqual({ ok: false, reason: 'newer' });
    expect(loadWorksite({ ...saved, erdhaufen: JSON.stringify([[0, 0, SOIL, 0]]) }, WORLD)).toEqual({ ok: false, reason: 'broken' });
  });

  it('zeigt beim bloßen Ansehen nicht, wer den Auftrag gab', () => {
    const shown = loaded(shownEntries(saveWorksite(worksite())));
    expect(shown.orders).toEqual([{ ...ramp, by: '' }, rail]);
  });

  it('nimmt aus einem Erdhaufen nie mehr, als da liegt', () => {
    const soil = changeSoil([], 1, 1, SOIL, 10)!;
    expect(changeSoil(soil, 1, 1, SOIL, -11)).toBeNull();
    expect(changeSoil(soil, 1, 1, SOIL, -10)).toEqual([]);
  });
});
