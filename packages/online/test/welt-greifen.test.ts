import { describe, expect, it } from 'vitest';
import { GRAB_INVITE_RADIUS, PROTOCOL_VERSION, Room, grabEventValid, grabKindOf, type RoomDeps, type RoomMessage, type ServerMessage } from '../src';

/* Greifen zwischen Freunden (#2064): nur gerichtet, nur im Umkreis, nie in öffentlichen Welten. */
describe('Greifen: Form', () => {
  const ok = { type: 'grab', op: 'invite', by: 'm1', to: 'm2' };
  it('prüft Absender, Ziel und feste Felder', () => {
    expect(grabEventValid(ok, 'm1', true)).toBe(true);
    expect(grabEventValid(ok, 'm1', false)).toBe(false);
    expect(grabEventValid({ ...ok, by: 'm3' }, 'm1', true)).toBe(false);
    expect(grabEventValid({ ...ok, to: 'm1' }, 'm1', true)).toBe(false);
    expect(grabEventValid({ ...ok, op: 'wirf' }, 'm1', true)).toBe(false);
    expect(grabEventValid({ ...ok, text: 'frei' }, 'm1', true)).toBe(false);
  });
  it('erkennt den Draht', () => {
    expect(grabKindOf(JSON.stringify({ k: 'e', p: ok }))).toBe('invite');
    expect(grabKindOf(JSON.stringify({ k: 'e', p: { ...ok, op: 'x' } }))).toBe('bad');
    expect(grabKindOf(JSON.stringify({ k: 'e', p: { type: 'emote' } }))).toBeNull();
  });
});

function setup(isPublic: boolean, opts: { tavern?: boolean } = {}) {
  let time = 1_000_000;
  const inbox = new Map<string, ServerMessage[]>();
  const deps: RoomDeps = {
    now: () => time,
    findGame: () => undefined,
    botRunner: { run: async () => null } as unknown as RoomDeps['botRunner'],
    randomSeed: () => 'SEED',
    send: (c, m) => inbox.set(c, [...(inbox.get(c) ?? []), JSON.parse(JSON.stringify(m)) as ServerMessage]),
    close: () => undefined,
  };
  const room = new Room('🦊🍎🚀🎈', deps, isPublic);
  room.makeWorld();
  if (opts.tavern) room.makeTavern();
  const ids = ['a', 'b', 'c'];
  for (const id of ids) {
    room.connect(id);
    room.receive(id, JSON.stringify({ type: 'hello', protocol: PROTOCOL_VERSION, token: `token-${id}-0123456789abcdef`, name: id, avatar: '🦊', invite: room.inviteKey ?? undefined }));
    room.receive(id, JSON.stringify({ type: 'world', on: true }));
  }
  const lastRoom = (id: string) => [...(inbox.get(id) ?? [])].reverse().find((m) => m.type === 'room') as RoomMessage;
  const idOf = (name: string) => lastRoom('a').members.find((m) => m.name === name)!.id;
  const pose = (c: string, i: number, x: number, z: number) => {
    room.receive(c, JSON.stringify({ type: 'worldPose', packet: `[${i},${x},1,${z},0,0,0,0,1,1,1]` }));
    time += 200;
  };
  pose('a', 0, 0, 0);
  pose('b', 1, 1, 0);
  pose('c', 2, GRAB_INVITE_RADIUS + 20, 0);
  const events = (c: string) => (inbox.get(c) ?? []).filter((m) => m.type === 'worldEvent') as Extract<ServerMessage, { type: 'worldEvent' }>[];
  const grab = (from: string, to: string, op = 'invite') =>
    room.receive(from, JSON.stringify({ type: 'worldEvent', to: idOf(to), payload: JSON.stringify({ k: 'e', s: 1, p: { type: 'grab', op, by: idOf(from), to: idOf(to) } }) }));
  return { grab, events, advance: (ms: number) => (time += ms) };
}

describe('Greifen: Welt-Raum', () => {
  it('privater Raum: Einladung im Umkreis kommt an, weit weg nicht', () => {
    const { grab, events } = setup(false);
    grab('a', 'b');
    expect(events('b')).toHaveLength(1);
    grab('a', 'c');
    expect(events('c')).toHaveLength(0);
  });

  it('antworten (ja, nein, los) geht ohne Umkreis', () => {
    const { grab, events } = setup(false);
    grab('a', 'c', 'los');
    grab('c', 'a', 'nein');
    expect(events('c')).toHaveLength(1);
    expect(events('a')).toHaveLength(1);
  });

  it('öffentlicher Raum: nichts geht durch, auch nicht „los“', () => {
    const { grab, events } = setup(true);
    grab('a', 'b');
    grab('a', 'b', 'ja');
    expect(events('b')).toHaveLength(0);
  });

  it('Taverne: nichts geht durch', () => {
    const { grab, events } = setup(false, { tavern: true });
    grab('a', 'b');
    expect(events('b')).toHaveLength(0);
  });

  it('ungültige Form und Rundruf (ohne Ziel) werden verworfen', () => {
    const { events, grab } = setup(false);
    grab('a', 'b', 'wirf');
    expect(events('b')).toHaveLength(0);
  });
});
