/** Der Raum bleibt benutzbar, auch wenn ein Regelwerk bei einem Zug, einer Sicht oder dem Aufbau wirft. */
import { inlineBotRunner, type AnyGameModule, type GameModule } from '@brett-und-blatt/engine';
import { gameModule as ticTacToe } from '@brett-und-blatt/game-tic-tac-toe';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PROTOCOL_VERSION, Room, STRANGERS_AWAY_MS, type ClientMessage, type GameMessage, type RoomDeps, type RoomMessage, type ServerMessage } from '../src';

type State = { turn: number; count: number; poison: boolean; note: string };
type Move = 'ok' | 'throwApply' | 'poison' | { note: string };

/** Reihum zählen; einzelne Züge lassen die Regeln oder die Sicht werfen. */
const fragile: GameModule<State, Move> = {
  info: { ...ticTacToe.info, id: 'wackelig', name: 'Wackelig', players: { min: 2, max: 2 } },
  options: [{ id: 'aufbau', label: 'Aufbau', choices: [{ value: 'gut', label: 'Gut' }, { value: 'kaputt', label: 'Kaputt' }], default: 'gut' }],
  timePresets: ticTacToe.timePresets,
  setup: (_seats, opts) => {
    if (opts.aufbau === 'kaputt') throw new Error('Aufbau nicht möglich');
    return { turn: 0, count: 0, poison: false, note: '' };
  },
  currentPlayers: (state) => (state.count >= 50 ? [] : [state.turn]),
  legalMoves: (state, actor) => (actor === state.turn ? (['ok', 'throwApply', 'poison'] as Move[]) : []),
  isLegal: (state, actor) => actor === state.turn,
  applyMove: (state, _actor, move) => {
    if (move === 'throwApply') throw new RangeError('Regel wirft');
    const next = { ...state, turn: 1 - state.turn, count: state.count + 1 };
    if (move === 'poison') return { state: { ...next, poison: true }, events: [] };
    if (typeof move === 'object') return { state: { ...next, note: move.note }, events: [] };
    return { state: next, events: [] };
  },
  playerView: (state) => {
    if (state.poison) throw new Error('Sicht wirft');
    return state;
  },
  result: (state) => (state.count >= 50 ? { kind: 'draw' } : null),
  bots: ticTacToe.bots as unknown as GameModule<State, Move>['bots'],
};

const modules = new Map<string, AnyGameModule>([[fragile.info.id, fragile as AnyGameModule]]);

function setup() {
  const inbox = new Map<string, ServerMessage[]>();
  let saves = 0;
  let time = 1_000_000;
  const deps: RoomDeps = {
    now: () => time,
    findGame: (id) => modules.get(id),
    botRunner: inlineBotRunner([...modules.values()], { timeBudgetMs: 5 }),
    randomSeed: () => 'STARTWERT',
    send: (connection, message) => inbox.set(connection, [...(inbox.get(connection) ?? []), JSON.parse(JSON.stringify(message)) as ServerMessage]),
    close: () => {},
    changed: () => void saves++,
  };
  let room = new Room('🦊🍎🚀🎈', deps, false);
  const client = (connection: string, token = `token-${connection}-0123456789`) => {
    room.connect(connection);
    const c = {
      send: (message: ClientMessage | Record<string, unknown>) => room.receive(connection, JSON.stringify(message)),
      hello: () => c.send({ type: 'hello', protocol: PROTOCOL_VERSION, token, name: connection, avatar: '🦊', invite: room.inviteKey ?? undefined }),
      all: () => inbox.get(connection) ?? [],
      last: <T extends ServerMessage['type']>(type: T) => [...c.all()].reverse().find((m) => m.type === type) as Extract<ServerMessage, { type: T }> | undefined,
      game: () => c.last('game') as GameMessage,
      room: () => c.last('room') as RoomMessage,
      clear: () => inbox.set(connection, []),
    };
    return c;
  };
  const start = () => {
    const anna = client('anna');
    const ben = client('ben');
    anna.hello();
    ben.hello();
    anna.send({ type: 'setGame', gameId: 'wackelig' });
    anna.send({ type: 'takeSeat', index: 0 });
    ben.send({ type: 'takeSeat', index: 1 });
    anna.send({ type: 'start' });
    return [anna, ben] as const;
  };
  return {
    deps,
    get room() {
      return room;
    },
    replaceRoom: (next: Room) => (room = next),
    client,
    start,
    saves: () => saves,
    advance: (ms: number) => void (time += ms),
  };
}

describe('Fehler im Regelwerk halten den Raum nicht an', () => {
  beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => {}));
  afterEach(() => void vi.restoreAllMocks());

  it('ein Zug, bei dem die Regeln werfen, wird abgelehnt; der Stand bleibt und die Partie geht weiter', () => {
    const env = setup();
    const [anna, ben] = env.start();
    const before = anna.game();
    anna.clear();
    expect(() => anna.send({ type: 'move', version: before.version, move: 'throwApply' })).not.toThrow();
    expect(anna.last('error')?.code).toBe('illegalMove');
    expect(anna.last('game')).toBeUndefined();
    expect(console.error).toHaveBeenCalled();
    // Dieselbe Person darf weiter ziehen, danach die andere.
    anna.send({ type: 'move', version: before.version, move: 'ok' });
    expect((ben.game().view as State).count).toBe(1);
    ben.send({ type: 'move', version: ben.game().version, move: 'ok' });
    expect((anna.game().view as State).count).toBe(2);
  });

  it('ein Zug, nach dem sich die Sichten nicht mehr bauen lassen, gilt als nicht geschehen', () => {
    const env = setup();
    const [anna, ben] = env.start();
    anna.send({ type: 'move', version: anna.game().version, move: 'ok' });
    const version = ben.game().version;
    ben.clear();
    anna.clear();
    expect(() => ben.send({ type: 'move', version, move: 'poison' })).not.toThrow();
    expect(ben.last('error')?.code).toBe('illegalMove');
    // Beide sehen wieder den Stand davor, mit höherer Version, und Ben ist weiter am Zug.
    for (const c of [anna, ben]) {
      expect((c.game().view as State).count).toBe(1);
      expect(c.game().current).toEqual([1]);
      expect(c.game().version).toBeGreaterThan(version);
      expect(c.room().phase).toBe('playing');
    }
    ben.send({ type: 'move', version: ben.game().version, move: 'ok' });
    expect((anna.game().view as State).count).toBe(2);
    // Auch nach dem Speichern und Wiederherstellen steht der gute Stand da.
    const restored = Room.restore(JSON.parse(JSON.stringify(env.room.snapshot())), env.deps);
    env.replaceRoom(restored);
    const again = env.client('anna-2', 'token-anna-0123456789');
    again.hello();
    expect((again.game().view as State).count).toBe(2);
  });

  it('ein gespeicherter Stand, dessen Sicht wirft, führt beim Anmelden zurück in die Lobby', () => {
    const env = setup();
    const [anna] = env.start();
    anna.send({ type: 'move', version: anna.game().version, move: 'ok' });
    // Ein Stand, wie er vor der Absicherung gespeichert worden sein kann: Der letzte Zug macht die Sicht unbaubar.
    const snapshot = JSON.parse(JSON.stringify(env.room.snapshot()));
    snapshot.game.session.log.push({ actor: 1, move: 'poison', cause: 'player' });
    const restored = Room.restore(snapshot, env.deps);
    env.replaceRoom(restored);
    const again = env.client('anna-2', 'token-anna-0123456789');
    expect(() => again.hello()).not.toThrow();
    expect(again.last('welcome')).toBeDefined();
    expect(again.room().phase).toBe('lobby');
    expect(again.last('game')).toBeUndefined();
    // Der Raum ist benutzbar: Eine neue Partie lässt sich starten.
    const ben = env.client('ben-2', 'token-ben-0123456789');
    ben.hello();
    again.send({ type: 'start' });
    expect(again.room().phase).toBe('playing');
    expect((again.game().view as State).count).toBe(0);
    expect(() => restored.tick()).not.toThrow();
    expect(() => restored.nextWakeup()).not.toThrow();
  });

  it('wirft der Aufbau, bleibt der Raum in der Lobby', () => {
    const env = setup();
    const anna = env.client('anna');
    const ben = env.client('ben');
    anna.hello();
    ben.hello();
    anna.send({ type: 'setGame', gameId: 'wackelig' });
    anna.send({ type: 'setOption', id: 'aufbau', value: 'kaputt' });
    anna.send({ type: 'takeSeat', index: 0 });
    ben.send({ type: 'takeSeat', index: 1 });
    expect(() => anna.send({ type: 'start' })).not.toThrow();
    expect(anna.last('error')?.code).toBe('notAllowed');
    expect(anna.room().phase).toBe('lobby');
    anna.send({ type: 'setOption', id: 'aufbau', value: 'gut' });
    anna.send({ type: 'start' });
    expect(anna.room().phase).toBe('playing');
  });

  it('eine Zeichnung im Text, die sich nicht beschreiben lässt, hält die Spielnachricht nicht auf', () => {
    const env = setup();
    const [anna, ben] = env.start();
    expect(() => anna.send({ type: 'move', version: anna.game().version, move: { note: 'figur:kadenz(60)' } })).not.toThrow();
    expect((ben.game().view as State).note).toBe('figur:kadenz(60)');
    expect((ben.game().view as State).count).toBe(1);
    expect(anna.last('error')).toBeUndefined();
  });
});

describe('Getrennte Mitglieder', () => {
  it('öffentliche Welt: wer getrennt ist und keinen Platz hat, geht nach kurzer Zeit', () => {
    const env = setup();
    const room = new Room('🦊🍎🚀🎈', env.deps, true);
    room.makeWorld();
    env.replaceRoom(room);
    const anna = env.client('anna');
    const ben = env.client('ben');
    anna.hello();
    ben.hello();
    room.disconnect('ben');
    expect(room.nextWakeup()).toBeLessThanOrEqual(1_000_000 + STRANGERS_AWAY_MS);
    env.advance(STRANGERS_AWAY_MS + 1);
    room.tick();
    expect(anna.room().members.map((m) => m.name)).toEqual(['anna']);
  });

  it('privater Raum: wer getrennt ist, bleibt Mitglied und kommt mit derselben Kennung als dieselbe Person zurück', () => {
    const env = setup();
    const [anna, ben] = env.start();
    const benId = ben.last('welcome')!.you;
    env.room.disconnect('ben');
    env.advance(STRANGERS_AWAY_MS * 10);
    env.room.tick();
    expect(anna.room().members).toHaveLength(2);
    const back = env.client('ben-2', 'token-ben-0123456789');
    back.hello();
    expect(back.last('welcome')!.you).toBe(benId);
    expect(back.game().yourSeat).toBe(1);
  });

  it('privater Welt-Raum: Getrennte bleiben Mitglied', () => {
    const env = setup();
    const room = new Room('🦊🍎🚀🎈', env.deps, false);
    room.makeWorld();
    env.replaceRoom(room);
    const anna = env.client('anna');
    const ben = env.client('ben');
    anna.hello();
    ben.hello();
    room.disconnect('ben');
    env.advance(STRANGERS_AWAY_MS * 10);
    room.tick();
    expect(anna.room().members).toHaveLength(2);
  });
});

describe('Unter Fremden', () => {
  it('eine laufende Partie anderer lässt sich nicht durch einen Neustart ersetzen', () => {
    const env = setup();
    const room = new Room('🦊🦊🦊🦊', env.deps, true);
    room.makeTavern();
    env.replaceRoom(room);
    const [anna, ben, cem] = [env.client('anna'), env.client('ben'), env.client('cem')];
    for (const c of [anna, ben, cem]) c.hello();
    anna.send({ type: 'setGame', gameId: 'wackelig' });
    ben.send({ type: 'takeSeat', index: 0 });
    cem.send({ type: 'takeSeat', index: 1 });
    anna.send({ type: 'start' });
    expect(ben.room().phase).toBe('playing');
    ben.send({ type: 'move', version: ben.game().version, move: 'ok' });
    const round = cem.game().round;
    anna.clear();
    anna.send({ type: 'start' });
    expect(anna.last('error')?.code).toBe('notAllowed');
    expect(cem.game().round).toBe(round);
    expect((cem.game().view as State).count).toBe(1);
  });

  it('Tischrunden einer Klasse sind als solche erkennbar', () => {
    const env = setup();
    const table = new Room('🦊🍎🚀🎈', env.deps, false);
    expect(table.isClassTable()).toBe(false);
    table.makeClassTable();
    expect(table.isClassTable()).toBe(true);
    const open = new Room('🦊🍎🚀🎈', env.deps, true);
    open.makeClassTable();
    expect(open.isClassTable()).toBe(false);
  });
});
