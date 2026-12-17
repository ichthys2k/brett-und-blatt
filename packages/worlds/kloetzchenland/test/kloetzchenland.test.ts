import {
  BLOCK_ROOF,
  BLOCK_STONE,
  chunkIndex,
  emptyWorldInput,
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
} from '../src/index';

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
