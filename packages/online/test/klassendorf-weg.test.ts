import { describe, expect, it } from 'vitest';
import { PROTOCOL_VERSION, ROOM_EMOJIS, Room, type RoomDeps, type ServerMessage } from '../src';

/* Das Klassendorf ist abgeschafft (26.12.2026): Gespeicherte Räume davon nehmen niemanden mehr auf. */
describe('früheres Klassendorf', () => {
  it('weist auch bekannte Geräte ab und bleibt nach dem Speichern abgeschaltet', () => {
    const inbox: ServerMessage[] = [];
    const closed: string[] = [];
    const deps: RoomDeps = {
      now: () => 1_000_000,
      findGame: () => undefined,
      botRunner: { run: async () => null } as unknown as RoomDeps['botRunner'],
      randomSeed: () => 'SEED',
      send: (_c, m) => inbox.push(m),
      close: (c) => closed.push(c),
    };
    const fresh = new Room(ROOM_EMOJIS.slice(0, 4).join(''), deps, false);
    fresh.makeWorld();
    const room = Room.restore({ ...fresh.snapshot(), klassendorf: {} }, deps);
    const again = Room.restore(room.snapshot(), deps);
    for (const r of [room, again]) {
      inbox.length = 0;
      r.connect('a');
      r.receive('a', JSON.stringify({ type: 'hello', protocol: PROTOCOL_VERSION, token: 'token-a-0123456789abcdef', name: 'Ada', avatar: '🦊', invite: r.inviteKey ?? undefined }));
      expect(inbox).toEqual([expect.objectContaining({ type: 'error', code: 'notAllowed', message: 'Das Klassendorf gibt es nicht mehr.' })]);
    }
    expect(closed).toEqual(['a', 'a']);
  });
});
