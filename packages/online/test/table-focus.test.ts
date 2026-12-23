import { inlineBotRunner, type AnyGameModule } from '@brett-und-blatt/engine';
import { gameModule as ticTacToe } from '@brett-und-blatt/game-tic-tac-toe';
import { describe, expect, it, vi } from 'vitest';
import { PROTOCOL_VERSION, Room, parseClientMessage, type ClientMessage, type RoomDeps, type ServerMessage } from '../src';

const modules = new Map<string, AnyGameModule>([[ticTacToe.info.id, ticTacToe]]);

/** Anna und Ben spielen, Zoe sieht zu. */
function table() {
  let time = 1_000_000;
  const inbox = new Map<string, ServerMessage[]>();
  const changed = vi.fn();
  const deps: RoomDeps = {
    now: () => time,
    findGame: (id) => modules.get(id),
    listGames: () => [...modules.values()],
    random: () => 0,
    randomSeed: () => 'ZEIGER',
    botRunner: inlineBotRunner([...modules.values()], { timeBudgetMs: 5 }),
    send: (connection, message) => inbox.set(connection, [...(inbox.get(connection) ?? []), JSON.parse(JSON.stringify(message)) as ServerMessage]),
    close: () => {},
    changed,
  };
  const room = new Room('🦊🍎🚀🎈', deps);
  const client = (connection: string) => {
    room.connect(connection);
    const c = {
      send: (message: ClientMessage) => room.receive(connection, JSON.stringify(message)),
      hello: () => c.send({ type: 'hello', protocol: PROTOCOL_VERSION, token: `token-${connection}-0123456789`, name: connection, avatar: '🦊' }),
      pointers: () => (inbox.get(connection) ?? []).filter((m) => m.type === 'tableFocus'),
      errors: () => (inbox.get(connection) ?? []).filter((m) => m.type === 'error'),
    };
    c.hello();
    return c;
  };
  const anna = client('anna');
  const ben = client('ben');
  const zoe = client('zoe');
  anna.send({ type: 'setPublic', isPublic: false });
  anna.send({ type: 'setGame', gameId: 'tic-tac-toe' });
  anna.send({ type: 'takeSeat', index: 0 });
  ben.send({ type: 'takeSeat', index: 1 });
  return { anna, ben, zoe, changed, advance: (ms: number) => (time += ms) };
}

const point = (zone: string | null, at: number | null): ClientMessage => ({ type: 'tableFocus', zone, at });

describe('Zeiger am Spieltisch (tableFocus)', () => {
  it('bleibt in öffentlichen Räumen aus', () => {
    const { anna, ben, advance } = table();
    anna.send({ type: 'setPublic', isPublic: true });
    anna.send({ type: 'start' });
    advance(1000);
    anna.send(point('brett', 4));
    expect(ben.pointers()).toEqual([]);
  });
  it('prüft Zone und Stelle', () => {
    expect(parseClientMessage('{"type":"tableFocus","zone":"brett","at":4}')).toEqual({ type: 'tableFocus', zone: 'brett', at: 4 });
    expect(parseClientMessage('{"type":"tableFocus","zone":null,"at":7}')).toEqual({ type: 'tableFocus', zone: null, at: null });
    expect(parseClientMessage('{"type":"tableFocus","zone":"hand","at":3}')).toEqual({ type: 'tableFocus', zone: 'hand', at: null });
    for (const bad of ['{"zone":"Brett","at":1}', '{"zone":"a b","at":1}', `{"zone":"${'a'.repeat(33)}","at":1}`, '{"zone":"brett","at":-1}', '{"zone":"brett","at":1000}', '{"zone":"brett","at":1.5}', '{"zone":"brett"}', '{"at":1}'])
      expect(parseClientMessage(JSON.stringify({ type: 'tableFocus', ...JSON.parse(bad) }))).toBeNull();
  });

  it('reicht nur in der laufenden Partie an die anderen weiter, ohne zu speichern', () => {
    const t = table();
    t.anna.send(point('brett', 4));
    expect(t.ben.pointers()).toEqual([]);
    t.anna.send({ type: 'start' });
    t.changed.mockClear();
    t.anna.send(point('brett', 4));
    expect(t.ben.pointers()).toEqual([{ type: 'tableFocus', seat: 0, zone: 'brett', at: 4 }]);
    expect(t.zoe.pointers()).toEqual(t.ben.pointers());
    expect(t.anna.pointers()).toEqual([]);
    expect(t.changed).not.toHaveBeenCalled();
  });

  it('nimmt der Hand die Stelle', () => {
    const t = table();
    t.anna.send({ type: 'start' });
    t.ben.send(point('hand', 5));
    expect(t.anna.pointers()).toEqual([{ type: 'tableFocus', seat: 1, zone: 'hand', at: null }]);
  });

  it('übergeht Zuschauende still', () => {
    const t = table();
    t.anna.send({ type: 'start' });
    t.zoe.send(point('brett', 1));
    expect(t.anna.pointers()).toEqual([]);
    expect(t.zoe.errors()).toEqual([]);
  });

  it('bremst auf 8 je Sekunde und Person', () => {
    const t = table();
    t.anna.send({ type: 'start' });
    for (let i = 0; i < 20; i++) t.anna.send(point('brett', i % 9));
    expect(t.ben.pointers()).toHaveLength(8);
    t.advance(1000);
    for (let i = 0; i < 20; i++) t.anna.send(point('brett', i % 9));
    expect(t.ben.pointers()).toHaveLength(16);
  });
});
