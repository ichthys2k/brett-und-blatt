import { describe, expect, it } from 'vitest';
import { PROTOCOL_VERSION, Room, TRADE_DAILY_MAX, TradeBook, parseClientMessage, type ClientMessage, type RoomDeps, type ServerMessage, type TradeContext } from '../src';

/* Tauschfenster unter Freunden (Item-System C, #2041): Logik von `worldTrade.ts` und Anbindung im Raum. */

const lea = { id: 'lea', name: 'Lea' };
const ben = { id: 'ben', name: 'Ben' };
const ctx = (now = 1000, dist: number | null = 2): TradeContext => ({ now, present: () => true, nameOf: (id) => (id === 'ben' ? 'Ben' : 'Lea'), distance: () => dist });
let n = 0;
const op = () => `op${(n += 1)}xx`;

function open(book = new TradeBook()) {
  expect(book.act(op(), lea, { act: 'invite', to: 'ben' }, ctx()).result.ok).toBe(true);
  expect(book.act(op(), ben, { act: 'accept' }, ctx()).result.ok).toBe(true);
  return book;
}

describe('TradeBook: Einladung und Nähe', () => {
  it('lädt nur in der Nähe ein, nie sich selbst, nie bei laufendem Tausch', () => {
    const book = new TradeBook();
    expect(book.act(op(), lea, { act: 'invite', to: 'ben' }, ctx(1000, 6)).result).toMatchObject({ ok: false, why: 'far' });
    expect(book.act(op(), lea, { act: 'invite', to: 'lea' }, ctx()).result).toMatchObject({ ok: false, why: 'self' });
    expect(book.act(op(), lea, { act: 'invite', to: 'ben' }, ctx()).result.ok).toBe(true);
    expect(book.act(op(), lea, { act: 'invite', to: 'ben' }, ctx()).result).toMatchObject({ ok: false, why: 'busy' });
  });

  it('Ablehnen und Ablaufen beenden die Einladung', () => {
    const book = new TradeBook();
    book.act(op(), lea, { act: 'invite', to: 'ben' }, ctx());
    expect(book.act(op(), ben, { act: 'decline' }, ctx()).result.ok).toBe(true);
    expect(book.viewFor('lea', 1000).trade).toBeNull();
    book.act(op(), lea, { act: 'invite', to: 'ben' }, ctx());
    book.expire(1000 + 61_000);
    expect(book.viewFor('ben', 70_000).trade).toBeNull();
  });
});

describe('TradeBook: Ablage und Doppelbestätigung', () => {
  it('jede Änderung setzt beide Bestätigungen zurück', () => {
    const book = open();
    book.act(op(), lea, { act: 'offer', item: 'holz', count: 5 }, ctx());
    book.act(op(), ben, { act: 'offer', item: 'stein', count: 3 }, ctx());
    book.act(op(), lea, { act: 'confirm' }, ctx());
    expect(book.viewFor('lea', 0).trade).toMatchObject({ stage: 'edit', myReady: true });
    book.act(op(), ben, { act: 'offer', item: 'stein', count: 1 }, ctx());
    expect(book.viewFor('lea', 0).trade).toMatchObject({ stage: 'edit', myReady: false, theirReady: false });
  });

  it('bei zwei Bestätigungen kommt das Prüffenster ohne Änderungsmöglichkeit, dann tauscht der Server einmal', () => {
    const book = open();
    book.act(op(), lea, { act: 'offer', item: 'holz', count: 5 }, ctx());
    book.act(op(), ben, { act: 'offer', item: 'stein', count: 3 }, ctx());
    book.act(op(), lea, { act: 'confirm' }, ctx());
    book.act(op(), ben, { act: 'confirm' }, ctx());
    expect(book.viewFor('ben', 0).trade).toMatchObject({ stage: 'review', myFinal: false });
    expect(book.act(op(), lea, { act: 'offer', item: 'holz', count: 1 }, ctx()).result).toMatchObject({ ok: false, why: 'stage' });
    expect(book.act(op(), lea, { act: 'confirm' }, ctx()).grants).toHaveLength(0);
    const opId = op();
    const done = book.act(opId, ben, { act: 'confirm' }, ctx());
    expect(done.result).toMatchObject({ ok: true, done: true });
    expect(done.grants.map((g) => [g.memberId, g.grant.item, g.grant.count])).toEqual([
      ['ben', 'holz', 5],
      ['lea', 'stein', 3],
    ]);
    // Wiederholung bucht nichts doppelt, ein neuer Versuch trifft auf keinen Tausch.
    const again = book.act(opId, ben, { act: 'confirm' }, ctx());
    expect(again.result).toMatchObject({ ok: true, repeat: true });
    expect(again.grants).toHaveLength(0);
    expect(book.act(op(), ben, { act: 'confirm' }, ctx()).result).toMatchObject({ ok: false, why: 'noTrade' });
    expect(book.viewFor('lea', 0).log[0]).toMatchObject({ kind: 'done', gave: [{ item: 'holz', count: 5 }], got: [{ item: 'stein', count: 3 }] });
  });

  it('ohne Gegenangebot gibt es keinen Abschluss', () => {
    const book = open();
    book.act(op(), lea, { act: 'offer', item: 'holz', count: 5 }, ctx());
    expect(book.act(op(), lea, { act: 'confirm' }, ctx()).result).toMatchObject({ ok: false, why: 'empty' });
  });

  it('Zurücknehmen und Abbrechen geben jede Ablage als Anteil an den Einleger zurück; Quittung entfernt ihn', () => {
    const book = open();
    book.act(op(), lea, { act: 'offer', item: 'holz', count: 5 }, ctx());
    book.act(op(), ben, { act: 'offer', item: 'stein', count: 3 }, ctx());
    const w = book.act(op(), lea, { act: 'withdraw', item: 'holz', count: 2 }, ctx());
    expect(w.grants.map((g) => [g.memberId, g.grant.count])).toEqual([['lea', 2]]);
    const c = book.act(op(), ben, { act: 'cancel' }, ctx());
    const back = c.grants.map((g) => [g.memberId, g.grant.item, g.grant.count]);
    expect(back).toEqual([
      ['lea', 'holz', 3],
      ['ben', 'stein', 3],
    ]);
    expect(book.pendingGrants('lea')).toHaveLength(2);
    expect(book.ackGrant('ben', c.grants[1]!.grant.op)).toBe(true);
    expect(book.ackGrant('ben', c.grants[1]!.grant.op)).toBe(false);
    expect(book.viewFor('lea', 0).log[0]).toMatchObject({ kind: 'cancelled', got: [] });
  });

  it('Verlassen oder Verbindungsverlust beendet den Tausch, die Gegenseite bekommt das Ihre zurück', () => {
    const book = open();
    book.act(op(), lea, { act: 'offer', item: 'holz', count: 5 }, ctx());
    book.act(op(), ben, { act: 'offer', item: 'stein', count: 3 }, ctx());
    const out = book.abort('ben', 5000);
    expect(out.grants).toHaveLength(2);
    expect(book.pendingGrants('ben')).toHaveLength(1);
    const gone = open();
    gone.act(op(), lea, { act: 'offer', item: 'holz', count: 5 }, ctx());
    const removed = gone.removeMember('ben', 5000);
    expect(removed.grants.map((g) => g.memberId)).toEqual(['lea']);
  });

  it('Tageslimit: danach keine Einladung mehr', () => {
    const book = new TradeBook();
    for (let i = 0; i < TRADE_DAILY_MAX; i += 1) {
      open(book);
      book.act(op(), lea, { act: 'offer', item: 'holz', count: 1 }, ctx());
      book.act(op(), ben, { act: 'offer', item: 'stein', count: 1 }, ctx());
      for (const who of [lea, ben, lea, ben]) book.act(op(), who, { act: 'confirm' }, ctx());
    }
    expect(book.viewFor('lea', 1000).left).toBe(0);
    expect(book.act(op(), lea, { act: 'invite', to: 'ben' }, ctx()).result).toMatchObject({ ok: false, why: 'dayLimit' });
    expect(book.viewFor('lea', 1000 + 86_400_000).left).toBe(TRADE_DAILY_MAX);
  });

  it('Schnappschuss sichert laufende Ablagen als Anteile', () => {
    const book = open();
    book.act(op(), lea, { act: 'offer', item: 'holz', count: 5 }, ctx());
    const back = TradeBook.restore(JSON.parse(JSON.stringify(book.toJSON())));
    expect(back.pendingGrants('lea')).toMatchObject([{ item: 'holz', count: 5 }]);
    expect(back.open).toBe(0);
  });
});

describe('Protokoll', () => {
  it('prüft die Form, nie Freitext', () => {
    const p = (action: unknown) => parseClientMessage(JSON.stringify({ type: 'worldTrade', op: 'abcd1234', action }));
    expect(p({ act: 'offer', item: 'holz', count: 3 })).not.toBeNull();
    expect(p({ act: 'offer', item: 'Frei Text!', count: 3 })).toBeNull();
    expect(p({ act: 'offer', item: 'holz', count: 100 })).toBeNull();
    expect(p({ act: 'invite', to: 'x'.repeat(41) })).toBeNull();
    expect(p({ act: 'ack', grant: 'gabc' })).toBeNull();
    expect(p({ act: 'ack', grant: 'yabc' })).not.toBeNull();
    expect(p({ act: 'say', text: 'hallo' })).toBeNull();
  });
});

describe('Welt-Raum mit Tauschfenster', () => {
  const pose = (x: number, z: number) => `[0,${x},5,${z},0,0,0,0,0,0,1]`;
  function setup(opts: { publicRoom?: boolean; on?: boolean } = {}) {
    let time = 1_000_000;
    const inbox = new Map<string, ServerMessage[]>();
    const deps: RoomDeps = {
      now: () => time,
      findGame: () => undefined,
      botRunner: { run: async () => null } as unknown as RoomDeps['botRunner'],
      randomSeed: () => 'SEED',
      send: (c, m) => inbox.set(c, [...(inbox.get(c) ?? []), JSON.parse(JSON.stringify(m)) as ServerMessage]),
      close: () => undefined,
      worldTrade: opts.on !== false,
    };
    const room = new Room('🦊🍎🚀🎈', deps, opts.publicRoom === true);
    room.makeWorld();
    const client = (id: string, x = 0) => {
      room.connect(id);
      const send = (m: ClientMessage | Record<string, unknown>) => room.receive(id, JSON.stringify(m));
      send({ type: 'hello', protocol: PROTOCOL_VERSION, token: `token-${id}-0123456789abcdef`, name: id, avatar: '🦊', invite: room.inviteKey ?? undefined });
      send({ type: 'world', on: true });
      send({ type: 'worldPose', packet: pose(x, 0) });
      const msgs = () => (inbox.get(id) ?? []).filter((m): m is Extract<ServerMessage, { type: 'worldTrade' }> => m.type === 'worldTrade');
      const me = () => room.snapshot().members.find((m: { name: string }) => m.name === id)!.id as string;
      let k = 0;
      const act = (action: Record<string, unknown>) => send({ type: 'worldTrade', op: `${id}-op-${(k += 1)}x`, action });
      return { send, msgs, me, act };
    };
    return { room, client, inbox, advance: (ms: number) => (time += ms) };
  }

  it('Einladung, Annahme, Angebote und Abschluss laufen über den Raum', () => {
    const env = setup();
    const lea = env.client('lea');
    const ben = env.client('ben', 2);
    lea.act({ act: 'invite', to: ben.me() });
    expect(ben.msgs().at(-1)!.view!.trade).toMatchObject({ stage: 'invite', incoming: true });
    ben.act({ act: 'accept' });
    lea.act({ act: 'offer', item: 'holz', count: 4 });
    ben.act({ act: 'offer', item: 'stein', count: 2 });
    for (const c of [lea, ben, lea, ben]) c.act({ act: 'confirm' });
    const grantsBen = ben.msgs().flatMap((m) => m.grants ?? []);
    expect(grantsBen.map((g) => [g.item, g.count])).toEqual([['holz', 4]]);
    expect(lea.msgs().flatMap((m) => m.grants ?? []).map((g) => [g.item, g.count])).toEqual([['stein', 2]]);
    expect(lea.msgs().at(-1)!.view!.log[0]).toMatchObject({ kind: 'done' });
  });

  it('nur in der Nähe: zu weit weg gibt es keine Einladung, Weggehen bricht ab', () => {
    const env = setup();
    const lea = env.client('lea');
    const far = env.client('far', 30);
    lea.act({ act: 'invite', to: far.me() });
    expect(lea.msgs().at(-1)!.result).toMatchObject({ ok: false, why: 'far' });
    const ben = env.client('ben', 2);
    lea.act({ act: 'invite', to: ben.me() });
    ben.act({ act: 'accept' });
    lea.act({ act: 'offer', item: 'holz', count: 4 });
    env.advance(1000);
    ben.send({ type: 'worldPose', packet: pose(20, 0) });
    expect(lea.msgs().at(-1)!.view!.trade).toBeNull();
    expect(lea.msgs().flatMap((m) => m.grants ?? []).map((g) => [g.item, g.count])).toContainEqual(['holz', 4]);
  });

  it('nie in öffentlichen Welten und nie bei ausgeschaltetem Schalter', () => {
    for (const env of [setup({ publicRoom: true }), setup({ on: false })]) {
      const lea = env.client('lea');
      const ben = env.client('ben', 1);
      lea.act({ act: 'invite', to: ben.me() });
      expect(lea.msgs().at(-1)!.result).toMatchObject({ ok: false, why: 'off' });
      expect(ben.msgs().some((m) => m.view?.trade)).toBe(false);
    }
  });

  it('Verbindungsverlust beendet den Tausch und bietet die Ablage beim Wiedereintritt an', () => {
    const env = setup();
    const lea = env.client('lea');
    const ben = env.client('ben', 2);
    lea.act({ act: 'invite', to: ben.me() });
    ben.act({ act: 'accept' });
    lea.act({ act: 'offer', item: 'holz', count: 4 });
    env.room.disconnect('lea');
    expect(ben.msgs().at(-1)!.view!.trade).toBeNull();
    const snap = env.room.snapshot().worldState!.trade!;
    expect(snap.grants[lea.me()]![0]).toMatchObject({ item: 'holz', count: 4 });
  });
});
