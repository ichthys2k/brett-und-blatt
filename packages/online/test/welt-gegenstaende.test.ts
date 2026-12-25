import { describe, expect, it } from 'vitest';
import { PROTOCOL_VERSION, Room, WorldItemStore, parseClientMessage, rightOf, type ClientMessage, type RoomDeps, type ServerMessage, type WorldItem } from '../src';

/* Weltgegenstände (Item-System A1, #2038): Logik von `worldItems.ts` und Anbindung im Raum. */

const spawn = (o: Partial<Parameters<WorldItemStore['spawn']>[0]> = {}) => ({ item: 'holz', count: 3, pos: [0, 5, 0] as [number, number, number], ownerId: 'anna', ownerGroup: 'k1' as string | null, src: 'mine' as const, ...o });
const pick = (s: WorldItemStore, id: string, memberId: string, now: number, extra: Partial<{ op: string; group: string | null; publicWorld: boolean }> = {}) =>
  s.pickup({ op: extra.op ?? `op-${memberId}-${now}`, memberId, id, group: extra.group ?? null, publicWorld: extra.publicWorld ?? false }, now);

describe('WorldItemStore: Stufen', () => {
  it('sperrt 0,5 s für alle, danach darf der Erbeuter', () => {
    const s = new WorldItemStore();
    const { entry } = s.spawn(spawn(), 1000);
    expect(pick(s, entry.id, 'anna', 1200).result).toMatchObject({ ok: false, why: 'locked' });
    expect(pick(s, entry.id, 'anna', 1500).result).toMatchObject({ ok: true, item: 'holz', count: 3 });
  });

  it('Kreis erst nach ownerUntil, Fremde in öffentlichen Welten erst in den letzten 30 s', () => {
    const s = new WorldItemStore();
    const { entry } = s.spawn(spawn(), 0);
    expect(pick(s, entry.id, 'ben', 4000, { group: 'k1' }).result).toMatchObject({ ok: false, why: 'notYours' });
    expect(pick(s, entry.id, 'ben', 5000, { group: 'k1', op: 'ben-circle' }).result).toMatchObject({ ok: true });
    const t = s.spawn(spawn(), 10_000).entry;
    expect(pick(s, t.id, 'cleo', 100_000, { group: null, publicWorld: true }).result).toMatchObject({ ok: false, why: 'notYours' });
    expect(pick(s, t.id, 'cleo', 10_000 + 300_000 - 30_000, { group: null, publicWorld: true, op: 'cleo-late' }).result).toMatchObject({ ok: true, count: 3 });
  });

  it('Dritte bekommen nie etwas in privaten Räumen und nie selbst Abgelegtes', () => {
    const s = new WorldItemStore();
    const a = s.spawn(spawn(), 0).entry;
    expect(pick(s, a.id, 'cleo', 299_000, { publicWorld: false }).result).toMatchObject({ ok: false, why: 'notYours' });
    const d = s.spawn(spawn({ src: 'drop', item: 'stein' }), 0).entry;
    expect(pick(s, d.id, 'cleo', 299_000, { publicWorld: true }).result).toMatchObject({ ok: false, why: 'notYours' });
    expect(pick(s, d.id, 'anna', 299_000, { publicWorld: true }).result).toMatchObject({ ok: true });
  });

  it('rightOf: nach dem Verfall hat niemand ein Recht', () => {
    const item = new WorldItemStore().spawn(spawn(), 0).entry;
    expect(rightOf(item, 'anna', null, true, item.expiresAt, 500)).toBeNull();
  });
});

describe('WorldItemStore: Buchung', () => {
  it('hebt nur einmal auf; zwei Anwärter, einer gewinnt', () => {
    const s = new WorldItemStore();
    const { entry } = s.spawn(spawn(), 0);
    expect(pick(s, entry.id, 'anna', 1000).result.ok).toBe(true);
    expect(pick(s, entry.id, 'anna', 1001, { op: 'zweiter-versuch' }).result).toMatchObject({ ok: false, why: 'gone' });
    expect(s.size).toBe(0);
  });

  it('dieselbe Vorgangs-Kennung liefert dieselbe Antwort ohne neue Buchung und ohne neue Meldung', () => {
    const s = new WorldItemStore();
    const { entry } = s.spawn(spawn(), 0);
    const first = pick(s, entry.id, 'anna', 1000, { op: 'abcd1234' });
    const again = pick(s, entry.id, 'anna', 1100, { op: 'abcd1234' });
    expect(first.result).toMatchObject({ ok: true, count: 3 });
    expect(again.result).toMatchObject({ ok: true, count: 3, repeat: true });
    expect(first.gone).toEqual([{ id: entry.id, why: 'picked', by: 'anna' }]);
    expect(again.gone).toEqual([]);
  });

  it('vergisst die Kennungen eines Mitglieds beim Verlassen', () => {
    const s = new WorldItemStore();
    const { entry } = s.spawn(spawn(), 0);
    pick(s, entry.id, 'anna', 1000, { op: 'abcd1234' });
    s.forget('anna');
    expect(pick(s, entry.id, 'anna', 1100, { op: 'abcd1234' }).result).toMatchObject({ ok: false, why: 'gone' });
  });
});

describe('WorldItemStore: Verfall, Obergrenze, Verschmelzen', () => {
  it('lässt Gegenstände nach 5 Minuten ohne Ersatz verschwinden und nennt den nächsten Verfall', () => {
    const s = new WorldItemStore();
    const a = s.spawn(spawn(), 0).entry;
    s.spawn(spawn({ item: 'stein', pos: [50, 5, 0] }), 1000);
    expect(s.nextExpiry()).toBe(300_000);
    expect(s.expire(299_999)).toEqual([]);
    expect(s.expire(300_000)).toEqual([{ id: a.id, why: 'expired' }]);
    expect(s.nextExpiry()).toBe(301_000);
    expect(pick(s, a.id, 'anna', 300_001).result).toMatchObject({ why: 'gone' });
  });

  it('hält höchstens 400 je Raum, die ältesten weichen', () => {
    const s = new WorldItemStore({ maxPerOwner: 1000 });
    const first = s.spawn(spawn({ ownerId: 'o0', pos: [0, 5, 0] }), 0).entry;
    for (let i = 1; i < 400; i++) s.spawn(spawn({ ownerId: `o${i}`, pos: [i * 10, 5, 0] }), i);
    expect(s.size).toBe(400);
    const { gone } = s.spawn(spawn({ ownerId: 'neu', pos: [-500, 5, 0] }), 500);
    expect(s.size).toBe(400);
    expect(gone).toEqual([{ id: first.id, why: 'evicted' }]);
  });

  it('begrenzt je Erbeuter, damit niemand fremde Beute verdrängt', () => {
    const s = new WorldItemStore();
    const fremd = s.spawn(spawn({ ownerId: 'ben' }), 0).entry;
    for (let i = 0; i < 100; i++) s.spawn(spawn({ pos: [i * 10, 5, 0] }), i + 1);
    expect(s.list().filter((i) => i.ownerId === 'anna')).toHaveLength(60);
    expect(s.get(fremd.id)).toBeDefined();
  });

  it('verschmilzt gleiche Gegenstände desselben Erbeuters im Radius bis 99 und verlängert den Verfall nicht', () => {
    const s = new WorldItemStore();
    const a = s.spawn(spawn({ count: 60 }), 0).entry;
    const m = s.spawn(spawn({ count: 30, pos: [1, 5, 0] }), 10_000).entry;
    expect(m.id).toBe(a.id);
    expect(m.count).toBe(90);
    expect(m.expiresAt).toBe(a.expiresAt);
    expect(s.size).toBe(1);
    const n = s.spawn(spawn({ count: 30, pos: [1, 5, 0] }), 10_001).entry; // wäre 120
    expect(n.id).not.toBe(a.id);
    expect(s.spawn(spawn({ ownerId: 'ben', count: 1, pos: [1, 5, 0] }), 10_002).entry.id).not.toBe(a.id);
    expect(s.spawn(spawn({ item: 'stein', count: 1, pos: [1, 5, 0] }), 10_003).entry.id).not.toBe(a.id);
    expect(s.spawn(spawn({ count: 1, pos: [9, 5, 0] }), 10_004).entry.id).not.toBe(a.id);
  });

  it('clear meldet alles als verschwunden', () => {
    const s = new WorldItemStore();
    s.spawn(spawn(), 0);
    expect(s.clear().map((g) => g.why)).toEqual(['reset']);
    expect(s.size).toBe(0);
  });
});

describe('Nachrichten', () => {
  it('prüft worldItemSpawn und worldItemPickup', () => {
    const ok = { type: 'worldItemSpawn', items: [{ item: 'holz', count: 2, pos: [1.234, 5, 2], src: 'mine' }] };
    expect(parseClientMessage(JSON.stringify(ok))).toEqual({ type: 'worldItemSpawn', items: [{ item: 'holz', count: 2, pos: [1.23, 5, 2], src: 'mine' }] });
    for (const bad of [
      { ...ok, items: [] },
      { ...ok, items: [{ ...ok.items[0], count: 100 }] },
      { ...ok, items: [{ ...ok.items[0], item: 'Mein Name!' }] },
      { ...ok, items: [{ ...ok.items[0], pos: [1, 5] }] },
      { ...ok, items: [{ ...ok.items[0], pos: [5000, 5, 0] }] },
      { ...ok, items: [{ ...ok.items[0], src: 'text' }] },
      { ...ok, items: Array.from({ length: 9 }, () => ok.items[0]) },
    ]) expect(parseClientMessage(JSON.stringify(bad))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ type: 'worldItemPickup', id: 'a1', op: 'abcd1234' }))).toEqual({ type: 'worldItemPickup', id: 'a1', op: 'abcd1234' });
    expect(parseClientMessage(JSON.stringify({ type: 'worldItemPickup', id: 'a1', op: 'x' }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ type: 'worldItemPickup', id: 'A 1', op: 'abcd1234' }))).toBeNull();
  });
});

describe('Welt-Raum mit Gegenständen', () => {
  const pose = (x: number, z: number, seq = 1) => `[0,${x},5,${z},0,0,0,0,0,0,${seq}]`;
  function setup(publicRoom = false) {
    let time = 1_000_000;
    const inbox = new Map<string, ServerMessage[]>();
    const deps: RoomDeps = {
      now: () => time,
      findGame: () => undefined,
      botRunner: { run: async () => null } as unknown as RoomDeps['botRunner'],
      randomSeed: () => 'SEED',
      send: (c, m) => inbox.set(c, [...(inbox.get(c) ?? []), JSON.parse(JSON.stringify(m)) as ServerMessage]),
      close: () => undefined,
    };
    const room = new Room('🦊🍎🚀🎈', deps, publicRoom);
    room.makeWorld();
    const client = (id: string, at = 0) => {
      room.connect(id);
      const send = (m: ClientMessage | Record<string, unknown>) => room.receive(id, JSON.stringify(m));
      send({ type: 'hello', protocol: PROTOCOL_VERSION, token: `token-${id}-0123456789abcdef`, name: id, avatar: '🦊', invite: room.inviteKey ?? undefined });
      send({ type: 'world', on: true });
      send({ type: 'worldPose', packet: pose(at, 0) });
      const items = () => (inbox.get(id) ?? []).filter((m): m is Extract<ServerMessage, { type: 'worldItems' }> => m.type === 'worldItems');
      const me = () => room.snapshot().members.find((m: { name: string }) => m.name === id)!.id as string;
      return { send, items, me };
    };
    return { room, client, advance: (ms: number) => (time += ms), inbox };
  }
  const drop = (x = 1, z = 1) => ({ type: 'worldItemSpawn', items: [{ item: 'holz', count: 4, pos: [x, 5, z], src: 'mine' }] });

  it('meldet Erscheinen an alle, setzt Erbeuter und Kreis selbst und schickt Neuen den Stand', () => {
    const env = setup();
    const anna = env.client('anna');
    const ben = env.client('ben');
    anna.send(drop());
    const seen = ben.items().at(-1)!;
    expect(seen.appear).toHaveLength(1);
    expect(seen.appear![0]).toMatchObject({ item: 'holz', count: 4, ownerId: anna.me(), ownerGroup: 'raum', src: 'mine' });
    const cleo = env.client('cleo');
    expect(cleo.items()[0]).toMatchObject({ full: true });
    expect(cleo.items()[0].appear).toHaveLength(1);
  });

  it('hebt auf: Erbeuter sofort (nach der Sperre), Mitglied des Kreises nach 5 s, nur einmal, Wiederholung ohne Doppelbuchung', () => {
    const env = setup();
    const anna = env.client('anna');
    const ben = env.client('ben');
    anna.send(drop());
    const id = ben.items().at(-1)!.appear![0].id;
    env.advance(600);
    ben.send({ type: 'worldItemPickup', id, op: 'ben-eins' });
    expect(ben.items().at(-1)!.result).toMatchObject({ ok: false, why: 'notYours' });
    env.advance(5000);
    ben.send({ type: 'worldItemPickup', id, op: 'ben-zwei' });
    expect(ben.items().at(-1)!.result).toMatchObject({ ok: true, count: 4 });
    expect(anna.items().at(-1)!.gone).toEqual([{ id, why: 'picked', by: ben.me() }]);
    const before = anna.items().length;
    ben.send({ type: 'worldItemPickup', id, op: 'ben-zwei' });
    expect(ben.items().at(-1)!.result).toMatchObject({ ok: true, repeat: true });
    anna.send({ type: 'worldItemPickup', id, op: 'anna-eins' });
    expect(anna.items().at(-1)!.result).toMatchObject({ ok: false, why: 'gone' });
    expect(anna.items().length).toBe(before + 1); // nur die Antwort, keine zweite Meldung „weg“
  });

  it('weist zu weit entfernte Meldungen und Aufheber ab', () => {
    const env = setup();
    const anna = env.client('anna');
    const ben = env.client('ben', 30);
    anna.send(drop(40, 0)); // weiter als 12 Blöcke von Anna
    expect(ben.items()).toHaveLength(0);
    anna.send(drop(2, 0));
    const id = ben.items().at(-1)!.appear![0].id;
    env.advance(6000);
    ben.send({ type: 'worldItemPickup', id, op: 'ben-weit' });
    expect(ben.items().at(-1)!.result).toMatchObject({ ok: false, why: 'far' });
  });

  it('begrenzt die Rate der Meldungen', () => {
    const env = setup();
    const anna = env.client('anna');
    const ben = env.client('ben');
    for (let i = 0; i < 40; i++) anna.send({ type: 'worldItemSpawn', items: [{ item: `art${i}`, count: 1, pos: [1, 5, 1], src: 'mine' }] });
    expect(ben.items().flatMap((m) => m.appear ?? []).length).toBe(12);
  });

  it('lässt im öffentlichen Raum nichts Abgelegtes entstehen und Fremde erst spät aufheben', () => {
    const env = setup(true);
    const anna = env.client('anna');
    const ben = env.client('ben');
    anna.send({ type: 'worldItemSpawn', items: [{ item: 'holz', count: 1, pos: [1, 5, 1], src: 'drop' }] });
    expect(ben.items()).toHaveLength(0);
    anna.send(drop());
    const id = ben.items().at(-1)!.appear![0].id;
    expect(ben.items().at(-1)!.appear![0].ownerGroup).toBeNull();
    env.advance(60_000);
    ben.send({ type: 'worldItemPickup', id, op: 'ben-frueh' });
    expect(ben.items().at(-1)!.result).toMatchObject({ ok: false, why: 'notYours' });
    env.advance(300_000 - 30_000 - 60_000);
    ben.send({ type: 'worldItemPickup', id, op: 'ben-spaet' });
    expect(ben.items().at(-1)!.result).toMatchObject({ ok: true });
  });

  it('der Kreis gilt auch in öffentlichen Welten, wenn der Raum ihn kennt', () => {
    const env = setup(true);
    const anna = env.client('anna');
    const ben = env.client('ben');
    env.room.setWorldCircle(anna.me(), 'party1');
    env.room.setWorldCircle(ben.me(), 'party1');
    anna.send(drop());
    const id = ben.items().at(-1)!.appear![0].id;
    env.advance(5500);
    ben.send({ type: 'worldItemPickup', id, op: 'ben-party' });
    expect(ben.items().at(-1)!.result).toMatchObject({ ok: true });
  });

  it('lässt Verfall über den Wecker melden, ohne Takt', () => {
    const env = setup();
    const anna = env.client('anna');
    const ben = env.client('ben');
    anna.send(drop());
    const entry = ben.items().at(-1)!.appear![0] as WorldItem;
    expect(env.room.nextWakeup()).toBeLessThanOrEqual(entry.expiresAt);
    env.advance(300_001);
    env.room.tick();
    expect(ben.items().at(-1)!.gone).toEqual([{ id: entry.id, why: 'expired' }]);
  });

  it('ohne Welt-Teilnahme oder bei abgeschaltetem Schalter entsteht nichts', () => {
    const env = setup();
    const anna = env.client('anna');
    anna.send({ type: 'world', on: false });
    const ben = env.client('ben');
    anna.send(drop());
    expect(ben.items()).toHaveLength(0);
    const off = setup();
    (off.room as unknown as { deps: RoomDeps }).deps.worldItems = false;
    const a = off.client('anna');
    const b = off.client('ben');
    a.send(drop());
    expect(b.items()).toHaveLength(0);
  });
});
