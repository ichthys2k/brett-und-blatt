import { LOBBY_PHRASES, PHRASE_COUNT, type RoomMessage } from '@brett-und-blatt/online';
import { describe, expect, it } from 'vitest';
import { HELP_CONTACTS, isHiddenFor, telHref, toggleHidden, worldPeople } from '../src/personen';
import { BUBBLE_MAX, BUBBLE_SHOW_MS, CALM_MODE_KEY, PhraseBubbles, phraseReady, phrasesOfGroup, readCalmMode, writeCalmMode } from '../src/phrasen';
import { applyKloetzchenEvent, isValidKloetzchenEvent } from '../src/net';
import { createStarterKloetzchenDoc } from '../src/storage';

describe('Schnellsätze: Netz (#1868)', () => {
  it('nimmt nur Katalognummern vom echten Absender, auch ohne Baurecht', () => {
    const ok = { type: 'phrase', id: 3, by: 'b' };
    expect(isValidKloetzchenEvent(ok, 'b', 'a', false)).toBe(true);
    expect(isValidKloetzchenEvent(ok, 'c', 'a', true)).toBe(false);
    for (const id of [-1, PHRASE_COUNT, 1.5, '3', 'Hallo', null]) expect(isValidKloetzchenEvent({ type: 'phrase', id, by: 'b' }, 'b', 'a', true)).toBe(false);
    expect(isValidKloetzchenEvent({ type: 'phrase', by: 'b' }, 'b', 'a', true)).toBe(false);
  });

  it('ändert die Welt nicht', () => {
    const doc = createStarterKloetzchenDoc('s');
    expect(applyKloetzchenEvent(doc, { type: 'phrase', id: 0, by: 'b' }, 'a')).toBe(doc);
  });

  it('hat eine Abkühlzeit von 1,5 Sekunden', () => {
    expect(phraseReady(null, 0)).toBe(true);
    expect(phraseReady(1000, 2499)).toBe(false);
    expect(phraseReady(1000, 2500)).toBe(true);
  });

  it('gibt je Gruppe nur Katalogsätze für das Rad (höchstens acht)', () => {
    for (const g of ['gruss', 'spiel', 'hilfe', 'danke'] as const) {
      const list = phrasesOfGroup(g);
      expect(list.length).toBeGreaterThan(0);
      expect(list.length).toBeLessThanOrEqual(8);
      for (const p of list) expect(LOBBY_PHRASES[p.id]!.text).toBe(p.text);
    }
  });
});

describe('Blasen (#1868)', () => {
  const at = (x: number, z: number) => [x, z] as const;
  const base = (positions: Record<string, readonly [number, number]>, over: Partial<Parameters<PhraseBubbles['visible']>[1]> = {}) => ({
    pos: (id: string) => positions[id] ?? null,
    from: at(0, 0),
    hidden: new Set<string>(),
    calm: false,
    own: 'ich',
    ...over,
  });

  it('zeigt Katalogtext 3,5 Sekunden und dann nichts mehr', () => {
    const b = new PhraseBubbles();
    expect(b.add('x', 0, 1000)).toBe(true);
    const opts = base({ x: at(1, 1) });
    expect(b.visible(1000 + BUBBLE_SHOW_MS - 1, opts).map((v) => v.text)).toEqual([LOBBY_PHRASES[0]!.text]);
    expect(b.visible(1000 + BUBBLE_SHOW_MS, opts)).toEqual([]);
    expect(b.size).toBe(0);
  });

  it('ignoriert falsche Nummern und fremde Zeichenketten', () => {
    const b = new PhraseBubbles();
    for (const bad of [-1, PHRASE_COUNT, 'Hallo!', null, undefined, 1.2]) expect(b.add('x', bad, 0)).toBe(false);
    expect(b.add('', 1, 0)).toBe(false);
    expect(b.size).toBe(0);
  });

  it('je Person gilt nur der jüngste Satz', () => {
    const b = new PhraseBubbles();
    b.add('x', 0, 0);
    b.add('x', 5, 10);
    expect(b.visible(20, base({ x: at(1, 0) })).map((v) => v.text)).toEqual([LOBBY_PHRASES[5]!.text]);
  });

  it('zeigt höchstens sechs, die nächsten Personen zuerst', () => {
    const b = new PhraseBubbles();
    const positions: Record<string, readonly [number, number]> = {};
    for (let i = 0; i < 10; i += 1) {
      positions[`p${i}`] = at(20 - i, 0); // p9 am nächsten
      b.add(`p${i}`, i, 0);
    }
    const shown = b.visible(100, base(positions)).map((v) => v.memberId);
    expect(shown).toHaveLength(BUBBLE_MAX);
    expect(shown).toEqual(['p9', 'p8', 'p7', 'p6', 'p5', 'p4']);
  });

  it('lässt ausgeblendete Personen und im Ruhemodus alle fremden weg, die eigene bleibt', () => {
    const b = new PhraseBubbles();
    b.add('x', 1, 0);
    b.add('y', 2, 0);
    b.add('ich', 3, 0);
    const positions = { x: at(1, 0), y: at(2, 0), ich: at(0, 0) };
    expect(b.visible(10, base(positions, { hidden: new Set(['x']) })).map((v) => v.memberId).sort()).toEqual(['ich', 'y']);
    expect(b.visible(10, base(positions, { calm: true })).map((v) => v.memberId)).toEqual(['ich']);
  });

  it('zeigt nichts für Personen ohne bekannte Lage', () => {
    const b = new PhraseBubbles();
    b.add('x', 1, 0);
    expect(b.visible(10, base({}))).toEqual([]);
  });
});

describe('Ruhemodus (#1868)', () => {
  const store = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
  };
  it('liegt unter einem Schlüssel mit Präfix und ist standardmäßig aus', () => {
    expect(CALM_MODE_KEY.startsWith('brett-und-blatt:')).toBe(true);
    const s = store();
    expect(readCalmMode(s)).toBe(false);
    writeCalmMode(s, true);
    expect(readCalmMode(s)).toBe(true);
    writeCalmMode(s, false);
    expect(readCalmMode(s)).toBe(false);
    expect(readCalmMode(null)).toBe(false);
  });
});

describe('Personenkarte (#1869)', () => {
  const room = {
    members: [
      { id: 'me', name: 'Ich', connected: true, world: true },
      { id: 'a', name: 'Anna', connected: true, world: true },
      { id: 'b', name: 'Ben', connected: false, world: true },
      { id: 'c', name: 'Cora', connected: true },
      { id: 'd', name: 'Dan', connected: true, world: true, hiddenUntil: 5000 },
    ],
  } as unknown as RoomMessage;

  it('listet nur verbundene Personen in der Welt ohne mich', () => {
    const list = worldPeople(room, 'me', 1000);
    expect(list.map((p) => p.id)).toEqual(['a', 'd']);
    expect(list[1]!.hiddenUntil).toBe(5000);
    expect(worldPeople(room, 'me', 6000)[1]!.hiddenUntil).toBeNull();
    expect(worldPeople(null, 'me', 0)).toEqual([]);
  });

  it('blendet lokal aus und ein, ohne die alte Menge zu verändern', () => {
    const none = new Set<string>();
    const one = toggleHidden(none, 'a');
    expect(one.has('a')).toBe(true);
    expect(none.size).toBe(0);
    expect(toggleHidden(one, 'a').has('a')).toBe(false);
    expect(isHiddenFor(one, { id: 'a' }, 0)).toBe(true);
    expect(isHiddenFor(none, { id: 'a', hiddenUntil: 100 }, 50)).toBe(true);
    expect(isHiddenFor(none, { id: 'a', hiddenUntil: 100 }, 100)).toBe(false);
  });

  it('nennt die beiden deutschen Anlaufstellen', () => {
    expect(HELP_CONTACTS.map((c) => c.phone)).toEqual(['116 111', '0800 111 0 111']);
    expect(telHref('0800 111 0 111')).toBe('tel:08001110111');
  });
});
