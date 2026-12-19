import { describe, expect, it } from 'vitest';
import { PROTOCOL_VERSION, Room, worldEventAllowed, worldKisteContainer, type ClientMessage, type RoomDeps, type ServerMessage } from '../src';

/* Kisten als Blöcke in Welt-Räumen (3.C, #1843): Prüfung von Form, Plätzen und Stückzahl, Weltstand des Raums. */

const kisteState = (slots: unknown[], extra: Record<string, unknown> = {}) => ({
  containers: { kistenblock: { id: 'kistenblock', form: 'grid', slots, owner: { kind: 'world' }, authority: 'host', rev: 3 }, ...extra },
  seen: {},
  acks: {},
});
const neun = (n = 1, count = 1) => Array.from({ length: n }, () => ({ item: 'holz', count }));
const kiste = (by: string, state: unknown, pos: unknown = [4, 5, 6]) => JSON.stringify({ k: 'e', s: 1, p: { type: 'kiste', by, pos, sync: { state } } });
const zug = (by: string, pos: unknown = [4, 5, 6]) => JSON.stringify({ k: 'e', s: 1, p: { type: 'kiste-zug', by, pos, msg: { env: { seq: 1, by, base: {}, intent: { type: 'sort', container: 'kistenblock' } } } } });

describe('worldEventAllowed für Kisten als Blöcke', () => {
  it('nimmt den Stand nur von der Raumleitung an, mit höchstens 9 Plätzen und 99 je Platz', () => {
    expect(worldEventAllowed(kiste('host', kisteState(neun(9, 99))), 'host', 'host', true)).toBe(true);
    expect(worldEventAllowed(kiste('gast', kisteState(neun(2))), 'gast', 'host', true)).toBe(false);
    expect(worldEventAllowed(kiste('host', kisteState(neun(10))), 'host', 'host', true)).toBe(false);
    expect(worldEventAllowed(kiste('host', kisteState(neun(9, 100))), 'host', 'host', true)).toBe(false);
    expect(worldEventAllowed(kiste('host', kisteState(neun(2, 0))), 'host', 'host', true)).toBe(false);
    expect(worldEventAllowed(kiste('host', kisteState([{ item: 'Holz!', count: 1 }])), 'host', 'host', true)).toBe(false);
  });

  it('verlangt genau den einen Behälter der Kiste, einen gültigen Ort und den richtigen Absender', () => {
    expect(worldEventAllowed(kiste('host', kisteState(neun(1), { kiste: {} })), 'host', 'host', true)).toBe(false);
    expect(worldEventAllowed(kiste('host', { containers: {}, seen: {}, acks: {} }), 'host', 'host', true)).toBe(false);
    expect(worldEventAllowed(kiste('host', kisteState(neun(1)), [1, 2]), 'host', 'host', true)).toBe(false);
    expect(worldEventAllowed(kiste('host', kisteState(neun(1)), [9999, 2, 3]), 'host', 'host', true)).toBe(false);
    expect(worldEventAllowed(kiste('host', kisteState(neun(1)), [1, 99, 3]), 'host', 'host', true)).toBe(false);
    expect(worldEventAllowed(kiste('fremd', kisteState(neun(1))), 'host', 'host', true)).toBe(false);
  });

  it('der Zug eines Gasts geht nur gerichtet an die Raumleitung', () => {
    expect(worldEventAllowed(zug('gast'), 'gast', 'host', true, true)).toBe(true);
    expect(worldEventAllowed(zug('gast'), 'gast', 'host', true, false)).toBe(false);
    expect(worldEventAllowed(zug('fremd'), 'gast', 'host', true, true)).toBe(false);
    expect(worldEventAllowed(zug('gast', [1, 2]), 'gast', 'host', true, true)).toBe(false);
  });

  it('bereinigt den Behälter: auf neun Plätze aufgefüllt, ohne fremde Felder', () => {
    const c = worldKisteContainer(kisteState([{ item: 'holz', count: 5, state: { boese: 1 } }]));
    expect(c?.slots).toHaveLength(9);
    expect(c?.slots[0]).toEqual({ item: 'holz', count: 5 });
  });
});

describe('Welt-Raum hält die Kisten im Weltstand', () => {
  function setup() {
    const time = 1_000_000;
    const inbox = new Map<string, ServerMessage[]>();
    const deps: RoomDeps = {
      now: () => time,
      findGame: () => undefined,
      botRunner: { run: async () => null } as unknown as RoomDeps['botRunner'],
      randomSeed: () => 'SEED',
      send: (c, m) => inbox.set(c, [...(inbox.get(c) ?? []), JSON.parse(JSON.stringify(m)) as ServerMessage]),
      close: () => undefined,
    };
    const room = new Room('🦊🍎🚀🎈', deps, true);
    room.makeWorld();
    const client = (id: string) => {
      room.connect(id);
      const send = (m: ClientMessage | Record<string, unknown>) => room.receive(id, JSON.stringify(m));
      send({ type: 'hello', protocol: PROTOCOL_VERSION, token: `token-${id}-0123456789abcdef`, name: id, avatar: '🦊' });
      send({ type: 'world', on: true });
      const me = () => room.snapshot().members.find((m: { name: string }) => m.name === id)!.id as string;
      return { send, all: () => inbox.get(id) ?? [], me };
    };
    return { room, client, deps };
  }

  it('merkt sich den Stand der Raumleitung, lässt Gäste nichts behaupten und räumt leere Kisten ab', () => {
    const env = setup();
    const anna = env.client('anna');
    const ben = env.client('ben');
    anna.send({ type: 'worldEvent', payload: kiste(anna.me(), kisteState([{ item: 'holz', count: 5 }, null, { item: 'stein', count: 99 }])) });
    expect(Object.keys(env.room.snapshot().worldState?.kisten ?? {})).toEqual(['4,5,6']);
    expect(env.room.snapshot().worldState?.kisten?.['4,5,6']?.slots[2]).toEqual({ item: 'stein', count: 99 });
    // Ein Gast schickt einen Stand: wird nicht übernommen.
    ben.send({ type: 'worldEvent', payload: kiste(ben.me(), kisteState([{ item: 'erz', count: 99 }]), [7, 7, 7]) });
    expect(Object.keys(env.room.snapshot().worldState?.kisten ?? {})).toEqual(['4,5,6']);
    // Leer: Eintrag entfällt.
    anna.send({ type: 'worldEvent', payload: kiste(anna.me(), kisteState([null, null])) });
    expect(env.room.snapshot().worldState?.kisten).toBeUndefined();
  });

  it('übersteht Schlafenlegen und Aufwecken (Snapshot und restore)', () => {
    const env = setup();
    const anna = env.client('anna');
    anna.send({ type: 'worldEvent', payload: kiste(anna.me(), kisteState([{ item: 'holz', count: 5 }])) });
    const snap = JSON.parse(JSON.stringify(env.room.snapshot()));
    const again = Room.restore(snap, env.deps);
    expect(again.snapshot().worldState?.kisten?.['4,5,6']?.slots[0]).toEqual({ item: 'holz', count: 5 });
  });

  it('ein Neuer bekommt die Kisten im Namen der Raumleitung, wenn sie nicht da ist', () => {
    const env = setup();
    const anna = env.client('anna');
    anna.send({ type: 'worldEvent', payload: kiste(anna.me(), kisteState([{ item: 'holz', count: 5 }])) });
    anna.send({ type: 'worldEvent', payload: JSON.stringify({ k: 'e', s: 2, p: { type: 'setRights', by: anna.me(), allowGuestsBuild: true } }) });
    // Die Raumleitung ist weg (nur ihre Welt-Verbindung), Ben kommt: er bekommt die Kiste nachgeliefert.
    env.room.disconnect('anna');
    const ben = env.client('ben');
    const events = ben
      .all()
      .filter((m) => m.type === 'worldEvent')
      .map((m) => JSON.parse((m as { payload: string }).payload).p);
    const kisteEv = events.find((p) => p?.type === 'kiste');
    expect(env.room.snapshot().hostId).not.toBe(ben.me());
    expect(kisteEv?.pos).toEqual([4, 5, 6]);
    expect(kisteEv?.sync.state.containers.kistenblock.slots[0]).toEqual({ item: 'holz', count: 5 });
  });
});
