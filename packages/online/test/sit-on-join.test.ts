import { inlineBotRunner, type AnyGameModule } from '@brett-und-blatt/engine';
import { gameModule as ticTacToe } from '@brett-und-blatt/game-tic-tac-toe';
import { describe, expect, it } from 'vitest';
import { PROTOCOL_VERSION, ROOM_CODE_LENGTH, ROOM_EMOJIS, Room, type ClientMessage, type RoomDeps, type RoomMessage, type ServerMessage } from '../src';

/* „Wer einem Tisch beitritt, sitzt sofort.“ */

function setup(configure: (room: Room) => void = () => {}, isPublic = false) {
  const inbox = new Map<string, ServerMessage[]>();
  const deps: RoomDeps = {
    send: (id, message) => inbox.get(id)?.push(message),
    close: () => {},
    now: () => 1_000_000,
    findGame: (id) => (id === 'tic-tac-toe' ? ticTacToe : undefined),
    botRunner: inlineBotRunner([ticTacToe as unknown as AnyGameModule]),
    randomSeed: () => 'seed',
  };
  const room = new Room('ABCDE', deps, isPublic);
  configure(room);
  const client = (name: string, token = `${name}-kennung-0123456789`, connection = name) => {
    if (!inbox.has(connection)) {
      inbox.set(connection, []);
      room.connect(connection);
    }
    const send = (message: ClientMessage) => room.receive(connection, JSON.stringify(message));
    const all = () => inbox.get(connection)!;
    send({ type: 'hello', protocol: PROTOCOL_VERSION, token, name, avatar: '🦊', invite: room.inviteKey ?? undefined });
    return {
      send,
      last: <T extends ServerMessage['type']>(type: T) => all().filter((m) => m.type === type).at(-1) as Extract<ServerMessage, { type: T }> | undefined,
      room: () => all().filter((m): m is RoomMessage => m.type === 'room').at(-1)!,
    };
  };
  return { room, deps, client };
}

const seated = (message: RoomMessage) => message.lobby.seats.map((s) => (s.kind === 'human' ? s.memberId : 'bot'));
const game = { type: 'setGame', gameId: 'tic-tac-toe' } as const;

describe('Wer beitritt, sitzt sofort', () => {
  it('setzt bei der Spielwahl alle in Beitrittsreihenfolge, auch die Raumleitung', () => {
    const env = setup();
    const anna = env.client('anna');
    env.client('ben');
    env.client('cara');
    anna.send(game);
    expect(seated(anna.room())).toEqual(['m1', 'm2']);
  });

  it('setzt Neue auf den ersten freien Platz, ohne neue Plätze zu öffnen', () => {
    const env = setup();
    const anna = env.client('anna');
    anna.send(game);
    expect(seated(anna.room())).toEqual(['m1', null]);
    env.client('ben');
    env.client('cara');
    expect(seated(anna.room())).toEqual(['m1', 'm2']);
  });

  it('setzt beim Wiederkommen nicht und nimmt takeSeat auf dem eigenen Platz hin', () => {
    const env = setup();
    const anna = env.client('anna');
    anna.send(game);
    const ben = env.client('ben');
    ben.send({ type: 'takeSeat', index: 1 });
    expect(ben.last('error')).toBeUndefined();
    ben.send({ type: 'leaveSeat' });
    env.client('ben', 'ben-kennung-0123456789', 'ben2');
    expect(seated(anna.room())).toEqual(['m1', null]);
  });

  it('lässt Aufgestandene und Weggesetzte stehen, bis sie selbst wieder sitzen', () => {
    const env = setup();
    const anna = env.client('anna');
    anna.send(game);
    const ben = env.client('ben');
    ben.send({ type: 'leaveSeat' });
    anna.send(game);
    expect(seated(anna.room())).toEqual(['m1', null]);
    ben.send({ type: 'takeSeat', index: 1 });
    anna.send({ type: 'unseat', index: 1 });
    anna.send(game);
    expect(seated(anna.room())).toEqual(['m1', null]);
    // Auch nach dem Aufwachen aus dem Schnappschuss.
    expect(env.room.snapshot().members.map((m) => m.stoodUp)).toEqual([undefined, true]);
    ben.send({ type: 'takeSeat', index: 1 });
    expect(env.room.snapshot().members.map((m) => m.stoodUp)).toEqual([undefined, undefined]);
  });

  it('setzt niemanden in Welten, 3D-Runden, Taverne, und Dorf', () => {
    const kinds: [string, (room: Room) => void, boolean][] = [
      ['Welt', (r) => r.makeWorld(), false],
      ['3D-Runde', (r) => r.makeHub('brezelbach'), true],
      ['Taverne', (r) => r.makeTavern(), true],
      ['Dorf', (r) => r.makeDorf(), true],
      ['Klassendorf', (r) => r.makeKlassendorf(), false],
      ['Klassenstadt', (r) => r.makeKlassenstadt(), false],
    ];
    for (const [kind, configure, isPublic] of kinds) {
      const env = setup(configure, isPublic);
      const anna = env.client('anna');
      anna.send(game);
      env.client('ben');
      expect(seated(anna.room()), kind).toEqual([null, null]);
    }
  });

  it('setzt auch in Räumen, die eine Party startet', () => {
    const env = setup((r) => {
      r.setPartyName('Anna');
      r.setParty(ROOM_EMOJIS.slice(0, ROOM_CODE_LENGTH).join(''));
    }, false);
    const anna = env.client('anna');
    anna.send(game);
    env.client('ben');
    expect(seated(anna.room()).filter(Boolean)).toHaveLength(2);
  });

  it('setzt an Tischrunden (Stadt und Klassenstadt)', () => {
    for (const [configure, isPublic] of [[(r: Room) => r.makeTable(), true], [(r: Room) => r.makeClassTable(), false]] as const) {
      const env = setup(configure, isPublic);
      const anna = env.client('anna');
      anna.send(game);
      env.client('ben');
      expect(seated(anna.room())).toEqual(['m1', 'm2']);
    }
  });

  it('setzt Tisch-Bildschirme und Zuschauende einer laufenden Partie nicht', () => {
    const env = setup();
    const anna = env.client('anna');
    anna.send(game);
    env.client('ben');
    anna.send({ type: 'start' });
    const cara = env.client('cara');
    expect(cara.last('game')?.yourSeat).toBeNull();
    anna.send({ type: 'toLobby' });
    expect(seated(anna.room())).toEqual(['m1', 'm2']);
  });
});
