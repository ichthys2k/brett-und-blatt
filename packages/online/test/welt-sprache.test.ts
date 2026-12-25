import { describe, expect, it } from 'vitest';
import { PROTOCOL_VERSION, Room, VOICE_PAUSE_MS, type RoomDeps, type RoomMessage, type ServerMessage } from '../src';

/* Sprache in Welt-Räumen (#1873): nur mit Freigabe (`worldVoice`), nur privat, Melden macht stumm. */
function setup(opts: { world: boolean; voiceFeature?: boolean; isPublic?: boolean; klassenstadt?: boolean }) {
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
  let room = new Room('🦊🍎🚀🎈', deps, opts.isPublic ?? false);
  if (opts.world) room.makeWorld();
  if (opts.klassenstadt) {
    room.makeKlassenstadt();
    room.markClassLead('token-c-0123456789abcdef');
  }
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
  /** Raum schlafen legen und wecken; `change` verändert den Schnappschuss (ältere Fassungen). */
  const reload = (change: (s: ReturnType<Room['snapshot']>) => void = () => undefined) => {
    const memberIds = ids.map((id) => [id, idOf(id)] as const);
    const snapshot = JSON.parse(JSON.stringify(room.snapshot())) as ReturnType<Room['snapshot']>;
    change(snapshot);
    room = Room.restore(snapshot, deps);
    room.setClassLeads(['token-c-0123456789abcdef']);
    for (const [id, member] of memberIds) room.reattach(id, member);
  };
  const lastError = (id: string) => [...(inbox.get(id) ?? [])].reverse().find((m) => m.type === 'error') as { message: string } | undefined;
  const messages = (id: string) => (inbox.get(id) ?? []).length;
  return { send, lastRoom, errors, idOf, advance, reload, lastError, messages, now: () => time, current: () => room };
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

describe('Welt-Raum: Sprachpause nach einer Meldung ohne Person', () => {
  const talking = (klassenstadt: boolean) => {
    const env = setup({ world: true, voiceFeature: true, klassenstadt });
    for (const id of ['a', 'b', 'c']) env.send(id, { type: 'voice', on: true });
    return env;
  };

  it('schaltet sofort für alle ab und endet nach 15 Minuten von selbst, auch ohne weitere Nachricht', () => {
    const env = talking(false);
    const until = env.now() + VOICE_PAUSE_MS;
    env.send('b', { type: 'reportVoice' });
    expect(env.lastRoom('a')).toMatchObject({ voiceOff: 'reported', voiceOffUntil: until });
    expect(env.lastRoom('a').members.some((m) => m.voice)).toBe(false);
    env.send('a', { type: 'voice', on: true });
    expect(env.lastError('a')?.message).toContain('15 Min.');
    // Eine weitere Meldung in der Pause verlängert sie nicht.
    env.advance(5 * 60_000);
    env.send('b', { type: 'reportVoice' });
    expect(env.lastRoom('a').voiceOffUntil).toBe(until);
    expect(env.current().nextWakeup()!).toBeLessThanOrEqual(until);
    env.advance(10 * 60_000);
    const before = env.messages('a');
    env.current().tick();
    expect(env.messages('a')).toBeGreaterThan(before);
    expect(env.lastRoom('a').voiceOff).toBeUndefined();
    expect(env.lastRoom('a').voiceOffUntil).toBeUndefined();
    expect(env.current().nextWakeup()!).toBeGreaterThan(env.now());
    env.send('a', { type: 'voice', on: true });
    expect(env.lastRoom('a').members.filter((m) => m.voice)).toHaveLength(1);
  });

  it('nur die Klassenleitung beendet die Pause in der Klassenstadt vorzeitig', () => {
    const env = talking(true);
    env.send('b', { type: 'reportVoice' });
    // „a“ kam zuerst und ist Raumleitung, aber keine Klassenleitung.
    expect(env.lastRoom('a').hostId).toBe(env.idOf('a'));
    env.send('a', { type: 'releaseVoice' });
    expect(env.lastError('a')?.message).toContain('Klassenleitung');
    expect(env.lastRoom('a').voiceOff).toBe('reported');
    env.send('c', { type: 'releaseVoice' });
    expect(env.lastRoom('a').voiceOff).toBeUndefined();
  });

  it('in anderen Welt-Räumen läuft die Pause ab, auch die Raumleitung kürzt sie nicht', () => {
    const env = talking(false);
    env.send('b', { type: 'reportVoice' });
    env.send('a', { type: 'releaseVoice' });
    env.send('a', { type: 'setVoice', allowed: false });
    env.send('a', { type: 'setVoice', allowed: true });
    expect(env.lastRoom('a').voiceOff).toBe('reported');
  });

  it('in der Klassenstadt schaltet und gibt nur die Klassenleitung frei', () => {
    const env = talking(true);
    env.send('a', { type: 'setVoice', allowed: false });
    expect(env.lastRoom('a').voiceOff).toBeUndefined();
    const a = env.idOf('a');
    env.send('b', { type: 'reportVoice', member: a });
    env.send('a', { type: 'releaseVoice', member: a });
    expect(env.lastRoom('a').members.find((m) => m.id === a)?.voiceMuted).toBe(true);
    env.send('c', { type: 'releaseVoice', member: a });
    expect(env.lastRoom('a').members.find((m) => m.id === a)?.voiceMuted).toBeUndefined();
    env.send('c', { type: 'setVoice', allowed: false });
    expect(env.lastRoom('a').voiceOff).toBe('closed');
  });

  it('übersteht Speichern und Laden mit derselben Endzeit', () => {
    const env = talking(true);
    env.send('b', { type: 'reportVoice' });
    const until = env.lastRoom('a').voiceOffUntil;
    env.advance(60_000);
    env.reload();
    expect(env.current().snapshot().voicePausedUntil).toBe(until);
    env.advance(VOICE_PAUSE_MS);
    env.current().tick();
    expect(env.lastRoom('a').voiceOff).toBeUndefined();
  });

  it('ältere Schnappschüsse mit Dauer-Aus laden und werden nach der Pause frei', () => {
    const env = talking(true);
    const last = env.current().snapshot().lastActivity;
    env.reload((s) => {
      s.voiceReported = s.rounds;
    });
    expect(env.current().snapshot().voicePausedUntil).toBe(last + VOICE_PAUSE_MS);
    expect(env.current().snapshot().voiceReported).toBeUndefined();
    env.advance(VOICE_PAUSE_MS);
    env.current().tick();
    expect(env.lastRoom('a').voiceOff).toBeUndefined();
  });
});
