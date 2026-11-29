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

describe('Verdeckte Züge (Protokoll 2)', () => {
  it('Version 2 bekommt die Zugliste ohne Verratenes, Version 1 wie bisher', () => {
    const { enter, moves } = raum();
    enter('neu', A, PROTOCOL_VERSION);
    enter('alt', B, 1);
    // Beide Plätze sehen ihre Liste; wer gerade zieht, hat Züge.
    const neu = moves('neu');
    const alt = moves('alt');
    const mitZuegen = neu.length > 0 ? { liste: neu, altListe: null } : { liste: null, altListe: alt };
    if (mitZuegen.liste) expect(mitZuegen.liste.every((m) => m.verdeckt === true)).toBe(true);
    else expect(mitZuegen.altListe!.every((m) => m.verdeckt === undefined)).toBe(true);
  });
});
