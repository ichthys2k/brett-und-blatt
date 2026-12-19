import {
  BLOCK_KAKTUS,
  BLOCK_ROOF,
  BLOCK_STONE,
  DEFAULT_VOXEL_WORLD_BOUNDS,
  STREAMING_VOXEL_WORLD_BOUNDS,
  VoxelWorldGrid,
  chunkIndex,
  emptyWorldInput,
  enumerateChunkCoords,
  generateVoxelChunk,
  hashVoxelSeed,
  strukturInRegion,
  worldContractChecks,
} from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';
import {
  MAX_KLOETZCHEN_CHARS,
  applyKloetzchenEvent,
  appendDeltaToDoc,
  createStarterKloetzchenDoc,
  isValidKloetzchenEvent,
  isValidKloetzchenSnapshot,
  mergeKloetzchenSnapshot,
  meta,
  parseKloetzchenDoc,
  serializeKloetzchenDoc,
  snapshotFromKloetzchenDoc,
  worldModule,
  KLOETZCHEN_BLOCK_FORMAT,
  genOfDoc,
  resetEventOf,
} from '../src/index';
import { FUND_INHALT, FUNDE_MAX, fundAt, fundKey, fundText, landschaftenEnabled, parseFunde, withFund } from '../src/landschaften';
import { ITEM_BLOCK, ITEM_KEYS, ITEM_NAMES, isMineable, itemOfBlock } from '../src/kreislauf';

describe('Klötzchenland Vertragsprüfungen (worldContractChecks)', () => {
  for (const check of worldContractChecks(worldModule, {
    seatCounts: [1, 2, 8],
    extraOptions: [{ camera: 'first' }, { camera: 'third' }],
  })) {
    it(check.name, check.run);
  }
});

describe('Klötzchenland Steckbrief, Persistenz & Multiplayer-Schutz (#1620)', () => {
  it('führt vollständige Steckbrief-Metadaten als Draft-Voxelwelt', () => {
    expect(meta.id).toBe('kloetzchenland');
    expect(meta.genre).toBe('voxel');
    expect(meta.players).toEqual({ min: 1, max: 8 });
    expect(meta.cameras).toEqual(['first', 'third', 'vrDiorama']);
    expect(meta.vrCamera).toBe('vrDiorama');
    expect(meta.draft).toBe(false);
    expect(meta.requiresServerSaveFeature).toBe(true);
  });

  it('serialisiert und kürzt Chunk-Deltas robust unter MAX_KLOETZCHEN_CHARS', () => {
    let doc = createStarterKloetzchenDoc('test-welt');
    for (let i = 0; i < 60; i += 1) {
      doc = appendDeltaToDoc(doc, [0, 0, 0, chunkIndex(i % 16, 1 + Math.floor(i / 16), 2), BLOCK_ROOF]);
    }
    const raw = serializeKloetzchenDoc(doc);
    expect(raw.length).toBeLessThanOrEqual(MAX_KLOETZCHEN_CHARS);
    const parsed = parseKloetzchenDoc(raw);
    expect(parsed.seed).toBe('test-welt');
    expect(parsed.deltas).toEqual(doc.deltas);
    expect(parseKloetzchenDoc('{kaputt').seed).toBe('kloetzchenland-1');
  });

  it('erzwingt Baurechte gegen Griefing, schützt y=0 und synchronisiert Nachzügler-Snapshots', () => {
    let doc = createStarterKloetzchenDoc();
    const hostId = 'host-1';
    const guestId = 'gast-2';
    const blockIdx = chunkIndex(4, 12, 4);
    const validDelta = [0, 0, 0, blockIdx, BLOCK_STONE] as const;

    // Solange Gäste bauen dürfen, klappt gültiges Gast-Delta
    expect(isValidKloetzchenEvent({ type: 'delta', delta: validDelta, by: guestId }, guestId, hostId, true)).toBe(true);

    // Nur Host darf Baurechte entziehen
    expect(
      isValidKloetzchenEvent({ type: 'setRights', allowGuestsBuild: false, by: guestId }, guestId, hostId, true),
    ).toBe(false);
    doc = applyKloetzchenEvent(doc, { type: 'setRights', allowGuestsBuild: false, by: hostId }, hostId);
    expect(doc.allowGuestsBuild).toBe(false);

    // Gast-Delta wird abgewiesen, Host-Delta akzeptiert
    expect(isValidKloetzchenEvent({ type: 'delta', delta: validDelta, by: guestId }, guestId, hostId, false)).toBe(false);
    const lockedDoc = applyKloetzchenEvent(doc, { type: 'delta', delta: validDelta, by: guestId }, hostId);
    expect(lockedDoc.deltas).toHaveLength(0);

    const updated = applyKloetzchenEvent(doc, { type: 'delta', delta: validDelta, by: hostId }, hostId);
    expect(updated.deltas).toHaveLength(1);

    // Grundgestein (y=0) darf nie überschrieben werden
    const bedrockDelta = [0, 0, 0, chunkIndex(4, 0, 4), 0] as const;
    expect(isValidKloetzchenEvent({ type: 'delta', delta: bedrockDelta, by: hostId }, hostId, hostId, true)).toBe(false);

    // Nachzügler-Snapshot wird übernommen
    const snap = snapshotFromKloetzchenDoc(updated);
    expect(isValidKloetzchenSnapshot(snap)).toBe(true);
    const guestJoined = mergeKloetzchenSnapshot(createStarterKloetzchenDoc(), snap);
    expect(guestJoined.deltas).toEqual(updated.deltas);
    expect(guestJoined.allowGuestsBuild).toBe(false);
  });

  it('baut und setzt Blöcke direkt im WorldModule-Schritt', () => {
    let state = worldModule.setup(1, { camera: 'first' }, 'build-seed');
    const step1 = worldModule.step(
      state,
      new Map([['p0', { ...emptyWorldInput(), secondaryPressed: true }]]),
      1 / 60,
    );
    state = step1.state;
    expect(step1.events.length).toBeGreaterThanOrEqual(1);
    expect(state.doc.deltas.length).toBeGreaterThanOrEqual(1);
    const ctx = worldModule.contextOf(state, 'p0');
    expect(ctx.player?.score).toBe(state.doc.deltas.length);
  });
});

describe('Landschaften: Generator-Version im Dokument und im Netz (3.F, #1847)', () => {
  const fnv = (chunks: readonly Uint8Array[]): string => {
    let h = 0x811c9dc5;
    for (const b of chunks) for (let i = 0; i < b.length; i += 1) h = Math.imul(h ^ b[i]!, 16777619) >>> 0;
    return h.toString(16);
  };

  it('eine Welt der Version 1 erzeugt Gelände wie vorher (Prüfsumme vor #1847 gemessen)', () => {
    const small = enumerateChunkCoords(DEFAULT_VOXEL_WORLD_BOUNDS).filter((c) => c[1] <= 1).map((c) => generateVoxelChunk(c, 'kloetzchenland-1').blocks);
    const far = ([[5, 0, -7], [5, 1, -7], [-20, 0, 13], [30, 0, 30], [-4, 0, 4]] as const).map(
      (c) => generateVoxelChunk([c[0], c[1], c[2]], 'kloetzchenland-1', STREAMING_VOXEL_WORLD_BOUNDS).blocks,
    );
    expect(fnv(small)).toBe('eb53c99e');
    expect(fnv(far)).toBe('8cf86edb');
    // Ohne Angabe bleibt das Gitter Version 1
    const grid = new VoxelWorldGrid('kloetzchenland-1', STREAMING_VOXEL_WORLD_BOUNDS, [], { streaming: true });
    expect(grid.gen).toBe(1);
    expect(fnv([grid.ensureChunk([30, 0, 30])!.blocks])).toBe(fnv([far[3]!]));
  });

  it('alte Dokumente ohne `gen` laden als Version 1 und speichern zeichengleich', () => {
    const raw = JSON.stringify({ v: 1, rev: 3, seed: 'alt', allowGuestsBuild: true, deltas: [[0, 0, 0, 300, 13]] });
    const doc = parseKloetzchenDoc(raw);
    expect(doc.gen).toBeUndefined();
    expect(genOfDoc(doc)).toBe(1);
    expect(serializeKloetzchenDoc(doc)).toBe(raw);
    // Unbekannte Versionen fallen auf 1 zurück
    expect(parseKloetzchenDoc(JSON.stringify({ ...JSON.parse(raw), gen: 7 })).gen).toBeUndefined();
  });

  it('Version 2 bleibt durch Speichern, Ändern und Kisten erhalten', () => {
    let doc = createStarterKloetzchenDoc('neu', true, 2);
    expect(doc.gen).toBe(2);
    doc = appendDeltaToDoc(doc, [0, 0, 0, 300, 13]);
    expect(doc.gen).toBe(2);
    const back = parseKloetzchenDoc(serializeKloetzchenDoc(doc));
    expect(back.gen).toBe(2);
    expect(genOfDoc(back)).toBe(2);
    expect(createStarterKloetzchenDoc('neu').gen).toBeUndefined();
  });

  it('Zurücksetzen und Schnappschuss tragen die Version; ein Stand ohne Feld ist Version 1', () => {
    const host = createStarterKloetzchenDoc('raum', true, 2);
    const reset = resetEventOf(host, 'host');
    expect(reset).toMatchObject({ type: 'reset', seed: 'raum', gen: 2, v: KLOETZCHEN_BLOCK_FORMAT });
    expect(resetEventOf(createStarterKloetzchenDoc('raum'), 'host')).toEqual({ type: 'reset', seed: 'raum', by: 'host' });
    expect(isValidKloetzchenEvent(reset, 'host', 'host', true)).toBe(true);
    expect(isValidKloetzchenEvent({ ...reset, gen: 3 }, 'host', 'host', true)).toBe(false);
    const guest = applyKloetzchenEvent(createStarterKloetzchenDoc('raum'), reset, 'host');
    expect(guest.gen).toBe(2);

    const snap = snapshotFromKloetzchenDoc(host);
    expect(snap.gen).toBe(2);
    expect(isValidKloetzchenSnapshot(snap)).toBe(true);
    expect(mergeKloetzchenSnapshot(createStarterKloetzchenDoc('raum'), snap).gen).toBe(2);
    const old = snapshotFromKloetzchenDoc(createStarterKloetzchenDoc('raum'));
    expect('gen' in old).toBe(false);
    expect(mergeKloetzchenSnapshot(host, { ...old, rev: 5 }).gen).toBeUndefined();
  });

  it('der Schalter ist standardmäßig an und geht über Adresse oder Gerätewert aus', () => {
    expect(landschaftenEnabled('', null)).toBe(true);
    expect(landschaftenEnabled('?landschaften=1', null)).toBe(true);
    expect(landschaftenEnabled('#/welt/kloetzchenland?landschaften=1', null)).toBe(true);
    expect(landschaftenEnabled('?landschaften=0', '1')).toBe(false);
    expect(landschaftenEnabled('', '1')).toBe(true);
    expect(landschaftenEnabled('', '0')).toBe(false);
  });
});

describe('Höhlenfunde: fester Inhalt, einmal je Spieler (3.F, #1847)', () => {
  const seed = 'kloetzchenland-1';
  const sh = hashVoxelSeed(seed);
  const funde = (): readonly [number, number, number][] => {
    const out: [number, number, number][] = [];
    for (let rz = -8; rz < 8; rz += 1) for (let rx = -8; rx < 8; rx += 1) {
      const p = strukturInRegion(rx, rz, sh);
      if (p?.kiste) out.push([p.kiste[0], p.kiste[1], p.kiste[2]]);
    }
    return out;
  };

  it('jeder Höhlenfund hat festen Inhalt nach Biom, nur in Welten der Version 2', () => {
    const list = funde();
    expect(list.length).toBeGreaterThan(5);
    const doc = createStarterKloetzchenDoc(seed, true, 2);
    for (const pos of list) {
      const f = fundAt(doc, pos)!;
      expect(f).not.toBeNull();
      expect(f.stacks).toEqual(FUND_INHALT[f.biome]);
      expect(fundAt(doc, pos)).toEqual(f); // gleicher Ort, gleicher Inhalt
      expect(fundAt(createStarterKloetzchenDoc(seed), pos)).toBeNull();
      expect(fundAt(doc, [pos[0] + 1, pos[1], pos[2]])).toBeNull();
    }
    for (const stacks of Object.values(FUND_INHALT)) {
      for (const s of stacks) expect(ITEM_KEYS).toContain(s.item);
    }
    expect(fundText(FUND_INHALT.wiese, ITEM_NAMES)).toBe('Du findest: 4 Glas, 2 Leuchtstein.');
  });

  it('die Merkliste nimmt jeden Ort einmal auf und bleibt begrenzt', () => {
    const key = fundKey(seed, [100, 5, -80]);
    let list = withFund([], key);
    list = withFund(list, key);
    expect(list).toEqual([key]);
    expect(parseFunde(JSON.stringify(list))).toEqual([key]);
    expect(parseFunde('kaputt')).toEqual([]);
    let many: string[] = [];
    for (let i = 0; i < FUNDE_MAX + 10; i += 1) many = withFund(many, fundKey(seed, [i, 1, 1]));
    expect(many).toHaveLength(FUNDE_MAX);
  });

  it('der Kaktus ist ein Fundstück mit Block', () => {
    expect(ITEM_BLOCK.kaktus).toBe(BLOCK_KAKTUS);
    expect(itemOfBlock(BLOCK_KAKTUS)).toBe('kaktus');
    expect(isMineable(BLOCK_KAKTUS)).toBe(true);
  });
});
