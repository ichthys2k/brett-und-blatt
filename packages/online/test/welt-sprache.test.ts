import { describe, expect, it } from 'vitest';
import { PROTOCOL_VERSION, Room, type RoomDeps, type RoomMessage, type ServerMessage } from '../src';

/* Sprache in Welt-Räumen (#1873): nur mit Freigabe (`worldVoice`), nur privat, Melden macht stumm. */
function setup(opts: { world: boolean; voiceFeature?: boolean; isPublic?: boolean }) {
  let time = 1_000_000;
  const inbox = new Map<string, ServerMessage[]>();
  const deps: RoomDeps = {
    now: () => time,
    findGame: () => undefined,
    botRunner: { run: async () => null } as unknown as RoomDeps['botRunner'],
    randomSeed: () => 'SEED',
    send: (c, m) => inbox.set(c, [...(inbox.get(c) ?? []), JSON.parse(JSON.stringify(m)) as ServerMessage]),
    close: () => undefined,
    ...(opts.voiceFeature === undefined ? {} : { worldVoice: opts.voiceFeature }),
  };
  const room = new Room('🦊🍎🚀🎈', deps, opts.isPublic ?? false);
  if (opts.world) room.makeWorld();
  room.allowVoice();
  const ids = ['a', 'b', 'c'];
  for (const id of ids) {
    room.connect(id);
    room.receive(id, JSON.stringify({ type: 'hello', protocol: PROTOCOL_VERSION, token: `token-${id}-0123456789abcdef`, name: id, avatar: '🦊', invite: room.inviteKey ?? undefined }));
    room.receive(id, JSON.stringify({ type: 'world', on: true }));
  }
  const send = (id: string, m: object) => room.receive(id, JSON.stringify(m));
  const lastRoom = (id: string) => [...(inbox.get(id) ?? [])].reverse().find((m) => m.type === 'room') as RoomMessage;
  const errors = (id: string) => (inbox.get(id) ?? []).filter((m) => m.type === 'error').length;
  const idOf = (name: string) => lastRoom('a').members.find((m) => m.name === name)!.id;
  const advance = (ms: number) => { time += ms; };
  return { send, lastRoom, errors, idOf, advance };
}

describe('Welt-Raum: Sprache (#1873)', () => {
  it('ohne Freigabe: kein Sprachchat, Raum meldet „feature“, Beitreten und Erlauben scheitern', () => {
    for (const voiceFeature of [undefined, false]) {
      const env = setup({ world: true, ...(voiceFeature === undefined ? {} : { voiceFeature }) });
      expect(env.lastRoom('a').voiceOff).toBe('feature');
      env.send('a', { type: 'voice', on: true });
      expect(env.errors('a')).toBe(1);
      expect(env.lastRoom('a').members.some((m) => m.voice)).toBe(false);
      env.send('a', { type: 'setVoice', allowed: true });
      expect(env.errors('a')).toBe(2);
    }
  });

  it('mit Freigabe in privaten Welt-Räumen geht Sprache, gemeldete Personen sind stumm', () => {
    const env = setup({ world: true, voiceFeature: true });
    expect(env.lastRoom('a').voiceOff).toBeUndefined();
    for (const id of ['a', 'b', 'c']) env.send(id, { type: 'voice', on: true });
    expect(env.lastRoom('a').members.filter((m) => m.voice).length).toBe(3);
    const target = env.idOf('c');
    env.advance(3 * 60_000); // Meldungen zählen erst nach zwei Minuten Anwesenheit (SRV-B-12)
    env.send('a', { type: 'reportMember', member: target });
    expect(env.lastRoom('a').members.find((m) => m.id === target)?.voiceMuted).toBeUndefined();
    env.send('b', { type: 'reportMember', member: target });
    const c = env.lastRoom('a').members.find((m) => m.id === target)!;
    expect(c.voiceMuted).toBe(true);
    expect(c.voice).toBeUndefined();
    env.send('c', { type: 'voice', on: true });
    expect(env.errors('c')).toBe(1);
  });

  it('öffentliche Räume bleiben ohne Sprache, auch mit Freigabe; Räume ohne Welt sind vom Schalter unberührt', () => {
    const pub = setup({ world: true, voiceFeature: true, isPublic: true });
    expect(pub.lastRoom('a').voiceOff).toBe('public');
    const plain = setup({ world: false });
    expect(plain.lastRoom('a').voiceOff).toBeUndefined();
  });
});
