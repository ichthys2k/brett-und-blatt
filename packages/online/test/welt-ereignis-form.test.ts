/** Welt-Ereignisse werden einmal gelesen; geprüft und verteilt wird derselbe, fest geschriebene Text. */
import { describe, expect, it } from 'vitest';
import { PHRASE_MIN_INTERVAL_MS, PROTOCOL_VERSION, Room, normalizeWorldEvent, type RoomDeps, type ServerMessage } from '../src';

function setup(isPublic: boolean) {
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
  const room = new Room('🦊🍎🚀🎈', deps, isPublic);
  room.makeWorld();
  for (let i = 0; i < 2; i += 1) {
    room.connect(`c${i}`);
    room.receive(`c${i}`, JSON.stringify({ type: 'hello', protocol: PROTOCOL_VERSION, token: `token-${i}-0123456789abcdef`, name: `S${i}`, avatar: '🦊', invite: room.inviteKey ?? undefined }));
    room.receive(`c${i}`, JSON.stringify({ type: 'world', on: true }));
  }
  const send = (payload: string, to?: string) => room.receive('c0', JSON.stringify({ type: 'worldEvent', payload, ...(to ? { to } : {}) }));
  return { room, got, send, advance: (ms: number) => (time += ms) };
}

describe('Welt-Ereignisse: feste Schreibweise', () => {
  it('schreibt Leerraum, Umschreibungen und doppelte Schlüssel fest', () => {
    expect(normalizeWorldEvent('{ "k" : "e", "s": 1, "p": { "type": "phr\\u0061se", "id": 2, "by": "m1" } }')).toBe('{"k":"e","s":1,"p":{"type":"phrase","id":2,"by":"m1"}}');
    expect(normalizeWorldEvent('{"k":"e","p":{"type":"emote","type":"grab"}}')).toBe('{"k":"e","p":{"type":"grab"}}');
    for (const bad of ['kein json', '[1]', '"text"', 'null', '7']) expect(normalizeWorldEvent(bad)).toBeNull();
  });

  it('öffentliche Welten: Schnellsätze, Emotes und soziale Ereignisse behalten nur ihre festen Felder', () => {
    const emote = JSON.stringify({ k: 'e', s: 4, x: 'mehr', p: { type: 'emote', id: 'winken', by: 'm1', text: 'frei' } });
    expect(normalizeWorldEvent(emote, true)).toBe('{"k":"e","s":4,"p":{"type":"emote","id":"winken","by":"m1"}}');
    expect(JSON.parse(normalizeWorldEvent(emote, false)!).p.text).toBe('frei');
    const group = { type: 'group', to: 'm2', by: 'm1', color: 'rot', symbol: 'kreis', members: ['m1', 'm2'], note: 'frei' };
    expect(JSON.parse(normalizeWorldEvent(JSON.stringify({ k: 'e', s: 1, p: group }), true)!).p).toEqual({ type: 'group', to: 'm2', by: 'm1', color: 'rot', symbol: 'kreis', members: ['m1', 'm2'] });
    // Andere Arten (Bauen, Spielstände der Welten) bleiben unverändert.
    const bau = JSON.stringify({ k: 'e', s: 1, p: { type: 'golf', by: 'm1', s: 3 } });
    expect(normalizeWorldEvent(bau, true)).toBe(bau);
  });

  it('die Rate der Schnellsätze gilt unabhängig von der Schreibweise', () => {
    const { got, send } = setup(true);
    for (let i = 0; i < 5; i += 1) send(`{"k":"e","s":1,"p":{"type": "phrase","id":${i},"by":"m1"}}`);
    expect(got.get('c1')).toEqual(['{"k":"e","s":1,"p":{"type":"phrase","id":0,"by":"m1"}}']);
  });

  it('Greifen bleibt in öffentlichen Welten aus, auch umschrieben', () => {
    const { got, send } = setup(true);
    send('{"k":"e","s":1,"p":{"type":"gr\\u0061b","op":"invite","by":"m1","to":"m2"}}', 'm2');
    send('{"k":"e","s":1,"p":{"type":"grab","op":"invite","by":"m1","to":"m2"}}', 'm2');
    expect(got.get('c1')).toBeUndefined();
  });

  it('öffentliche Welt: ein Emote kommt ohne Zusatzfelder an, in der privaten Welt unverändert', () => {
    const emote = JSON.stringify({ k: 'e', s: 1, p: { type: 'emote', id: 'winken', by: 'm1', text: 'frei' } });
    const open = setup(true);
    open.send(emote);
    expect(open.got.get('c1')).toEqual(['{"k":"e","s":1,"p":{"type":"emote","id":"winken","by":"m1"}}']);
    const closed = setup(false);
    closed.send(emote);
    expect(closed.got.get('c1')).toEqual([emote]);
  });

  it('was kein JSON-Objekt ist, wird nicht verteilt', () => {
    const { got, send, advance } = setup(false);
    send('kein json');
    advance(PHRASE_MIN_INTERVAL_MS);
    send('[1,2,3]');
    expect(got.get('c1')).toBeUndefined();
  });
});
