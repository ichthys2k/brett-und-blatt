import { describe, expect, it } from 'vitest';
import {
  KLOETZCHEN_BLOCK_FORMAT,
  applyKloetzchenEvent,
  isNewerKloetzchenEvent,
  isValidKloetzchenEvent,
  snapshotFromKloetzchenDoc,
  type KloetzchenNetEvent,
} from '../src/net';
import {
  KLOETZCHEN_MAX_CHUNKS,
  KLOETZCHEN_NEARLY_FULL_CHUNKS,
  MAX_KLOETZCHEN_CHARS,
  MAX_KLOETZCHEN_DELTAS,
  appendDeltaToDoc,
  appendDeltasToDoc,
  createStarterKloetzchenDoc,
  kloetzchenChunkCount,
  kloetzchenNearlyFull,
  parseKloetzchenDoc,
  serializeKloetzchenDoc,
  type KloetzchenDocument,
} from '../src/storage';
import { mergeKloetzchenSnapshot, isValidKloetzchenSnapshot } from '../src/net';
import { ChunkFetcher, parseServerChunkMessage } from '../src/chunkNet';
import { WORLD_CHUNKS_MAX, WorldChunkStore, type WorldChunkPiece } from '@brett-und-blatt/online';
import type { VoxelDeltaTuple } from '@brett-und-blatt/welt3d/light';

describe('Stapel mit dem Weltstand (#1672)', () => {
  const ev = (by: string, n = 3): KloetzchenNetEvent => ({
    type: 'deltas',
    by,
    deltas: Array.from({ length: n }, (_, i) => [0, 1, 0, 10 + i, 3] as const),
  });

  it('gilt nur von der Raumleitung und nur mit gültigen Änderungen', () => {
    expect(isValidKloetzchenEvent(ev('host'), 'host', 'host', true)).toBe(true);
    expect(isValidKloetzchenEvent(ev('gast'), 'gast', 'host', true)).toBe(false);
    expect(isValidKloetzchenEvent({ type: 'deltas', by: 'host', deltas: [[999, 1, 0, 1, 3]] }, 'host', 'host', true)).toBe(false);
    expect(isValidKloetzchenEvent(ev('host', 251), 'host', 'host', true)).toBe(false);
    expect(isValidKloetzchenEvent({ type: 'deltas', by: 'host', deltas: [] }, 'host', 'host', true)).toBe(false);
  });

  it('fügt alle Änderungen dem Dokument hinzu', () => {
    const doc = createStarterKloetzchenDoc('x');
    const next = applyKloetzchenEvent(doc, ev('host'), 'host');
    expect(next.deltas.length).toBe(doc.deltas.length + 3);
  });
});

describe('Bau-Stapel und Blockformat (WA-N)', () => {
  const bau = (by: string, n: number, extra: Record<string, unknown> = {}) =>
    ({ type: 'bau', by, deltas: Array.from({ length: n }, (_, i) => [0, 1, 0, 10 + i, 3] as const), ...extra }) as unknown as KloetzchenNetEvent;

  it('nimmt 1 bis 64 gültige Änderungen von Berechtigten an', () => {
    expect(isValidKloetzchenEvent(bau('a', 1), 'a', 'host', true)).toBe(true);
    expect(isValidKloetzchenEvent(bau('a', 64, { v: 1 }), 'a', 'host', true)).toBe(true);
    expect(isValidKloetzchenEvent(bau('a', 65), 'a', 'host', true)).toBe(false);
    expect(isValidKloetzchenEvent(bau('a', 0), 'a', 'host', true)).toBe(false);
    expect(isValidKloetzchenEvent(bau('a', 2), 'a', 'host', false)).toBe(false);
    expect(isValidKloetzchenEvent(bau('host', 2), 'host', 'host', false)).toBe(true);
    expect(isValidKloetzchenEvent(bau('b', 2), 'a', 'host', true)).toBe(false);
    expect(isValidKloetzchenEvent({ type: 'bau', by: 'a', deltas: [[999, 1, 0, 1, 3]] }, 'a', 'host', true)).toBe(false);
  });

  it('wendet den Stapel auf das Dokument an, auch mit Zustand', () => {
    const doc = createStarterKloetzchenDoc('x');
    const ev = { type: 'bau', by: 'a', deltas: [[0, 1, 0, 10, 3], [0, 1, 0, 11, 3, 5]] } as unknown as KloetzchenNetEvent;
    const next = applyKloetzchenEvent(doc, ev, 'host');
    expect(next.deltas.length).toBe(doc.deltas.length + 2);
    expect(next.deltas.at(-1)).toEqual([0, 1, 0, 11, 3, 5]);
    expect(next.deltas.at(-2)).toEqual([0, 1, 0, 10, 3]);
    expect(snapshotFromKloetzchenDoc(next).deltas.at(-1)).toEqual([0, 1, 0, 11, 3, 5]);
  });

  it('ein neueres Blockformat wird erkannt und nicht still angewendet', () => {
    const neuer = bau('a', 2, { v: KLOETZCHEN_BLOCK_FORMAT + 1 });
    expect(isNewerKloetzchenEvent(neuer)).toBe(true);
    expect(isNewerKloetzchenEvent(bau('a', 2, { v: KLOETZCHEN_BLOCK_FORMAT }))).toBe(false);
    expect(isNewerKloetzchenEvent(bau('a', 2))).toBe(false);
    expect(isValidKloetzchenEvent(neuer, 'a', 'host', true)).toBe(false);
    const doc = createStarterKloetzchenDoc('x');
    expect(applyKloetzchenEvent(doc, neuer, 'host')).toBe(doc);
  });

  it('ungültige Versionsangaben gelten nicht', () => {
    expect(isValidKloetzchenEvent(bau('a', 2, { v: 'x' }), 'a', 'host', true)).toBe(false);
    expect(isValidKloetzchenEvent(bau('a', 2, { v: 0 }), 'a', 'host', true)).toBe(false);
  });
});

describe('Hinweis bei fast voller Welt (WA-N, angepasst in WA-I1)', () => {
  const inChunks = (n: number): Pick<KloetzchenDocument, 'deltas'> => ({ deltas: Array.from({ length: n }, (_, i) => [(i % 60) - 30, 1, Math.floor(i / 60) - 30, 5, 3] as const) });

  it('beginnt bei 90 % der geänderten Chunks (wie der Raum), nicht mehr bei Änderungen', () => {
    expect(KLOETZCHEN_MAX_CHUNKS).toBe(WORLD_CHUNKS_MAX);
    expect(KLOETZCHEN_NEARLY_FULL_CHUNKS).toBe(Math.floor(KLOETZCHEN_MAX_CHUNKS * 0.9));
    expect(kloetzchenNearlyFull(inChunks(KLOETZCHEN_NEARLY_FULL_CHUNKS - 1))).toBe(false);
    expect(kloetzchenNearlyFull(inChunks(KLOETZCHEN_NEARLY_FULL_CHUNKS))).toBe(true);
    // 4000 Änderungen in einem Chunk sind nicht „fast voll“.
    const one = { deltas: Array.from({ length: 4000 }, (_, i) => [0, 1, 0, i, 3] as const) };
    expect(kloetzchenChunkCount(one)).toBe(1);
    expect(kloetzchenNearlyFull(one)).toBe(false);
  });
});

/** Viele Änderungen über mehrere Chunks: Zelle i in Chunk (i mod 7, 1, i div 4096 …). */
const many = (n: number): VoxelDeltaTuple[] =>
  Array.from({ length: n }, (_, i) => (i % 5 === 0 ? [i % 7, 1, Math.floor(i / 7) % 3, i % 4096, 3, 2] : [i % 7, 1, Math.floor(i / 7) % 3, i % 4096, 3]) as VoxelDeltaTuple);

describe('Keine frühen Bauten über 2048 hinaus verloren (WA-I1, #1844)', () => {
  it('das Dokument hält alle Änderungen, einzeln und als Stapel', () => {
    let doc = createStarterKloetzchenDoc('x');
    for (const d of many(MAX_KLOETZCHEN_DELTAS + 500)) doc = appendDeltaToDoc(doc, d);
    expect(doc.deltas.length).toBe(MAX_KLOETZCHEN_DELTAS + 500);
    expect(doc.deltas[0]).toEqual(many(1)[0]);
    const bulk = appendDeltasToDoc(createStarterKloetzchenDoc('x'), many(MAX_KLOETZCHEN_DELTAS + 500));
    expect(bulk.deltas).toEqual(doc.deltas);
    // Eine spätere Änderung an derselben Zelle ersetzt die frühere und rückt ans Ende.
    const again = appendDeltasToDoc(bulk, [[0, 1, 0, 0, 9], [1, 1, 0, 1, 9]]);
    expect(again.deltas.length).toBe(bulk.deltas.length);
    expect(again.deltas.at(-1)).toEqual([1, 1, 0, 1, 9]);
  });

  it('der Speicher fasst ältere Änderungen zu Chunk-Abbildern zusammen und liest alles zurück', () => {
    const doc = appendDeltasToDoc(createStarterKloetzchenDoc('x'), many(6000));
    const raw = serializeKloetzchenDoc(doc);
    const stored = JSON.parse(raw) as { v: number; chunks?: Record<string, number[]>; deltas: unknown[] };
    expect(stored.v).toBe(3);
    expect(stored.deltas.length).toBeLessThanOrEqual(MAX_KLOETZCHEN_DELTAS);
    expect(JSON.stringify(stored.deltas).length).toBeLessThanOrEqual(MAX_KLOETZCHEN_CHARS);
    expect(Object.keys(stored.chunks ?? {}).length).toBeGreaterThan(0);
    const back = parseKloetzchenDoc(raw);
    expect(back.deltas.length).toBe(6000);
    const sortKey = (d: VoxelDeltaTuple) => d.join(',');
    expect(back.deltas.map(sortKey).sort()).toEqual(doc.deltas.map(sortKey).sort());
    // Die jüngsten stehen weiter als Liste am Ende.
    expect(back.deltas.slice(-stored.deltas.length)).toEqual(doc.deltas.slice(-stored.deltas.length));
  });

  it('kleine Welten bleiben im alten Format (v1 ohne Chunk-Abbilder)', () => {
    const doc = appendDeltasToDoc(createStarterKloetzchenDoc('x'), many(30));
    const stored = JSON.parse(serializeKloetzchenDoc(doc));
    expect(stored.v).toBe(1);
    expect(stored.chunks).toBeUndefined();
    expect(parseKloetzchenDoc(serializeKloetzchenDoc(doc)).deltas).toEqual(doc.deltas);
  });

  it('ein zu großer Schnappschuss geht ohne Blöcke hinaus; der Empfänger behält seine', () => {
    const host = appendDeltasToDoc(createStarterKloetzchenDoc('host-welt'), many(3000));
    const snap = snapshotFromKloetzchenDoc(host);
    expect(snap.blocksOmitted).toBe(true);
    expect(snap.deltas).toEqual([]);
    expect(snap.seed).toBe('host-welt');
    expect(isValidKloetzchenSnapshot(snap)).toBe(true);
    expect(JSON.stringify(snap).length).toBeLessThan(8000);
    const guest = appendDeltasToDoc(createStarterKloetzchenDoc('x'), [[0, 1, 0, 1, 3]]);
    const merged = mergeKloetzchenSnapshot(guest, { ...snap, rev: guest.rev + 1 });
    expect(merged.seed).toBe('host-welt');
    expect(merged.deltas).toEqual([[0, 1, 0, 1, 3]]);
    expect(isValidKloetzchenSnapshot({ ...snap, deltas: [[0, 1, 0, 1, 3]] })).toBe(false);
    expect(snapshotFromKloetzchenDoc(createStarterKloetzchenDoc('x')).blocksOmitted).toBeUndefined();
  });
});

describe('Chunks beim Raum anfragen (WA-I1)', () => {
  it('bündelt Anfragen zu höchstens 32 Chunks, fragt nichts doppelt und nach Neustart neu', () => {
    const f = new ChunkFetcher();
    f.want(Array.from({ length: 40 }, (_, i) => [i, 1, 0] as const));
    f.want([[0, 1, 0]]);
    const first = JSON.parse(f.takeRequest('m1')!);
    expect(first.p.type).toBe('chunk?');
    expect(first.p.c).toHaveLength(32);
    expect(JSON.parse(f.takeRequest('m1')!).p.c).toHaveLength(8);
    expect(f.takeRequest('m1')).toBeNull();
    f.reset();
    f.want([[0, 1, 0]]);
    expect(JSON.parse(f.takeRequest('m1')!).p.c).toEqual([[0, 1, 0]]);
  });

  it('liest Antworten des Servers und lässt eigene neuere Änderungen stehen', () => {
    const store = new WorldChunkStore();
    store.apply([[0, 1, 0, 1, 3], [0, 1, 0, 2, 44, 5], [2, 1, 0, 9, 0]]);
    const lists = store.reply(['0,1,0', '2,1,0'], null);
    const payload = JSON.stringify({ k: 'e', s: 0, p: { type: 'chunk', list: lists[0] as WorldChunkPiece[] } });
    const msg = parseServerChunkMessage(payload);
    expect(msg?.kind).toBe('chunks');
    const deltas = msg?.kind === 'chunks' ? msg.deltas : [];
    expect(deltas).toEqual([[0, 1, 0, 1, 3], [0, 1, 0, 2, 44, 5], [2, 1, 0, 9, 0]]);
    const f = new ChunkFetcher();
    f.want([[0, 1, 0]]);
    f.noteLocal([[0, 1, 0, 2, 7]]);
    expect(f.accept(deltas)).toEqual([[0, 1, 0, 1, 3], [2, 1, 0, 9, 0]]);
    expect(parseServerChunkMessage(JSON.stringify({ k: 'e', s: 0, p: { type: 'welt-voll', stufe: 'voll' } }))).toEqual({ kind: 'notice', notice: 'voll' });
    expect(parseServerChunkMessage(JSON.stringify({ k: 'e', s: 0, p: { type: 'chunk', list: [{ c: [0, 1, 0], r: [1] }] } }))).toBeNull();
    expect(parseServerChunkMessage(JSON.stringify({ k: 'e', s: 0, p: { type: 'delta' } }))).toBeNull();
  });
});
