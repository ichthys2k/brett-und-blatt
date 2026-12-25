import { describe, expect, it } from 'vitest';
import {
  OfenBook,
  PROTOCOL_VERSION,
  Room,
  applyOfenAction,
  emptyOfenStand,
  loadWorldSlot,
  memoryWorldSlotStorage,
  oefenFromWire,
  oefenToWire,
  parseClientMessage,
  parseOefen,
  parseWorldSlotData,
  saveWorldSlot,
  type ClientMessage,
  type RoomDeps,
  type ServerMessage,
} from '../src';

/* Öfen und Werkbankstufen (#1802): Logik von `worldOfen.ts`, Anbindung im Raum, Welt-Speicherplätze. */

const POS = '1,2,3';
const NOW = 1_000_000;

describe('Ofen: Rechnung', () => {
  const add = (stand = emptyOfenStand(), id = 'job1', r = 'br-glas', n = 1, now = NOW) => {
    const out = applyOfenAction(stand, { act: 'add', pos: POS, r, n }, id, now);
    if (!out.ok) throw new Error(out.why);
    return out.stand;
  };

  it('reiht nacheinander ein; Fertiges wird genau einmal abgeholt', () => {
    const stand = add(add(), 'job2', 'br-stein', 2);
    expect(stand.oefen[POS]!.map((j) => j.ready - NOW)).toEqual([30_000, 70_000]);
    expect(applyOfenAction(stand, { act: 'collect', pos: POS }, 'c', NOW + 29_000)).toEqual({ ok: false, why: 'empty' });
    const out = applyOfenAction(stand, { act: 'collect', pos: POS }, 'c', NOW + 31_000);
    expect(out).toMatchObject({ ok: true, gain: [{ item: 'glas', count: 4 }] });
    expect(out.ok && applyOfenAction(out.stand, { act: 'collect', pos: POS }, 'c2', NOW + 31_000)).toEqual({ ok: false, why: 'empty' });
  });

  it('Abbrechen gibt die Zutaten zurück und zieht Wartendes vor; Fertiges lässt sich nicht abbrechen', () => {
    const stand = add(add(), 'job2', 'br-stein', 1);
    const out = applyOfenAction(stand, { act: 'cancel', pos: POS, job: 'job1' }, 'x', NOW + 10_000);
    expect(out).toMatchObject({ ok: true, gain: [{ item: 'sand', count: 4 }] });
    expect(out.ok && out.stand.oefen[POS]![0]!.ready).toBe(NOW + 30_000);
    expect(applyOfenAction(stand, { act: 'cancel', pos: POS, job: 'job1' }, 'x', NOW + 31_000)).toMatchObject({ ok: false });
  });

  it('Ausbau nur Stufe für Stufe und vollständig zurücknehmbar', () => {
    let stand = emptyOfenStand();
    expect(applyOfenAction(stand, { act: 'up', pos: POS, to: 3 }, 'a', NOW)).toMatchObject({ ok: false });
    for (const to of [2, 3] as const) {
      const out = applyOfenAction(stand, { act: 'up', pos: POS, to }, 'a', NOW);
      if (out.ok) stand = out.stand;
    }
    expect(stand.werkbaenke).toEqual({ [POS]: 3 });
    const down = applyOfenAction(stand, { act: 'down', pos: POS }, 'b', NOW);
    expect(down).toMatchObject({ ok: true, gain: [{ item: 'backstein', count: 10 }, { item: 'erz', count: 4 }] });
    expect(down.ok && down.stand.werkbaenke).toEqual({ [POS]: 2 });
  });

  it('Speichern und Drahtform behalten alles; ferne Zeiten werden begrenzt, unbekannte Rezepte bleiben liegen', () => {
    const stand = add();
    expect(parseOefen(JSON.parse(JSON.stringify(stand.oefen)), NOW)).toEqual(stand.oefen);
    expect(oefenFromWire(oefenToWire(stand.oefen, NOW), 5000)[POS]![0]!.ready).toBe(35_000);
    expect(parseOefen({ [POS]: [{ id: 'job1', r: 'br-glas', n: 1, ready: NOW * 99 }] }, NOW)[POS]![0]!.ready).toBe(NOW + 30_000);
    expect(parseOefen({ [POS]: [{ id: 'job1', r: 'br-neu', n: 1, ready: NOW }] })[POS]).toHaveLength(1);
  });

  it('OfenBook: Mitbringen nur einmal, gleiche Kennung bucht nicht doppelt, Gutschrift bleibt bis zur Bestätigung', () => {
    const book = new OfenBook();
    expect(book.act('m', 'op-1', { act: 'add', pos: POS, r: 'br-glas', n: 1 }, NOW).result).toMatchObject({ ok: false, why: 'notReady' });
    expect(book.seed({}, {}, NOW)).toBe(true);
    expect(book.seed({ '9,9,9': [{ id: 'fremd', r: 'br-glas', n: 8, left: 0 }] }, {}, NOW)).toBe(false);
    book.act('m', 'op-2', { act: 'add', pos: POS, r: 'br-glas', n: 1 }, NOW);
    book.act('m', 'op-2', { act: 'add', pos: POS, r: 'br-glas', n: 1 }, NOW);
    expect(book.stand.oefen[POS]).toHaveLength(1);
    const first = book.act('m', 'op-3', { act: 'collect', pos: POS }, NOW + 30_000);
    expect(first.grant).toEqual({ op: 'op-3', stacks: [{ item: 'glas', count: 4 }] });
    expect(book.act('m', 'op-3', { act: 'collect', pos: POS }, NOW + 30_000).grant).toBeUndefined();
    const again = OfenBook.restore(JSON.parse(JSON.stringify(book.toJSON())));
    expect(again.pendingGrants('m')).toHaveLength(1);
    expect(again.ackGrant('m', 'op-3')).toBe(true);
    expect(again.pendingGrants('m')).toHaveLength(0);
  });
});

describe('Ofen: Nachrichten und Speicherplätze', () => {
  const parse = (m: unknown) => parseClientMessage(JSON.stringify(m));

  it('nimmt feste Formen an und lehnt Unpassendes ab', () => {
    expect(parse({ type: 'worldOfen', op: 'abcd1234', action: { act: 'add', pos: POS, r: 'br-glas', n: 2 } })).not.toBeNull();
    expect(parse({ type: 'worldOfen', op: 'abcd1234', action: { act: 'add', pos: POS, r: 'br-glas', n: 999 } })).toBeNull();
    expect(parse({ type: 'worldOfen', op: 'abcd1234', action: { act: 'up', pos: 'hier', to: 2 } })).toBeNull();
    expect(parse({ type: 'worldOfen', op: 'x', action: { act: 'sync' } })).toBeNull();
  });

  it('Welt-Speicherplatz trägt Öfen und Stufen', async () => {
    const data = parseWorldSlotData({ world: 'kloetzchenland', seed: 'abc', chunks: {}, oefen: { [POS]: [{ id: 'job1', r: 'br-glas', n: 1, ready: NOW }] }, werkbaenke: { [POS]: 2 } });
    if ('error' in data) throw new Error(data.error);
    expect(data.werkbaenke).toEqual({ [POS]: 2 });
    const storage = memoryWorldSlotStorage();
    await saveWorldSlot(storage, 0, data, NOW);
    expect(await loadWorldSlot(storage, 0)).toMatchObject({ oefen: data.oefen, werkbaenke: data.werkbaenke });
  });
});

describe('Welt-Raum mit Öfen', () => {
  function setup() {
    let time = NOW;
    const inbox = new Map<string, ServerMessage[]>();
    const deps: RoomDeps = {
      now: () => time,
      findGame: () => undefined,
      botRunner: { run: async () => null } as unknown as RoomDeps['botRunner'],
      randomSeed: () => 'SEED',
      send: (c, m) => inbox.set(c, [...(inbox.get(c) ?? []), JSON.parse(JSON.stringify(m)) as ServerMessage]),
      close: () => undefined,
    };
    const room = new Room('🦊🍎🚀🎈', deps);
    room.makeWorld();
    const client = (id: string) => {
      room.connect(id);
      const send = (m: ClientMessage | Record<string, unknown>) => room.receive(id, JSON.stringify(m));
      send({ type: 'hello', protocol: PROTOCOL_VERSION, token: `token-${id}-0123456789abcdef`, name: id, avatar: '🦊' });
      send({ type: 'world', on: true });
      const all = () => (inbox.get(id) ?? []).filter((m): m is Extract<ServerMessage, { type: 'worldOfen' }> => m.type === 'worldOfen');
      const act = (op: string, action: Record<string, unknown>) => send({ type: 'worldOfen', op, action });
      const last = () => all().at(-1)!;
      return { send, all, act, last };
    };
    return { room, client, deps, advance: (ms: number) => (time += ms) };
  }

  it('nur die Leitung bringt den Stand mit, die Serverzeit zählt, das Fertige bekommt genau eine Person', () => {
    const env = setup();
    const lea = env.client('lea');
    const ben = env.client('ben');
    expect(ben.last().view!.seeded).toBe(false);
    ben.act('ben-seed', { act: 'seed', oefen: {}, werkbaenke: {} });
    expect(ben.last().result).toMatchObject({ ok: false });
    lea.act('lea-seed', { act: 'seed', oefen: {}, werkbaenke: { [POS]: 2 } });
    expect(ben.last().view).toMatchObject({ seeded: true, werkbaenke: { [POS]: 2 } });
    ben.act('ben-add1', { act: 'add', pos: POS, r: 'br-glas', n: 1 });
    expect(lea.last().view!.oefen[POS]).toEqual([{ id: 'ben-add1', r: 'br-glas', n: 1, left: 30_000 }]);
    lea.act('lea-col1', { act: 'collect', pos: POS });
    expect(lea.all().at(-1)!.result ?? lea.all().at(-2)!.result).toMatchObject({ ok: false, why: 'empty' });
    env.advance(31_000);
    lea.act('lea-col2', { act: 'collect', pos: POS });
    ben.act('ben-col2', { act: 'collect', pos: POS });
    const grants = (c: typeof lea) => c.all().flatMap((m) => m.grants ?? []);
    expect(grants(lea)).toEqual([{ op: 'lea-col2', stacks: [{ item: 'glas', count: 4 }] }]);
    expect(grants(ben)).toEqual([]);
  });

  it('der Stand übersteht das Speichern des Raums und entfällt mit einer neuen Welt', () => {
    const env = setup();
    const lea = env.client('lea');
    // Zurücksetzen gibt es nur in privaten Welten (öffentliche haben keine Leitung).
    lea.send({ type: 'setPublic', isPublic: false });
    lea.act('lea-seed', { act: 'seed', oefen: {}, werkbaenke: { [POS]: 3 } });
    lea.act('lea-add1', { act: 'add', pos: POS, r: 'br-glas', n: 1 });
    const snap = JSON.parse(JSON.stringify(env.room.snapshot()));
    expect(snap.worldState.ofen.werkbaenke).toEqual({ [POS]: 3 });
    const restored = Room.restore(snap, env.deps);
    expect(restored.snapshot().worldState!.ofen).toEqual(snap.worldState.ofen);
    const me = env.room.snapshot().members[0]!.id;
    lea.send({ type: 'worldEvent', payload: JSON.stringify({ k: 'e', s: 1, p: { type: 'reset', seed: 'neu', by: me } }) });
    const after = env.room.snapshot().worldState!.ofen!;
    expect([after.seeded, after.oefen, after.werkbaenke]).toEqual([true, {}, {}]);
  });
});
