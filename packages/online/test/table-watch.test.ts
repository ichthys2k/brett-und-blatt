/** Zuschauen am Tisch in Mutschelbach: Grenze der Tisch-Bildschirme und Eintrag laufender Tischrunden im Verzeichnis. */
import { gameModule as ticTacToe } from '@brett-und-blatt/game-tic-tac-toe';
import { describe, expect, it } from 'vitest';
import { MAX_DISPLAYS, MAX_TABLE_DISPLAYS, MAX_TABLE_ROUNDS, OpenRoomDirectory, PROTOCOL_VERSION, ROOM_EMOJIS, Room, listingNeedsSync, parseTableSeat, type ClientMessage, type RoomDeps, type ServerMessage } from '../src';

function setup(kind: 'table' | 'plain' | 'private') {
  const inbox = new Map<string, ServerMessage[]>();
  const deps: RoomDeps = {
    now: () => 1_000_000,
    findGame: (id) => (id === 'tic-tac-toe' ? (ticTacToe as never) : undefined),
    botRunner: { run: async () => null } as unknown as RoomDeps['botRunner'],
    randomSeed: () => 'SEED',
    send: (c, m) => inbox.set(c, [...(inbox.get(c) ?? []), JSON.parse(JSON.stringify(m)) as ServerMessage]),
    close: () => undefined,
  };
  const room = new Room('TISCH', deps, kind !== 'private');
  if (kind === 'table') room.makeTable();
  const client = (id: string) => {
    room.connect(id);
    const send = (m: ClientMessage | Record<string, unknown>) => room.receive(id, JSON.stringify(m));
    return {
      send,
      hello: () => send({ type: 'hello', protocol: PROTOCOL_VERSION, token: `token-${id}-0123456789abcdef`, name: `Name ${id}`, avatar: '🦊', invite: room.inviteKey ?? undefined }),
      display: () => send({ type: 'display', protocol: PROTOCOL_VERSION, invite: room.inviteKey ?? undefined }),
      errors: () => (inbox.get(id) ?? []).filter((m) => m.type === 'error') as Array<{ code: string }>,
      last: (type: string) => [...(inbox.get(id) ?? [])].reverse().find((m) => m.type === type),
    };
  };
  const play = () => {
    const a = client('a');
    const b = client('b');
    a.hello();
    b.hello();
    a.send({ type: 'setGame', gameId: 'tic-tac-toe' });
    a.send({ type: 'takeSeat', index: 0 });
    b.send({ type: 'takeSeat', index: 1 });
    a.send({ type: 'start' });
    return { a, b };
  };
  return { room, deps, client, play };
}

describe('Zuschauen am Tisch', () => {
  it('nennt das Spiel nur für Tische, die für eine Klasse geöffnet wurden', () => {
    for (const forClass of [true, false]) {
      const env = setup('private');
      if (forClass) env.room.makeClassTable();
      env.play();
      expect(env.room.classTableGame()).toBe(forClass ? 'tic-tac-toe' : null);
    }
  });

  it('öffentliche Tischrunden lassen 64 Tisch-Bildschirme zu, andere Räume nur 3', () => {
    expect(MAX_TABLE_DISPLAYS).toBe(64);
    expect(MAX_DISPLAYS).toBe(3);
    for (const [kind, limit] of [['table', 64], ['plain', 3], ['private', 3]] as const) {
      const env = setup(kind);
      env.play();
      const screens = Array.from({ length: limit + 1 }, (_, i) => env.client(`tv${i}`));
      for (const s of screens) s.display();
      expect(screens.slice(0, limit).every((s) => s.errors().length === 0), kind).toBe(true);
      expect(screens[limit]!.errors().map((e) => e.code), kind).toEqual(['roomFull']);
    }
  });

  it('eine laufende öffentliche Tischrunde steht als „läuft“ im Verzeichnis, auch mit fester Spielerzahl', () => {
    const env = setup('table');
    expect(env.room.publicListing()).toBeNull();
    env.play();
    expect(env.room.publicListing()).toMatchObject({ gameId: 'tic-tac-toe', running: true, filledSeats: 2, totalSeats: 2 });
  });

  it('eine gewöhnliche oder private Runde mit fester Spielerzahl bleibt unsichtbar', () => {
    const plain = setup('plain');
    plain.play();
    expect(plain.room.publicListing()).toBeNull();
    const priv = setup('private');
    priv.play();
    expect(priv.room.publicListing()).toBeNull();
  });

  it('der Tisch-Bildschirm sieht die Sicht der Zuschauer', () => {
    const env = setup('table');
    const { a } = env.play();
    const tv = env.client('tv');
    tv.display();
    const game = tv.last('game') as { yourSeat: number | null; legalMoves: unknown[] };
    expect(game.yourSeat).toBeNull();
    expect(game.legalMoves).toEqual([]);
    void a;
  });
});

describe('Runde an einem Tisch der Stadt', () => {
  const at = { stadt: 2, ort: 'tisch-brett-1' };
  const code = ROOM_EMOJIS.slice(0, 4).join('');

  it('prüft Stadt und Ort-Kennung', () => {
    expect(parseTableSeat({ ...at, extra: 1 })).toEqual(at);
    for (const bad of [null, {}, { stadt: 0, ort: at.ort }, { stadt: 8, ort: at.ort }, { stadt: 1.5, ort: at.ort }, { stadt: 1, ort: 'tisch-brett-12' }, { stadt: 1, ort: 'portal-brett-1' }]) expect(parseTableSeat(bad)).toBeNull();
  });

  it('steht mit Tisch im Verzeichnis, auch nach dem Aufwachen', () => {
    const env = setup('table');
    env.room.makeTable(at);
    env.play();
    const listing = env.room.publicListing()!;
    expect(listing.table).toEqual(at);
    const directory = new OpenRoomDirectory();
    directory.update(listing);
    expect(directory.list()[0]!.table).toEqual(at);
    expect(listingNeedsSync({ ...listing, table: { ...at, ort: 'tisch-brett-2' } }, listing)).toBe(true);
    const restored = Room.restore(JSON.parse(JSON.stringify(env.room.snapshot())), env.deps);
    restored.connect('neu');
    restored.receive('neu', JSON.stringify({ type: 'hello', protocol: PROTOCOL_VERSION, token: 'token-a-0123456789abcdef', name: 'Name a', avatar: '🦊' }));
    expect(restored.publicListing()?.table).toEqual(at);
  });

  it('merkt sich in der Klassenstadt die Runde je Tisch und speichert sie', () => {
    const env = setup('private');
    env.room.makeKlassenstadt();
    const a = env.client('a');
    a.hello();
    const tables = () => (a.last('room') as { tables?: Record<string, unknown> }).tables;
    a.send({ type: 'tableRound', ort: at.ort, code, gameId: 'tic-tac-toe' });
    expect(tables()).toEqual({ [at.ort]: { code, gameId: 'tic-tac-toe' } });
    expect(env.room.publicListing()).toBeNull();
    expect(Room.restore(JSON.parse(JSON.stringify(env.room.snapshot())), env.deps).snapshot().tables).toEqual(tables());
    a.send({ type: 'tableRound', ort: 'tisch-brett-2', code, gameId: 'gibt-es-nicht' });
    expect(a.errors().at(-1)?.code).toBe('notAllowed');
    a.send({ type: 'tableRound', ort: 'tisch-brett-2', code: 'ABCD', gameId: 'tic-tac-toe' });
    expect(a.errors().at(-1)?.code).toBe('badMessage');
    a.send({ type: 'tableRound', ort: at.ort, code: null });
    expect(tables()).toBeUndefined();
  });

  it('merkt sich höchstens 16 Tische; Bildschirme dürfen nichts melden', () => {
    const env = setup('private');
    env.room.makeKlassenstadt();
    const a = env.client('a');
    a.hello();
    for (let i = 0; i <= MAX_TABLE_ROUNDS; i++) a.send({ type: 'tableRound', ort: `tisch-${'abcdefghijklmnopq'[i]}-1`, code, gameId: 'tic-tac-toe' });
    expect(Object.keys(env.room.snapshot().tables!)).toHaveLength(MAX_TABLE_ROUNDS);
    expect(a.errors().map((e) => e.code)).toEqual(['notAllowed']);
    const tv = env.client('tv');
    tv.display();
    tv.send({ type: 'tableRound', ort: 'tisch-a-1', code: null });
    expect(tv.errors().map((e) => e.code)).toEqual(['notAllowed']);
    expect(env.room.snapshot().tables!['tisch-a-1']).toBeDefined();
  });

  it('lehnt die Meldung außerhalb der Klassenstadt ab', () => {
    for (const kind of ['table', 'plain', 'private'] as const) {
      const env = setup(kind);
      const a = env.client('a');
      a.hello();
      a.send({ type: 'tableRound', ort: at.ort, code, gameId: 'tic-tac-toe' });
      expect(a.errors().map((e) => e.code), kind).toEqual(['notAllowed']);
      expect(env.room.snapshot().tables).toBeUndefined();
    }
  });
});
