import { describe, expect, it } from 'vitest';
import {
  PROTOCOL_VERSION, ROOM_EMOJIS, Room, WORLD_CHUNKS_MAX, encodeWorldChunk, memoryWorldSlotStorage, parseWorldSlotData, worldEventOutdated, worldSlotAct,
  type RoomDeps, type ServerMessage,
} from '../src';

/* Tiefe Welten (#2230, Etappe 5): Der Raum merkt sich die Generator-Version 3 und schützt sie vor älteren Clients. */
function setup() {
  const inbox = new Map<string, ServerMessage[]>();
  const deps: RoomDeps = {
    now: () => 1_000_000 + inbox.size,
    findGame: () => undefined,
    botRunner: { run: async () => null } as unknown as RoomDeps['botRunner'],
    randomSeed: () => 'SEED',
    send: (c, m) => inbox.set(c, [...(inbox.get(c) ?? []), JSON.parse(JSON.stringify(m)) as ServerMessage]),
    close: () => undefined,
  };
  const room = new Room(ROOM_EMOJIS.slice(0, 4).join(''), deps, false);
  room.makeWorld();
  const join = (r: Room, id: string) => {
    r.connect(id);
    r.receive(id, JSON.stringify({ type: 'hello', protocol: PROTOCOL_VERSION, token: `token-${id}-0123456789abcdef`, name: id, avatar: '🦊', invite: r.inviteKey ?? undefined }));
    r.receive(id, JSON.stringify({ type: 'world', on: true }));
  };
  const you = (id: string) => (inbox.get(id)!.find((m) => m.type === 'welcome') as Extract<ServerMessage, { type: 'welcome' }>).you;
  const raw = (id: string, p: object) => room.receive(id, JSON.stringify({ type: 'worldEvent', payload: JSON.stringify({ k: 'e', s: 1, p }) }));
  const events = (id: string, type: string) =>
    inbox.get(id)!.flatMap((m) => (m.type === 'worldEvent' ? [(JSON.parse(m.payload) as { p: Record<string, unknown> }).p] : [])).filter((p) => p?.type === type);
  const last = (id: string) => [...inbox.get(id)!].reverse().find((m) => m.type === 'room') as Extract<ServerMessage, { type: 'room' }>;
  return { room, deps, join, you, raw, events, last };
}

describe('Tiefe Welt im Raum', () => {
  it('ohne tiefe Welt bleibt alles wie bisher', () => {
    const e = setup();
    e.join(e.room, 'c0');
    e.join(e.room, 'c1');
    e.raw('c0', { type: 'reset', seed: 'a', gen: 2, v: 4, by: e.you('c0') });
    expect(e.last('c1').worldGen).toBeUndefined();
    e.raw('c1', { type: 'delta', delta: [0, 1, 0, 5, 3], by: e.you('c1') });
    expect(e.events('c0', 'delta')).toHaveLength(1);
    expect(e.room.snapshot().worldState?.gen).toBe(2);
  });

  it('merkt sich Version 3, nennt sie allen und verwirft Bauen und Zurücksetzen älterer Clients', () => {
    const e = setup();
    e.join(e.room, 'c0');
    e.join(e.room, 'c1');
    e.raw('c0', { type: 'reset', seed: 'a', gen: 3, v: 5, by: e.you('c0') });
    expect(e.last('c1').worldGen).toBe(3);
    e.raw('c1', { type: 'delta', delta: [0, 1, 0, 5, 3], by: e.you('c1'), v: 4 });
    e.raw('c1', { type: 'bau', deltas: [[0, 1, 0, 6, 3]], by: e.you('c1') });
    e.raw('c0', { type: 'reset', seed: 'a', by: e.you('c0') });
    expect(e.events('c0', 'delta')).toHaveLength(0);
    expect(e.events('c0', 'bau')).toHaveLength(0);
    e.raw('c1', { type: 'delta', delta: [0, 3, 0, 5, 3], by: e.you('c1'), v: 5 });
    expect(e.events('c0', 'delta')).toHaveLength(1);
    const snap = JSON.parse(JSON.stringify(e.room.snapshot())) as ReturnType<Room['snapshot']>;
    expect(snap.worldState).toMatchObject({ gen: 3, chunks: { '0,3,0': expect.anything() } });
    expect(snap.worldState?.chunks).not.toHaveProperty('0,1,0');

    // Nach dem Schlafen des Raums: Wer kommt, erfährt es sofort – auch die Raumleitung selbst über den Raumstand.
    const back = Room.restore(snap, e.deps);
    e.join(back, 'c2');
    expect(e.last('c2').worldGen).toBe(3);
    expect(e.events('c2', 'reset')).toEqual([expect.objectContaining({ gen: 3, v: 5 })]);
  });

  it('erfährt eine mitgebrachte tiefe Welt von der Raumleitung, ohne etwas zu leeren', () => {
    const e = setup();
    e.join(e.room, 'c0');
    e.join(e.room, 'c1');
    e.raw('c1', { type: 'delta', delta: [0, 3, 0, 5, 3], by: e.you('c1'), v: 5 });
    e.raw('c1', { type: 'welt', gen: 3, seed: 'x', v: 5 });
    expect(e.last('c1').worldGen).toBeUndefined();
    e.raw('c0', { type: 'welt', gen: 3, seed: 'a', v: 5 });
    expect(e.last('c1').worldGen).toBe(3);
    expect(e.events('c1', 'welt')).toHaveLength(0);
    expect(e.room.snapshot().worldState).toMatchObject({ gen: 3, seed: 'a', chunks: { '0,3,0': expect.anything() } });
    // Eine festgelegte flache Welt bleibt flach.
    const flat = setup();
    flat.join(flat.room, 'c0');
    flat.raw('c0', { type: 'reset', seed: 'a', gen: 2, v: 4, by: flat.you('c0') });
    flat.raw('c0', { type: 'welt', gen: 3, seed: 'a', v: 5 });
    expect(flat.room.snapshot().worldState?.gen).toBe(2);
  });

  it('ein bestehender Raum mit flachen Bauten wird nie nachträglich tief, nur durch Zurücksetzen', () => {
    const e = setup();
    e.join(e.room, 'c0');
    expect(e.last('c0').worldFlat).toBeUndefined();
    e.raw('c0', { type: 'delta', delta: [0, 1, 0, 5, 3], by: e.you('c0'), v: 4 });
    expect(e.last('c0').worldFlat).toBe(true);
    e.raw('c0', { type: 'welt', gen: 3, seed: 'a', v: 5 });
    expect(e.last('c0').worldGen).toBeUndefined();
    // Gespeichert wie bisher (kein neues Feld), nach dem Laden weiter geschützt – auch wenn die Chunks getrennt liegen.
    const snap = JSON.parse(JSON.stringify(e.room.snapshot())) as ReturnType<Room['snapshot']>;
    expect(snap.worldState).toEqual({ seed: null, allowGuests: true, chunks: { '0,1,0': expect.anything() } });
    delete snap.worldState!.chunks;
    const back = Room.restore(snap, e.deps);
    e.join(back, 'c0');
    expect(e.last('c0').worldFlat).toBe(true);
    const send = (p: object) => back.receive('c0', JSON.stringify({ type: 'worldEvent', payload: JSON.stringify({ k: 'e', s: 1, p }) }));
    send({ type: 'welt', gen: 3, seed: 'a', v: 5 });
    expect(back.snapshot().worldState?.gen).toBeUndefined();
    send({ type: 'reset', seed: 'a', gen: 3, v: 5, by: e.last('c0').hostId });
    expect(e.last('c0')).toMatchObject({ worldGen: 3 });
    expect(e.last('c0').worldFlat).toBeUndefined();
  });

  it('erkennt nur Bauen und Zurücksetzen als veraltet', () => {
    const w = (p: object) => JSON.stringify({ k: 'e', s: 1, p });
    expect(worldEventOutdated(w({ type: 'delta', v: 4 }))).toBe(true);
    expect(worldEventOutdated(w({ type: 'reset' }))).toBe(true);
    expect(worldEventOutdated(w({ type: 'bau', v: 5 }))).toBe(false);
    expect(worldEventOutdated(w({ type: 'emote', id: 'reset' }))).toBe(false);
  });
});

describe('Tiefe Welt auf einem Platz', () => {
  const deep = () => ({ world: 'kloetzchenland', seed: 'a', gen: 3, chunks: { '0,3,0': encodeWorldChunk(new Map([[5, 3]])) } });

  it('sichert Version 3, gibt sie aber nur an Clients, die sie kennen', async () => {
    const store = memoryWorldSlotStorage();
    expect((await worldSlotAct(store, { action: 'worldSave', slot: 0, ...deep() }, 3, 1)).status).toBe(200);
    expect(await worldSlotAct(store, { action: 'worldLoad', slot: 0 }, 3, 1)).toEqual({ status: 409, value: { error: 'Bitte neu laden, diese Welt ist neuer.' } });
    expect((await worldSlotAct(store, { action: 'worldLoad', slot: 0, maxGen: 3 }, 3, 1)).value.world).toMatchObject(deep());
    // Flache Welten gehen weiter ohne Angabe.
    await worldSlotAct(store, { action: 'worldSave', slot: 1, ...deep(), gen: 2 }, 3, 1);
    expect((await worldSlotAct(store, { action: 'worldLoad', slot: 1 }, 3, 1)).status).toBe(200);
  });

  it('auch ein voller Chunk der obersten Lage passt in einen Wert des Speichers (unter 128 KB), die Zahl der Chunks bleibt begrenzt', () => {
    const cells = new Map(Array.from({ length: 4096 }, (_, i) => [i, (i % 2 === 0 ? 3 : 15) + 256 * (i % 7)] as const));
    const runs = encodeWorldChunk(cells);
    expect(JSON.stringify(runs).length).toBeLessThan(48_000);
    expect(parseWorldSlotData({ ...deep(), chunks: { '32,3,-32': runs } })).not.toHaveProperty('error');
    expect(parseWorldSlotData({ ...deep(), chunks: { '0,4,0': runs } })).toHaveProperty('error');
    const many = Object.fromEntries(Array.from({ length: WORLD_CHUNKS_MAX + 1 }, (_, i) => [`${i % 30},${Math.floor(i / 30) % 4},${Math.floor(i / 120)}`, encodeWorldChunk(new Map([[5, 3]]))]));
    expect(parseWorldSlotData({ ...deep(), chunks: many })).toHaveProperty('error');
  });
});
