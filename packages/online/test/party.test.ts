import { describe, expect, it } from 'vitest';
import { PARTY_MAX_MEMBERS, Party, parsePartyMessage, type PartyServerMessage } from '../src';

function setup() {
  const sent: Record<string, PartyServerMessage[]> = {};
  const closed: string[] = [];
  let now = 1000;
  let n = 0;
  const party = new Party('🐶🐱🦊🐻', {
    now: () => now,
    randomId: () => `member${++n}`,
    send: (c, m) => (sent[c] ??= []).push(m),
    close: (c) => closed.push(c),
  });
  const key = (i: number) => `schluessel-nummer-${String(i).padStart(4, '0')}`;
  const join = (conn: string, i: number, name = `Person${i}`) => {
    party.connect(conn);
    party.receive(conn, JSON.stringify({ type: 'hello', key: key(i), name }));
  };
  const last = (conn: string) => [...(sent[conn] ?? [])].reverse().find((m) => m.type === 'party') as Extract<PartyServerMessage, { type: 'party' }>;
  return { party, sent, closed, join, last, key, tick: (ms: number) => (now += ms) };
}

describe('Party (#1875)', () => {
  it('erkennt Mitglieder am Schlüssel (TURN-Nachweis)', () => {
    const t = setup();
    t.join('a', 1);
    expect(t.party.hasMemberKey(t.key(1))).toBe(true);
    expect(t.party.hasMemberKey(t.key(2))).toBe(false);
    expect(t.party.hasMemberKey('')).toBe(false);
  });

  it('die erste Person ist die Leitung, die zweite kommt dazu', () => {
    const t = setup();
    t.join('a', 1);
    t.join('b', 2);
    const view = t.last('b');
    expect(view.members.map((m) => m.name)).toEqual(['Person1', 'Person2']);
    expect(view.leader).toBe(view.members[0]!.id);
    expect(view.you).toBe(view.members[1]!.id);
  });

  it(`nimmt höchstens ${PARTY_MAX_MEMBERS} Personen auf`, () => {
    const t = setup();
    for (let i = 0; i < PARTY_MAX_MEMBERS; i++) t.join(`c${i}`, i);
    t.join('zu-viel', 99);
    expect(t.closed).toContain('zu-viel');
    expect(t.last('c0').members).toHaveLength(PARTY_MAX_MEMBERS);
  });

  it('eine Verbindung meldet höchstens ein Mitglied an', () => {
    const t = setup();
    t.join('a', 1);
    for (let i = 2; i < 2 + PARTY_MAX_MEMBERS; i++) t.party.receive('a', JSON.stringify({ type: 'hello', key: t.key(i), name: `Person${i}` }));
    expect(t.last('a').members).toHaveLength(1);
    t.join('b', 50);
    expect(t.last('b').members).toHaveLength(2);
    expect(t.closed).toEqual([]);
  });

  it('dieselbe Kennung ist beim Wiederverbinden dieselbe Person', () => {
    const t = setup();
    t.join('a', 1);
    const id = t.last('a').you;
    t.party.disconnect('a');
    t.join('a2', 1);
    expect(t.last('a2').you).toBe(id);
    expect(t.last('a2').members).toHaveLength(1);
  });

  it('nur die Leitung wählt das Spiel und schickt alle in einen Raum', () => {
    const t = setup();
    t.join('a', 1);
    t.join('b', 2);
    t.party.receive('b', JSON.stringify({ type: 'pick', game: 'uno' }));
    expect(t.last('a').game).toBeNull();
    t.party.receive('a', JSON.stringify({ type: 'pick', game: 'uno' }));
    expect(t.last('b').game).toBe('uno');
    t.party.receive('a', JSON.stringify({ type: 'go', room: '🐶🐱🦊🐻' }));
    for (const c of ['a', 'b']) expect(t.sent[c]!.some((m) => m.type === 'go' && m.room === '🐶🐱🦊🐻' && m.game === 'uno')).toBe(true);
    expect(t.last('b').room).toBe('🐶🐱🦊🐻');
    t.party.receive('a', JSON.stringify({ type: 'stage' }));
    expect(t.last('b').room).toBeNull();
  });

  it('die Leitung geht an die nächste verbundene Person, wenn sie geht', () => {
    const t = setup();
    t.join('a', 1);
    t.join('b', 2);
    t.party.disconnect('a');
    const view = t.last('b');
    expect(view.leader).toBe(view.you);
  });

  it('Vermittlungsdaten gehen nur an die angesprochene Person', () => {
    const t = setup();
    t.join('a', 1);
    t.join('b', 2);
    t.join('c', 3);
    const bId = t.last('b').you;
    t.party.receive('a', JSON.stringify({ type: 'rtc', to: bId, signal: { kind: 'bye' } }));
    expect(t.sent.b!.some((m) => m.type === 'rtc')).toBe(true);
    expect(t.sent.c!.some((m) => m.type === 'rtc')).toBe(false);
  });

  it('Sprachchat: Melden schaltet eine Person für alle stumm, die Leitung gibt frei', () => {
    const t = setup();
    t.join('a', 1);
    t.join('b', 2);
    t.party.receive('a', JSON.stringify({ type: 'voice', on: true }));
    t.party.receive('b', JSON.stringify({ type: 'voice', on: true }));
    const bId = t.last('b').you;
    t.party.receive('a', JSON.stringify({ type: 'reportVoice', member: bId }));
    const muted = t.last('a').members.find((m) => m.id === bId)!;
    expect(muted.voiceMuted).toBe(true);
    expect(muted.voice).toBeUndefined();
    t.party.receive('b', JSON.stringify({ type: 'voice', on: true }));
    expect(t.sent.b!.some((m) => m.type === 'error')).toBe(true);
    t.party.receive('a', JSON.stringify({ type: 'releaseVoice', member: bId }));
    t.party.receive('b', JSON.stringify({ type: 'voice', on: true }));
    expect(t.last('a').members.find((m) => m.id === bId)!.voice).toBe(true);
  });

  it('die Leitung kann jemanden entfernen, andere nicht', () => {
    const t = setup();
    t.join('a', 1);
    t.join('b', 2);
    const aId = t.last('a').you;
    const bId = t.last('b').you;
    t.party.receive('b', JSON.stringify({ type: 'kick', member: aId }));
    expect(t.last('a').members).toHaveLength(2);
    t.party.receive('a', JSON.stringify({ type: 'kick', member: bId }));
    expect(t.last('a').members).toHaveLength(1);
    expect(t.closed).toContain('b');
  });

  it('ohne verbundene Person läuft die Party aus, mit Rückkehr nicht', () => {
    const t = setup();
    t.join('a', 1);
    t.party.disconnect('a');
    expect(t.party.expiry()).not.toBeNull();
    expect(t.party.expired()).toBe(false);
    t.tick(16 * 60_000);
    expect(t.party.expired()).toBe(true);
    t.join('a2', 1);
    expect(t.party.expiry()).toBeNull();
  });

  it('übersteht den Schnappschuss', () => {
    const t = setup();
    t.join('a', 1);
    t.party.receive('a', JSON.stringify({ type: 'pick', game: 'schach' }));
    const again = Party.restore(JSON.parse(JSON.stringify(t.party.snapshot())), { now: () => 0, randomId: () => 'x', send: () => {}, close: () => {} });
    expect(again.view('x').game).toBe('schach');
    expect(again.view('x').members).toHaveLength(1);
  });

  it('weist Unsinn ab', () => {
    expect(parsePartyMessage('kein json')).toBeNull();
    expect(parsePartyMessage('{"type":"hello","key":"kurz","name":"x"}')).toBeNull();
    expect(parsePartyMessage('{"type":"go","room":"abc"}')).toBeNull();
    expect(parsePartyMessage('{"type":"pick","game":"../x"}')).toBeNull();
  });

  it('nimmt alle Gesten des gemeinsamen Reaktionsrads an, aber nichts anderes (#1971)', () => {
    for (const emote of ['winken', 'huepfen', 'daumen_hoch', 'schlafen', 'nachdenken']) {
      expect(parsePartyMessage(JSON.stringify({ type: 'emote', emote }))).toEqual({ type: 'emote', emote });
    }
    expect(parsePartyMessage('{"type":"emote","emote":"auslachen"}')).toBeNull();
  });
});

describe('Party: Spielfigur (#1878)', () => {
  it('zeigt die Figur nur, wenn sie gültig ist und im Raum gezeigt werden soll', () => {
    expect(parsePartyMessage(JSON.stringify({ type: 'hello', key: 'schluessel-nummer-0001', name: 'A', figure: 'quatsch' }))).toEqual({ type: 'hello', key: 'schluessel-nummer-0001', name: 'A' });
  });
});

describe('Party: 3D-Welten (#1879)', () => {
  it('die Leitung schickt die Party in einen Welt-Raum', () => {
    const t = setup();
    t.join('a', 1);
    t.join('b', 2);
    t.party.receive('a', JSON.stringify({ type: 'go', room: '🐶🐱🦊🐻', world: 'kloetzchenland' }));
    expect(t.sent.b!.some((m) => m.type === 'go' && m.world === 'kloetzchenland')).toBe(true);
    expect(t.last('b').world).toBe('kloetzchenland');
    t.party.receive('a', JSON.stringify({ type: 'stage' }));
    expect(t.last('b').world).toBeUndefined();
  });
});

describe('Party: Ruhemodus (#1880)', () => {
  it('die Leitung schaltet die Sprache für alle aus und wieder frei', () => {
    const t = setup();
    t.join('a', 1);
    t.join('b', 2);
    t.party.receive('b', JSON.stringify({ type: 'voice', on: true }));
    t.party.receive('b', JSON.stringify({ type: 'quiet', on: true }));
    expect(t.last('a').quiet).toBeUndefined();
    t.party.receive('a', JSON.stringify({ type: 'quiet', on: true }));
    expect(t.last('b').quiet).toBe(true);
    expect(t.last('b').members.some((m) => m.voice)).toBe(false);
    t.party.receive('b', JSON.stringify({ type: 'voice', on: true }));
    expect(t.last('b').members.some((m) => m.voice)).toBe(false);
    t.party.receive('a', JSON.stringify({ type: 'quiet', on: false }));
    t.party.receive('b', JSON.stringify({ type: 'voice', on: true }));
    expect(t.last('a').members.find((m) => m.voice)).toBeTruthy();
  });
});

describe('Party: Bühne (Bereit, Gesten)', () => {
  it('bereit wird allen gezeigt und beim Spielstart zurückgesetzt', () => {
    const t = setup();
    t.join('a', 1);
    t.join('b', 2);
    t.party.receive('b', JSON.stringify({ type: 'ready', on: true }));
    expect(t.last('a').members.filter((m) => m.ready).map((m) => m.name)).toEqual(['Person2']);
    t.party.receive('a', JSON.stringify({ type: 'go', room: '🐶🐱🦊🐻' }));
    expect(t.last('a').members.some((m) => m.ready)).toBe(false);
  });

  it('eine Geste kommt bei allen an, unbekannte Gesten nicht', () => {
    const t = setup();
    t.join('a', 1);
    t.join('b', 2);
    t.party.receive('b', JSON.stringify({ type: 'emote', emote: 'jubeln' }));
    expect(t.sent.a!.some((m) => m.type === 'emote' && m.emote === 'jubeln')).toBe(true);
    expect(parsePartyMessage(JSON.stringify({ type: 'emote', emote: 'auslachen' }))).toBeNull();
  });
});

describe('Party am Schwarzen Brett ausschreiben', () => {
  const deps = (sent: PartyServerMessage[] = []) => ({ now: () => 0, randomId: () => 'neu00001', send: (_: string, m: PartyServerMessage) => void sent.push(m), close: () => {} });

  it('macht die Party dauerhaft still und meldet die freien Plätze', () => {
    const t = setup();
    t.join('a', 1);
    t.join('b', 2);
    t.party.receive('b', JSON.stringify({ type: 'voice', on: true }));
    expect(t.last('a').silent).toBeUndefined();
    expect(t.party.advertise(t.key(1))).toEqual({ free: PARTY_MAX_MEMBERS - 2 });
    expect(t.last('a')).toMatchObject({ quiet: true, silent: true });
    expect(t.last('a').members.some((m) => m.voice)).toBe(false);
    // Auch die Leitung hebt den Ruhemodus nicht mehr auf.
    t.party.receive('a', JSON.stringify({ type: 'quiet', on: false }));
    expect(t.sent.a!.at(-1)).toMatchObject({ type: 'error', message: expect.stringContaining('ohne Sprache') });
    t.join('c', 3);
    for (const c of ['a', 'b', 'c']) {
      t.party.receive(c, JSON.stringify({ type: 'voice', on: true }));
      expect(t.sent[c]!.at(-1)).toMatchObject({ type: 'error' });
      expect(t.party.isVoice(t.last(c).you)).toBe(false);
    }
  });

  it('vermittelt in einer stillen Party keine Verbindungen zwischen Geräten', () => {
    const t = setup();
    t.join('a', 1);
    t.join('b', 2);
    t.party.advertise(t.key(1));
    t.party.receive('a', JSON.stringify({ type: 'rtc', to: t.last('b').you, signal: { kind: 'bye' } }));
    expect(t.sent.b!.some((m) => m.type === 'rtc')).toBe(false);
  });

  it('nur die Leitung schreibt aus; andere ändern dabei nichts', () => {
    const t = setup();
    t.join('a', 1);
    t.join('b', 2);
    for (const key of [t.key(2), t.key(9), '']) expect(t.party.advertise(key)).toBeNull();
    expect(t.last('a').quiet).toBeUndefined();
    t.party.receive('a', JSON.stringify({ type: 'voice', on: true }));
    expect(t.party.isVoice(t.last('a').you)).toBe(true);
  });

  it('eine leere Party schreibt niemand aus', () => {
    expect(setup().party.advertise('schluessel-nummer-0001')).toBeNull();
  });

  it('bleibt nach Speichern, Laden und Wechsel der Leitung still', () => {
    const t = setup();
    t.join('a', 1);
    t.join('b', 2);
    t.party.advertise(t.key(1));
    const sent: PartyServerMessage[] = [];
    const again = Party.restore(JSON.parse(JSON.stringify(t.party.snapshot())), deps(sent));
    const b = t.last('b').you;
    again.reattach('b', b);
    again.restoreVoice(b, true);
    expect(again.isVoice(b)).toBe(false);
    again.connect('x');
    again.disconnect('x');
    again.receive('b', JSON.stringify({ type: 'leave' }));
    again.connect('a');
    again.receive('a', JSON.stringify({ type: 'hello', key: t.key(1), name: 'Person1' }));
    again.receive('a', JSON.stringify({ type: 'quiet', on: false }));
    expect(again.view('x')).toMatchObject({ quiet: true, silent: true });
  });

  it('eine Gruppe vom Brett startet in einer stillen Party', () => {
    const t = setup();
    t.party.silence();
    t.join('a', 1);
    t.join('b', 2);
    t.party.receive('a', JSON.stringify({ type: 'quiet', on: false }));
    t.party.receive('b', JSON.stringify({ type: 'voice', on: true }));
    expect(t.last('b')).toMatchObject({ quiet: true, silent: true });
    expect(t.last('b').members.some((m) => m.voice)).toBe(false);
  });

  it('alte Schnappschüsse ohne das Feld behalten ihr Verhalten', () => {
    const t = setup();
    t.join('a', 1);
    t.party.receive('a', JSON.stringify({ type: 'quiet', on: true }));
    const { silent: _, ...old } = t.party.snapshot();
    const again = Party.restore(JSON.parse(JSON.stringify(old)), deps());
    expect(again.view('x').silent).toBeUndefined();
    again.reattach('a', t.last('a').you);
    again.receive('a', JSON.stringify({ type: 'quiet', on: false }));
    expect(again.view('x').quiet).toBeUndefined();
  });

  it('lehnt eine volle Party ab', () => {
    const t = setup();
    for (let i = 0; i < PARTY_MAX_MEMBERS; i++) t.join(`c${i}`, i);
    expect(t.party.advertise(t.key(0))).toBeNull();
    expect(t.last('c0').silent).toBeUndefined();
  });
});
