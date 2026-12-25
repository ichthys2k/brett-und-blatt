import { describe, expect, it } from 'vitest';
import { HOST_HANDOVER_MS, PROTOCOL_VERSION, ROOM_EMOJIS, Room, parseClientMessage, type ClientMessage, type RoomDeps, type RoomMessage, type ServerMessage } from '../src';

/* Klassendorf (D5 #1906): privater Welt-Raum einer Klasse; Leitung = Raumleitung, „Ruhe bitte“, Schließen, kein Sprachchat. */
const code = ROOM_EMOJIS.slice(0, 4).join('');
const wire = (p: unknown) => JSON.stringify({ k: 'e', s: 1, p });

function setup(opts: { isPublic?: boolean; village?: boolean } = {}) {
  let time = 1_000_000;
  const inbox = new Map<string, ServerMessage[]>();
  const closed = new Set<string>();
  const deps: RoomDeps = {
    now: () => time,
    findGame: () => undefined,
    botRunner: { run: async () => null } as unknown as RoomDeps['botRunner'],
    randomSeed: () => 'SEED',
    send: (c, m) => inbox.set(c, [...(inbox.get(c) ?? []), JSON.parse(JSON.stringify(m)) as ServerMessage]),
    close: (c) => closed.add(c),
  };
  const room = new Room(code, deps, opts.isPublic ?? false);
  if (opts.village !== false) room.makeKlassendorf();
  const client = (id: string) => {
    room.connect(id);
    const c = {
      send: (m: ClientMessage | Record<string, unknown>) => room.receive(id, JSON.stringify(m)),
      hello: () => c.send({ type: 'hello', protocol: PROTOCOL_VERSION, token: `token-${id}-0123456789abcdef`, name: `Name ${id}`, avatar: '🦊', invite: room.inviteKey ?? undefined }),
      room: () => [...(inbox.get(id) ?? [])].reverse().find((m) => m.type === 'room') as RoomMessage,
      types: () => (inbox.get(id) ?? []).map((m) => m.type),
      events: () => (inbox.get(id) ?? []).filter((m) => m.type === 'worldEvent') as Extract<ServerMessage, { type: 'worldEvent' }>[],
      errors: () => (inbox.get(id) ?? []).filter((m) => m.type === 'error') as Extract<ServerMessage, { type: 'error' }>[],
      me: () => (inbox.get(id) ?? []).find((m) => m.type === 'welcome') as { you: string },
      join: () => {
        c.hello();
        c.send({ type: 'world', on: true });
      },
    };
    return c;
  };
  return { room, client, closed, advance: (ms: number) => (time += ms) };
}

describe('Klassendorf (Raum)', () => {
  it('ist ein privater Welt-Raum mit Kennzeichen, ohne Sprachchat und ohne Fantasienamen', () => {
    const env = setup();
    const lead = env.client('lead');
    lead.hello();
    const view = lead.room();
    expect(view.klassendorf).toEqual({});
    expect(view.world).toBe(true);
    expect(view.lobby.isPublic).toBe(false);
    expect(view.dorf).toBeUndefined();
    expect(view.members[0]!.name).toBe('Name lead');
    expect(view.voiceOff).toBe('closed');
  });

  it('wird in einem öffentlichen Raum nie ein Klassendorf', () => {
    const env = setup({ isPublic: true });
    const a = env.client('a');
    a.hello();
    expect(a.room().klassendorf).toBeUndefined();
  });

  it('die Raumleitung kann den Sprachchat nicht einschalten', () => {
    const env = setup();
    const lead = env.client('lead');
    lead.hello();
    lead.send({ type: 'setVoice', allowed: true });
    expect(lead.errors()).toHaveLength(1);
    expect(lead.room().voiceOff).toBe('closed');
  });

  it('nur die Raumleitung schaltet „Ruhe bitte“; Standard aus', () => {
    const env = setup();
    const lead = env.client('lead');
    const kid = env.client('kid');
    lead.hello();
    kid.hello();
    expect(kid.room().klassendorf?.quiet).toBeUndefined();
    kid.send({ type: 'setQuiet', on: true });
    expect(kid.errors()).toHaveLength(1);
    expect(lead.room().klassendorf?.quiet).toBeUndefined();
    lead.send({ type: 'setQuiet', on: true });
    expect(kid.room().klassendorf?.quiet).toBe(true);
    lead.send({ type: 'setQuiet', on: false });
    expect(kid.room().klassendorf?.quiet).toBeUndefined();
  });

  it('„Ruhe bitte“ verwirft Schnellsätze, Emotes und Gesten der anderen, nicht die der Leitung', () => {
    const env = setup();
    const lead = env.client('lead');
    const kid = env.client('kid');
    lead.join();
    kid.join();
    const phrase = (by: string) => wire({ type: 'phrase', id: 1, by });
    const emote = (by: string) => wire({ type: 'emote', id: 'winken', by });
    const leadId = lead.me().you;
    const kidId = kid.me().you;
    kid.send({ type: 'worldEvent', payload: emote(kidId) });
    expect(lead.events()).toHaveLength(1); // ohne Ruhe kommt es an
    lead.send({ type: 'setQuiet', on: true });
    env.advance(2000);
    kid.send({ type: 'worldEvent', payload: emote(kidId) });
    kid.send({ type: 'worldEvent', payload: phrase(kidId) });
    kid.send({ type: 'worldEvent', to: leadId, payload: wire({ type: 'highfive', to: leadId, by: kidId }) });
    expect(lead.events()).toHaveLength(1);
    lead.send({ type: 'worldEvent', payload: emote(leadId) });
    expect(kid.events()).toHaveLength(1);
    // Zeichensignale (Rad, Schnellsatz im Raum-Kanal) entfallen ebenso
    const before = lead.types().filter((t) => t === 'signal').length;
    env.advance(2000);
    kid.send({ type: 'react', emoji: '👍' });
    expect(lead.types().filter((t) => t === 'signal').length).toBe(before);
    lead.send({ type: 'setQuiet', on: false });
    env.advance(2000);
    kid.send({ type: 'worldEvent', payload: emote(kidId) });
    expect(lead.events()).toHaveLength(2);
  });

  it('die Leitung bleibt Leitung, auch wenn sie länger weg ist', () => {
    const env = setup();
    const lead = env.client('lead');
    const kid = env.client('kid');
    lead.hello();
    kid.hello();
    const leadId = lead.me().you;
    env.room.disconnect('lead');
    env.advance(HOST_HANDOVER_MS + 1000);
    env.room.tick();
    expect(kid.room().hostId).toBe(leadId);
    kid.send({ type: 'setQuiet', on: true });
    expect(kid.errors()).toHaveLength(1);
  });

  it('„Dorf schließen“: nur die Leitung; alle anderen gehen, Neue kommen nicht mehr herein', () => {
    const env = setup();
    const lead = env.client('lead');
    const kid = env.client('kid');
    lead.hello();
    kid.hello();
    kid.send({ type: 'closeVillage' });
    expect(kid.errors()).toHaveLength(1);
    expect(lead.room().members).toHaveLength(2);
    lead.send({ type: 'closeVillage' });
    expect(kid.types()).toContain('kicked');
    expect(env.closed.has('kid')).toBe(true);
    expect(lead.room().members).toHaveLength(1);
    expect(lead.room().klassendorf?.closed).toBe(true);
    const late = env.client('late');
    late.hello();
    expect(late.errors()).toHaveLength(1);
    expect(env.closed.has('late')).toBe(true);
    // Auch das ausgeschlossene Kind kommt mit demselben Gerät nicht zurück
    const again = env.client('kid2');
    again.send({ type: 'hello', protocol: PROTOCOL_VERSION, token: 'token-kid-0123456789abcdef', name: 'Name kid', avatar: '🦊' });
    expect(again.types()).toContain('kicked');
  });

  it('Werkzeuge gibt es nur im Klassendorf', () => {
    const env = setup({ village: false });
    const a = env.client('a');
    a.hello();
    a.send({ type: 'setQuiet', on: true });
    a.send({ type: 'closeVillage' });
    expect(a.errors()).toHaveLength(2);
    expect(a.room().klassendorf).toBeUndefined();
  });

  it('übersteht das Speichern samt Ruhe und Schließen', () => {
    const env = setup();
    const lead = env.client('lead');
    lead.hello();
    lead.send({ type: 'setQuiet', on: true });
    const restored = Room.restore(JSON.parse(JSON.stringify(env.room.snapshot())), { ...(env.room as unknown as { deps: RoomDeps }).deps });
    expect(restored.isKlassendorf()).toBe(true);
    const snap = JSON.parse(JSON.stringify(restored.snapshot()));
    expect(snap.klassendorf).toEqual({ quiet: true });
    expect(snap.world).toBe(true);
  });

  it('die neuen Nachrichten werden gelesen und streng geprüft', () => {
    expect(parseClientMessage(JSON.stringify({ type: 'setQuiet', on: true }))).toEqual({ type: 'setQuiet', on: true });
    expect(parseClientMessage(JSON.stringify({ type: 'setQuiet', on: 'ja' }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ type: 'closeVillage' }))).toEqual({ type: 'closeVillage' });
  });
});

describe('Party-Raum (#1971)', () => {
  it('meldet den Party-Code nur in privaten Räumen und nur gültige Codes', () => {
    const priv = setup({ village: false });
    priv.room.setParty(code);
    const a = priv.client('a');
    a.hello();
    expect(a.room().party).toBe(code);
    const bad = setup({ village: false });
    bad.room.setParty('kein Code');
    const b = bad.client('b');
    b.hello();
    expect(b.room().party).toBeUndefined();
    const pub = setup({ isPublic: true, village: false });
    pub.room.setParty(code);
    const c = pub.client('c');
    c.hello();
    expect(c.room().party).toBeUndefined();
  });
});
