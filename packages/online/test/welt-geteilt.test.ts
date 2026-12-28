import { describe, expect, it } from 'vitest';
import { applyWorldChanges, diffWorld, encodeWorldChunk, decodeWorldChunk, memoryWorldSlotStorage, sharedWorldAct, sharedWorldCreate, type SharedWorldDeps, type SharedWorldReply, type WorldSlotData } from '../src';

/* Freigegebene Welten (#1850): wer darf, und dass beim gemeinsamen Bauen nichts verloren geht. */

const OWNER = 'a'.repeat(32);
const FRIEND = 'b'.repeat(32);
let now = 1000;
let seq = 0;
const deps: SharedWorldDeps = {
  now: () => now,
  hash: async (text) => `h:${text}`,
  random: (bytes) => (seq += 1).toString(16).padStart(bytes * 2, '0'),
  cleanName: (raw) => raw.trim() || null,
};
const chunk = (blocks: Record<number, number>) => encodeWorldChunk(new Map(Object.entries(blocks).map(([c, v]) => [Number(c), v])));
const data = (blocks: Record<number, number>, kisten?: WorldSlotData['kisten']): WorldSlotData => ({ world: 'kloetzchenland', seed: 'kloetzchenland-1', gen: 2, chunks: { '0,0,0': chunk(blocks) }, ...(kisten ? { kisten } : {}) });
const cells = (world: WorldSlotData) => Object.fromEntries(decodeWorldChunk(world.chunks['0,0,0'] ?? [])!);

async function world() {
  now = 1000;
  seq = 0;
  const storage = memoryWorldSlotStorage();
  await sharedWorldCreate(storage, { ...data({ 1: 4 }), key: OWNER, name: 'Ada' }, deps);
  const act = (body: Record<string, unknown>): Promise<SharedWorldReply> => sharedWorldAct(storage, body, deps);
  const invite = async () => (await act({ action: 'invite', key: OWNER })).value.invite as string;
  const load = async (key: string) => (await act({ action: 'load', key })).value.data as WorldSlotData;
  return { storage, act, invite, load };
}

describe('Freigegebene Welten (#1850)', () => {
  it('führt Änderungen von zweien Block für Block zusammen, auch ohne die Besitzerin', async () => {
    const w = await world();
    await w.act({ action: 'join', key: FRIEND, name: 'Ben', invite: await w.invite() });
    const base = await w.load(FRIEND);
    const mine = diffWorld(base, data({ 1: 4, 2: 5 }))!;
    const theirs = diffWorld(base, data({ 1: 4, 3: 6 }))!;
    expect((await w.act({ action: 'save', key: FRIEND, changes: theirs })).status).toBe(200);
    await w.act({ action: 'save', key: OWNER, changes: mine });
    expect(cells(await w.load(OWNER))).toEqual({ 1: 4, 2: 5, 3: 6 });
  });

  it('übernimmt eine Kiste nur, wenn dort noch steht, wovon das Gerät ausging', async () => {
    const start = data({}, { '1,2,3': [{ item: 'holz', count: 5 }] });
    const first = applyWorldChanges(start, diffWorld(start, data({}, { '1,2,3': [{ item: 'holz', count: 2 }] })))!;
    const second = applyWorldChanges(first, diffWorld(start, data({}, { '1,2,3': [{ item: 'holz', count: 5 }, { item: 'stein', count: 1 }] })))!;
    expect(second.kisten).toEqual({ '1,2,3': [{ item: 'holz', count: 2 }] });
    expect(diffWorld(start, data({}, { '1,2,3': [{ item: 'holz', count: 5 }, null] }))).toBeNull();
  });

  it('lässt nur mit gültiger Einladung herein und zeigt Fremden nichts', async () => {
    const w = await world();
    expect((await w.act({ action: 'load', key: FRIEND })).status).toBe(404);
    expect((await w.act({ action: 'join', key: FRIEND, name: 'Ben', invite: 'c'.repeat(32) })).status).toBe(404);
    const invite = await w.invite();
    now += 25 * 60 * 60 * 1000;
    expect((await w.act({ action: 'join', key: FRIEND, name: 'Ben', invite })).status).toBe(404);
  });

  it('lässt nur die Besitzerin einladen und herausnehmen; die Bauten bleiben', async () => {
    const w = await world();
    const invite = await w.invite();
    const joined = (await w.act({ action: 'join', key: FRIEND, name: 'Ben', invite })).value.shared as { you: string };
    expect((await w.act({ action: 'invite', key: FRIEND })).status).toBe(403);
    expect((await w.act({ action: 'end', key: FRIEND })).status).toBe(403);
    const base = await w.load(FRIEND);
    await w.act({ action: 'save', key: FRIEND, changes: diffWorld(base, data({ 1: 4, 9: 7 })) });
    await w.act({ action: 'remove', key: OWNER, member: joined.you });
    expect((await w.act({ action: 'load', key: FRIEND })).status).toBe(404);
    expect((await w.act({ action: 'join', key: FRIEND, name: 'Ben', invite })).status).toBe(404);
    expect(cells(await w.load(OWNER))).toEqual({ 1: 4, 9: 7 });
  });

  it('wird beim Beenden ganz gelöscht', async () => {
    const w = await world();
    await w.act({ action: 'end', key: OWNER });
    expect(w.storage.map.size).toBe(0);
  });

  it('weist kaputte Änderungen ab', async () => {
    const w = await world();
    for (const changes of [null, { chunks: { x: [1, 1] } }, { chunks: { '0,0,0': [9999, 1] } }]) {
      expect((await w.act({ action: 'save', key: OWNER, changes })).status).toBe(400);
    }
  });
});
