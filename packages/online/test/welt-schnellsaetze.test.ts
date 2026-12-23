import { describe, expect, it } from 'vitest';
import {
  LOBBY_PHRASES,
  PHRASE_COUNT,
  PHRASE_MIN_INTERVAL_MS,
  PHRASE_PER_WINDOW,
  PHRASE_RADIUS,
  PHRASE_WINDOW_MS,
  PROTOCOL_VERSION,
  Room,
  isPhraseId,
  phraseTake,
  worldEventAllowed,
  type RoomDeps,
  type ServerMessage,
} from '../src';

/* Schnellsätze der Welt-Lobby (#1867, Vorhaben #1865): feste Liste, nur Nummern im Netz, Rate und Umkreis am Server. */
describe('Schnellsätze: Katalog', () => {
  it('hat etwa 24 Sätze in vier Gruppen, ohne Doppelte und ohne Zahlen oder Links', () => {
    expect(PHRASE_COUNT).toBe(24);
    expect(new Set(LOBBY_PHRASES.map((p) => p.group)).size).toBe(4);
    expect(new Set(LOBBY_PHRASES.map((p) => p.text)).size).toBe(PHRASE_COUNT);
    for (const p of LOBBY_PHRASES) {
      expect(p.text.length).toBeLessThanOrEqual(40);
      expect(p.text).not.toMatch(/[0-9@]|https?:|www\./i);
    }
  });

  it('isPhraseId nimmt nur ganze Nummern aus der Liste', () => {
    expect(isPhraseId(0)).toBe(true);
    expect(isPhraseId(PHRASE_COUNT - 1)).toBe(true);
    for (const v of [-1, PHRASE_COUNT, 1.5, '3', null, undefined, Number.NaN]) expect(isPhraseId(v)).toBe(false);
  });
});

describe('Schnellsätze: Ratenbegrenzung', () => {
  it('lässt höchstens einen Satz je 1,5 s und acht je 30 s durch', () => {
    const t: number[] = [];
    expect(phraseTake(t, 0)).toBe(true);
    expect(phraseTake(t, PHRASE_MIN_INTERVAL_MS - 1)).toBe(false);
    let now = 0;
    let sent = 1;
    for (let i = 0; i < 18; i += 1) {
      now += PHRASE_MIN_INTERVAL_MS;
      if (phraseTake(t, now)) sent += 1;
    }
    expect(sent).toBe(PHRASE_PER_WINDOW);
    expect(phraseTake(t, PHRASE_WINDOW_MS + 1)).toBe(true);
  });
});

describe('Schnellsätze: Welt-Raum', () => {
  const wire = (p: unknown) => JSON.stringify({ k: 'e', s: 1, p });

  it('prüft Form, Absender und verbietet gerichtete Sätze', () => {
    const ok = { type: 'phrase', id: 3, by: 'm1' };
    expect(worldEventAllowed(wire(ok), 'm1', null, true, false)).toBe(true);
    expect(worldEventAllowed(wire(ok), 'm1', null, true, true)).toBe(false);
    expect(worldEventAllowed(wire({ ...ok, by: 'm2' }), 'm1', null, true, false)).toBe(false);
    expect(worldEventAllowed(wire({ ...ok, id: PHRASE_COUNT }), 'm1', null, true, false)).toBe(false);
    expect(worldEventAllowed(wire({ ...ok, id: 'Hallo!' }), 'm1', null, true, false)).toBe(false);
    expect(worldEventAllowed(wire({ ...ok, text: 'frei' }), 'm1', null, true, false)).toBe(true); // Zusatzfeld wird nie angezeigt
  });

  it('Werkzeug in der Hand: nur eine kurze Kennung vom Absender selbst, an alle oder an Neue', () => {
    const ok = { type: 'hand', i: 'axt-stein', by: 'm1' };
    for (const directed of [true, false]) expect(worldEventAllowed(wire(ok), 'm1', null, false, directed)).toBe(true);
    expect(worldEventAllowed(wire({ ...ok, i: '' }), 'm1', null, false, false)).toBe(true);
    expect(worldEventAllowed(wire({ ...ok, by: 'm2' }), 'm1', null, false, false)).toBe(false);
    expect(worldEventAllowed(wire({ ...ok, text: 'frei' }), 'm1', null, false, false)).toBe(false);
    for (const i of ['Hallo du!', 'axt', 7, null, 'x'.repeat(60)]) expect(worldEventAllowed(wire({ ...ok, i }), 'm1', null, false, false)).toBe(false);
  });

  function setup() {
    let time = 1_000_000;
    const got = new Map<string, string[]>();
    const deps: RoomDeps = {
      now: () => time,
      findGame: () => undefined,
      botRunner: { run: async () => null } as unknown as RoomDeps['botRunner'],
      randomSeed: () => 'SEED',
      send: (c, m: ServerMessage) => {
        if (m.type === 'worldEvent') got.set(c, [...(got.get(c) ?? []), m.payload]);
      },
      close: () => undefined,
    };
    const room = new Room('🦊🍎🚀🎈', deps, true);
    room.makeWorld();
    for (let i = 0; i < 3; i += 1) {
      room.connect(`c${i}`);
      room.receive(`c${i}`, JSON.stringify({ type: 'hello', protocol: PROTOCOL_VERSION, token: `token-${i}-0123456789abcdef`, name: `S${i}`, avatar: '🦊' }));
      room.receive(`c${i}`, JSON.stringify({ type: 'world', on: true }));
    }
    const at = (i: number, x: number, z: number) =>
      room.receive(`c${i}`, JSON.stringify({ type: 'worldPose', packet: `[${i},${x},1,${z},0,0,0,0,1,1,1]` }));
    // Reihenfolge: c0 nahe c1, c2 weit weg
    at(0, 0, 0);
    time += 200;
    at(1, 5, 0);
    time += 200;
    at(2, PHRASE_RADIUS + 20, 0);
    time += 200;
    const phrase = (id: number) => JSON.stringify({ k: 'e', s: 1, p: { type: 'phrase', id, by: 'm1' } });
    const say = (id: number) => room.receive('c0', JSON.stringify({ type: 'worldEvent', payload: phrase(id) }));
    return { room, got, say, advance: (ms: number) => (time += ms) };
  }

  it('verteilt einen Satz nur an Spieler im Umkreis', () => {
    const { got, say } = setup();
    say(2);
    expect(got.get('c1')?.length).toBe(1);
    expect(got.get('c2')).toBeUndefined();
  });

  it('bremst zu schnelle Sätze', () => {
    const { got, say, advance } = setup();
    say(1);
    say(2);
    expect(got.get('c1')?.length).toBe(1);
    advance(PHRASE_MIN_INTERVAL_MS);
    say(2);
    expect(got.get('c1')?.length).toBe(2);
  });
});
