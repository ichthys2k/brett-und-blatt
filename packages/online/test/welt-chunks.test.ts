import { describe, expect, it } from 'vitest';
import {
  PROTOCOL_VERSION,
  Room,
  WORLD_CHUNKS_MAX,
  WORLD_CHUNK_BATCH_CHARS,
  WORLD_CHUNK_CELLS,
  WORLD_CHUNK_STORAGE_PREFIX,
  WorldChunkStore,
  decodeWorldChunk,
  encodeWorldChunk,
  splitWorldChunk,
  worldCellValue,
  worldChunkDeltas,
  worldChunkMessage,
  worldChunkPieceCells,
  type ClientMessage,
  type RoomDeps,
  type RoomSnapshot,
  type ServerMessage,
} from '../src';

/* Raum-Speicher in Chunk-Form (WA-I1, #1844): Abbild hin und zurück, Grenze, Nachzügler nach Nähe, Migration. */

describe('Chunk-Abbild', () => {
  it('kodiert Lücken, Läufe und Zustand und liest sie unverändert zurück', () => {
    const cells = new Map<number, number>([
      [0, worldCellValue(3)],
      [1, worldCellValue(3)],
      [2, worldCellValue(3)],
      [100, worldCellValue(0)],
      [101, worldCellValue(44, 5)],
      [4095, worldCellValue(255, 255)],
    ]);
    const runs = encodeWorldChunk(cells);
    expect(runs.slice(0, 4)).toEqual([3, 3, 97, -1]);
    expect(decodeWorldChunk(runs)).toEqual(cells);
    // 6er-Tupel nur mit Zustand ≠ 0, Luft bleibt eine echte Änderung (nicht „unverändert“).
    expect(worldChunkDeltas([1, 2, -3], decodeWorldChunk(runs)!)).toEqual([
      [1, 2, -3, 0, 3],
      [1, 2, -3, 1, 3],
      [1, 2, -3, 2, 3],
      [1, 2, -3, 100, 0],
      [1, 2, -3, 101, 44, 5],
      [1, 2, -3, 4095, 255, 255],
    ]);
    expect(encodeWorldChunk(new Map())).toEqual([]);
  });

  it('weist kaputte Abbilder zurück', () => {
    expect(decodeWorldChunk([1])).toBeNull();
    expect(decodeWorldChunk([0, 3])).toBeNull();
    expect(decodeWorldChunk([4097, 3])).toBeNull();
    expect(decodeWorldChunk([1, 70000])).toBeNull();
    expect(decodeWorldChunk([1, -2])).toBeNull();
    expect(decodeWorldChunk([2, 3], 4095)).toBeNull();
    expect(decodeWorldChunk('x')).toBeNull();
  });

  it('teilt einen bunt umgebauten Chunk in Stücke unter der Nachrichtengrenze und setzt ihn wieder zusammen', () => {
    const cells = new Map<number, number>();
    for (let i = 0; i < WORLD_CHUNK_CELLS; i += 1) cells.set(i, worldCellValue(i % 255, i % 3 === 0 ? 7 : 0));
    const runs = encodeWorldChunk(cells);
    // Je Wert-Wechsel ein Lauf: so groß wird ein Abbild höchstens (unter 128 KiB je Speicherschlüssel).
    expect(JSON.stringify(runs).length).toBeLessThan(40_000);
    const pieces = splitWorldChunk([0, 1, 0], runs);
    expect(pieces.length).toBeGreaterThan(1);
    const back = new Map<number, number>();
    for (const piece of pieces) {
      expect(JSON.stringify({ k: 'e', s: 0, p: { type: 'chunk', list: [piece] } }).length).toBeLessThan(8000);
      const read = worldChunkPieceCells(piece)!;
      for (const [k, v] of read.cells) back.set(k, v);
    }
    expect(back).toEqual(cells);
  });
});

describe('WorldChunkStore', () => {
  it('hält alle Änderungen, auch weit über 2048 hinaus', () => {
    const store = new WorldChunkStore();
    const deltas: number[][] = [];
    for (let c = 0; c < 4; c += 1) for (let i = 0; i < 2000; i += 1) deltas.push([c, 1, 0, i, 3]);
    store.apply(deltas);
    expect(store.cellCount()).toBe(8000);
    expect(store.size).toBe(4);
  });

  it('nimmt über die Grenze hinaus keine neuen Chunks auf, meldet das ruhig und baut in bestehenden weiter', () => {
    const store = new WorldChunkStore(10);
    const notices: (string | null)[] = [];
    for (let c = 0; c < 10; c += 1) notices.push(store.apply([[c, 1, 0, 0, 3]]));
    expect(notices.filter((n) => n === 'fast-voll')).toHaveLength(1);
    expect(store.apply([[20, 1, 0, 0, 3]])).toBe('voll');
    expect(store.size).toBe(10);
    expect(store.apply([[3, 1, 0, 5, 4]])).toBeNull();
    expect(store.cellCount()).toBe(11);
    expect(WORLD_CHUNKS_MAX).toBe(512);
  });

  it('liefert nur Geändertes zum Schreiben und löscht nach einem Neustart', () => {
    const store = new WorldChunkStore();
    store.apply([[0, 1, 0, 1, 3], [1, 1, 0, 1, 3]]);
    expect([...store.takeWrites().keys()].sort()).toEqual(['0,1,0', '1,1,0']);
    store.apply([[0, 1, 0, 2, 3]]);
    expect([...store.takeWrites().keys()]).toEqual(['0,1,0']);
    store.clear();
    const writes = store.takeWrites();
    expect([...writes.values()]).toEqual([null, null]);
    expect(store.size).toBe(0);
  });
});

describe('Chunk-Nachrichten', () => {
  it('erkennt Anfragen, verwirft Server-Arten und lässt anderes durch', () => {
    const req = (c: unknown) => JSON.stringify({ k: 'e', s: 1, p: { type: 'chunk?', c, by: 'm1' } });
    expect(worldChunkMessage(req([[0, 1, 0], [0, 1, 0], [-2, 0, 5]]))).toEqual({ kind: 'request', keys: ['0,1,0', '-2,0,5'] });
    expect(worldChunkMessage(req([[999, 1, 0]]))).toEqual({ kind: 'request', keys: [] });
    expect(worldChunkMessage(req(Array.from({ length: 33 }, () => [0, 1, 0])))).toEqual({ kind: 'request', keys: [] });
    expect(worldChunkMessage(JSON.stringify({ k: 'e', s: 1, p: { type: 'chunk', list: [] } }))).toEqual({ kind: 'server' });
    expect(worldChunkMessage(JSON.stringify({ k: 'e', s: 1, p: { type: 'welt-voll', stufe: 'voll' } }))).toEqual({ kind: 'server' });
    expect(worldChunkMessage(JSON.stringify({ k: 'e', s: 1, p: { type: 'delta', by: 'm1', delta: [0, 1, 0, 1, 3] } }))).toBeNull();
  });
});

function setup(extra: Partial<RoomDeps> = {}, isPublic = true) {
  let time = 1_000_000;
  const inbox = new Map<string, ServerMessage[]>();
  const deps: RoomDeps = {
    now: () => time,
    findGame: () => undefined,
    botRunner: { run: async () => null } as unknown as RoomDeps['botRunner'],
    randomSeed: () => 'SEED',
    send: (c, m) => inbox.set(c, [...(inbox.get(c) ?? []), JSON.parse(JSON.stringify(m)) as ServerMessage]),
    close: () => undefined,
    ...extra,
  };
  const room = new Room('🦊🍎🚀🎈', deps, isPublic);
  room.makeWorld();
  let n = 0;
  const client = (name: string, on = true) => {
    const id = `c${n++}`;
    room.connect(id);
    const send = (m: ClientMessage | Record<string, unknown>) => room.receive(id, JSON.stringify(m));
    send({ type: 'hello', protocol: PROTOCOL_VERSION, token: `token-${name}-0123456789abcdef`, name, avatar: '🦊', invite: room.inviteKey ?? undefined });
    if (on) send({ type: 'world', on: true });
    const me = () => room.snapshot().members.find((m: { name: string }) => m.name === name)!.id as string;
    const events = () => (inbox.get(id) ?? []).filter((m) => m.type === 'worldEvent') as { type: 'worldEvent'; from: string; payload: string }[];
    const wire = (p: Record<string, unknown>) => send({ type: 'worldEvent', payload: JSON.stringify({ k: 'e', s: 1, p }) });
    return { id, send, me, events, wire };
  };
  return { room, client, deps, inbox, advance: (ms: number) => (time += ms) };
}

const chunkReplies = (events: { payload: string }[]) =>
  events.map((e) => JSON.parse(e.payload) as { p: { type: string; list?: { c: number[]; r: number[]; a?: number }[]; stufe?: string } }).filter((w) => w.p.type === 'chunk');

describe('Welt-Raum: Chunks für Nachzügler', () => {
  function built() {
    const env = setup();
    const anna = env.client('anna');
    const by = anna.me();
    // In fünf Chunks bauen, unterschiedlich weit vom Ursprung entfernt.
    for (const cx of [4, 0, -2, 1, 8]) {
      env.advance(600);
      anna.wire({ type: 'bau', by, deltas: Array.from({ length: 40 }, (_, i) => [cx, 1, 0, i, 3]) });
    }
    return { env, anna };
  }

  it('beantwortet Anfragen nach Nähe, auch wenn die Raumleitung da ist, in Stapeln unter 8 000 Zeichen', () => {
    const { env } = built();
    const ben = env.client('ben');
    const benId = ben.me();
    env.advance(200);
    // Ben steht bei Chunk 8 (x ≈ 136).
    ben.send({ type: 'worldPose', packet: `[1,136,20,8,0,0,0,0,1,1,1]` });
    ben.wire({ type: 'chunk?', by: benId, c: [[0, 1, 0], [4, 1, 0], [8, 1, 0], [-2, 1, 0], [1, 1, 0], [30, 1, 30]] });
    const replies = chunkReplies(ben.events());
    expect(replies.length).toBeGreaterThan(0);
    const order = replies.flatMap((r) => r.p.list!.map((piece) => piece.c[0]));
    expect(order).toEqual([8, 4, 1, 0, -2]);
    expect(ben.events().every((e) => e.payload.length < 8000 && e.from === benId)).toBe(true);
    const cells = replies.flatMap((r) => r.p.list!.map((p) => worldChunkPieceCells(p)!.cells.size));
    expect(cells.reduce((a, b) => a + b, 0)).toBe(200);
  });

  it('teilt große Antworten auf (bunter Chunk) und hält die Stapelgrenze ein', () => {
    const env = setup();
    const anna = env.client('anna');
    const by = anna.me();
    for (let start = 0; start < WORLD_CHUNK_CELLS; start += 64) {
      env.advance(600);
      anna.wire({ type: 'bau', by, deltas: Array.from({ length: 64 }, (_, i) => [0, 1, 0, start + i, (start + i) % 200, i % 2]) });
    }
    const ben = env.client('ben');
    ben.wire({ type: 'chunk?', by: ben.me(), c: [[0, 1, 0]] });
    const replies = chunkReplies(ben.events());
    expect(replies.length).toBeGreaterThan(1);
    for (const e of ben.events()) expect(JSON.stringify(JSON.parse(e.payload).p.list).length).toBeLessThanOrEqual(WORLD_CHUNK_BATCH_CHARS);
    const all = new Map<number, number>();
    for (const r of replies) for (const piece of r.p.list!) for (const [k, v] of worldChunkPieceCells(piece)!.cells) all.set(k, v);
    expect(all.size).toBe(WORLD_CHUNK_CELLS);
    expect(all.get(65)).toBe(worldCellValue(65, 1));
  });

  it('lässt Server-Nachrichten von Clients nicht durch und schweigt mit WELT_STAND=0', () => {
    const { env, anna } = built();
    const ben = env.client('ben');
    anna.wire({ type: 'chunk', by: anna.me(), list: [{ c: [0, 1, 0], r: [1, 9] }] });
    anna.wire({ type: 'welt-voll', by: anna.me(), stufe: 'voll' });
    expect(ben.events()).toHaveLength(0);
    env.deps.worldState = false;
    ben.wire({ type: 'chunk?', by: ben.me(), c: [[0, 1, 0]] });
    expect(chunkReplies(ben.events())).toHaveLength(0);
  });

  it('meldet dem Bauenden ruhig, wenn die Welt voll ist; Änderungen in vorhandenen Chunks bleiben', () => {
    const env = setup();
    const anna = env.client('anna');
    const ben = env.client('ben');
    const by = anna.me();
    let cx = -32;
    let cz = -32;
    for (let i = 0; i < WORLD_CHUNKS_MAX; i += 1) {
      env.advance(110);
      anna.wire({ type: 'delta', by, delta: [cx, 1, cz, 1, 3] });
      cx += 1;
      if (cx > 32) {
        cx = -32;
        cz += 1;
      }
    }
    const notices = () => anna.events().map((e) => JSON.parse(e.payload).p).filter((p) => p.type === 'welt-voll');
    expect(notices().map((p) => p.stufe)).toEqual(['fast-voll']);
    env.advance(110);
    anna.wire({ type: 'delta', by, delta: [40, 1, 40, 1, 3] });
    expect(notices().map((p) => p.stufe)).toEqual(['fast-voll', 'voll']);
    expect(anna.events().every((e) => e.from === by)).toBe(true);
    // Ben sieht den Bau trotzdem (nur der Raum hält ihn nicht); gespeichert bleiben 512 Chunks.
    expect(ben.events().at(-1)!.payload).toContain('[40,1,40,1,3]');
    const snap = env.room.snapshot();
    expect(Object.keys(snap.worldState!.chunks!)).toHaveLength(WORLD_CHUNKS_MAX);
    env.advance(110);
    anna.wire({ type: 'delta', by, delta: [-32, 1, -32, 2, 3] });
    expect(decodeWorldChunk(env.room.snapshot().worldState!.chunks!['-32,1,-32'])!.size).toBe(2);
  });
});

describe('Welt-Raum: Migration und eigener Speicher', () => {
  const oldSnapshot = (): RoomSnapshot => {
    const env = setup();
    env.client('anna');
    const snap = JSON.parse(JSON.stringify(env.room.snapshot())) as RoomSnapshot;
    // Ein Stand von vor WA-I1: Liste aus Deltas, dazu eine Kiste (#1843).
    snap.worldState = {
      seed: 'alt',
      allowGuests: true,
      deltas: [[0, 1, 0, 5, 3], [0, 1, 0, 6, 44, 2], [2, 1, -1, 7, 0]],
      kisten: { '4,5,6': { id: 'kistenblock', form: 'grid', slots: [{ item: 'holz', count: 5 }, null, null, null, null, null, null, null, null], owner: { kind: 'world' }, authority: 'host', rev: 3 } },
    };
    return snap;
  };

  it('lädt alte Stände mit Delta-Liste und schreibt sie als Chunk-Abbilder weiter', () => {
    const env = setup();
    const room = Room.restore(oldSnapshot(), env.deps);
    const snap = room.snapshot();
    expect(snap.worldState?.deltas).toBeUndefined();
    expect(snap.worldState?.seed).toBe('alt');
    expect(snap.worldState?.kisten?.['4,5,6']?.slots[0]).toEqual({ item: 'holz', count: 5 });
    expect(worldChunkDeltas([0, 1, 0], decodeWorldChunk(snap.worldState!.chunks!['0,1,0'])!)).toEqual([[0, 1, 0, 5, 3], [0, 1, 0, 6, 44, 2]]);
    expect(worldChunkDeltas([2, 1, -1], decodeWorldChunk(snap.worldState!.chunks!['2,1,-1'])!)).toEqual([[2, 1, -1, 7, 0]]);
    // Wieder hergestellt: unverändert.
    expect(Room.restore(JSON.parse(JSON.stringify(snap)), env.deps).snapshot().worldState).toEqual(snap.worldState);
  });

  it('mit eigenem Speicher: Abbilder unter `chunk:…`, Schnappschuss ohne Blöcke, gespeicherte Abbilder gehen vor', () => {
    const env = setup({ worldChunksApart: true });
    const room = Room.restore(oldSnapshot(), env.deps);
    const writes = room.takeWorldChunkWrites();
    expect([...writes.keys()].sort()).toEqual([`${WORLD_CHUNK_STORAGE_PREFIX}0,1,0`, `${WORLD_CHUNK_STORAGE_PREFIX}2,1,-1`]);
    expect(room.snapshot().worldState?.chunks).toBeUndefined();
    expect(room.snapshot().worldState?.deltas).toBeUndefined();
    expect(room.takeWorldChunkWrites().size).toBe(0);
    // Nach dem Aufwachen: Schnappschuss ohne Deltas plus Speicher; der Speicher ist der neuere Stand.
    const again = Room.restore(JSON.parse(JSON.stringify(room.snapshot())), env.deps);
    again.restoreWorldChunks([...writes, [`${WORLD_CHUNK_STORAGE_PREFIX}9,1,9`, JSON.stringify([3, 7])], [`${WORLD_CHUNK_STORAGE_PREFIX}kaputt`, '[1]']]);
    again.connect('x');
    again.receive('x', JSON.stringify({ type: 'hello', protocol: PROTOCOL_VERSION, token: 'token-ben-0123456789abcdef', name: 'ben', avatar: '🦊' }));
    again.receive('x', JSON.stringify({ type: 'world', on: true }));
    const ben = again.snapshot().members.find((m) => m.name === 'ben')!.id;
    again.receive('x', JSON.stringify({ type: 'worldEvent', payload: JSON.stringify({ k: 'e', s: 1, p: { type: 'chunk?', by: ben, c: [[0, 1, 0], [9, 1, 9]] } }) }));
    const pieces = chunkReplies((env.inbox.get('x') ?? []).filter((m) => m.type === 'worldEvent') as { payload: string }[]).flatMap((r) => r.p.list!);
    expect(pieces.map((p) => p.c.join(',')).sort()).toEqual(['0,1,0', '9,1,9']);
    expect(worldChunkPieceCells(pieces.find((p) => p.c[0] === 9))!.cells.size).toBe(3);
    expect(again.snapshot().worldState?.kisten?.['4,5,6']).toBeDefined();
    expect(again.takeWorldChunkWrites().size).toBe(0);
  });

  it('ein Neustart der Welt löscht die gespeicherten Abbilder', () => {
    const env = setup({ worldChunksApart: true }, false);
    const anna = env.client('anna');
    anna.wire({ type: 'delta', by: anna.me(), delta: [0, 1, 0, 1, 3] });
    expect(env.room.takeWorldChunkWrites().get(`${WORLD_CHUNK_STORAGE_PREFIX}0,1,0`)).toBe(JSON.stringify([1, -1, 1, 3]));
    env.advance(200);
    anna.wire({ type: 'reset', by: anna.me(), seed: 'neu' });
    expect([...env.room.takeWorldChunkWrites()]).toEqual([[`${WORLD_CHUNK_STORAGE_PREFIX}0,1,0`, null]]);
  });

  it('hält die Generator-Version aus dem Zurücksetzen (3.F, #1847) und gibt sie Nachzüglern weiter', () => {
    const env = setup({}, false);
    const anna = env.client('anna');
    anna.wire({ type: 'reset', by: anna.me(), seed: 'land', gen: 2, v: 3 });
    expect(env.room.snapshot().worldState).toMatchObject({ seed: 'land', gen: 2 });
    const again = Room.restore(JSON.parse(JSON.stringify(env.room.snapshot())) as RoomSnapshot, env.deps);
    expect(again.snapshot().worldState?.gen).toBe(2);
    // Die Raumleitung geht aus der Welt: ein Neuer bekommt das Zurücksetzen mit Version und Blockformat
    anna.send({ type: 'world', on: false });
    const ben = env.client('ben');
    const reset = ben.events().map((e) => JSON.parse(e.payload) as { p: Record<string, unknown> }).find((w) => w.p.type === 'reset');
    expect(reset?.p).toMatchObject({ seed: 'land', gen: 2, v: 3 });
    // Ein Zurücksetzen ohne Version ist wieder Version 1
    env.advance(200);
    anna.send({ type: 'world', on: true });
    anna.wire({ type: 'reset', by: anna.me(), seed: 'alt' });
    expect(env.room.snapshot().worldState?.gen).toBeUndefined();
  });
});
