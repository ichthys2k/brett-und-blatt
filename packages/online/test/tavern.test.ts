/** Öffentliche Taverne (VR-Taverne T9, #916; Vorgaben aus T8 #915). */
import { describe, expect, it } from 'vitest';
import {
  PROTOCOL_VERSION,
  ROOM_EMOJIS,
  Room,
  TAVERN_CAPACITY,
  TAVERN_CODES,
  TAVERN_HIDE_MS,
  TAVERN_REPORTER_MIN_MS,
  TavernReports,
  isTavernCode,
  parseClientMessage,
  randomRoomCode,
  tavernName,
  tavernNumber,
  type ClientMessage,
  type RoomDeps,
  type RoomMessage,
  type ServerMessage,
} from '../src';

function setup() {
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
  const room = new Room(TAVERN_CODES[0]!, deps, true);
  room.makeTavern();
  const client = (id: string, avatar = '🦊', name = `Echter Name ${id}`) => {
    room.connect(id);
    const c = {
      send: (m: ClientMessage | Record<string, unknown>) => room.receive(id, JSON.stringify(m)),
      hello: () => c.send({ type: 'hello', protocol: PROTOCOL_VERSION, token: `token-${id}-0123456789abcdef`, name, avatar, invite: room.inviteKey ?? undefined }),
      room: () => [...(inbox.get(id) ?? [])].reverse().find((m) => m.type === 'room') as RoomMessage,
      errors: () => (inbox.get(id) ?? []).filter((m) => m.type === 'error'),
      me: () => (inbox.get(id) ?? []).find((m) => m.type === 'welcome') as { you: string },
    };
    return c;
  };
  return { room, client, closed, inbox, advance: (ms: number) => (time += ms) };
}

describe('Öffentliche Taverne (T9)', () => {
  it('eine Verbindung meldet höchstens ein Mitglied an; ein zweites Anmelden mit anderer Kennung wird abgelehnt', () => {
    const t = setup();
    const a = t.client('a');
    a.hello();
    for (let i = 0; i < TAVERN_CAPACITY + 2; i++) a.send({ type: 'hello', protocol: PROTOCOL_VERSION, token: `token-weitere-${i}-0123456789abcdef`, name: `Name ${i}`, avatar: '🦊' });
    expect(a.errors().length).toBe(TAVERN_CAPACITY + 2);
    expect(a.room().members).toHaveLength(1);
    expect(t.room.presentCount()).toBe(1);
    // Dieselbe Kennung darf sich erneut anmelden (neuer Name nach dem Bearbeiten des Profils).
    a.hello();
    expect(a.errors().length).toBe(TAVERN_CAPACITY + 2);
    // Die übrigen Plätze bleiben für andere frei.
    for (let i = 1; i < TAVERN_CAPACITY; i++) t.client(`p${i}`).hello();
    expect(t.room.presentCount()).toBe(TAVERN_CAPACITY);
    expect(t.closed.size).toBe(0);
  });

  it('reservierte Codes: vier gleiche Emojis, Nummern 1 …, zufällige Codes meiden sie', () => {
    expect(TAVERN_CODES[0]).toBe(ROOM_EMOJIS[0]!.repeat(4));
    expect(tavernNumber(TAVERN_CODES[2]!)).toBe(3);
    expect(tavernNumber('🦊🍎🚀🎈')).toBeNull();
    expect(isTavernCode(TAVERN_CODES[8]!)).toBe(true);
    // Der Server würfelt neu, wenn ein Taverne-Code fällt; der Code selbst ist gültig.
    expect(randomRoomCode(() => 0)).toBe(TAVERN_CODES[0]);
  });

  it('gewählter Name; tavernName bleibt als Hilfsfunktion', () => {
    expect(tavernName('🦊', 'm7')).toBe('Fuchs 18');
    expect(tavernName('🙂', 'm0')).toBe('Gast 11');
    const env = setup();
    const a = env.client('a', '🦊', 'Anna Müller');
    a.hello();
    const name = a.room().members[0]!.name;
    expect(name).toBe('Anna Müller');
    expect(a.room().tavern).toBe(true);
    expect(a.room().voiceOff).toBe('public');
    a.send({ type: 'setName', name: 'Anna', avatar: '🐻' });
    expect(a.room().members[0]!.name).toBe('Anna');
  });

  it('niemand hat Rechte über Fremde: kein Entfernen, Umbenennen, Sperren, privat Schalten, keine Sprache', () => {
    const env = setup();
    const a = env.client('a');
    const b = env.client('b');
    a.hello();
    b.hello();
    const bId = b.me().you;
    for (const m of [
      { type: 'kick', memberId: bId },
      { type: 'renameMember', memberId: bId, name: 'X', avatar: '🐶' },
      { type: 'setNamesLocked', locked: true },
      { type: 'setPublic', isPublic: false },
    ]) a.send(m);
    expect(a.room().members).toHaveLength(2);
    expect(a.room().lobby.isPublic).toBe(true);
    expect(a.errors().length).toBeGreaterThanOrEqual(4);
    a.send({ type: 'setVoice', allowed: true });
    expect(a.room().voiceOff).toBe('public');
  });

  it('die Raumleitung hat keine Gewalt über fremde Plätze und Anfragen (Audit SRV-B-11)', () => {
    const env = setup();
    const a = env.client('a');
    const b = env.client('b');
    a.hello();
    b.hello();
    const bId = b.me().you;
    const before = (env.inbox.get('a') ?? []).filter((m) => m.type === 'error').length;
    for (const m of [
      { type: 'unseat', index: 0 },
      { type: 'placeMember', memberId: bId, index: 0 },
      { type: 'answerJoin', memberId: bId, ok: false },
      { type: 'acceptAllJoins' },
      { type: 'fillSeats' },
    ]) a.send(m);
    expect(a.errors().length - before).toBe(5);
    // Eigener Platz geht weiter (hier ohne Spiel: Fehler nur wegen fehlendem Platz, nicht wegen der Taverne).
    const lobby = (env.room as unknown as { lobby: { seats: unknown[] } }).lobby;
    lobby.seats = [{ kind: 'human', memberId: bId }, { kind: 'human', memberId: null }];
    const errors = a.errors().length;
    a.send({ type: 'setSeat', index: 0, seat: 'open' });
    expect(a.errors().length).toBe(errors + 1);
    expect((lobby.seats[0] as { memberId: string }).memberId).toBe(bId);
    a.send({ type: 'takeSeat', index: 1 });
    expect(a.errors().length).toBe(errors + 1);
    expect((lobby.seats[1] as { memberId: string }).memberId).toBe(a.me().you);
    a.send({ type: 'leaveSeat' });
    expect((lobby.seats[1] as { memberId: string | null }).memberId).toBeNull();
    // Verkleinern würde b vom Platz werfen.
    a.send({ type: 'setSeatCount', count: 0 });
    expect(a.errors().length).toBe(errors + 2);
  });

  it('höchstens 16 Personen', () => {
    const env = setup();
    for (let i = 0; i < TAVERN_CAPACITY; i += 1) env.client(`p${i}`).hello();
    const extra = env.client('zu-viel');
    extra.hello();
    expect(env.closed.has('zu-viel')).toBe(true);
    expect(env.room.presentCount()).toBe(TAVERN_CAPACITY);
  });

  it('getrennte Mitglieder halten die Taverne nicht dauerhaft besetzt (Audit SRV-B-03)', () => {
    const env = setup();
    for (let i = 0; i < TAVERN_CAPACITY; i += 1) {
      env.client(`p${i}`).hello();
      env.advance(10);
      env.room.disconnect(`p${i}`);
    }
    expect(env.room.presentCount()).toBe(0);
    const next = env.client('neu');
    next.hello();
    expect(env.closed.has('neu')).toBe(false);
    expect(next.me().you).toBeTruthy();
    expect(env.room.presentCount()).toBe(1);
  });

  it('tick räumt getrennte Mitglieder nach 2 Minuten ab, Wiedereinstieg davor geht (Audit SRV-B-03)', () => {
    const env = setup();
    const a = env.client('a');
    const b = env.client('b');
    a.hello();
    b.hello();
    env.room.disconnect('b');
    env.advance(60_000);
    env.room.tick();
    expect(env.room.snapshot().members).toHaveLength(2);
    // Wiedereinstieg mit demselben Token behält die Kennung.
    const again = env.client('b2');
    again.send({ type: 'hello', protocol: PROTOCOL_VERSION, token: 'token-b-0123456789abcdef', name: 'x', avatar: '🦊' });
    expect(again.me().you).toBe(b.me().you);
    env.room.disconnect('b2');
    env.advance(2 * 60_000 + 1);
    env.room.tick();
    expect(env.room.snapshot().members).toHaveLength(1);
    expect(env.room.nextWakeup()).toBeGreaterThan(1_000_000 + 60_000 + 2 * 60_000);
  });

  it('zwei verschiedene Meldende blenden für 10 Minuten aus; Reaktionen der Person verschwinden', () => {
    const env = setup();
    const [a, b, c] = ['a', 'b', 'c'].map((id) => env.client(id));
    a!.hello();
    b!.hello();
    c!.hello();
    const target = c!.me().you;
    // Frische Kennungen zählen nicht als Meldende (Audit SRV-B-12).
    a!.send({ type: 'reportMember', member: target });
    b!.send({ type: 'reportMember', member: target });
    expect(a!.room().members.find((m) => m.id === target)?.hiddenUntil).toBeUndefined();
    env.advance(TAVERN_REPORTER_MIN_MS);
    a!.send({ type: 'reportMember', member: target });
    a!.send({ type: 'reportMember', member: target });
    expect(a!.room().members.find((m) => m.id === target)?.hiddenUntil).toBeUndefined();
    b!.send({ type: 'reportMember', member: target });
    const until = a!.room().members.find((m) => m.id === target)?.hiddenUntil;
    expect(until).toBeGreaterThan(0);
    const before = (env.inbox.get('a') ?? []).filter((m) => m.type === 'signal').length;
    c!.send({ type: 'react', emoji: '👍' });
    expect((env.inbox.get('a') ?? []).filter((m) => m.type === 'signal').length).toBe(before);
    env.advance(TAVERN_HIDE_MS + 1);
    c!.send({ type: 'react', emoji: '👍' });
    expect((env.inbox.get('a') ?? []).filter((m) => m.type === 'signal').length).toBe(before + 1);
  });

  it('Begegnungen: ausgeblendete Personen werden nicht angefragt und merken keinen Unterschied', () => {
    const env = setup();
    const [a, b, c] = ['a', 'b', 'c'].map((id) => env.client(id));
    a!.hello();
    b!.hello();
    c!.hello();
    const target = c!.me().you;
    env.advance(TAVERN_REPORTER_MIN_MS);
    a!.send({ type: 'reportMember', member: target });
    b!.send({ type: 'reportMember', member: target });
    const count = (id: string) => (env.inbox.get(id) ?? []).filter((m) => m.type === 'encounter').length;
    // Ausgeblendeter Empfänger: keine Nachricht, kein Fehler für den Absender.
    a!.send({ type: 'encounter', op: 'ask', peer: target, kind: 'high_five' });
    expect(count('c')).toBe(0);
    expect((env.inbox.get('a') ?? []).filter((m) => m.type === 'error')).toHaveLength(0);
    // Ausgeblendeter Absender: wird ignoriert.
    c!.send({ type: 'encounter', op: 'ask', peer: a!.me().you, kind: 'high_five' });
    expect(count('a')).toBe(0);
    // Nach Ablauf der Ausblendung geht es wieder.
    env.advance(TAVERN_HIDE_MS + 1);
    a!.send({ type: 'encounter', op: 'ask', peer: target, kind: 'high_five' });
    expect(count('c')).toBe(1);
  });

  it('sich selbst melden geht nicht; in normalen Räumen gibt es kein Melden', () => {
    const r = new TavernReports();
    expect(r.report('a', 'a', 0)).toBe(false);
    expect(parseClientMessage(JSON.stringify({ type: 'reportMember', member: 'm1' }))).toEqual({ type: 'reportMember', member: 'm1' });
    const env = setup();
    const normal = new Room('🦊🍎🚀🎈', (env.room as unknown as { deps: RoomDeps }).deps, true);
    expect(normal.isTavern()).toBe(false);
  });

  it('Sperren stehen im Schnappschuss und überleben das Aufwachen (Audit SRV-B-12)', () => {
    const env = setup();
    const [a, b, c] = ['a', 'b', 'c'].map((id) => env.client(id));
    [a, b, c].forEach((cl) => cl!.hello());
    const target = c!.me().you;
    env.advance(TAVERN_REPORTER_MIN_MS);
    a!.send({ type: 'reportMember', member: target });
    b!.send({ type: 'reportMember', member: target });
    const snap = env.room.snapshot();
    expect(snap.hiddenUntil?.[0]?.[0]).toBe(target);
    const back = Room.restore(JSON.parse(JSON.stringify(snap)), (env.room as unknown as { deps: RoomDeps }).deps);
    back.connect('a');
    back.receive('a', JSON.stringify({ type: 'hello', protocol: PROTOCOL_VERSION, token: 'token-a-0123456789abcdef', name: 'a', avatar: '🦊' }));
    expect(back.snapshot().hiddenUntil).toHaveLength(1);
  });

  it('Taverne reicht nur Umweg-Kandidaten weiter, SDP ohne Host-/srflx-Zeilen (Audit SRV-B-16)', () => {
    const env = setup();
    const a = env.client('a');
    const b = env.client('b');
    a.hello();
    b.hello();
    a.send({ type: 'xr', on: true });
    b.send({ type: 'xr', on: true });
    const bId = b.me().you;
    const got = () => (env.inbox.get('b') ?? []).filter((m) => m.type === 'rtc') as { signal: { kind: string; sdp?: string; candidate?: string } }[];
    const host = 'candidate:1 1 udp 2122260223 192.168.1.5 50000 typ host';
    const srflx = 'candidate:2 1 udp 1686052607 203.0.113.9 50000 typ srflx raddr 192.168.1.5 rport 50000';
    const relay = 'candidate:3 1 udp 41885439 198.51.100.4 50000 typ relay raddr 0.0.0.0 rport 0';
    a.send({ type: 'rtc', to: bId, signal: { kind: 'ice', candidate: host } });
    a.send({ type: 'rtc', to: bId, signal: { kind: 'ice', candidate: srflx } });
    expect(got()).toHaveLength(0);
    a.send({ type: 'rtc', to: bId, signal: { kind: 'ice', candidate: relay } });
    expect(got().map((m) => m.signal.candidate)).toEqual([relay]);
    const sdp = ['v=0', 'c=IN IP4 192.168.1.5', `a=${host}`, `a=${srflx}`, `a=${relay}`, 'a=end-of-candidates'].join('\r\n');
    a.send({ type: 'rtc', to: bId, signal: { kind: 'offer', sdp } });
    const offer = got().at(-1)!.signal.sdp!;
    expect(offer).toContain('typ relay');
    expect(offer).not.toContain('typ host');
    expect(offer).not.toContain('typ srflx');
    expect(offer).not.toContain('192.168.1.5');
    a.send({ type: 'rtc', to: bId, signal: { kind: 'bye' } });
    expect(got().at(-1)!.signal.kind).toBe('bye');
  });

  it('private Räume reichen Vermittlungsdaten unverändert weiter (Audit SRV-B-16)', () => {
    const env = setup();
    const deps = (env.room as unknown as { deps: RoomDeps }).deps;
    const room = new Room('🦊🍎🚀🎈', deps, false);
    const hello = (id: string) => {
      room.connect(id);
      room.receive(id, JSON.stringify({ type: 'hello', protocol: PROTOCOL_VERSION, token: `token-${id}-0123456789abcdef`, name: id, avatar: '🦊', invite: room.inviteKey ?? undefined }));
      room.receive(id, JSON.stringify({ type: 'xr', on: true }));
    };
    hello('p');
    hello('q');
    const host = 'candidate:1 1 udp 2122260223 192.168.1.5 50000 typ host';
    const qId = (env.inbox.get('q') ?? []).find((m) => m.type === 'welcome') as unknown as { you: string };
    room.receive('p', JSON.stringify({ type: 'rtc', to: qId.you, signal: { kind: 'ice', candidate: host } }));
    expect((env.inbox.get('q') ?? []).filter((m) => m.type === 'rtc')).toHaveLength(1);
  });

  it('Taverne bleibt beim Speichern und Wiederherstellen erhalten', () => {
    const env = setup();
    env.client('a').hello();
    const snap = env.room.snapshot();
    expect(snap.tavern).toBe(true);
    const back = Room.restore(snap, (env.room as unknown as { deps: RoomDeps }).deps);
    expect(back.isTavern()).toBe(true);
  });
});

describe('Alle an die Plätze (Klassen-Taverne, #916)', () => {
  function privateRoom() {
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
    const room = new Room('🦊🍎🚀🎈', deps, false);
    const join = (id: string) => {
      room.connect(id);
      room.receive(id, JSON.stringify({ type: 'hello', protocol: PROTOCOL_VERSION, token: `token-${id}-0123456789abcdef`, name: id, avatar: '🦊', invite: room.inviteKey ?? undefined }));
      return (m: Record<string, unknown>) => room.receive(id, JSON.stringify(m));
    };
    const gathers = (id: string) => (inbox.get(id) ?? []).filter((m) => m.type === 'gather').length;
    return { join, gathers, advance: (ms: number) => (time += ms) };
  }

  it('nur die Raumleitung, höchstens einmal je 5 Sekunden, an alle', () => {
    const env = privateRoom();
    const host = env.join('lehrkraft');
    const kid = env.join('kind');
    kid({ type: 'gather' });
    expect(env.gathers('lehrkraft')).toBe(0);
    host({ type: 'gather' });
    host({ type: 'gather' });
    expect(env.gathers('kind')).toBe(1);
    env.advance(5000);
    host({ type: 'gather' });
    expect(env.gathers('kind')).toBe(2);
  });

  it('in der öffentlichen Taverne gibt es kein Herbeirufen', () => {
    const env = setup();
    const a = env.client('a');
    a.hello();
    a.send({ type: 'gather' });
    expect((env.inbox.get('a') ?? []).some((m) => m.type === 'gather')).toBe(false);
    expect(a.errors().length).toBeGreaterThan(0);
  });
});

describe('Audit Taverne (#1931)', () => {
  it('20 Besucher nacheinander (kommen und gehen) sperren die Taverne nie (SRV-B-03)', () => {
    const env = setup();
    for (let i = 0; i < 20; i += 1) {
      const c = env.client(`besucher${i}`);
      c.hello();
      expect(env.closed.has(`besucher${i}`)).toBe(false);
      expect(c.me().you).toBeTruthy();
      env.advance(1_000);
      env.room.disconnect(`besucher${i}`);
    }
    // Auch ohne tick: Der Platz wird beim Beitritt frei.
    const last = env.client('letzter');
    last.hello();
    expect(env.closed.has('letzter')).toBe(false);
    // Die erste Person war formal die Leitung: erst geht die Leitung an die nächste verbundene Person, dann wird abgeräumt.
    env.advance(3 * 60_000);
    env.room.tick();
    env.advance(3 * 60_000);
    env.room.tick();
    expect(env.room.snapshot().members).toHaveLength(1);
  });

  it('Leitungsnachrichten sind in der Taverne für alle verweigert, auch für die erste Person (SRV-B-11)', () => {
    const env = setup();
    const first = env.client('erste');
    const guest = env.client('gast');
    first.hello();
    guest.hello();
    guest.send({ type: 'takeSeat', index: 0 });
    const guestId = guest.me().you;
    const before = JSON.stringify(first.room().lobby.seats);
    for (const msg of [
      { type: 'kick', member: guestId },
      { type: 'unseat', member: guestId },
      { type: 'placeMember', member: guestId, index: 1 },
      { type: 'fillSeats' },
      { type: 'setPublic', isPublic: false },
    ]) {
      first.send(msg);
    }
    expect(first.errors().length).toBeGreaterThanOrEqual(4);
    expect(JSON.stringify(first.room().lobby.seats)).toBe(before);
    expect(first.room().members.some((m) => m.id === guestId)).toBe(true);
  });

  it('Token zählt erst nach hello als Mitglied (TURN nur für Mitglieder, SRV-B-09)', () => {
    const env = setup();
    const c = env.client('x');
    expect(env.room.hasMemberToken('token-x-0123456789abcdef')).toBe(false);
    c.hello();
    expect(env.room.hasMemberToken('token-x-0123456789abcdef')).toBe(true);
  });

  it('Wegwerf-Kennungen vom selben Anschluss zählen als eine Meldung und umgehen die Sperre nicht (SRV-B-12)', () => {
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
    const room = new Room(TAVERN_CODES[0]!, deps, true);
    room.makeTavern();
    const join = (id: string, source: string) => {
      room.connect(id, source);
      room.receive(id, JSON.stringify({ type: 'hello', protocol: PROTOCOL_VERSION, token: `token-${id}-0123456789abcdef`, name: id, avatar: '🦊', invite: room.inviteKey ?? undefined }));
      return (inbox.get(id) ?? []).find((m) => m.type === 'welcome') as { you: string };
    };
    const target = join('ziel', 'quelle-ziel');
    const a1 = join('a1', 'quelle-a');
    const a2 = join('a2', 'quelle-a');
    const a3 = join('a3', 'quelle-a');
    time += TAVERN_REPORTER_MIN_MS;
    for (const id of ['a1', 'a2', 'a3']) room.receive(id, JSON.stringify({ type: 'reportMember', member: target.you }));
    expect(a1 && a2 && a3).toBeTruthy();
    const hiddenOf = (id: string) => (([...(inbox.get(id) ?? [])].reverse().find((m) => m.type === 'room') as RoomMessage).members.find((m) => m.id === target.you)?.hiddenUntil);
    expect(hiddenOf('a1')).toBeUndefined();
    // Ein echter zweiter Anschluss blendet aus …
    join('b', 'quelle-b');
    time += TAVERN_REPORTER_MIN_MS;
    room.receive('b', JSON.stringify({ type: 'reportMember', member: target.you }));
    expect(hiddenOf('b')).toBeGreaterThan(0);
    // … und eine neue Kennung vom selben Anschluss bleibt ausgeblendet.
    const again = join('ziel2', 'quelle-ziel');
    const seen = (([...(inbox.get('b') ?? [])].reverse().find((m) => m.type === 'room') as RoomMessage).members.find((m) => m.id === again.you));
    expect(seen?.hiddenUntil).toBeGreaterThan(0);
  });
});
