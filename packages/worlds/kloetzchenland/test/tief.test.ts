import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BLOCK_STONE, CHUNK_SIZE, GEN3_SHIFT, VoxelWorldGrid, chunkIndex, hashVoxelSeed, hoehlenInRegion, strukturInRegion, voxelBoundsFor, type VoxelDeltaTuple } from '@brett-und-blatt/welt3d/light';
import { createStarterKloetzchenDoc, deepStorageKey, genOfDoc, KLOETZCHEN_STORAGE_KEY, loadStoredKloetzchenDoc, parseKloetzchenDoc, saveStoredKloetzchenDoc, serializeKloetzchenDoc, appendDeltaToDoc } from '../src/storage';
import { applyKloetzchenEvent, isOutdatedForDoc, isValidKloetzchenEvent, isValidKloetzchenSnapshot, mergeKloetzchenSnapshot, resetEventOf, snapshotFromKloetzchenDoc } from '../src/net';
import { streamWanted } from '../src/streaming';
import { spaltenOberflaeche } from '../src/ui/WorldWetter';
import { FUND_INHALT, NEST_INHALT, fundAt } from '../src/landschaften';

const top: VoxelDeltaTuple = [0, 3, 0, chunkIndex(4, 2, 4), BLOCK_STONE];

describe('Tiefe Welten: Dokument und Speicher (#2230, Etappe 5)', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    (globalThis as { window?: unknown }).window = {
      localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) },
    };
  });
  afterEach(() => {
    delete (globalThis as { window?: unknown }).window;
  });

  it('gespeicherte Texte der Versionen 1 und 2 bleiben zeichengleich', () => {
    for (const text of [
      '{"v":1,"rev":3,"seed":"a","allowGuestsBuild":true,"deltas":[[0,2,0,5,3]]}',
      '{"v":1,"rev":3,"seed":"a","allowGuestsBuild":true,"gen":2,"deltas":[[0,0,0,300,3],[1,1,-2,7,15]]}',
      '{"v":2,"kisten":{"1,2,3":[{"item":"erz","count":2}]},"rev":9,"seed":"b","allowGuestsBuild":false,"gen":2,"modus":"ueberleben","deltas":[]}',
    ]) expect(serializeKloetzchenDoc(parseKloetzchenDoc(text))).toBe(text);
    // Die oberste Lage gibt es nur in tiefen Welten.
    expect(parseKloetzchenDoc(JSON.stringify({ rev: 1, seed: 'a', gen: 2, deltas: [top] })).deltas).toEqual([]);
    expect(parseKloetzchenDoc(JSON.stringify({ rev: 1, seed: 'a', gen: 3, deltas: [top] })).deltas).toEqual([top]);
    expect(genOfDoc(parseKloetzchenDoc(JSON.stringify({ rev: 1, seed: 'a', gen: 4, deltas: [] })))).toBe(1);
  });

  it('liegt unter eigenem Schlüssel, damit ein älterer Stand sie nicht überschreibt; eine flache daneben wird nie gelöscht', () => {
    const flat = createStarterKloetzchenDoc('a', true, 2);
    saveStoredKloetzchenDoc(flat);
    expect([...store.keys()]).toEqual([KLOETZCHEN_STORAGE_KEY]);
    const deep = appendDeltaToDoc(createStarterKloetzchenDoc('a', true, 3), top);
    saveStoredKloetzchenDoc(deep);
    expect([...store.keys()]).toEqual([KLOETZCHEN_STORAGE_KEY, deepStorageKey(KLOETZCHEN_STORAGE_KEY)]);
    expect(store.get(KLOETZCHEN_STORAGE_KEY)).toBe(serializeKloetzchenDoc(flat));
    expect(loadStoredKloetzchenDoc()).toEqual(deep);
    // Älterer Stand: findet nichts, legt eine flache Welt an – die tiefe bleibt und wird weiter geladen.
    store.set(KLOETZCHEN_STORAGE_KEY, serializeKloetzchenDoc(flat));
    expect(loadStoredKloetzchenDoc()).toEqual(deep);
    saveStoredKloetzchenDoc(flat);
    expect(loadStoredKloetzchenDoc().gen).toBe(2);
  });

  it('eine gespeicherte Welt behält ihre Version, nur eine frische wird tief', () => {
    expect(loadStoredKloetzchenDoc(undefined, 3).gen).toBe(3);
    store.set(KLOETZCHEN_STORAGE_KEY, '{"v":1,"rev":3,"seed":"a","allowGuestsBuild":true,"deltas":[]}');
    expect(loadStoredKloetzchenDoc(undefined, 3).gen).toBeUndefined();
  });
});

describe('Tiefe Welten: Netz', () => {
  const deep = createStarterKloetzchenDoc('a', true, 3);
  const flat = createStarterKloetzchenDoc('a', true, 2);

  it('trägt Version 3 und Blockformat 5; ältere Bau-Ereignisse gelten dort nicht', () => {
    expect(resetEventOf(deep, 'h')).toEqual({ type: 'reset', seed: 'a', by: 'h', gen: 3, v: 5 });
    expect(resetEventOf(flat, 'h')).toEqual({ type: 'reset', seed: 'a', by: 'h', gen: 2, v: 4 });
    expect(isValidKloetzchenEvent(resetEventOf(deep, 'h'), 'h', 'h', true)).toBe(true);
    expect(applyKloetzchenEvent(flat, resetEventOf(deep, 'h'), 'h').gen).toBe(3);
    const ev = { type: 'delta' as const, delta: top, by: 'g' };
    expect(isOutdatedForDoc({ ...ev, v: 4 }, deep)).toBe(true);
    expect(isOutdatedForDoc({ ...ev, v: 5 }, deep)).toBe(false);
    expect(isOutdatedForDoc(ev, flat)).toBe(false);
    expect(isOutdatedForDoc({ type: 'emote', id: 'x' }, deep)).toBe(false);
  });

  it('Schnappschüsse nehmen die Version und die oberste Lage mit', () => {
    const snap = snapshotFromKloetzchenDoc(appendDeltaToDoc(deep, top));
    expect(isValidKloetzchenSnapshot(snap)).toBe(true);
    expect(mergeKloetzchenSnapshot(flat, { ...snap, rev: 9 })).toMatchObject({ gen: 3, deltas: [top] });
    expect(isValidKloetzchenSnapshot({ ...snap, gen: 2 })).toBe(false);
    expect(isValidKloetzchenSnapshot({ ...snap, gen: 4 })).toBe(false);
  });
});

describe('Tiefe Welten: Gelände in der Welt', () => {
  const seed = 'kloetzchenland-1';
  const hash = hashVoxelSeed(seed);
  const grid = new VoxelWorldGrid(seed, voxelBoundsFor(3, true), [], { streaming: true, gen: 3 });

  it('lädt vier Lagen, bauen geht bis Höhe 63', () => {
    expect(streamWanted(0, 0, 1)).toHaveLength(27);
    expect(streamWanted(0, 0, 1, grid.bounds.maxCy)).toHaveLength(36);
    expect(grid.setBlock(5, 63, 5, BLOCK_STONE)).not.toBeNull();
    expect(grid.setBlock(5, 64, 5, BLOCK_STONE)).toBeNull();
    expect(spaltenOberflaeche(grid, 5, 5)).toBe(4 * CHUNK_SIZE);
  });

  it('Kisten in Nestern und Höhlenfunde haben festen Inhalt', () => {
    const nests = [-1, 0].flatMap((z) => [-1, 0].map((x) => hoehlenInRegion(x, z, hash).halle.nest)).filter((n) => n !== null);
    expect(nests.length).toBeGreaterThan(0);
    for (const n of nests) {
      expect(fundAt({ seed, gen: 3 }, n)).toMatchObject({ nest: true, stacks: NEST_INHALT });
      expect(fundAt({ seed, gen: 2 }, n)).toBeNull();
    }
    for (let rz = -4; rz <= 4; rz += 1) for (let rx = -4; rx <= 4; rx += 1) {
      const plan = strukturInRegion(rx, rz, hash);
      if (!plan?.kiste) continue;
      const [x, y, z] = plan.kiste;
      expect(fundAt({ seed, gen: 3 }, [x, y + GEN3_SHIFT, z])?.stacks).toBe(FUND_INHALT[plan.biome]);
      expect(fundAt({ seed, gen: 2 }, [x, y, z])?.stacks).toBe(FUND_INHALT[plan.biome]);
    }
  });
});
