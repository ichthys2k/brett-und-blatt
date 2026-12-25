/** Öffentliche Welten ohne Leitung; in privaten Räumen entscheidet der Server, wer anklopfen muss (auch Tisch-Bildschirme). */
import { describe, expect, it } from 'vitest';
import { DISPLAY_MEMBER, KNOCK_TTL_MS, MAX_DISPLAY_KNOCKS, PROTOCOL_VERSION, Room, WORLD_LEAD_TEXT_MAX, isRoomInvite, parseClientMessage, type ClientMessage, type RoomDeps, type RoomMessage, type RoomSnapshot, type ServerMessage } from '../src';

type Kind = 'private' | 'public' | 'publicHub' | 'round' | 'dorf' | 'tavern' | 'table' | 'klassenstadt';

function setup(kind: Kind) {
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
  const env = { room: new Room('🦊🍎🚀🎈', deps, kind !== 'private' && kind !== 'klassenstadt') };
  if (kind === 'private' || kind === 'public') env.room.makeWorld();
  if (kind === 'publicHub' || kind === 'round') {
    env.room.makeWorld();
    env.room.makeHub(kind === 'round' ? 'sammelfieber' : 'kloetzchenland');
  }
  if (kind === 'dorf') env.room.makeDorf();
  if (kind === 'tavern') env.room.makeTavern();
  if (kind === 'table') env.room.makeTable();
  if (kind === 'klassenstadt') env.room.makeKlassenstadt();
  const client = (id: string, name = id) => {
    env.room.connect(id);
    const all = () => inbox.get(id) ?? [];
    const last = <T extends ServerMessage['type']>(type: T) => [...all()].reverse().find((m) => m.type === type) as Extract<ServerMessage, { type: T }> | undefined;
    const send = (m: ClientMessage | Record<string, unknown>) => env.room.receive(id, JSON.stringify(m));
    return {
      id,
      send,
      last,
      token: `token-${name}-0123456789abcdef`,
      hello: (more: Record<string, unknown> = {}) => send({ type: 'hello', protocol: PROTOCOL_VERSION, token: `token-${name}-0123456789abcdef`, name, avatar: '🦊', ...more }),
      display: (more: Record<string, unknown> = {}) => send({ type: 'display', protocol: PROTOCOL_VERSION, ...more }),
      in: () => last('welcome') !== undefined,
      waiting: () => last('knock')?.state === 'waiting',
      me: () => last('welcome')!.you,
      room: () => last('room') as RoomMessage,
      wire: (p: Record<string, unknown>) => {
        time += 1000;
        send({ type: 'worldEvent', payload: JSON.stringify({ k: 'e', s: 1, p }) });
      },
      events: () => all().filter((m) => m.type === 'worldEvent').map((m) => (JSON.parse((m as { payload: string }).payload) as { p: { type: string } }).p.type),
    };
  };
  const restart = () => {
    env.room = Room.restore(JSON.parse(JSON.stringify(env.room.snapshot())) as RoomSnapshot, deps);
  };
  return { env, client, closed, restart, advance: (ms: number) => (time += ms) };
}

/** Zwei Leute in der Welt; `anna` war zuerst da. */
function world(kind: Kind) {
  const s = setup(kind);
  const anna = s.client('anna');
  anna.hello();
  const ben = s.client('ben');
  ben.hello({ invite: s.env.room.inviteKey ?? undefined });
  for (const c of [anna, ben]) c.send({ type: 'world', on: true });
  return { ...s, anna, ben };
}

const leaderEvents = (by: string) => [
  { type: 'reset', by, seed: 'neu' },
  { type: 'setRights', by, allowGuestsBuild: false },
  { type: 'checkpoints', by, list: [[0, 0, 0]] },
];

describe('Welt-Ereignisse der Leitung', () => {
  it.each(['public', 'publicHub', 'dorf', 'tavern', 'table'] as const)('öffentlich (%s): niemand setzt zurück oder ändert Rechte', (kind) => {
    const { env, anna, ben } = world(kind);
    for (const [from, to] of [[anna, ben], [ben, anna]] as const) {
      for (const event of leaderEvents(from.me())) from.wire(event);
      expect(to.events()).toEqual([]);
    }
    const state = env.room.snapshot().worldState;
    expect(state?.seed ?? null).toBeNull();
    expect(state?.allowGuests ?? true).toBe(true);
  });

  it('unter Fremden rechnet auch kein Gerät Kisten und Tiere für alle', () => {
    const { anna, ben } = world('dorf');
    anna.wire({ type: 'tiere', by: anna.me(), list: [] });
    anna.wire({ type: 'welt', by: anna.me(), seed: 'x', gen: 3 });
    expect(ben.events()).toEqual([]);
  });

  it('privat: nur die Raumleitung, wie bisher', () => {
    const { anna, ben } = world('private');
    for (const event of leaderEvents(ben.me()).slice(0, 2)) ben.wire(event);
    expect(anna.events()).toEqual([]);
    for (const event of leaderEvents(anna.me()).slice(0, 2)) anna.wire(event);
    expect(ben.events()).toEqual(['reset', 'setRights']);
  });

  it('Klassenstadt: Leitung unverändert', () => {
    const { anna, ben } = world('klassenstadt');
    anna.wire({ type: 'reset', by: anna.me(), seed: 'neu' });
    expect(ben.events()).toEqual(['reset']);
  });

  it('Rundenspiele beginnen auch öffentlich eine neue Runde, das Baurecht bleibt zu', () => {
    const { anna, ben } = world('round');
    anna.wire({ type: 'reset', by: anna.me(), mode: 'sammeln', island: 'wiese' });
    ben.wire({ type: 'reset', by: ben.me(), mode: 'sammeln', island: 'wiese' });
    expect(ben.events()).toEqual(['reset']);
    expect(anna.events()).toEqual([]);
  });

  it('freie Zeichenketten der Leitung bleiben kurz', () => {
    const { anna, ben } = world('private');
    anna.wire({ type: 'reset', by: anna.me(), seed: 'x'.repeat(WORLD_LEAD_TEXT_MAX + 1) });
    expect(ben.events()).toEqual([]);
    anna.wire({ type: 'reset', by: anna.me(), seed: 'x'.repeat(WORLD_LEAD_TEXT_MAX) });
    expect(ben.events()).toEqual(['reset']);
  });
});

describe('Anklopfen entscheidet der Server', () => {
  it('privat: Der bloße Raumcode klopft an, auch ohne das Feld `knock`', () => {
    const s = setup('private');
    const anna = s.client('anna');
    anna.hello();
    const ben = s.client('ben');
    ben.hello();
    expect([ben.in(), ben.waiting(), ben.last('room')]).toEqual([false, true, undefined]);
    ben.send({ type: 'world', on: true });
    expect(anna.room().members).toHaveLength(1);
    anna.send({ type: 'answerKnock', id: anna.room().knocks![0]!.id, ok: true });
    expect(ben.in()).toBe(true);
    // Als Bekannter kommt er künftig direkt herein.
    const again = s.client('ben2', 'ben');
    again.hello();
    expect(again.in()).toBe(true);
  });

  it('gültige Einladung: direkt; falsche: anklopfen; mit `knock` freiwillig anklopfen', () => {
    const s = setup('private');
    const anna = s.client('anna');
    anna.hello();
    const invite = anna.room().invite!;
    expect(isRoomInvite(invite)).toBe(true);
    const [ben, cara, dan] = ['ben', 'cara', 'dan'].map((n) => s.client(n));
    ben!.hello({ invite });
    cara!.hello({ invite: 'a'.repeat(16) });
    dan!.hello({ invite, knock: true });
    expect([ben!.in(), cara!.in(), dan!.in()]).toEqual([true, false, false]);
    expect(anna.room().knocks).toHaveLength(2);
  });

  it('nach dem Entfernen gilt der alte Einladungslink nicht mehr', () => {
    const s = setup('private');
    const anna = s.client('anna');
    anna.hello();
    const invite = anna.room().invite!;
    const ben = s.client('ben');
    ben.hello({ invite });
    anna.send({ type: 'kick', memberId: ben.me() });
    expect(anna.room().invite).not.toBe(invite);
    const other = s.client('andere-kennung');
    other.hello({ invite });
    expect(other.in()).toBe(false);
  });

  it('erwartete Geräte und geprüfte Zugehörigkeit klopfen nicht an', () => {
    const s = setup('private');
    s.env.room.expect(['token-ben-0123456789abcdef']);
    s.client('anna').hello();
    s.restart();
    const ben = s.client('ben');
    ben.hello();
    expect(ben.in()).toBe(true);
    const cara = s.client('cara');
    const hello = parseClientMessage(JSON.stringify({ type: 'hello', protocol: PROTOCOL_VERSION, token: cara.token, name: 'cara', avatar: '🦊' }))!;
    expect(s.env.room.wouldKnock(hello)).toBe(true);
    s.env.room.admit('cara');
    cara.hello();
    expect(cara.in()).toBe(true);
    // Die Prüfung gilt nur für diese Verbindung.
    s.env.room.disconnect('cara');
    s.client('dan').hello();
    expect(s.env.room.snapshot().members).toHaveLength(3);
  });

  it.each(['public', 'dorf', 'tavern', 'table', 'klassenstadt'] as const)('%s: ohne Anklopfen, ohne Einladungsschlüssel', (kind) => {
    const s = setup(kind);
    const [anna, ben, tv] = ['anna', 'ben', 'tv'].map((n) => s.client(n));
    anna!.hello();
    ben!.hello();
    expect(ben!.in()).toBe(true);
    expect(anna!.room().invite).toBeUndefined();
    tv!.display();
    expect(tv!.last('knock')).toBeUndefined();
  });

  it('Anklopfende und der Schlüssel überstehen das Schlafen; alte Stände ohne Schlüssel laden', () => {
    const s = setup('private');
    const anna = s.client('anna');
    anna.hello();
    const invite = anna.room().invite;
    const ben = s.client('ben');
    ben.hello();
    s.restart();
    s.env.room.connect('ben');
    const back = s.client('anna2', 'anna');
    back.hello();
    expect(back.room().invite).toBe(invite);
    s.client('cara').hello();
    const ids = back.room().knocks!.map((k) => k.id);
    expect(new Set(ids).size).toBe(2);
    back.send({ type: 'answerKnock', id: ids[0], ok: true });
    expect(ben.in()).toBe(true);
    const { invite: _, knocks: __, expected: ___, ...old } = s.env.room.snapshot();
    const restored = Room.restore(JSON.parse(JSON.stringify(old)) as RoomSnapshot, { now: () => 0, findGame: () => undefined, botRunner: { run: async () => null } as unknown as RoomDeps['botRunner'], randomSeed: () => 'S', send: () => undefined, close: () => undefined });
    expect(isRoomInvite(restored.inviteKey)).toBe(true);
  });
});

describe('Tisch-Bildschirm in privaten Räumen', () => {
  it('klopft an und sieht vorher nichts; nach dem Ja der Leitung ist er Bildschirm, kein Mitglied', () => {
    const s = setup('private');
    const anna = s.client('anna');
    anna.hello();
    const tv = s.client('tv');
    tv.display();
    expect([tv.waiting(), tv.last('room'), tv.last('welcome')]).toEqual([true, undefined, undefined]);
    expect(anna.room().knocks).toEqual([{ id: expect.any(String), name: 'Tisch-Bildschirm', avatar: '📺', display: true }]);
    anna.send({ type: 'answerKnock', id: anna.room().knocks![0]!.id, ok: true });
    expect(tv.last('welcome')?.you).toBe(DISPLAY_MEMBER);
    expect(anna.room()).toMatchObject({ displays: 1, members: [{ name: 'anna' }] });
  });

  it('kommt mit Einladungslink oder als Gerät eines Mitglieds direkt herein', () => {
    const s = setup('private');
    const anna = s.client('anna');
    anna.hello();
    const qr = s.client('qr');
    qr.display({ invite: anna.room().invite });
    const beamer = s.client('beamer');
    beamer.display({ token: anna.token });
    expect([qr.in(), beamer.in()]).toEqual([true, true]);
  });

  it('wartet auch, wenn noch niemand da ist; höchstens zwei gleichzeitig; ohne Antwort läuft es ab', () => {
    const s = setup('private');
    const screens = Array.from({ length: MAX_DISPLAY_KNOCKS + 1 }, (_, i) => s.client(`tv${i}`));
    for (const tv of screens) tv.display();
    expect(screens.map((tv) => tv.last('knock')?.state)).toEqual(['waiting', 'waiting', 'denied']);
    s.advance(KNOCK_TTL_MS);
    s.env.room.tick();
    expect(screens[0]!.last('knock')?.state).toBe('timeout');
    expect(s.closed.has('tv0')).toBe(true);
  });
});

describe('Protokoll', () => {
  const base = { type: 'hello', protocol: PROTOCOL_VERSION, token: 't'.repeat(20), name: 'x', avatar: '🐻' };
  it('liest Einladung und Party-Nachweis, Ungültiges entfällt', () => {
    const party = { code: '🦊🍎🚀🎈', key: 'k'.repeat(24) };
    expect(parseClientMessage(JSON.stringify({ ...base, invite: 'a1'.repeat(8), party }))).toMatchObject({ invite: 'a1'.repeat(8), party });
    const bad = parseClientMessage(JSON.stringify({ ...base, invite: 'kurz', party: { code: 'x', key: 'y' } }));
    expect(bad).toMatchObject({ type: 'hello' });
    expect(bad).not.toHaveProperty('invite');
    expect(bad).not.toHaveProperty('party');
    expect(parseClientMessage(JSON.stringify({ type: 'display', protocol: PROTOCOL_VERSION, invite: 'a1'.repeat(8) }))).toEqual({ type: 'display', protocol: PROTOCOL_VERSION, invite: 'a1'.repeat(8) });
  });
});
