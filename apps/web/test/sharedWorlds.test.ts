import { beforeEach, describe, expect, it, vi } from 'vitest';
import { decodeWorldChunk, encodeWorldChunk, memoryWorldSlotStorage, sharedWorldAct, sharedWorldCreate, type SharedWorldDeps, type WorldSlotData } from '@brett-und-blatt/online';

/* Zwei Geräte an einer geteilten Welt (#1850), gegen die echten Regeln des Servers. */

vi.mock('../src/lib/server', () => ({ GAME_SERVER: 'http://spiel.test', VR_APP: '' }));

const { KLOETZCHEN_LOCAL_KEY, docTextFromSlotData, readLocalWorldText, slotDataFromDocText } = await import('../src/lib/worldSlots');
const shared = await import('../src/lib/sharedWorlds');

let devices: Map<string, string>[] = [];
let storage = memoryWorldSlotStorage();
let seq = 0;
const deps: SharedWorldDeps = { now: () => 1000, hash: async (t) => `h:${t}`, random: (bytes) => (seq += 1).toString(16).padStart(bytes * 2, '0'), cleanName: (raw) => raw.trim() || null };
const ID = 'd'.repeat(32);

function use(device: number): void {
  const map = (devices[device] ??= new Map());
  vi.stubGlobal('window', {
    location: { origin: 'https://x.test', pathname: '/', hash: '' },
    localStorage: { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k) },
  });
  vi.stubGlobal('localStorage', (window as unknown as { localStorage: Storage }).localStorage);
}

vi.stubGlobal('fetch', async (url: string, init: { body: string }) => {
  const body = JSON.parse(init.body) as Record<string, unknown>;
  const reply = url.endsWith('/welten-geteilt') ? await sharedWorldCreate(storage, body, deps) : await sharedWorldAct(storage, body, deps);
  if (reply === 'taken') throw new Error('taken');
  return new Response(JSON.stringify(url.endsWith('/welten-geteilt') ? { ...reply.value, id: ID } : reply.value), { status: reply.status });
});

const world = (...blocks: number[]): WorldSlotData => ({ world: 'kloetzchenland', seed: 'kloetzchenland-1', gen: 2, chunks: { '0,0,0': encodeWorldChunk(new Map(blocks.map((b) => [b, 4]))) } });
const build = (...blocks: number[]) => window.localStorage.setItem(KLOETZCHEN_LOCAL_KEY, docTextFromSlotData(world(...blocks)));
const blocks = (): number[] => {
  const data = slotDataFromDocText(readLocalWorldText());
  return data && !('error' in data) ? [...decodeWorldChunk(data.chunks['0,0,0'] ?? [])!.keys()].sort((a, b) => a - b) : [];
};

/** Gerät 0 gibt frei, Gerät 1 nimmt die Einladung an; beide spielen die geteilte Welt. */
async function together() {
  use(0);
  await shared.createShared(world(1), 'Ada');
  await shared.playShared(ID);
  const link = (await shared.inviteToShared(ID))!;
  use(1);
  expect(await shared.joinShared(link, 'Ben')).toMatchObject({ id: ID });
  await shared.playShared(ID);
}

beforeEach(() => {
  devices = [];
  storage = memoryWorldSlotStorage();
  seq = 0;
});

describe('Geteilte Welten im Browser (#1850)', () => {
  it('bringt das Gebaute von beiden zusammen, auch wenn nie beide gleichzeitig da sind', async () => {
    await together();
    build(1, 3);
    expect((await shared.syncShared(() => false)).safe).toBe(true);
    use(0);
    build(1, 2);
    expect((await shared.syncShared()).replaced).toBe(true);
    expect(blocks()).toEqual([1, 2, 3]);
    use(1);
    expect((await shared.syncShared()).replaced).toBe(true);
    expect(blocks()).toEqual([1, 2, 3]);
    expect((await shared.syncShared()).replaced).toBe(false);
  });

  it('ersetzt beim Spielen nichts und holt Fremdes später', async () => {
    await together();
    build(1, 3);
    await shared.syncShared(() => false);
    use(0);
    build(1, 2);
    await shared.syncShared(() => false);
    expect(blocks()).toEqual([1, 2]);
    await shared.syncShared();
    expect(blocks()).toEqual([1, 2, 3]);
  });

  it('lässt beim Verlassen die Welt auf dem Gerät und die Bauten in der geteilten', async () => {
    await together();
    build(1, 3);
    await shared.syncShared(() => false);
    expect(await shared.leaveShared(ID)).toBe(true);
    expect(shared.activeShared()).toBeNull();
    expect(blocks()).toEqual([1, 3]);
    use(0);
    await shared.syncShared();
    expect(blocks()).toEqual([1, 3]);
  });

  it('merkt, wenn die Mitgliedschaft vorbei ist', async () => {
    await together();
    use(0);
    const view = (await shared.viewShared(ID))!;
    await shared.removeFromShared(ID, view.members.find((m) => m.id !== view.owner)!.id);
    use(1);
    build(1, 9);
    expect((await shared.syncShared()).note).toBe(shared.NOTE_NOT_MEMBER);
    expect(shared.activeShared()).toBeNull();
    expect(blocks()).toEqual([1, 9]);
  });

  it('führt Listen zusammen, ohne Verlassenes zurückzuholen', () => {
    const entry = { key: 'a'.repeat(32), owner: 'Ada', mine: false };
    expect(shared.mergeSharedLists({ [ID]: { ...entry, gone: true } }, { [ID]: entry })[ID]!.gone).toBe(true);
    expect(shared.mergeSharedLists({ [ID]: entry }, { [ID]: { ...entry, gone: true } })[ID]!.gone).toBe(true);
  });
});
