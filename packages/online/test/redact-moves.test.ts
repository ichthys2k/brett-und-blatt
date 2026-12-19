import { inlineBotRunner } from '@brett-und-blatt/engine';
import { gameModule as ticTacToe } from '@brett-und-blatt/game-tic-tac-toe';
import { describe, expect, it } from 'vitest';
import { PROTOCOL_VERSION, Room, type RoomDeps, type ServerMessage } from '../src';

const A = 'kennung-spieler-a-0001';
const B = 'kennung-spieler-b-0002';

// Ein Spiel, das in der Zugliste etwas verdeckt: der Zug bekommt eine Marke.
const verdeckt = { ...ticTacToe, redactMove: (m: unknown) => ({ ...(m as object), verdeckt: true }) } as unknown as typeof ticTacToe;

function raum() {
  const sent = new Map<string, ServerMessage[]>();
  const deps: RoomDeps = {
    now: () => 1000,
    findGame: (id) => (id === verdeckt.info.id ? verdeckt : undefined),
    botRunner: inlineBotRunner([verdeckt]),
    randomSeed: () => 'seed',
    send: (id, message) => void (sent.get(id) ?? sent.set(id, []).get(id)!).push(message),
    close: () => {},
  };
  const room = new Room('🦊🦊🦊🦊', deps, false);
  room.setupMatch({ tournament: 'ABCD2345', match: 'g0-0', gameId: verdeckt.info.id, time: 'relaxed', tokens: [A, B], label: 'Cup' });
  const enter = (connection: string, token: string, protocol: number) => {
    room.connect(connection);
    room.receive(connection, JSON.stringify({ type: 'hello', protocol, token, name: connection, avatar: '🦊' }));
  };
  const moves = (connection: string) => ((sent.get(connection) ?? []).filter((m) => m.type === 'game').at(-1) as unknown as { legalMoves: Record<string, unknown>[] }).legalMoves;
  return { enter, moves };
}

describe('Verdeckte Züge', () => {
  it('Version 2 und auch Version 1 bekommen die Zugliste ohne Verratenes (SRV-B-07)', () => {
    const { enter, moves } = raum();
    enter('neu', A, PROTOCOL_VERSION);
    enter('alt', B, 1);
    const listen = [moves('neu'), moves('alt')];
    // Wer gerade zieht, hat Züge – und die sind in jeder Protokollversion verdeckt.
    expect(listen.some((l) => l.length > 0)).toBe(true);
    for (const liste of listen) expect(liste.every((m) => m.verdeckt === true)).toBe(true);
  });

  it('mit Protokoll 1 ohne Verratenes, auch wenn dieser Platz zieht', () => {
    const { enter, moves } = raum();
    enter('alt-a', A, 1);
    enter('alt-b', B, 1);
    const listen = [moves('alt-a'), moves('alt-b')];
    expect(listen.some((l) => l.length > 0)).toBe(true);
    for (const liste of listen) expect(liste.every((m) => m.verdeckt === true)).toBe(true);
  });
});
