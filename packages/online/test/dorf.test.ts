/** Öffentliches Dorf (Etappe D1, #1837): Instanzwahl, Codes, Fantasienamen, Schutzregeln. */
import { describe, expect, it } from 'vitest';
import {
  TAVERN_REPORTER_MIN_MS,
  DORF_CAPACITY,
  DORF_CODES,
  DORF_COUNT,
  MAX_WORLD_MEMBERS,
  PROTOCOL_VERSION,
  Room,
  TAVERN_CODES,
  dorfFill,
  dorfInstances,
  dorfLabel,
  dorfNumber,
  isDorfCode,
  isTavernCode,
  pickDorf,
  type ClientMessage,
  type RoomDeps,
  type RoomMessage,
  type ServerMessage,
} from '../src';

describe('Dorf-Instanzen', () => {
  it('reservierte Codes: vier gleiche Emojis, getrennt von den Tavernen, Nummern ab 1', () => {
    expect(DORF_CODES).toHaveLength(DORF_COUNT);
    expect(new Set(DORF_CODES).size).toBe(DORF_COUNT);
    for (const code of DORF_CODES) {
      expect(isDorfCode(code)).toBe(true);
      expect(isTavernCode(code)).toBe(false);
    }
    for (const code of TAVERN_CODES) expect(isDorfCode(code)).toBe(false);
    expect(dorfNumber(DORF_CODES[0]!)).toBe(1);
    expect(dorfNumber(DORF_CODES[DORF_COUNT - 1]!)).toBe(DORF_COUNT);
    expect(dorfNumber('🦊🍎🚀🎈')).toBeNull();
  });

  it('Instanzwahl: leer → Dorf 1, voll → Dorf 2, Lücken zuerst, alles voll → null', () => {
    expect(pickDorf([])).toBe(1);
    expect(pickDorf([0, 0])).toBe(1);
    expect(pickDorf([5])).toBe(1);
    expect(pickDorf([DORF_CAPACITY - 1])).toBe(1);
    expect(pickDorf([DORF_CAPACITY])).toBe(2);
    expect(pickDorf([DORF_CAPACITY, 3])).toBe(2);
    // Lücke: Dorf 1 voll, Dorf 2 leer geworden, Dorf 3 voll
    expect(pickDorf([DORF_CAPACITY, 0, DORF_CAPACITY])).toBe(2);
    expect(pickDorf([DORF_CAPACITY, DORF_CAPACITY, 7])).toBe(3);
    expect(pickDorf(Array(DORF_COUNT).fill(DORF_CAPACITY))).toBeNull();
    expect(pickDorf([10, 10], 10)).toBe(3);
  });

  it('Füllstand als Text und Liste', () => {
    expect(dorfLabel(2)).toBe('Dorf 2');
    expect(dorfFill({ number: 1, count: 12, capacity: DORF_CAPACITY })).toBe('Dorf 1 · 12/32');
    const all = dorfInstances([12, 32]);
    expect(all).toHaveLength(DORF_COUNT);
    expect(all[0]).toMatchObject({ number: 1, count: 12, capacity: DORF_CAPACITY, code: DORF_CODES[0] });
    expect(all[2]!.count).toBe(0);
  });

  it('der Richtwert liegt unter der Welt-Obergrenze', () => {
    expect(DORF_CAPACITY).toBeLessThanOrEqual(MAX_WORLD_MEMBERS);
  });
});

function setup(kind: 'dorf' | 'table' | 'plain' = 'dorf') {
  let time = 1_000_000;
  const inbox = new Map<string, ServerMessage[]>();
  const closed = new Set<string>();
  const deps: RoomDeps = {
    now: () => time,
    findGame: () => undefined,
    botRunner: { run: async () => null } as unknown as RoomDeps['botRunner'],
    randomSeed: () => 'SEED',
    send: (c, m) => inbox.set(c, [...(inbox.get(c) ?? []), JSON.parse(JSON.stringify(m)) as ServerMessage]),
    close: (c) => closed.add(c),
  };
  const room = new Room(DORF_CODES[0]!, deps, true);
  if (kind === 'dorf') room.makeDorf();
  if (kind === 'table') room.makeTable();
  const client = (id: string, avatar = '🦊', name = `Echter Name ${id}`) => {
    room.connect(id);
    const c = {
      send: (m: ClientMessage | Record<string, unknown>) => room.receive(id, JSON.stringify(m)),
      hello: () => c.send({ type: 'hello', protocol: PROTOCOL_VERSION, token: `token-${id}-0123456789abcdef`, name, avatar }),
      room: () => [...(inbox.get(id) ?? [])].reverse().find((m) => m.type === 'room') as RoomMessage,
      errors: () => (inbox.get(id) ?? []).filter((m) => m.type === 'error'),
      me: () => (inbox.get(id) ?? []).find((m) => m.type === 'welcome') as { you: string },
    };
    return c;
  };
  return { room, client, closed, inbox, advance: (ms: number) => (time += ms) };
}

describe('Öffentliches Dorf (Raum)', () => {
  it('Fantasienamen aus Tier und Zahl, öffentlich, Welt-Raum, keine Sprache', () => {
    const env = setup();
    const a = env.client('a', '🦊', 'Anna Müller');
    a.hello();
    const view = a.room();
    expect(view.members[0]!.name).toMatch(/^Fuchs \d+$/);
    expect(view.members[0]!.name).not.toContain('Anna');
    expect(view.dorf).toBe(true);
    expect(view.tavern).toBeUndefined();
    expect(view.world).toBe(true);
    expect(view.voiceOff).toBe('public');
    expect(view.knocks).toBeUndefined();
    a.send({ type: 'setName', name: 'Anna', avatar: '🐻' });
    expect(a.room().members[0]!.name).toMatch(/^Bär \d+$/);
  });

  it('niemand hat Rechte über Fremde; Leitungsnachrichten werden abgelehnt', () => {
    const env = setup();
    const a = env.client('a');
    const b = env.client('b');
    a.hello();
    b.hello();
    const bId = b.me().you;
    for (const m of [
      { type: 'kick', memberId: bId },
      { type: 'renameMember', memberId: bId, name: 'X', avatar: '🐶' },
      { type: 'setNamesLocked', locked: true },
      { type: 'setPublic', isPublic: false },
      { type: 'gather' },
    ]) a.send(m);
    expect(a.room().members).toHaveLength(2);
    expect(a.room().lobby.isPublic).toBe(true);
    expect(a.errors().length).toBeGreaterThanOrEqual(5);
  });

  it('höchstens 32 Personen je Instanz', () => {
    const env = setup();
    for (let i = 0; i < DORF_CAPACITY; i += 1) env.client(`p${i}`).hello();
    const extra = env.client('zu-viel');
    extra.hello();
    expect(env.closed.has('zu-viel')).toBe(true);
    expect(env.room.presentCount()).toBe(DORF_CAPACITY);
  });

  it('zwei Meldende blenden eine Person aus; ein einzelner Melder nicht', () => {
    const env = setup();
    const [a, b, c] = ['a', 'b', 'c'].map((id) => env.client(id));
    a!.hello();
    b!.hello();
    c!.hello();
    const target = c!.me().you;
    env.advance(TAVERN_REPORTER_MIN_MS);
    a!.send({ type: 'reportMember', member: target });
    expect(a!.room().members.find((m) => m.id === target)?.hiddenUntil).toBeUndefined();
    b!.send({ type: 'reportMember', member: target });
    expect(a!.room().members.find((m) => m.id === target)?.hiddenUntil).toBeGreaterThan(0);
  });

  it('Snapshot behält das Dorf bei, ein normaler Raum bleibt ohne', () => {
    const env = setup();
    env.client('a').hello();
    const snapshot = env.room.snapshot();
    expect(snapshot.dorf).toBe(true);
    expect(snapshot.world).toBe(true);
    const restored = Room.restore(JSON.parse(JSON.stringify(snapshot)), {
      now: () => 1_000_000,
      findGame: () => undefined,
      botRunner: { run: async () => null } as unknown as RoomDeps['botRunner'],
      randomSeed: () => 'SEED',
      send: () => {},
      close: () => {},
    });
    expect(restored.isDorf()).toBe(true);
    const plain = new Room('🦊🍎🚀🎈', { now: () => 0, findGame: () => undefined, botRunner: { run: async () => null } as unknown as RoomDeps['botRunner'], randomSeed: () => 'S', send: () => {}, close: () => {} }, false);
    expect(plain.isDorf()).toBe(false);
    expect(plain.snapshot().dorf).toBeUndefined();
  });
});

describe('Tisch-Raum am Dorf (D2 #1896)', () => {
  it('ist ein gewöhnlicher öffentlicher Spielraum mit Fantasienamen', () => {
    const env = setup('table');
    const a = env.client('a', '🦊', 'Anna Müller');
    a.hello();
    const view = a.room();
    expect(view.members[0]!.name).toMatch(/^Fuchs \d+$/);
    expect(view.members[0]!.name).not.toContain('Anna');
    expect(view.dorf).toBeUndefined();
    expect(view.world).toBeUndefined();
    expect(view.lobby.isPublic).toBe(true);
    // Die erste Person leitet den Raum (Spiel wählen, Bots, Start), darf aber niemanden umbenennen oder den Raum schließen.
    expect(view.hostId).toBe(view.members[0]!.id);
    const b = env.client('b', '🐻', 'Bernd');
    b.hello();
    a.send({ type: 'renameMember', memberId: b.room().members[1]!.id, name: 'Frei Erfunden' });
    expect(a.errors().length).toBeGreaterThan(0);
    expect(b.room().members[1]!.name).toMatch(/^Bär \d+$/);
    a.send({ type: 'setPublic', isPublic: false });
    expect(a.room().lobby.isPublic).toBe(true);
  });

  it('bleibt beim Speichern erhalten; ein privater Raum wird nie zum Tisch-Raum', () => {
    const env = setup('table');
    env.client('a').hello();
    expect(env.room.snapshot().table).toBe(true);
    const plain = setup('plain');
    plain.client('a', '🦊', 'Anna').hello();
    expect(plain.room.snapshot().table).toBeUndefined();
    const priv = new Room('PRIV', { now: () => 0, findGame: () => undefined, botRunner: { run: async () => null } as unknown as RoomDeps['botRunner'], randomSeed: () => 's', send: () => {}, close: () => {} }, false);
    priv.makeTable();
    expect(priv.snapshot().table).toBeUndefined();
  });
});
