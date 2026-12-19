import { describe, expect, it } from 'vitest';
import { PROTOCOL_VERSION, Room, TAVERN_HIDE_MS, TAVERN_REPORTER_MIN_MS, type RoomDeps, type RoomMessage, type ServerMessage } from '../src';

/* Melden in Welt-Räumen (#1869): gleiche Regel wie in der Taverne, zwei Meldende blenden zehn Minuten aus. */
function setup(world: boolean) {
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
  const room = new Room('🦊🍎🚀🎈', deps, true);
  if (world) room.makeWorld();
  const ids = ['a', 'b', 'c'];
  for (const id of ids) {
    room.connect(id);
    room.receive(id, JSON.stringify({ type: 'hello', protocol: PROTOCOL_VERSION, token: `token-${id}-0123456789abcdef`, name: id, avatar: '🦊' }));
    room.receive(id, JSON.stringify({ type: 'world', on: true }));
  }
  const send = (id: string, m: object) => room.receive(id, JSON.stringify(m));
  const lastRoom = (id: string) => [...(inbox.get(id) ?? [])].reverse().find((m) => m.type === 'room') as RoomMessage;
  const events = (id: string) => (inbox.get(id) ?? []).filter((m) => m.type === 'worldEvent').length;
  const target = lastRoom('c').members.find((m) => m.name === 'c')!.id;
  return { send, lastRoom, events, target, advance: (ms: number) => (time += ms), inbox };
}

describe('Welt-Raum: Melden', () => {
  it('zwei verschiedene Meldende blenden eine Person aus; ihre Ereignisse kommen nicht mehr an; nach Ablauf wieder', () => {
    const env = setup(true);
    env.advance(TAVERN_REPORTER_MIN_MS);
    env.send('a', { type: 'reportMember', member: env.target });
    env.send('a', { type: 'reportMember', member: env.target });
    expect(env.lastRoom('a').members.find((m) => m.id === env.target)?.hiddenUntil).toBeUndefined();
    env.send('b', { type: 'reportMember', member: env.target });
    expect(env.lastRoom('a').members.find((m) => m.id === env.target)?.hiddenUntil).toBeGreaterThan(0);
    const ev = JSON.stringify({ k: 'e', s: 1, p: { type: 'emote', id: 'winken', by: env.target } });
    const before = env.events('a');
    env.send('c', { type: 'worldEvent', payload: ev });
    expect(env.events('a')).toBe(before);
    env.advance(TAVERN_HIDE_MS + 1);
    env.send('c', { type: 'worldEvent', payload: ev });
    expect(env.events('a')).toBe(before + 1);
  });

  it('sich selbst melden und Melden in normalen Räumen sind nicht erlaubt', () => {
    const env = setup(true);
    env.send('c', { type: 'reportMember', member: env.target });
    expect((env.inbox.get('c') ?? []).some((m) => m.type === 'error')).toBe(true);
    const plain = setup(false);
    plain.send('a', { type: 'reportMember', member: plain.target });
    expect((plain.inbox.get('a') ?? []).some((m) => m.type === 'error')).toBe(true);
  });
});
