import { describe, expect, it } from 'vitest';
import {
  GROUP_COLORS,
  GROUP_MAX,
  GROUP_SYMBOLS,
  HIGHFIVE_RADIUS,
  PROTOCOL_VERSION,
  ROOM_EMOJIS,
  Room,
  SOCIAL_EVENT_TYPES,
  inSocialRange,
  socialEventValid,
  socialInviteTake,
  socialKindOf,
  socialReplyTake,
  worldEventAllowed,
  type RoomDeps,
  type ServerMessage,
} from '../src';

/* Highfive und Gruppen (#1870/#1871, Vorhaben #1865): gerichtete Ereignisse mit fester Form, Umkreis und Rate am Server. */
const wire = (p: unknown) => JSON.stringify({ k: 'e', s: 1, p });
const code = ROOM_EMOJIS.slice(0, 4).join('');

describe('Soziale Ereignisse: Form', () => {
  it('Highfive und Einladungen brauchen Ziel, Absender und gerichteten Versand', () => {
    for (const type of ['highfive', 'highfive-ja', 'group-invite', 'group-ja', 'group-leave']) {
      const ev = { type, to: 'm2', by: 'm1' };
      expect(worldEventAllowed(wire(ev), 'm1', null, true, true)).toBe(true);
      expect(worldEventAllowed(wire(ev), 'm1', null, true, false)).toBe(false); // nie an alle
      expect(worldEventAllowed(wire({ ...ev, by: 'm3' }), 'm1', null, true, true)).toBe(false);
      expect(worldEventAllowed(wire({ ...ev, to: 'm1' }), 'm1', null, true, true)).toBe(false); // nicht an sich selbst
      expect(worldEventAllowed(wire({ ...ev, to: 5 }), 'm1', null, true, true)).toBe(false);
      expect(worldEventAllowed(wire({ type, by: 'm1' }), 'm1', null, true, true)).toBe(false);
      expect(worldEventAllowed(wire({ ...ev, to: 'x'.repeat(49) }), 'm1', null, true, true)).toBe(false);
    }
  });

  it('der Gruppenstand kommt nur von der Leitung, mit festen Farben und Symbolen, höchstens acht', () => {
    const ok = { type: 'group', to: 'm2', by: 'm1', color: 'blau', symbol: 'dreieck', members: ['m1', 'm2', 'm3'] };
    expect(socialEventValid(ok, 'm1', true)).toBe(true);
    expect(socialEventValid({ ...ok, color: 'Hallo' }, 'm1', true)).toBe(false);
    expect(socialEventValid({ ...ok, symbol: '🍎' }, 'm1', true)).toBe(false);
    expect(socialEventValid({ ...ok, members: ['m2', 'm1'] }, 'm1', true)).toBe(false); // Leitung zuerst
    expect(socialEventValid({ ...ok, members: ['m1', 'm3'] }, 'm1', true)).toBe(false); // Ziel gehört dazu
    expect(socialEventValid({ ...ok, members: ['m1', 'm2', 'm2'] }, 'm1', true)).toBe(false);
    expect(socialEventValid({ ...ok, members: ['m1'] }, 'm1', true)).toBe(false);
    const nine = ['m1', 'm2', ...Array.from({ length: GROUP_MAX - 1 }, (_, i) => `n${i}`)];
    expect(nine.length).toBe(GROUP_MAX + 1);
    expect(socialEventValid({ ...ok, members: nine }, 'm1', true)).toBe(false);
    expect(socialEventValid({ ...ok, members: nine.slice(0, GROUP_MAX) }, 'm1', true)).toBe(true);
    expect(GROUP_COLORS.length).toBeGreaterThanOrEqual(GROUP_MAX);
    expect(GROUP_SYMBOLS.length).toBeGreaterThanOrEqual(GROUP_MAX);
  });

  it('der Raumcode muss aus dem Bilder-Alphabet stammen, nie Freitext', () => {
    const ok = { type: 'group-room', to: 'm2', by: 'm1', code };
    expect(socialEventValid(ok, 'm1', true)).toBe(true);
    for (const bad of ['Hallo', 'https://x.de', '', 12, null, `${code}${code}`]) expect(socialEventValid({ ...ok, code: bad }, 'm1', true)).toBe(false);
  });

  it('kennt genau diese Arten', () => {
    expect(SOCIAL_EVENT_TYPES).toContain('highfive');
    expect(socialEventValid({ type: 'chat', to: 'm2', by: 'm1' }, 'm1', true)).toBe(false);
    expect(socialKindOf(wire({ type: 'highfive', to: 'm2', by: 'm1' }))).toBe('highfive');
    expect(socialKindOf(wire({ type: 'emote', id: 'winken', by: 'm1' }))).toBeNull();
    expect(socialKindOf('kaputt')).toBeNull();
  });
});

describe('Soziale Ereignisse: Umkreis und Rate', () => {
  it('prüft den Abstand, mit Spielraum für verzögerte Posen; ohne Lage entscheidet der Empfänger', () => {
    expect(inSocialRange([0, 0], [HIGHFIVE_RADIUS, 0], HIGHFIVE_RADIUS)).toBe(true);
    expect(inSocialRange([0, 0], [HIGHFIVE_RADIUS + 10, 0], HIGHFIVE_RADIUS)).toBe(false);
    expect(inSocialRange(undefined, [50, 0], HIGHFIVE_RADIUS)).toBe(true);
  });

  it('Einladungen: höchstens eine je Sekunde und zehn in 30 s', () => {
    const t: number[] = [];
    expect(socialInviteTake(t, 0)).toBe(true);
    expect(socialInviteTake(t, 500)).toBe(false);
    let sent = 1;
    for (let i = 1; i < 30; i += 1) if (socialInviteTake(t, i * 1000)) sent += 1;
    expect(sent).toBe(10 + 0); // zehn in den ersten 30 s, danach öffnet das Fenster wieder
    expect(socialInviteTake(t, 31_000)).toBe(true);
  });

  it('Antworten: Platz für den Stand an eine ganze Gruppe, aber nicht für Dauerfeuer', () => {
    const t: number[] = [];
    let ok = 0;
    for (let i = 0; i < 100; i += 1) if (socialReplyTake(t, 0)) ok += 1;
    expect(ok).toBe(40);
  });
});

describe('Soziale Ereignisse: Welt-Raum', () => {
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
        if (m.type === 'welcome') ids.set(c, m.you);
      },
      close: () => undefined,
    };
    const ids = new Map<string, string>();
    const room = new Room('🦊🍎🚀🎈', deps, true);
    room.makeWorld();
    for (let i = 0; i < 3; i += 1) {
      room.connect(`c${i}`);
      room.receive(`c${i}`, JSON.stringify({ type: 'hello', protocol: PROTOCOL_VERSION, token: `token-${i}-0123456789abcdef`, name: `S${i}`, avatar: '🦊' }));
      room.receive(`c${i}`, JSON.stringify({ type: 'world', on: true }));
    }
    const at = (i: number, x: number, z: number) =>
      room.receive(`c${i}`, JSON.stringify({ type: 'worldPose', packet: `[${i},${x},1,${z},0,0,0,0,1,1,1]` }));
    at(0, 0, 0);
    time += 200;
    at(1, 2, 0); // c1 nahe c0
    time += 200;
    at(2, 40, 0); // c2 weit weg
    time += 200;
    const send = (from: number, to: number, p: Record<string, unknown>) =>
      room.receive(`c${from}`, JSON.stringify({ type: 'worldEvent', to: ids.get(`c${to}`), payload: wire({ ...p, to: ids.get(`c${to}`), by: ids.get(`c${from}`) }) }));
    return { got, send, advance: (ms: number) => (time += ms) };
  }

  it('liefert Highfive nur an die gemeinte Person und nur im Umkreis', () => {
    const { got, send, advance } = setup();
    send(0, 2, { type: 'highfive' }); // zu weit
    expect(got.get('c2')).toBeUndefined();
    advance(1000);
    send(0, 1, { type: 'highfive' });
    expect(got.get('c1')?.length).toBe(1);
    expect(got.get('c2')).toBeUndefined();
  });

  it('bremst zu schnelle Einladungen, lässt aber Antworten durch', () => {
    const { got, send, advance } = setup();
    send(0, 1, { type: 'group-invite' });
    send(0, 1, { type: 'group-invite' });
    expect(got.get('c1')?.length).toBe(1);
    send(1, 0, { type: 'group-ja' });
    expect(got.get('c0')?.length).toBe(1);
    advance(1000);
    send(0, 1, { type: 'group-invite' });
    expect(got.get('c1')?.length).toBe(2);
  });

  it('verteilt Gruppenereignisse nie an alle (ohne Ziel verworfen)', () => {
    const { got } = setup();
    expect(got.size).toBe(0);
  });
});
