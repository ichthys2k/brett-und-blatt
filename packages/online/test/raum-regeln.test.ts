/** Kleine Raumregeln: Plätze unter Fremden, Lebenszeit, Sprachmeldung, Zurücknehmen in der Pause, Namen und Umweg-Kandidaten. */
import { inlineBotRunner, type AnyGameModule } from '@brett-und-blatt/engine';
import { gameModule as ticTacToe } from '@brett-und-blatt/game-tic-tac-toe';
import { describe, expect, it } from 'vitest';
import { PROTOCOL_VERSION, Room, TAVERN_CODES, cleanPersonName, type GameMessage, type RoomDeps, type RoomMessage, type ServerMessage } from '../src';
import { relayOnlySignal } from '../src/rtcFilter';

const teamed = { ...ticTacToe, info: { ...ticTacToe.info, id: 'ttt-teams', teams: { count: 2, names: ['A', 'B'], minPerTeam: 1 } } } as AnyGameModule;

function setup(tavern = false) {
  let time = 1_000_000;
  const inbox = new Map<string, ServerMessage[]>();
  const deps: RoomDeps = {
    now: () => time,
    findGame: (id) => [ticTacToe as AnyGameModule, teamed].find((m) => m.info.id === id),
    botRunner: inlineBotRunner([ticTacToe as AnyGameModule], { timeBudgetMs: 5 }),
    randomSeed: () => 'SEED',
    send: (c, m) => inbox.set(c, [...(inbox.get(c) ?? []), JSON.parse(JSON.stringify(m)) as ServerMessage]),
    close: () => {},
  };
  const room = new Room(tavern ? TAVERN_CODES[0]! : '🦊🍎🚀🎈', deps, tavern);
  if (tavern) room.makeTavern();
  const client = (id: string) => {
    room.connect(id);
    const c = {
      send: (m: Record<string, unknown>) => room.receive(id, JSON.stringify(m)),
      hello: () => c.send({ type: 'hello', protocol: PROTOCOL_VERSION, token: `token-${id}-0123456789abcdef`, name: `Kind ${id}`, avatar: '🦊', invite: room.inviteKey ?? undefined }),
      room: () => [...(inbox.get(id) ?? [])].reverse().find((m) => m.type === 'room') as RoomMessage,
      game: () => [...(inbox.get(id) ?? [])].reverse().find((m) => m.type === 'game') as GameMessage,
      errors: () => (inbox.get(id) ?? []).filter((m) => m.type === 'error').length,
    };
    return c;
  };
  return { room, client, advance: (ms: number) => (time += ms) };
}

describe('Plätze unter Fremden', () => {
  it('die zuerst Gekommene setzt nur das eigene Team', () => {
    const t = setup(true);
    const a = t.client('a');
    const b = t.client('b');
    a.hello();
    b.hello();
    a.send({ type: 'setGame', gameId: 'ttt-teams' });
    a.send({ type: 'takeSeat', index: 0 });
    b.send({ type: 'takeSeat', index: 1 });
    const before = a.errors();
    a.send({ type: 'setTeam', index: 1, team: 0 });
    expect(a.errors()).toBe(before + 1);
    a.send({ type: 'setTeam', index: 0, team: 1 });
    expect(a.errors()).toBe(before + 1);
    expect(a.room().lobby.seats[0]!.team).toBe(1);
  });
});

describe('Lebenszeit eines Raums', () => {
  it('nur Nachrichten angemeldeter Mitglieder verlängern sie', () => {
    const t = setup();
    const a = t.client('a');
    a.hello();
    const active = () => t.room.snapshot().lastActivity;
    const start = active();
    t.advance(60_000);
    const x = t.client('x');
    x.send({ type: 'ping' });
    t.room.receive('x', 'kein json');
    expect(active()).toBe(start);
    a.send({ type: 'ping' });
    expect(active()).toBe(start + 60_000);
  });
});

describe('Sprachchat melden', () => {
  it('ohne selbst mitzusprechen bewirkt die Meldung nichts', () => {
    const t = setup();
    const a = t.client('a');
    const b = t.client('b');
    a.hello();
    b.hello();
    a.send({ type: 'setVoice', allowed: true });
    a.send({ type: 'voice', on: true });
    b.send({ type: 'reportVoice' });
    expect(a.room().voiceOff).toBeUndefined();
    b.send({ type: 'voice', on: true });
    b.send({ type: 'reportVoice' });
    expect(a.room().voiceOff).toBe('reported');
  });
});

describe('Zurücknehmen während einer Pause', () => {
  it('wird nicht angeboten und lässt die Pause stehen', () => {
    const t = setup();
    const a = t.client('a');
    const b = t.client('b');
    a.hello();
    b.hello();
    a.send({ type: 'setGame', gameId: 'tic-tac-toe' });
    a.send({ type: 'takeSeat', index: 0 });
    b.send({ type: 'takeSeat', index: 1 });
    a.send({ type: 'start' });
    a.send({ type: 'move', version: a.game().version, move: a.game().legalMoves[0] });
    expect(a.game().canTakeBack).toBe(true);
    const session = (t.room as unknown as { game: { session: { pause(): void; paused: boolean } } }).game.session;
    session.pause();
    a.send({ type: 'takeBack' });
    expect(a.errors()).toBe(1);
    expect(session.paused).toBe(true);
  });
});

describe('Namen und Umweg-Kandidaten', () => {
  it('Ziffernfolgen zählen auch in anderen Schreibweisen', () => {
    for (const name of ['Tim ０１７６', 'Tim ¹²³⁴', 'Tim ١٢٣٤', 'Tim 2014']) expect(cleanPersonName(name)).toBeNull();
    expect(cleanPersonName('Tim １２')).toBe('Tim １２');
  });

  it('die Ausgangsadresse eines Umweg-Kandidaten wird ausgeblendet', () => {
    const candidate = 'candidate:1 1 udp 41885439 198.51.100.4 50000 typ relay raddr 192.0.2.7 rport 40000 generation 0';
    const clean = 'candidate:1 1 udp 41885439 198.51.100.4 50000 typ relay raddr 0.0.0.0 rport 9 generation 0';
    expect(relayOnlySignal({ kind: 'ice', candidate, sdpMid: '0', sdpMLineIndex: 0 })).toEqual({ kind: 'ice', candidate: clean, sdpMid: '0', sdpMLineIndex: 0 });
    expect(relayOnlySignal({ kind: 'offer', sdp: `v=0\r\na=${candidate}` })).toEqual({ kind: 'offer', sdp: `v=0\r\na=${clean}` });
  });
});
