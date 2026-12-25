import { describe, expect, it } from 'vitest';
import { PROTOCOL_VERSION, Room, WORLD_BAU_STAND, encodeWorldChunk, memoryWorldSlotStorage, parseClientMessage, worldSlotAct, type RoomDeps, type ServerMessage } from '../src';

/*
 * Ältere App-Fassungen (ohne `bau`) würden Öfen beim Speichern wegwerfen und eine Kiste mit Ofen verwerfen (#1802).
 * Sie kommen deshalb weder in eine Welt noch an die Speicherplätze; sie werden zum Neuladen aufgefordert.
 */

/** Kiste mit Ofen und gesetzter Brennofen (Block 58), wie die neue Fassung sie sichert. */
const WORLD = {
  world: 'kloetzchenland',
  seed: 'kloetzchenland-1',
  gen: 2,
  chunks: { '0,0,0': encodeWorldChunk(new Map([[5, 58]])) },
  kisten: { '3,9,4': [{ item: 'brennofen', count: 2 }, null, { item: 'stein', count: 1 }] },
};

const load = async (storage: ReturnType<typeof memoryWorldSlotStorage>, bau?: number) =>
  worldSlotAct(storage, { action: 'worldLoad', slot: 0, ...(bau ? { bau } : {}) }, 3, 2, WORLD_BAU_STAND);

describe('alte Fassung und Speicherplatz mit Ofen', () => {
  it('liest ihn nicht und überschreibt ihn nicht; die neue Fassung liest alles unverändert', async () => {
    const storage = memoryWorldSlotStorage();
    const saved = await worldSlotAct(storage, { action: 'worldSave', slot: 0, bau: WORLD_BAU_STAND, ...WORLD }, 3, 1, WORLD_BAU_STAND);
    expect(saved.status).toBe(200);
    expect((await load(storage)).status).toBe(409);
    // So sähe der Stand nach dem Lesen in der alten Fassung aus: ohne Ofen, ohne Kiste.
    const lossy = { ...WORLD, chunks: {}, kisten: {} };
    const overwrite = await worldSlotAct(storage, { action: 'worldSave', slot: 0, ...lossy }, 3, 2, WORLD_BAU_STAND);
    expect(overwrite).toEqual({ status: 409, value: { error: 'Bitte die Seite neu laden – es gibt eine neue Version.' } });
    const after = await load(storage, WORLD_BAU_STAND);
    expect(after.status).toBe(200);
    expect((after.value.world as { kisten: unknown }).kisten).toEqual(WORLD.kisten);
    expect((after.value.world as { chunks: unknown }).chunks).toEqual(WORLD.chunks);
  });
});

describe('Lücke beim Veröffentlichen: Spieleserver neu, Web-App noch alt', () => {
  it('Plätze ohne neue Fassung bleiben für die alte wie bisher', async () => {
    const storage = memoryWorldSlotStorage();
    expect((await worldSlotAct(storage, { action: 'worldSave', slot: 0, ...WORLD, kisten: {} }, 3, 1, WORLD_BAU_STAND)).status).toBe(200);
    expect((await load(storage)).status).toBe(200);
    expect((await worldSlotAct(storage, { action: 'worldSave', slot: 0, ...WORLD, kisten: {} }, 3, 2, WORLD_BAU_STAND)).status).toBe(200);
  });
});

describe('alte Fassung und Welt-Raum', () => {
  function setup() {
    const inbox = new Map<string, ServerMessage[]>();
    const closed: string[] = [];
    const deps: RoomDeps = {
      now: () => 1_000_000,
      findGame: () => undefined,
      botRunner: { run: async () => null } as unknown as RoomDeps['botRunner'],
      randomSeed: () => 'SEED',
      send: (c, m) => inbox.set(c, [...(inbox.get(c) ?? []), JSON.parse(JSON.stringify(m)) as ServerMessage]),
      close: (c) => closed.push(c),
      worldBauMin: WORLD_BAU_STAND,
    };
    let room = new Room('🦊🍎🚀🎈', deps);
    room.makeWorld();
    const client = (id: string, bau?: number) => {
      room.connect(id);
      const send = (m: Record<string, unknown>) => room.receive(id, JSON.stringify(m));
      send({ type: 'hello', protocol: PROTOCOL_VERSION, token: `token-${id}-0123456789abcdef`, name: id, avatar: '🦊' });
      send({ type: 'world', on: true, ...(bau ? { bau } : {}) });
      const got = (type: string) => (inbox.get(id) ?? []).filter((m) => m.type === type);
      return { send, got };
    };
    /** Server neu gestartet: Raum aus dem gespeicherten Stand. */
    const restart = () => {
      room = Room.restore(JSON.parse(JSON.stringify(room.snapshot())), deps);
    };
    return { client, closed, restart };
  }

  it('solange keine neue Fassung da war, bleibt die alte (Lücke beim Veröffentlichen: keine Schleife)', () => {
    const env = setup();
    const alt = env.client('alt');
    expect(alt.got('error')).toEqual([]);
    expect(env.closed).toEqual([]);
  });

  it('zwei Personen: kommt die neue dazu, wird die alte zum Neuladen aufgefordert; das bleibt so, auch nach einem Neustart', () => {
    const env = setup();
    const alt = env.client('alt');
    const neu = env.client('neu', WORLD_BAU_STAND);
    expect(alt.got('error')).toMatchObject([{ code: 'protocol' }]);
    expect(env.closed).toEqual(['alt']);
    expect(neu.got('error')).toEqual([]);
    env.restart();
    const spaet = env.client('spaet');
    expect(spaet.got('error')).toMatchObject([{ code: 'protocol' }]);
    expect(spaet.got('worldChest')).toEqual([]);
  });

  it('`bau` übersteht das Lesen der Nachricht, Unsinn fällt weg', () => {
    expect(parseClientMessage(JSON.stringify({ type: 'world', on: true, bau: 2 }))).toEqual({ type: 'world', on: true, bau: 2 });
    expect(parseClientMessage(JSON.stringify({ type: 'world', on: true, bau: 'x' }))).toEqual({ type: 'world', on: true });
  });
});
