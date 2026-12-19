/** Party-Name am Beamer (#1971): Übernahme, Säuberung, Speichern; ohne Party fehlt das Feld. */
import { describe, expect, it } from 'vitest';
import { PROTOCOL_VERSION, Room, type ClientMessage, type RoomDeps, type RoomMessage, type ServerMessage } from '../src';

function setup(isPublic: boolean) {
  const inbox: ServerMessage[] = [];
  const deps: RoomDeps = {
    now: () => 1_000_000,
    findGame: () => undefined,
    botRunner: { run: async () => null } as unknown as RoomDeps['botRunner'],
    randomSeed: () => 'SEED',
    send: (_c, m) => inbox.push(JSON.parse(JSON.stringify(m)) as ServerMessage),
    close: () => {},
  };
  const room = new Room('PARTY', deps, isPublic);
  room.connect('a');
  const send = (m: ClientMessage) => room.receive('a', JSON.stringify(m));
  send({ type: 'hello', protocol: PROTOCOL_VERSION, token: 'token-a-0123456789abcdef', name: 'Anna', avatar: '🦊' });
  const view = () => [...inbox].reverse().find((m) => m.type === 'room') as RoomMessage;
  return { room, deps, view, send };
}

describe('Party-Name im Raum', () => {
  it('wird gesäubert übernommen und an die Clients geschickt', () => {
    const env = setup(false);
    env.room.setPartyName('  Anna \n Müller-Lange-Name-Zu-Lang ');
    env.send({ type: 'setName', name: 'Anna', avatar: '🦊' });
    const name = env.view().partyName!;
    expect(name.length).toBeLessThanOrEqual(16);
    expect(name.startsWith('Anna Müller')).toBe(true);
    expect(name).not.toMatch(/[\n]/);
  });

  it('unpassende Namen, Telefonnummern und Nicht-Text werden verworfen', () => {
    for (const raw of ['0176 1234 5678', '', '   ', 42, null, { a: 1 }]) {
      const env = setup(false);
      env.room.setPartyName(raw);
      env.send({ type: 'setName', name: 'Anna', avatar: '🦊' });
      expect(env.view().partyName).toBeUndefined();
      expect(env.room.snapshot().partyName).toBeUndefined();
    }
  });

  it('ohne Party fehlt das Feld; öffentliche Räume übernehmen es nie', () => {
    const priv = setup(false);
    expect(priv.view().partyName).toBeUndefined();
    const pub = setup(true);
    pub.room.setPartyName('Anna');
    expect(pub.view().partyName).toBeUndefined();
    expect(pub.room.snapshot().partyName).toBeUndefined();
  });

  it('bleibt beim Speichern erhalten und wird beim Laden erneut gesäubert', () => {
    const env = setup(false);
    env.room.setPartyName('Anna');
    const snapshot = JSON.parse(JSON.stringify(env.room.snapshot()));
    expect(snapshot.partyName).toBe('Anna');
    expect(Room.restore(snapshot, env.deps).snapshot().partyName).toBe('Anna');
    snapshot.partyName = '0176 1234 5678';
    expect(Room.restore(snapshot, env.deps).snapshot().partyName).toBeUndefined();
  });
});
