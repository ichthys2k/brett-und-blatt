import { describe, expect, it } from 'vitest';
import {
  PROTOCOL_VERSION, PUBLIC_WORLDS_PEACEFUL, WORLD_MODE_PUBLIC_PAUSE, ROOM_EMOJIS, Room, WORLD_MOBS_PER_SECOND, WORLD_MOB_HITS_PER_SECOND, WORLD_MODE_PAUSE_MS, WORLD_MODE_VOTE_MS,
  freshWorldMode, parseClientMessage, proposeWorldMode, restoreWorldMode, settleWorldMode, voteWorldMode, worldModeAllowed, worldModeInfo, worldModeMajority,
  type RoomDeps, type ServerMessage, type WorldModeState,
} from '../src';

/* Spielmodus der Welten (#2230): Mehrheit der Anwesenden, Gleichstand bleibt, Klassenleitung darf zurückstellen. */
const T = 1000;
const four = ['a', 'b', 'c', 'd'];

describe('Spielmodus: Regeln', () => {
  it('braucht mehr als die Hälfte', () => expect([1, 2, 3, 4, 5].map(worldModeMajority)).toEqual([1, 2, 2, 3, 3]));

  it('gilt allein sofort, in beide Richtungen', () => {
    const on = proposeWorldMode(freshWorldMode(), 'a', 'ueberleben', ['a'], T)!;
    expect(on).toMatchObject({ mode: 'ueberleben', ballot: null });
    expect(proposeWorldMode(on, 'a', 'friedlich', ['a'], T)).toMatchObject({ mode: 'friedlich', ballot: null });
  });

  it('wechselt mit der Mehrheit und bleibt bei Gleichstand', () => {
    const ask = proposeWorldMode(freshWorldMode(), 'a', 'ueberleben', four, T)!;
    expect(ask).toMatchObject({ mode: 'friedlich', ballot: { yes: ['a'], no: [] } });
    const two = voteWorldMode(ask, 'b', true, four, T)!;
    expect(two.mode).toBe('friedlich');
    expect(voteWorldMode(two, 'c', true, four, T)).toMatchObject({ mode: 'ueberleben', ballot: null });
    const no = voteWorldMode(voteWorldMode(two, 'c', false, four, T)!, 'd', false, four, T)!;
    expect(no).toEqual({ mode: 'friedlich', ballot: null, pausedUntil: T + WORLD_MODE_PAUSE_MS });
    expect(proposeWorldMode(no, 'b', 'ueberleben', four, T + 1)).toBeNull();
    expect(proposeWorldMode(no, 'b', 'ueberleben', four, T + WORLD_MODE_PAUSE_MS)?.ballot?.by).toBe('b');
  });

  it('lässt die Stimme ändern, zählt niemanden doppelt und keine Abwesenden', () => {
    let s = proposeWorldMode(freshWorldMode(), 'a', 'ueberleben', four, T)!;
    s = voteWorldMode(s, 'a', true, four, T)!;
    s = voteWorldMode(s, 'b', false, four, T)!;
    s = voteWorldMode(s, 'b', true, four, T)!;
    expect(s.ballot).toMatchObject({ yes: ['a', 'b'], no: [] });
    expect(voteWorldMode(s, 'fremd', true, four, T)).toBeNull();
    // c und d gehen: a und b sind jetzt alle.
    expect(settleWorldMode(s, ['a', 'b'], T).mode).toBe('ueberleben');
    // a und b gehen: ihre Stimmen zählen nicht mehr, die Abstimmung bleibt offen.
    expect(settleWorldMode(s, ['c', 'd'], T)).toBe(s);
    expect(settleWorldMode(s, four, T + WORLD_MODE_VOTE_MS)).toMatchObject({ mode: 'friedlich', ballot: null });
  });

  it('gibt der Leitung nur den Weg zurück zu friedlich', () => {
    const running = proposeWorldMode(freshWorldMode(), 'a', 'ueberleben', four, T)!;
    expect(proposeWorldMode(running, 'd', 'friedlich', four, T, true)).toEqual(freshWorldMode());
    expect(proposeWorldMode({ ...freshWorldMode(), mode: 'ueberleben' }, 'd', 'friedlich', four, T, true)?.mode).toBe('friedlich');
    expect(proposeWorldMode(freshWorldMode(), 'd', 'ueberleben', four, T, true)?.ballot?.yes).toEqual(['d']);
  });

  it('zeigt nur Zahlen und liest Unbekanntes als friedlich', () => {
    expect(worldModeInfo(freshWorldMode(), four)).toBeUndefined();
    const s = voteWorldMode(proposeWorldMode(freshWorldMode(), 'a', 'ueberleben', four, T)!, 'b', false, four, T)!;
    expect(worldModeInfo(s, four)).toEqual({ mode: 'friedlich', ballot: { want: 'ueberleben', by: 'a', yes: 1, no: 1, of: 4, until: T + WORLD_MODE_VOTE_MS } });
    for (const raw of [undefined, null, {}, { mode: 'x' }, 3]) expect(restoreWorldMode(raw)).toEqual(freshWorldMode());
    expect(restoreWorldMode(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });

  it('liest nur gültige Nachrichten', () => {
    expect(parseClientMessage(JSON.stringify({ type: 'worldMode', want: 'ueberleben' }))).toEqual({ type: 'worldMode', want: 'ueberleben' });
    expect(parseClientMessage(JSON.stringify({ type: 'worldMode', want: 'x' }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ type: 'worldModeVote', yes: 1 }))).toBeNull();
  });
});

type Kind = 'private' | 'public' | 'tavern' | 'klassendorf' | 'klassenstadt';
function setup(kind: Kind, count: number) {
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
  const room = new Room(ROOM_EMOJIS.slice(0, 4).join(''), deps, kind === 'public' || kind === 'tavern');
  if (kind === 'tavern') room.makeTavern();
  else if (kind === 'klassendorf') room.makeKlassendorf();
  else if (kind === 'klassenstadt') room.makeKlassenstadt();
  else room.makeWorld();
  const send = (id: string, m: object) => room.receive(id, JSON.stringify(m));
  for (let i = 0; i < count; i += 1) {
    room.connect(`c${i}`);
    send(`c${i}`, { type: 'hello', protocol: PROTOCOL_VERSION, token: `token-c${i}-0123456789abcdef`, name: `Name ${i}`, avatar: '🦊', invite: room.inviteKey ?? undefined });
    send(`c${i}`, { type: 'world', on: true });
  }
  const last = (id: string) => [...inbox.get(id)!].reverse().find((m) => m.type === 'room') as Extract<ServerMessage, { type: 'room' }>;
  const memberId = (id: string) => (inbox.get(id)!.find((m) => m.type === 'welcome') as Extract<ServerMessage, { type: 'welcome' }>).you;
  const raw = (id: string, p: object) => send(id, { type: 'worldEvent', payload: JSON.stringify({ k: 'e', s: 1, p }) });
  const got = (id: string, type = 'mobs') => inbox.get(id)!.filter((m) => m.type === 'worldEvent' && (JSON.parse(m.payload) as { p?: { type?: string } }).p?.type === type).length;
  const want = (id: string, w = 'ueberleben') => send(id, { type: 'worldMode', want: w });
  const vote = (id: string, yes: boolean) => send(id, { type: 'worldModeVote', yes });
  return { room, deps, inbox, send, last, memberId, raw, got, want, vote, advance: (ms: number) => (time += ms) };
}

describe('Spielmodus: Raum', () => {
  it('startet friedlich, stimmt ab und merkt sich den Modus über das Speichern hinweg', () => {
    const e = setup('private', 3);
    expect(e.last('c0').worldMode).toBeUndefined();
    e.want('c1');
    expect(e.last('c2').worldMode).toMatchObject({ mode: 'friedlich', ballot: { yes: 1, no: 0, of: 3 } });
    expect(JSON.stringify(e.last('c2').worldMode)).not.toContain('"yes":[');
    e.vote('c2', true);
    expect(e.last('c0').worldMode).toEqual({ mode: 'ueberleben' });
    const snap = JSON.parse(JSON.stringify(e.room.snapshot())) as ReturnType<Room['snapshot']>;
    expect(snap.worldMode?.mode).toBe('ueberleben');
    const old = { ...snap };
    delete old.worldMode;
    expect((Room.restore(old, e.deps) as unknown as { worldMode: WorldModeState | null }).worldMode).toBeNull();
    expect((Room.restore(snap, e.deps) as unknown as { worldMode: WorldModeState | null }).worldMode?.mode).toBe('ueberleben');
  });

  it('beendet die Abstimmung nach Ablauf und meldet den Weckzeitpunkt', () => {
    const e = setup('private', 2);
    e.want('c0');
    const until = e.last('c0').worldMode!.ballot!.until;
    expect(e.room.nextWakeup()).toBeLessThanOrEqual(until);
    e.advance(WORLD_MODE_VOTE_MS);
    e.room.tick();
    expect(e.last('c1').worldMode).toBeUndefined();
  });

  it('wertet neu aus, wenn jemand die Welt oder den Raum verlässt', () => {
    for (const leave of [(e: ReturnType<typeof setup>) => e.send('c2', { type: 'world', on: false }), (e: ReturnType<typeof setup>) => e.room.disconnect('c2'), (e: ReturnType<typeof setup>) => e.send('c2', { type: 'leave' })]) {
      const e = setup('private', 4);
      e.want('c0');
      e.vote('c1', true);
      expect(e.last('c0').worldMode?.mode).toBe('friedlich');
      leave(e);
      expect(e.last('c0').worldMode).toEqual({ mode: 'ueberleben' });
    }
  });

  it('eine Stelle entscheidet: öffentliche Welten stimmen ab, Taverne, Dorf und Tische bleiben friedlich', () => {
    expect(PUBLIC_WORLDS_PEACEFUL).toBe(false);
    expect(worldModeAllowed({ isPublic: false })).toBe(true);
    expect(worldModeAllowed({ isPublic: true })).toBe(true);
    expect(worldModeAllowed({ isPublic: true, strangers: true })).toBe(false);
    expect(worldModeAllowed({ isPublic: false, strangers: true })).toBe(false);
  });

  it('gibt es nicht in der Taverne und nicht außerhalb der Welt', () => {
    const t = setup('tavern', 1);
    t.want('c0');
    expect(t.last('c0').worldMode).toBeUndefined();
    const e = setup('private', 2);
    e.send('c0', { type: 'world', on: false });
    e.want('c0');
    expect(e.last('c1').worldMode).toBeUndefined();
  });

  it('lässt nur die Klassenleitung allein auf friedlich stellen', () => {
    const e = setup('klassenstadt', 3);
    const token = (e.room as unknown as { members: Map<string, { token: string }> }).members.get(e.memberId('c2'))!.token;
    e.room.markClassLead(token);
    e.want('c0');
    e.vote('c1', true);
    expect(e.last('c0').worldMode?.mode).toBe('ueberleben');
    e.want('c0', 'friedlich');
    expect(e.last('c0').worldMode).toMatchObject({ mode: 'ueberleben', ballot: { want: 'friedlich' } });
    e.want('c2', 'friedlich');
    expect(e.last('c0').worldMode).toBeUndefined();
    const dorf = setup('klassendorf', 3);
    dorf.want('c1');
    dorf.vote('c2', true);
    expect(dorf.last('c0').worldMode?.mode).toBe('ueberleben');
    dorf.want('c0', 'friedlich');
    expect(dorf.last('c0').worldMode).toBeUndefined();
  });

  it('öffentlich: die Mehrheit der Anwesenden schaltet um, Bauten bleiben gleich', () => {
    const e = setup('public', 3);
    e.raw('c0', { type: 'delta', delta: [0, 1, 0, 5, 3], by: e.memberId('c0') });
    const built = () => JSON.stringify(e.room.snapshot().worldState ?? null);
    const before = built();
    expect(before).toContain('"0,1,0":[5,-1,1,3]');
    e.want('c1');
    expect(e.last('c0').worldMode).toMatchObject({ mode: 'friedlich', ballot: { yes: 1, of: 3 } });
    e.vote('c2', true);
    expect(e.last('c0').worldMode).toEqual({ mode: 'ueberleben' });
    expect(built()).toBe(before);
    // Nicht gleich wieder zurück, danach schon.
    e.want('c0', 'friedlich');
    expect(e.last('c0').worldMode).toEqual({ mode: 'ueberleben' });
    e.advance(WORLD_MODE_PUBLIC_PAUSE.changed);
    e.want('c0', 'friedlich');
    e.vote('c1', true);
    expect(e.last('c0').worldMode).toBeUndefined();
    expect(built()).toBe(before);
  });

  it('öffentlich: nach einem Nein zwei Minuten Pause, auch über Schlafen und eine neue Welt hinweg', () => {
    const e = setup('public', 2);
    e.want('c0');
    e.vote('c1', false);
    e.advance(WORLD_MODE_PAUSE_MS);
    e.raw('c0', { type: 'reset', seed: 'neu', by: e.memberId('c0') });
    e.want('c0');
    expect(e.last('c1').worldMode).toBeUndefined();
    expect(e.room.snapshot().worldMode?.pausedUntil).toBeGreaterThan(0);
    e.advance(WORLD_MODE_PUBLIC_PAUSE.rejected);
    e.want('c0');
    expect(e.last('c1').worldMode?.ballot?.of).toBe(2);
  });

  it('öffentlich: ist die Welt leer, wird sie friedlich; private Welten behalten ihren Modus', () => {
    const leaves = [(e: ReturnType<typeof setup>, c: string) => e.send(c, { type: 'world', on: false }), (e: ReturnType<typeof setup>, c: string) => e.room.disconnect(c), (e: ReturnType<typeof setup>, c: string) => e.send(c, { type: 'leave' })];
    for (const leave of leaves) {
      const e = setup('public', 2);
      e.want('c0');
      e.vote('c1', true);
      leave(e, 'c0');
      expect(e.last('c1').worldMode?.mode).toBe('ueberleben');
      leave(e, 'c1');
      expect(e.room.snapshot().worldMode).toBeUndefined();
    }
    const p = setup('private', 1);
    p.want('c0');
    p.send('c0', { type: 'world', on: false });
    p.send('c0', { type: 'world', on: true });
    expect(p.last('c0').worldMode?.mode).toBe('ueberleben');
  });

  it('öffentlich: nach einem Neustart des Servers erbt niemand den Modus, ein schlafender Raum behält ihn', () => {
    const e = setup('public', 1);
    e.want('c0');
    const snap = JSON.parse(JSON.stringify(e.room.snapshot())) as ReturnType<Room['snapshot']>;
    const hello = (room: Room, id: string) => {
      room.connect(id);
      room.receive(id, JSON.stringify({ type: 'hello', protocol: PROTOCOL_VERSION, token: `token-${id}-0123456789abcdef`, name: id, avatar: '🦊', invite: room.inviteKey ?? undefined }));
      room.receive(id, JSON.stringify({ type: 'world', on: true }));
    };
    hello(Room.restore(snap, e.deps), 'neu');
    expect(e.last('neu').worldMode).toBeUndefined();
    const slept = Room.restore(snap, e.deps);
    slept.reattach('c0', e.memberId('c0'));
    slept.restoreFlags('c0', { world: true });
    hello(slept, 'spaeter');
    expect(e.last('spaeter').worldMode).toEqual({ mode: 'ueberleben' });
  });

  it('macht eine neue Welt friedlich', () => {
    const e = setup('private', 1);
    e.want('c0');
    expect(e.last('c0').worldMode?.mode).toBe('ueberleben');
    e.raw('c0', { type: 'reset', seed: 'neu', by: e.memberId('c0') });
    expect(e.last('c0').worldMode).toBeUndefined();
  });
});

describe('Welt-Mobs im Raum', () => {
  const mobs = (by: string, l: unknown = [[1, 0, 10, 70, 20, 0, 1]]) => ({ type: 'mobs', l, by });

  it('nimmt sie nur von dem Gerät, das die Welt rechnet, und in geprüfter Form', () => {
    const e = setup('private', 3);
    e.raw('c1', mobs(e.memberId('c1')));
    e.raw('c0', mobs(e.memberId('c1')));
    e.raw('c0', mobs(e.memberId('c0'), Array.from({ length: 33 }, () => [1, 0, 0, 0, 0, 0, 0])));
    e.raw('c0', mobs(e.memberId('c0'), [[1, 0, 'x', 0, 0, 0, 0]]));
    expect(e.got('c2')).toBe(0);
    e.raw('c0', mobs(e.memberId('c0')));
    expect(e.got('c2')).toBe(1);
    // Raumleitung nicht in der Welt: die kleinste Kennung übernimmt, genau eine Person.
    e.send('c0', { type: 'world', on: false });
    e.raw('c1', mobs(e.memberId('c1')));
    e.raw('c2', mobs(e.memberId('c2')));
    expect(e.got('c1') + e.got('c2')).toBe(3);
  });

  it('hat ein eigenes Kontingent und kommt nie in die Taverne', () => {
    const e = setup('private', 2);
    for (let i = 0; i < 20; i += 1) e.raw('c0', mobs(e.memberId('c0')));
    expect(e.got('c1')).toBe(WORLD_MOBS_PER_SECOND);
    e.raw('c0', { type: 'emote', id: 'winken', by: e.memberId('c0') });
    expect(e.got('c1', 'emote')).toBe(1);
    const open = setup('public', 2);
    open.raw('c0', mobs(open.memberId('c0')));
    expect(open.got('c1')).toBe(1);
    const p = setup('tavern', 2);
    p.raw('c0', mobs(p.memberId('c0')));
    expect(p.got('c1')).toBe(0);
  });

  it('umgeht mit einem versteckten „mobs“ keine Prüfung eines Bau-Ereignisses', () => {
    const e = setup('private', 2);
    e.raw('c0', { type: 'delta', delta: [0, 99_999, 0, 0, 1], by: 'fremd', x: { type: 'mobs' } });
    expect(e.got('c1', 'delta')).toBe(0);
  });

  const directed = (e: ReturnType<typeof setup>) => (id: string, p: object, target: string) =>
    e.send(id, { type: 'worldEvent', to: e.memberId(target), payload: JSON.stringify({ k: 'e', s: 1, p }) });

  it('reicht Treffer nur gerichtet an die rechnende Stelle und nur im Überlebensmodus weiter', () => {
    const e = setup('private', 3);
    const to = directed(e);
    const hit = (over: object = {}) => ({ type: 'mobtreffer', n: 5, k: 20, x: 0, z: -100, s: 6, by: e.memberId('c1'), ...over });
    to('c1', hit(), 'c0');
    expect(e.got('c0', 'mobtreffer')).toBe(0);
    e.want('c0');
    e.vote('c1', true);
    to('c1', hit(), 'c0');
    expect(e.got('c0', 'mobtreffer')).toBe(1);
    // Falsche Form, fremder Absender, an alle, an andere Mitspieler, von der Führung selbst: nichts davon.
    for (const bad of [{ k: 91 }, { k: -1 }, { n: 0 }, { s: 41 }, { x: 1.5 }, { by: e.memberId('c2') }]) to('c1', hit(bad), 'c0');
    e.raw('c1', hit());
    to('c1', hit(), 'c2');
    to('c0', hit({ by: e.memberId('c0') }), 'c1');
    expect([e.got('c0', 'mobtreffer'), e.got('c1', 'mobtreffer'), e.got('c2', 'mobtreffer')]).toEqual([1, 0, 0]);
    // Eigener Eimer: Bauen und Emotes leiden nicht.
    for (let i = 0; i < 40; i += 1) to('c1', hit(), 'c0');
    expect(e.got('c0', 'mobtreffer')).toBe(WORLD_MOB_HITS_PER_SECOND);
    e.raw('c1', { type: 'emote', id: 'winken', by: e.memberId('c1') });
    expect(e.got('c0', 'emote')).toBe(1);
    e.advance(1500);
    to('c1', hit(), 'c0');
    expect(e.got('c0', 'mobtreffer')).toBe(WORLD_MOB_HITS_PER_SECOND + 1);
  });

  it('lässt die Übergabe nur an die neue Führung durch und den Stand auch gerichtet', () => {
    const e = setup('private', 3);
    const to = directed(e);
    const stand = { ...mobs(e.memberId('c1')), type: 'mobstand', p: 7000 };
    to('c1', stand, 'c2');
    e.raw('c1', stand);
    to('c1', { ...stand, p: -1 }, 'c0');
    expect(e.got('c0', 'mobstand') + e.got('c2', 'mobstand')).toBe(0);
    to('c1', stand, 'c0');
    expect(e.got('c0', 'mobstand')).toBe(1);
    for (let i = 0; i < 10; i += 1) for (const t of ['c1', 'c2']) to('c0', mobs(e.memberId('c0')), t);
    to('c1', mobs(e.memberId('c1')), 'c2');
    expect([e.got('c1'), e.got('c2')]).toEqual([WORLD_MOBS_PER_SECOND, WORLD_MOBS_PER_SECOND]);
  });

  it('endet, sobald mehr als 32 in der Welt sind', () => {
    const e = setup('private', 32);
    e.want('c0');
    for (let i = 1; i < 17; i += 1) e.vote(`c${i}`, true);
    expect(e.last('c0').worldMode?.mode).toBe('ueberleben');
    e.room.connect('neu');
    e.send('neu', { type: 'hello', protocol: PROTOCOL_VERSION, token: 'token-neu-0123456789abcdef', name: 'Neu', avatar: '🦊', invite: e.room.inviteKey ?? undefined });
    e.send('neu', { type: 'world', on: true });
    expect(e.last('c0').members.filter((m) => m.world)).toHaveLength(33);
    expect(e.last('c0').worldMode).toBeUndefined();
  });
});
