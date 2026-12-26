import { describe, expect, it } from 'vitest';
import { PARTY_INVITE_GAP_MS, PARTY_INVITE_MAX, PARTY_INVITE_TTL_MS, PARTY_INVITE_WINDOW_MS, PROTOCOL_VERSION, ROOM_EMOJIS, Room, parseClientMessage, type ClientMessage, type RoomDeps, type ServerMessage } from '../src';

/* Einladung in die Party über die Figur: nur privat in der Stadt, nie in Klassenräumen, begrenzt, nur an die eingeladene Person. */
const code = ROOM_EMOJIS.slice(0, 4).join('');
const PARTY = ROOM_EMOJIS.slice(4, 8).join('');

function setup(opts: { isPublic?: boolean; hub?: string; prepare?: (room: Room) => void } = {}) {
  let time = 1_000_000;
  const inbox = new Map<string, ServerMessage[]>();
  const deps: RoomDeps = {
    now: () => time,
    findGame: () => undefined,
    botRunner: { run: async () => null } as unknown as RoomDeps['botRunner'],
    randomSeed: () => 'SEED',
    send: (c, m) => inbox.set(c, [...(inbox.get(c) ?? []), JSON.parse(JSON.stringify(m)) as ServerMessage]),
    close: () => {},
  };
  const room = new Room(code, deps, opts.isPublic ?? false);
  room.makeWorld();
  room.makeHub(opts.hub ?? 'mutschelbach');
  opts.prepare?.(room);
  const client = (id: string, inWorld = true) => {
    room.connect(id);
    const c = {
      send: (m: ClientMessage) => room.receive(id, JSON.stringify(m)),
      offered: () => [...(inbox.get(id) ?? [])].reverse().find((m) => m.type === 'room')?.partyInvites === true,
      id: () => (inbox.get(id) ?? []).find((m) => m.type === 'welcome')!.you as string,
      invites: () => (inbox.get(id) ?? []).filter((m) => m.type === 'partyInvite'),
      errors: () => (inbox.get(id) ?? []).filter((m) => m.type === 'error') as Extract<ServerMessage, { type: 'error' }>[],
      invite: (to: string) => c.send({ type: 'partyInvite', member: to, party: PARTY }),
    };
    c.send({ type: 'hello', protocol: PROTOCOL_VERSION, token: `token-${id}-0123456789abcdef`, name: `Name ${id}`, avatar: '🦊', invite: room.inviteKey ?? undefined });
    if (inWorld) c.send({ type: 'world', on: true });
    return c;
  };
  return { room, client, advance: (ms: number) => (time += ms) };
}

describe('Einladung in die Party über die Figur', () => {
  it('prüft die Form der Nachricht', () => {
    expect(parseClientMessage(JSON.stringify({ type: 'partyInvite', member: 'm2', party: PARTY, text: 'Hallo' }))).toEqual({ type: 'partyInvite', member: 'm2', party: PARTY });
    expect(parseClientMessage(JSON.stringify({ type: 'partyInvite', member: 'm2', party: 'komm her' }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ type: 'partyInvite', party: PARTY }))).toBeNull();
  });

  it('geht im privaten Raum der Stadt nur an die eingeladene Person', () => {
    const env = setup();
    const [a, b, c] = [env.client('a'), env.client('b'), env.client('c')];
    a.invite(b.id());
    expect(b.invites()).toEqual([{ type: 'partyInvite', from: a.id(), party: PARTY, ttlMs: PARTY_INVITE_TTL_MS }]);
    expect(a.invites()).toEqual([]);
    expect(c.invites()).toEqual([]);
    expect(a.errors()).toEqual([]);
    expect(a.offered()).toBe(true);
  });

  it.each([
    ['öffentlicher Raum', { isPublic: true }],
    ['öffentliche Stadt', { prepare: (r: Room) => r.makeDorf() }],
    ['Klassenstadt', { prepare: (r: Room) => r.makeKlassenstadt() }],
    ['Klassendorf', { prepare: (r: Room) => r.makeKlassendorf() }],
    ['Tisch einer Klasse', { prepare: (r: Room) => r.makeClassTable() }],
    ['andere Welt', { hub: 'kloetzchenland' }],
  ])('%s: abgewiesen', (_, opts) => {
    const env = setup(opts);
    const a = env.client('a');
    const b = env.client('b');
    expect(b.offered()).toBe(false);
    a.invite(b.id());
    expect(b.invites()).toEqual([]);
    expect(a.errors().map((e) => e.code)).toEqual(['notAllowed']);
  });

  it('nur zwischen Personen, die in der Welt sind, nie an sich selbst', () => {
    const env = setup();
    const a = env.client('a');
    const b = env.client('b', false);
    a.invite(b.id());
    a.invite(a.id());
    b.invite(a.id());
    expect(a.invites()).toEqual([]);
    expect(b.invites()).toEqual([]);
    expect(a.errors()).toHaveLength(2);
  });

  it('bremst: Abstand, je Person nur eine gültige Einladung, Höchstzahl im Fenster', () => {
    const env = setup();
    const a = env.client('a');
    const others = Array.from({ length: PARTY_INVITE_MAX + 1 }, (_, i) => env.client(`p${i}`));
    a.invite(others[0]!.id());
    a.invite(others[1]!.id());
    expect(others[1]!.invites()).toEqual([]);
    env.advance(PARTY_INVITE_GAP_MS);
    a.invite(others[0]!.id());
    expect(others[0]!.invites()).toHaveLength(1);
    expect(a.errors().map((e) => e.code)).toEqual(['tooFast', 'tooFast']);
    for (let i = 1; i <= PARTY_INVITE_MAX; i++) {
      env.advance(PARTY_INVITE_GAP_MS);
      a.invite(others[i]!.id());
    }
    expect(others[PARTY_INVITE_MAX - 1]!.invites()).toHaveLength(1);
    expect(others[PARTY_INVITE_MAX]!.invites()).toEqual([]);
    env.advance(PARTY_INVITE_WINDOW_MS);
    a.invite(others[PARTY_INVITE_MAX]!.id());
    expect(others[PARTY_INVITE_MAX]!.invites()).toHaveLength(1);
  });

  it('wer gemeldet wurde, erreicht die meldende Person nicht mehr und merkt nichts davon', () => {
    const env = setup();
    const a = env.client('a');
    const b = env.client('b');
    b.send({ type: 'reportMember', member: a.id() });
    a.invite(b.id());
    expect(b.invites()).toEqual([]);
    expect(a.errors()).toEqual([]);
  });
});
