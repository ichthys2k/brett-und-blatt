import { describe, expect, it } from 'vitest';
import {
  CHAT_BLOCKS,
  CHAT_GROUPS,
  CHAT_HISTORY_MAX,
  CHAT_MIN_INTERVAL_MS,
  CHAT_PER_WINDOW,
  CHAT_SYMBOLS,
  CHAT_WINDOW_MS,
  PROTOCOL_VERSION,
  ROOM_EMOJIS,
  Room,
  TAVERN_REPORTER_MIN_MS,
  chatBlockText,
  chatBlocksOfGroup,
  chatEventValid,
  chatSymbolLabel,
  chatTake,
  isChatBlockId,
  isChatSymbolId,
  pushChatEntry,
  worldEventAllowed,
  type ClassChatEntry,
  type RoomDeps,
  type ServerMessage,
} from '../src';

/* Klassenchat aus festen Bausteinen (#1865): geschlossene Liste, nur Kennungen im Netz, Server setzt Absender und Zeit. */
describe('Klassenchat: Katalog', () => {
  it('hat etwa 30 Bausteine in fünf Gruppen und zwölf Symbole, ohne Doppelte, Zahlen oder Links', () => {
    expect(CHAT_BLOCKS.length).toBeGreaterThanOrEqual(30);
    expect(CHAT_SYMBOLS.length).toBe(12);
    expect(new Set(CHAT_BLOCKS.map((b) => b.id)).size).toBe(CHAT_BLOCKS.length);
    expect(new Set(CHAT_BLOCKS.map((b) => b.text)).size).toBe(CHAT_BLOCKS.length);
    expect(new Set(CHAT_SYMBOLS.map((s) => s.id)).size).toBe(CHAT_SYMBOLS.length);
    for (const g of CHAT_GROUPS) expect(chatBlocksOfGroup(g.id).length).toBeGreaterThan(0);
    for (const b of CHAT_BLOCKS) {
      expect(b.id).toMatch(/^[a-z0-9-]{1,24}$/);
      expect(CHAT_GROUPS.some((g) => g.id === b.group)).toBe(true);
      expect(b.text.length).toBeLessThanOrEqual(45);
      expect(b.text).not.toMatch(/[0-9@]|https?:|www\./i);
    }
  });

  it('enthält die geforderten Schulbausteine', () => {
    const texts = CHAT_BLOCKS.map((b) => b.text);
    for (const t of ['Ich bin fertig.', 'Ich brauche Hilfe.', 'Kannst du mir helfen?', 'Wie geht die Aufgabe?']) expect(texts).toContain(t);
  });

  it('kennt Kennungen nur aus der Liste', () => {
    expect(isChatBlockId('hallo')).toBe(true);
    expect(chatBlockText('hallo')).toBe('Hallo!');
    for (const v of ['Hallo!', '', 'x', 3, null, undefined, {}, ['hallo']]) expect(isChatBlockId(v)).toBe(false);
    expect(chatBlockText('Hallo!')).toBeNull();
    expect(isChatSymbolId('herz')).toBe(true);
    expect(chatSymbolLabel('herz')).toBe('Herz');
    for (const v of ['❤', 'Herz', 1, null]) expect(isChatSymbolId(v)).toBe(false);
  });

  it('prüft das Ereignis: Absender, kein gerichtetes Senden, Symbol optional aber gültig', () => {
    const ok = { type: 'chat', id: 'hallo', by: 'm1' };
    expect(chatEventValid(ok, 'm1', false)).toBe(true);
    expect(chatEventValid({ ...ok, sym: 'herz' }, 'm1', false)).toBe(true);
    expect(chatEventValid(ok, 'm1', true)).toBe(false);
    expect(chatEventValid({ ...ok, by: 'm2' }, 'm1', false)).toBe(false);
    expect(chatEventValid({ ...ok, id: 'frei' }, 'm1', false)).toBe(false);
    expect(chatEventValid({ ...ok, sym: 'frei' }, 'm1', false)).toBe(false);
    expect(chatEventValid({ ...ok, id: undefined }, 'm1', false)).toBe(false);
  });
});

describe('Klassenchat: Bremse und Verlauf', () => {
  it('lässt höchstens eine Nachricht je 1,5 s und zehn je 30 s durch', () => {
    const t: number[] = [];
    expect(chatTake(t, 0)).toBe(true);
    expect(chatTake(t, CHAT_MIN_INTERVAL_MS - 1)).toBe(false);
    let now = 0;
    let sent = 1;
    // Alle 1,5 s fünfzehn Versuche (22,5 s, innerhalb eines Fensters): nur zehn kommen durch.
    for (let i = 0; i < 14; i += 1) {
      now += CHAT_MIN_INTERVAL_MS;
      if (chatTake(t, now)) sent += 1;
    }
    expect(sent).toBe(CHAT_PER_WINDOW);
    expect(chatTake(t, CHAT_WINDOW_MS + now)).toBe(true);
  });

  it('kürzt den Verlauf auf die neuesten 50', () => {
    const log: ClassChatEntry[] = [];
    for (let i = 0; i < CHAT_HISTORY_MAX + 7; i += 1) pushChatEntry(log, { from: 'a', name: 'A', id: 'hallo', at: i });
    expect(log).toHaveLength(CHAT_HISTORY_MAX);
    expect(log[0].at).toBe(7);
    expect(log[log.length - 1].at).toBe(CHAT_HISTORY_MAX + 6);
  });
});

describe('Klassenchat: Welt-Ereignis prüfen', () => {
  const wire = (p: unknown) => JSON.stringify({ k: 'e', s: 1, p });
  it('nimmt nur gültige, ungerichtete Nachrichten mit richtigem Absender an', () => {
    expect(worldEventAllowed(wire({ type: 'chat', id: 'hallo', by: 'm1' }), 'm1', null, true, false)).toBe(true);
    expect(worldEventAllowed(wire({ type: 'chat', id: 'hallo', sym: 'herz', by: 'm1' }), 'm1', null, true, false)).toBe(true);
    expect(worldEventAllowed(wire({ type: 'chat', id: 'hallo', by: 'm1' }), 'm1', null, true, true)).toBe(false);
    expect(worldEventAllowed(wire({ type: 'chat', id: 'hallo', by: 'm2' }), 'm1', null, true, false)).toBe(false);
    expect(worldEventAllowed(wire({ type: 'chat', id: 'Hallo!', by: 'm1' }), 'm1', null, true, false)).toBe(false);
  });
});

type Kind = 'private' | 'public' | 'tavern' | 'dorf' | 'klassenstadt';

function setup(kind: Kind = 'private', count = 3, freitext = false) {
  let time = 1_000_000;
  const inbox = new Map<string, ServerMessage[]>();
  const deps: RoomDeps = {
    now: () => time,
    findGame: () => undefined,
    botRunner: { run: async () => null } as unknown as RoomDeps['botRunner'],
    randomSeed: () => 'SEED',
    send: (c, m) => inbox.set(c, [...(inbox.get(c) ?? []), JSON.parse(JSON.stringify(m)) as ServerMessage]),
    close: () => undefined,
    ...(freitext ? { chatFreitext: true } : {}),
  };
  const room = new Room(ROOM_EMOJIS.slice(0, 4).join(''), deps, kind === 'public' || kind === 'tavern' || kind === 'dorf');
  if (kind === 'tavern') room.makeTavern();
  else if (kind === 'dorf') room.makeDorf();
  else if (kind === 'klassenstadt') room.makeKlassenstadt();
  else room.makeWorld();
  const send = (id: string, m: object) => room.receive(id, JSON.stringify(m));
  const join = (id: string) => {
    room.connect(id);
    send(id, { type: 'hello', protocol: PROTOCOL_VERSION, token: `token-${id}-0123456789abcdef`, name: `Name ${id}`, avatar: '🦊', invite: room.inviteKey ?? undefined });
    send(id, { type: 'world', on: true });
  };
  for (let i = 0; i < count; i += 1) join(`c${i}`);
  // In der Klassenstadt ist c0 die Klassenleitung.
  if (kind === 'klassenstadt') room.markClassLead('token-c0-0123456789abcdef');
  const chats = (id: string) => (inbox.get(id) ?? []).filter((m) => m.type === 'classChat') as Extract<ServerMessage, { type: 'classChat' }>[];
  const worldEvents = (id: string) => (inbox.get(id) ?? []).filter((m) => m.type === 'worldEvent').length;
  const say = (id: string, p: Record<string, unknown> = {}) =>
    send(id, { type: 'worldEvent', payload: JSON.stringify({ k: 'e', s: 1, p: { type: 'chat', id: 'hallo', by: 'x', ...p } }) });
  const memberId = (id: string) => (inbox.get(id) ?? []).find((m): m is Extract<ServerMessage, { type: 'welcome' }> => m.type === 'welcome')!.you;
  return { inbox, room, send, join, chats, worldEvents, say, memberId, advance: (ms: number) => (time += ms), now: () => time };
}

describe('Klassenchat: Server', () => {
  it('schickt die Nachricht an alle im Raum, auch an den Absender, mit Absender, Namen und Zeit vom Server', () => {
    const env = setup();
    env.say('c0', { by: env.memberId('c0'), sym: 'herz' });
    for (const id of ['c0', 'c1', 'c2']) {
      const got = env.chats(id).filter((m) => !m.history);
      expect(got).toHaveLength(1);
      expect(got[0].entries).toEqual([{ from: env.memberId('c0'), name: 'Name c0', id: 'hallo', sym: 'herz', at: env.now() }]);
    }
    expect(env.worldEvents('c1')).toBe(0); // nie als rohes Ereignis weitergereicht
  });

  it('nimmt keinen falschen Absender an: nur die eigene Kennung zählt', () => {
    const env = setup();
    env.say('c0', { by: env.memberId('c1') });
    env.say('c0', { by: 'x' });
    expect(env.chats('c1')).toHaveLength(0);
  });

  it('verwirft unbekannte Bausteine und Symbole, Freitext und gerichtete Nachrichten', () => {
    const env = setup();
    const me = env.memberId('c0');
    env.say('c0', { by: me, id: 'Hallo zusammen!' });
    env.advance(CHAT_MIN_INTERVAL_MS);
    env.say('c0', { by: me, sym: '❤' });
    env.advance(CHAT_MIN_INTERVAL_MS);
    env.say('c0', { by: me, text: 'frei', id: undefined });
    env.advance(CHAT_MIN_INTERVAL_MS);
    env.send('c0', { type: 'worldEvent', to: env.memberId('c1'), payload: JSON.stringify({ k: 'e', s: 1, p: { type: 'chat', id: 'hallo', by: me } }) });
    expect(env.chats('c1')).toHaveLength(0);
    expect(env.chats('c2')).toHaveLength(0);
  });

  it('streut Zusatzfelder nicht weiter (nur Baustein und Symbol erscheinen)', () => {
    const env = setup();
    env.say('c0', { by: env.memberId('c0'), text: 'Freitext', url: 'http://x.example' });
    const entry = env.chats('c1')[0].entries[0];
    expect(Object.keys(entry).sort()).toEqual(['at', 'from', 'id', 'name']);
  });

  it('bremst zu schnelle Nachrichten', () => {
    const env = setup();
    const me = env.memberId('c0');
    env.say('c0', { by: me });
    env.say('c0', { by: me, id: 'danke' });
    expect(env.chats('c1')).toHaveLength(1);
    env.advance(CHAT_MIN_INTERVAL_MS);
    env.say('c0', { by: me, id: 'danke' });
    expect(env.chats('c1')).toHaveLength(2);
  });

  it.each<Kind>(['public', 'tavern', 'dorf'])('gibt es in einem öffentlichen Raum (%s) nicht', (kind) => {
    const env = setup(kind);
    env.say('c0', { by: env.memberId('c0') });
    for (const id of ['c0', 'c1', 'c2']) expect(env.chats(id)).toHaveLength(0);
    expect(env.worldEvents('c1')).toBe(0); // auch nicht als rohes Ereignis
  });

  it('gilt in geschlossenen Räumen und in der Klassenstadt', () => {
    const env = setup('klassenstadt');
    env.say('c1', { by: env.memberId('c1') });
    expect(env.chats('c2')).toHaveLength(1);
  });

  it('zeigt Nachzüglern den Verlauf, begrenzt auf die letzten 50, und merkt ihn nicht im Schnappschuss', () => {
    const env = setup('private', 2);
    const me = env.memberId('c0');
    for (let i = 0; i < CHAT_HISTORY_MAX + 8; i += 1) {
      env.advance(CHAT_MIN_INTERVAL_MS);
      if (i % 9 === 8) env.advance(CHAT_WINDOW_MS);
      env.say('c0', { by: me, id: i % 2 ? 'danke' : 'hallo' });
    }
    env.join('late');
    const history = env.chats('late');
    expect(history).toHaveLength(1);
    expect(history[0].history).toBe(true);
    expect(history[0].entries).toHaveLength(CHAT_HISTORY_MAX);
    expect(history[0].entries.map((e) => e.at)).toEqual([...history[0].entries.map((e) => e.at)].sort((a, b) => a - b));
    const json = JSON.stringify(env.room.snapshot());
    expect(json).not.toContain('classChat');
    expect(json).not.toContain('"danke"');
    expect(json).not.toContain('"from"');
    expect(json).not.toContain('"at":1');
  });

  it('hängt den Chat nicht an die Speicherung (deps.changed)', () => {
    let changed = 0;
    const env = setup();
    (env.room as unknown as { deps: RoomDeps }).deps.changed = () => (changed += 1);
    const before = changed;
    env.say('c0', { by: env.memberId('c0') });
    expect(changed).toBe(before);
  });

  it('ohne Welt-Verbindung kommt nichts an, auch kein Verlauf', () => {
    const env = setup();
    env.say('c0', { by: env.memberId('c0') });
    env.room.connect('plain');
    env.send('plain', { type: 'hello', protocol: PROTOCOL_VERSION, token: 'token-plain-0123456789abcdef', name: 'Plain', avatar: '🦊', invite: env.room.inviteKey ?? undefined });
    expect(env.chats('plain')).toHaveLength(0);
  });

  it('Ruhe bitte: neue Nachrichten der Klasse entfallen, die Leitung darf weiter schreiben', () => {
    const env = setup('klassenstadt');
    const lead = env.memberId('c0');
    env.send('c0', { type: 'setQuiet', on: true });
    env.say('c1', { by: env.memberId('c1') });
    expect(env.chats('c2')).toHaveLength(0);
    env.say('c0', { by: lead });
    expect(env.chats('c2')).toHaveLength(1);
    expect(env.chats('c2')[0].entries[0].from).toBe(lead);
    env.send('c0', { type: 'setQuiet', on: false });
    env.advance(CHAT_MIN_INTERVAL_MS);
    env.say('c1', { by: env.memberId('c1') });
    expect(env.chats('c2')).toHaveLength(2);
  });

  it('eine gemeldete (ausgeblendete) Person bleibt still, ihr alter Verlauf auch', () => {
    const env = setup('private', 4);
    const target = env.memberId('c3');
    env.say('c3', { by: target });
    env.advance(TAVERN_REPORTER_MIN_MS);
    env.send('c0', { type: 'reportMember', member: target });
    env.send('c1', { type: 'reportMember', member: target });
    const before = env.chats('c0').length;
    env.advance(CHAT_MIN_INTERVAL_MS);
    env.say('c3', { by: target, id: 'danke' });
    expect(env.chats('c0')).toHaveLength(before);
    env.join('late');
    expect(env.chats('late')).toHaveLength(0); // ihre Nachrichten stehen nicht im Verlauf für Neue
    env.say('c1', { by: env.memberId('c1') });
    expect(env.chats('c0')).toHaveLength(before + 1);
  });
});

/* Freitext in der Klassenstadt (Konzept #1874): nur mit Schalter, nur in geschlossenen Räumen, geprüft und gebremst. */
describe('Klassenchat: Freitext der Klassenstadt', () => {
  const text = (env: ReturnType<typeof setup>, id: string, txt: unknown) =>
    env.send(id, { type: 'worldEvent', payload: JSON.stringify({ k: 'e', s: 1, p: { type: 'chat', txt, by: env.memberId(id) } }) });

  it('geht ohne den Schalter nicht durch', () => {
    const env = setup('private', 2, false);
    text(env, 'c0', 'Hallo zusammen');
    expect(env.chats('c1')).toHaveLength(0);
  });

  it('geht mit Schalter an alle, Name und Zeit setzt der Server', () => {
    const env = setup('private', 2, true);
    text(env, 'c0', '  Hallo   zusammen ');
    expect(env.chats('c1')[0].entries).toEqual([{ from: env.memberId('c0'), name: 'Name c0', id: '', txt: 'Hallo zusammen', at: env.now() }]);
  });

  it('weist Links, Kontaktdaten, Schimpfwörter und zu Langes ab', () => {
    const env = setup('private', 2, true);
    for (const t of ['http://x.example', 'ruf 0171 2345678 an', 'du Arschloch', 'a'.repeat(300)]) {
      text(env, 'c0', t);
      env.advance(CHAT_MIN_INTERVAL_MS);
    }
    expect(env.chats('c1')).toHaveLength(0);
  });

  it('gibt es in öffentlichen Räumen auch mit Schalter nicht', () => {
    const env = setup('public', 2, true);
    text(env, 'c0', 'Hallo');
    expect(env.chats('c1')).toHaveLength(0);
  });

  it('meldet dem Raum, dass Freitext erlaubt ist', () => {
    const roomOf = (env: ReturnType<typeof setup>) => [...(env.inbox.get('c0') ?? [])].reverse().find((m) => m.type === 'room') as Extract<ServerMessage, { type: 'room' }>;
    expect(roomOf(setup('private', 1, true)).freitext).toBe(true);
    expect(roomOf(setup('private', 1, false)).freitext).toBeUndefined();
    expect(roomOf(setup('public', 1, true)).freitext).toBeUndefined();
  });
});

/* „Ruhe bitte“ in der Klassenstadt: nur die Klassenleitung schaltet es, nur sie bleibt hörbar. */
describe('Klassenstadt: Ruhe bitte der Klassenleitung', () => {
  function stadt() {
    const env = setup('private', 3);
    env.room.makeKlassenstadt();
    const tokenOf = (id: string) => (env.room as unknown as { members: Map<string, { token: string }> }).members.get(env.memberId(id))!.token;
    env.room.markClassLead(tokenOf('c0'));
    return { ...env, tokenOf };
  }
  const quiet = (env: ReturnType<typeof stadt>, id: string, on: boolean) => env.send(id, { type: 'setQuiet', on });
  const roomOf = (env: ReturnType<typeof stadt>, id: string) => [...(env.inbox.get(id) ?? [])].reverse().find((m) => m.type === 'room') as Extract<ServerMessage, { type: 'room' }>;

  it('schaltet nur die Klassenleitung, nicht ein anderes Mitglied (auch nicht die Raumleitung)', () => {
    const env = stadt();
    quiet(env, 'c1', true);
    expect(roomOf(env, 'c2').klassenstadt?.quiet).toBeUndefined();
    quiet(env, 'c0', true);
    expect(roomOf(env, 'c2').klassenstadt?.quiet).toBe(true);
    quiet(env, 'c0', false);
    expect(roomOf(env, 'c2').klassenstadt?.quiet).toBeUndefined();
  });

  it('hält den Chat der anderen an, die Klassenleitung bleibt hörbar', () => {
    const env = stadt();
    quiet(env, 'c0', true);
    env.say('c1', { by: env.memberId('c1') });
    expect(env.chats('c2')).toHaveLength(0);
    env.say('c0', { by: env.memberId('c0') });
    expect(env.chats('c2')).toHaveLength(1);
    quiet(env, 'c0', false);
    env.advance(CHAT_MIN_INTERVAL_MS);
    env.say('c1', { by: env.memberId('c1') });
    expect(env.chats('c2')).toHaveLength(2);
  });

  it('sagt der Klassenleitung beim Betreten ihre Rolle, den anderen nicht', () => {
    const env = setup('private', 0);
    env.room.makeKlassenstadt();
    env.room.markClassLead('tok-lead-0123456789abcdef0123');
    const hello = (id: string, token: string) => (env.room.connect(id), env.send(id, { type: 'hello', protocol: PROTOCOL_VERSION, token, name: id, avatar: '🐶', invite: env.room.inviteKey ?? undefined }));
    hello('lead', 'tok-lead-0123456789abcdef0123');
    hello('kid', 'tok-kid-0123456789abcdef01234');
    expect(env.inbox.get('lead')!.some((m) => m.type === 'classRole')).toBe(true);
    expect(env.inbox.get('kid')!.some((m) => m.type === 'classRole')).toBe(false);
  });

  it('bleibt nach dem Speichern und Wiederherstellen erhalten', () => {
    const env = stadt();
    quiet(env, 'c0', true);
    const snapshot = env.room.snapshot();
    expect(snapshot.klassenstadt).toEqual({ quiet: true });
    const restored = Room.restore(JSON.parse(JSON.stringify(snapshot)), { now: () => 0, findGame: () => undefined, botRunner: { run: async () => null } as unknown as RoomDeps['botRunner'], randomSeed: () => 'S', send: () => undefined, close: () => undefined });
    expect(restored.isKlassenstadt()).toBe(true);
  });
});
