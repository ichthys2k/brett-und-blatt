import { inlineBotRunner, type GameModule } from '@brett-und-blatt/engine';
import { gameModule as blackPeter } from '@brett-und-blatt/game-black-peter';
import { gameModule as ticTacToe } from '@brett-und-blatt/game-tic-tac-toe';
import { describe, expect, it } from 'vitest';
import { MATCH_ARRIVAL_MS, MATCH_AWAY_MS, PROTOCOL_VERSION, Room, type RoomDeps, type RoomMessage, type ServerMessage } from '../src';

const A = 'kennung-spieler-a-0001';
const B = 'kennung-spieler-b-0002';

function setup() {
  const clock = { now: 1000 };
  const sent = new Map<string, ServerMessage[]>();
  const deps: RoomDeps = {
    now: () => clock.now,
    findGame: (id) => (id === ticTacToe.info.id ? ticTacToe : undefined),
    botRunner: inlineBotRunner([ticTacToe]),
    randomSeed: () => 'seed',
    send: (id, message) => void (sent.get(id) ?? sent.set(id, []).get(id)!).push(message),
    close: () => {},
  };
  const room = new Room('🦊🦊🦊🦊', deps, false);
  expect(room.setupMatch({ tournament: 'ABCD2345', match: 'g0-0', gameId: ticTacToe.info.id, time: 'relaxed', tokens: [A, B], label: 'Cup' })).toBe(true);
  const enter = (connection: string, token: string) => {
    room.connect(connection);
    room.receive(connection, JSON.stringify({ type: 'hello', protocol: PROTOCOL_VERSION, token, name: 'Anna', avatar: '🦊' }));
  };
  const last = (connection: string, type: ServerMessage['type']) => sent.get(connection)?.filter((m) => m.type === type).at(-1);
  return { room, clock, enter, last };
}

describe('Turnierpartie im Raum', () => {
  it('startet von selbst, sobald beide da sind, in der festen Sitzordnung und ohne Raumleitung', () => {
    const { room, enter, last } = setup();
    enter('b', B);
    expect((last('b', 'room') as RoomMessage).phase).toBe('lobby');
    expect((last('b', 'room') as RoomMessage).hostId).toBeNull();
    enter('a', A);
    const message = last('a', 'room') as RoomMessage;
    expect(message.phase).toBe('playing');
    expect(message.match?.tournament).toBe('ABCD2345');
    expect(room.snapshot().game?.seatMembers).toEqual([room.snapshot().members.find((m) => m.token === A)?.id, room.snapshot().members.find((m) => m.token === B)?.id]);
  });

  it('ein Tisch-Bildschirm (#100) schaut zu: kein Mitglied, keine Raumleitung, sieht nur die Zuschauersicht', () => {
    const { room, enter, last } = setup();
    enter('a', A);
    enter('b', B);
    const members = room.snapshot().members.length;
    room.connect('tv');
    room.receive('tv', JSON.stringify({ type: 'display', protocol: PROTOCOL_VERSION }));
    expect(room.snapshot().members).toHaveLength(members);
    const roomMessage = last('tv', 'room') as RoomMessage;
    expect(roomMessage.hostId).toBeNull();
    expect(roomMessage.displays).toBe(1);
    const game = last('tv', 'game') as unknown as { yourSeat: number | null; legalMoves: unknown[] };
    expect(game.yourSeat).toBeNull();
    expect(game.legalMoves).toEqual([]);
    // Er kann die Partie nicht beeinflussen.
    room.receive('tv', JSON.stringify({ type: 'resign' }));
    expect(last('tv', 'error')).toBeTruthy();
    expect(room.matchReport()).toBeNull();
  });

  it('Zuschauer können keinen Platz nehmen', () => {
    const { room, enter, last } = setup();
    enter('s', 'kennung-zuschauer-0003');
    room.receive('s', JSON.stringify({ type: 'takeSeat', index: 0 }));
    expect(last('s', 'error')).toBeTruthy();
    expect((last('s', 'room') as RoomMessage).lobby.seats[0]).toMatchObject({ memberId: null });
  });

  it('meldet das Ergebnis genau einmal: Aufgeben gibt dem Gegner den Sieg', () => {
    const { room, enter } = setup();
    enter('a', A);
    enter('b', B);
    expect(room.matchReport()).toBeNull();
    room.receive('b', JSON.stringify({ type: 'resign' }));
    expect(room.matchReport()).toEqual({ tournament: 'ABCD2345', match: 'g0-0', report: { kind: 'played', winner: 0 } });
    room.markMatchReported();
    expect(room.matchReport()).toBeNull();
    // Keine Revanche: Es gibt keine Raumleitung.
    room.receive('a', JSON.stringify({ type: 'start' }));
    expect(room.snapshot().rounds).toBe(1);
  });

  it('kam nur einer, gewinnt er nach der Wartezeit kampflos; kam keiner, meldet der Raum das', () => {
    const one = setup();
    one.enter('b', B);
    expect(one.room.nextWakeup()).toBe(1000 + MATCH_ARRIVAL_MS);
    one.clock.now += MATCH_ARRIVAL_MS;
    one.room.tick();
    expect(one.room.matchReport()?.report).toEqual({ kind: 'noShow', winner: 1 });
    const none = setup();
    none.clock.now += MATCH_ARRIVAL_MS;
    none.room.tick();
    expect(none.room.matchReport()?.report).toEqual({ kind: 'noShow', winner: null });
  });

  it('kein Bot: Wer zu lange weg ist, verliert; wer rechtzeitig zurückkommt, spielt weiter', () => {
    const { room, clock, enter } = setup();
    enter('a', A);
    enter('b', B);
    room.disconnect('a');
    expect(room.nextWakeup()).toBe(clock.now + MATCH_AWAY_MS);
    clock.now += MATCH_AWAY_MS - 1;
    room.tick();
    expect(room.matchReport()).toBeNull();
    enter('a2', A);
    clock.now += MATCH_AWAY_MS;
    room.tick();
    expect(room.matchReport()).toBeNull();
    room.disconnect('b');
    clock.now += MATCH_AWAY_MS;
    room.tick();
    expect(room.matchReport()?.report).toEqual({ kind: 'played', winner: 0 });
  });

  it('sind beide zu lange weg, verliert, wer zuerst gegangen ist – nicht, wer zuerst kam (SRV-B-18)', () => {
    const { room, clock, enter } = setup();
    enter('a', A);
    enter('b', B);
    room.disconnect('b');
    clock.now += 1000;
    room.disconnect('a');
    clock.now += MATCH_AWAY_MS;
    room.tick();
    expect(room.matchReport()?.report).toEqual({ kind: 'played', winner: 0 });
  });

  it('übersteht das Schlafen und nimmt das Melden wieder auf', () => {
    const { room, clock, enter } = setup();
    enter('a', A);
    enter('b', B);
    room.receive('a', JSON.stringify({ type: 'resign' }));
    const copy = Room.restore(JSON.parse(JSON.stringify(room.snapshot())), { now: () => clock.now, findGame: () => ticTacToe, botRunner: inlineBotRunner([ticTacToe]), randomSeed: () => 'x', send: () => {}, close: () => {} });
    expect(copy.matchReport()?.report).toEqual({ kind: 'played', winner: 1 });
  });
});

describe('Tischrunde im Raum', () => {
  const C = 'kennung-spieler-c-0003';
  function table() {
    const clock = { now: 1000 };
    const deps: RoomDeps = {
      now: () => clock.now,
      findGame: (id) => (id === blackPeter.info.id ? blackPeter : undefined),
      botRunner: inlineBotRunner([blackPeter]),
      randomSeed: () => 'seed',
      send: () => {},
      close: () => {},
    };
    const room = new Room('🦊🦊🦊🐻', deps, false);
    expect(room.setupMatch({ tournament: 'ABCD2345', match: 'r0-t0', gameId: blackPeter.info.id, time: 'relaxed', tokens: [A, B, C], label: 'Cup' })).toBe(true);
    const enter = (connection: string, token: string) => {
      room.connect(connection);
      room.receive(connection, JSON.stringify({ type: 'hello', protocol: PROTOCOL_VERSION, token, name: 'Anna', avatar: '🦊' }));
    };
    return { room, clock, enter };
  }

  it('startet mit allen drei Sitzen', () => {
    const { room, enter } = table();
    enter('a', A);
    enter('b', B);
    expect(room.snapshot().game).toBeNull();
    enter('c', C);
    expect(room.snapshot().game?.seatMembers).toHaveLength(3);
  });

  it('zu wenige da: kampflos, wer kam, teilt sich Platz 1', () => {
    const { room, clock, enter } = table();
    enter('b', B);
    clock.now += MATCH_ARRIVAL_MS;
    room.tick();
    expect(room.matchReport()?.report).toEqual({ kind: 'placed', places: [1, 0, 1], walkover: true });
  });

  it('genug da: Wer fehlt, landet hinten', () => {
    const { room, clock, enter } = table();
    enter('a', A);
    enter('c', C);
    clock.now += MATCH_ARRIVAL_MS;
    room.tick();
    expect(room.snapshot().game?.seatMembers).toHaveLength(2);
    room.receive('a', JSON.stringify({ type: 'resign' }));
    expect(room.matchReport()?.report).toEqual({ kind: 'placed', places: [1, 2, 0] });
  });
});

/** Reihum weitergeben; wer aufgibt, scheidet aus (wie Vier-Personen-Schach: `resignMove`), der Letzte gewinnt. */
type RoundState = { turn: number; out: boolean[] };
type RoundMove = 'pass' | { resign: number };
const nextIn = (state: RoundState, from: number) => {
  for (let i = 1; i <= state.out.length; i++) {
    const seat = (from + i) % state.out.length;
    if (!state.out[seat]) return seat;
  }
  return from;
};
const round: GameModule<RoundState, RoundMove> = {
  info: { ...ticTacToe.info, id: 'reihum', name: 'Reihum', players: { min: 3, max: 4 } },
  options: [],
  timePresets: ticTacToe.timePresets,
  setup: (seats) => ({ turn: 0, out: Array.from({ length: seats }, () => false) }),
  currentPlayers: (state) => (state.out.filter((o) => !o).length > 1 ? [state.turn] : []),
  legalMoves: (state, actor) => (actor === state.turn && state.out.filter((o) => !o).length > 1 ? ['pass'] : []),
  applyMove: (state, _actor, move) => {
    if (move === 'pass') return { state: { ...state, turn: nextIn(state, state.turn) }, events: [] };
    const out = state.out.map((o, s) => o || s === move.resign);
    const next = { turn: state.turn, out };
    return { state: { ...next, turn: out[state.turn] ? nextIn(next, state.turn) : state.turn }, events: [] };
  },
  playerView: (state) => state,
  result: (state) => (state.out.filter((o) => !o).length === 1 ? { kind: 'win', winners: [state.out.indexOf(false)] } : null),
  resignMove: (state, seat) => (state.out[seat] ? null : { resign: seat }),
  bots: ticTacToe.bots as unknown as GameModule<RoundState, RoundMove>['bots'],
};

describe('Tischrunde mit Ausscheiden (resignMove)', () => {
  const tokens = [A, B, 'kennung-spieler-c-0003', 'kennung-spieler-d-0004'];
  function table() {
    const clock = { now: 1000 };
    const deps: RoomDeps = {
      now: () => clock.now,
      findGame: (id) => (id === round.info.id ? (round as never) : undefined),
      botRunner: inlineBotRunner([round as never]),
      randomSeed: () => 'seed',
      send: () => {},
      close: () => {},
    };
    const room = new Room('🦊🦊🐻🐻', deps, false);
    expect(room.setupMatch({ tournament: 'ABCD2345', match: 'r0-t0', gameId: round.info.id, time: 'relaxed', tokens, label: 'Cup' })).toBe(true);
    tokens.forEach((token, i) => {
      room.connect(`c${i}`);
      room.receive(`c${i}`, JSON.stringify({ type: 'hello', protocol: PROTOCOL_VERSION, token, name: 'Anna', avatar: '🦊' }));
    });
    return { room, clock };
  }

  it('lässt alle zu lange Abwesenden ausscheiden und weckt danach nicht im Dauertakt (SRV-B-05)', () => {
    const { room, clock } = table();
    expect(room.snapshot().phase).toBe('playing');
    room.disconnect('c1');
    room.disconnect('c2');
    clock.now += MATCH_AWAY_MS;
    room.tick();
    const resigned = room.snapshot().game!.session.log.flatMap((entry) => (typeof entry.move === 'object' && entry.move ? [(entry.move as { resign: number }).resign] : []));
    expect(resigned.sort()).toEqual([1, 2]);
    // Beide sind ausgeschieden: Kein Weckzeitpunkt mehr in der Vergangenheit.
    expect(room.nextWakeup()!).toBeGreaterThan(clock.now);
    expect(room.matchReport()).toBeNull();
  });
});
