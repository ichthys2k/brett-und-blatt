import { inlineBotRunner } from '@brett-und-blatt/engine';
import { gameModule as ticTacToe } from '@brett-und-blatt/game-tic-tac-toe';
import { describe, expect, it } from 'vitest';
import { PROTOCOL_VERSION, Room, parseClientMessage, type RoomDeps, type RoomMessage, type ServerMessage } from '../src';

import { serializePlayerFigure, DEFAULT_FIGURE } from '@brett-und-blatt/engine';

const GOOD = serializePlayerFigure({ ...DEFAULT_FIGURE, inRoom: true });
const HIDDEN = serializePlayerFigure({ ...DEFAULT_FIGURE, inRoom: false });

function env() {
  const inbox = new Map<string, ServerMessage[]>();
  const deps: RoomDeps = {
    now: () => 1_000_000,
    findGame: (id) => (id === 'tic-tac-toe' ? (ticTacToe as never) : undefined),
    botRunner: inlineBotRunner([ticTacToe as never], { timeBudgetMs: 5 }),
    randomSeed: () => 'S',
    send: (connection, message) => void inbox.set(connection, [...(inbox.get(connection) ?? []), JSON.parse(JSON.stringify(message)) as ServerMessage]),
    close: () => undefined,
  };
  const room = new Room('🦊🍎🚀🎈', deps);
  const join = (name: string, extra: Record<string, unknown> = {}) => {
    room.connect(name);
    room.receive(name, JSON.stringify({ type: 'hello', protocol: PROTOCOL_VERSION, token: `token-${name}-0123456789`, name, avatar: '🦊', ...extra }));
  };
  const members = () => ((([...(inbox.get('anna') ?? [])].reverse().find((m) => m.type === 'room') as RoomMessage).members as { name: string; figure?: string }[]));
  return { room, join, members, inbox };
}

describe('Spielfigur im Raum (#1587)', () => {
  it('die Nachricht darf eine Figur tragen, aber höchstens 400 Zeichen', () => {
    const ok = parseClientMessage(JSON.stringify({ type: 'hello', protocol: PROTOCOL_VERSION, token: 'token-0123456789-abc', name: 'A', avatar: '🦊', figure: GOOD }));
    expect(ok).toMatchObject({ type: 'hello', figure: GOOD });
    const long = parseClientMessage(JSON.stringify({ type: 'hello', protocol: PROTOCOL_VERSION, token: 'token-0123456789-abc', name: 'A', avatar: '🦊', figure: 'x'.repeat(500) }));
    expect(long).not.toHaveProperty('figure');
    expect(parseClientMessage(JSON.stringify({ type: 'setName', name: 'A', avatar: '🦊', figure: GOOD }))).toMatchObject({ figure: GOOD });
  });

  it('alle sehen die gültige Figur in Normalform, ungültige und versteckte nie', () => {
    const e = env();
    e.join('anna', { figure: 'raum:1;hut:krone.12;haare:zoepfe.3' });
    e.join('ben', { figure: HIDDEN });
    e.join('cleo', { figure: '<script>alert(1)</script>' });
    e.join('dora');
    const members = e.members();
    const anna = members.find((m) => m.name === 'anna')!.figure!;
    expect(anna).toContain('hut:krone.12');
    expect(anna).toContain('raum:1');
    for (const name of ['ben', 'cleo', 'dora']) expect(members.find((m) => m.name === name)).not.toHaveProperty('figure');
  });

  it('wer „Meine Figur“ als Profilbild wählt, wird auch ohne „im Raum zeigen“ weitergegeben', () => {
    const e = env();
    const picture = serializePlayerFigure({ ...DEFAULT_FIGURE, inRoom: false, asPicture: true });
    e.join('anna', { figure: picture });
    expect(e.members().find((m) => m.name === 'anna')!.figure).toBe(picture);
    e.room.receive('anna', JSON.stringify({ type: 'setName', name: 'anna', avatar: '🦊', figure: HIDDEN }));
    expect(e.members().find((m) => m.name === 'anna')).not.toHaveProperty('figure');
  });

  it('setName ändert oder entfernt die Figur, der Speicherstand behält sie', () => {
    const e = env();
    e.join('anna', { figure: GOOD });
    expect(e.room.snapshot().members[0]!.figure).toBe(GOOD);
    e.room.receive('anna', JSON.stringify({ type: 'setName', name: 'anna', avatar: '🦊' }));
    expect(e.members().find((m) => m.name === 'anna')).not.toHaveProperty('figure');
    e.room.receive('anna', JSON.stringify({ type: 'setName', name: 'anna', avatar: '🦊', figure: GOOD }));
    expect(e.members().find((m) => m.name === 'anna')!.figure).toBe(GOOD);
  });
});
