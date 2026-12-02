/** Freies Spielen, Anschlagtafel und Regal in der Taverne (VR-Taverne T10, #917). */
import { describe, expect, it } from 'vitest';
import type { OpenRoomListing } from '../packages/online/src/protocol';
import { NOTICE_BOARD, SHELF_SPOT, bookPages, isListingCode, noticeEntries, wrapText } from '../apps/xr/src/notices';
import { TOYS, dieTop, toyRestCenter, tossVelocity } from '../apps/xr/src/toys';
import { FURNISHINGS, ROOM, SIDE_TABLES, insideRoom } from '../apps/xr/src/world';

describe('Spielsachen', () => {
  it('liegen auf den Nebentischen, nicht unter Laterne oder Teller, und nicht übereinander', () => {
    for (const toy of TOYS) {
      const table = SIDE_TABLES.find((t) => Math.hypot(t.center[0] - toy.home[0], t.center[2] - toy.home[2]) < t.radius - 0.04);
      expect(table, toy.id).toBeDefined();
      // auf der Platte (Karten als kleiner Stapel übereinander)
      expect(toy.home[1]).toBeGreaterThanOrEqual(table!.center[1]);
      expect(toy.home[1]).toBeLessThan(table!.center[1] + 0.01);
      // Abstand zu Laterne (Tischmitte) und zu Tellern/Schalen
      expect(Math.hypot(table!.center[0] - toy.home[0], table!.center[2] - toy.home[2])).toBeGreaterThan(0.12);
      for (const f of FURNISHINGS.filter((f) => f.model === 'teller' || f.model === 'schale')) {
        expect(Math.hypot(f.position[0] - toy.home[0], f.position[2] - toy.home[2]), `${toy.id} bei ${f.model}`).toBeGreaterThan(0.12);
      }
    }
    const ids = new Set(TOYS.map((t) => t.id));
    expect(ids.size).toBe(TOYS.length);
    for (const a of TOYS.filter((t) => t.kind !== 'karte'))
      for (const b of TOYS.filter((t) => t.kind !== 'karte' && t !== a)) expect(Math.hypot(a.home[0] - b.home[0], a.home[2] - b.home[2])).toBeGreaterThan(0.04);
    expect(toyRestCenter(TOYS[0]!)[1]).toBeCloseTo(TOYS[0]!.home[1] + 0.02);
  });

  it('Würfe sind fest (kein Zufall) und gehen nach oben', () => {
    expect(tossVelocity('wuerfel', 3)).toEqual(tossVelocity('wuerfel', 3));
    expect(tossVelocity('wuerfel', 3)).not.toEqual(tossVelocity('wuerfel', 4));
    for (const kind of ['wuerfel', 'kegel', 'karte'] as const) expect(tossVelocity(kind, 1).linear[1]).toBeGreaterThan(0.4);
  });

  it('Augenzahl oben aus der Drehung', () => {
    const s = Math.SQRT1_2;
    expect(dieTop([0, 0, 0, 1])).toBe(2);
    expect(dieTop([s, 0, 0, s])).toBe(4); // um +x gekippt: −z zeigt nach oben
    expect(dieTop([0, 0, s, s])).toBe(1); // um +z gekippt: +x zeigt nach oben
    expect(dieTop([1, 0, 0, 0])).toBe(5);
  });
});

const listing = (code: string, over: Partial<OpenRoomListing> = {}): OpenRoomListing => ({ code, gameId: 'chess', gameName: 'Schach', gameEmoji: '♞', hostName: 'Fuchs', hostAvatar: '🦊', totalSeats: 2, filledSeats: 1, createdAt: 0, updatedAt: 0, ...over });

describe('Anschlagtafel', () => {
  it('zeigt freie Runden, neueste zuerst, ohne Turniere, eigene und volle', () => {
    const rooms = [listing('🐶🐱🦊🐻', { updatedAt: 1 }), listing('🐸🐧🦄🐢', { updatedAt: 5 }), listing('🍎🍌🍓🍕', { tournament: true }), listing('🌈⭐🚀🎈', { filledSeats: 2 }), listing('🐻🐻🐻🐶')];
    const out = noticeEntries(rooms, '🐻🐻🐻🐶');
    expect(out.map((n) => n.code)).toEqual(['🐸🐧🦄🐢', '🐶🐱🦊🐻']);
    expect(out[0]!.label).toBe('♞ Schach · 🦊 Fuchs · 1/2');
    expect(noticeEntries(Array.from({ length: 9 }, (_, i) => listing(`${i}`)), null)).toHaveLength(5);
  });

  it('laufende Partien kommen zum Zuschauen dazu, auch volle, nach den freien (#1122)', () => {
    const rooms = [listing('🐶🐱🦊🐻', { running: true, filledSeats: 2, updatedAt: 9 }), listing('🐸🐧🦄🐢', { updatedAt: 1 }), listing('🌈⭐🚀🎈', { running: true, updatedAt: 3 }), listing('🍎🍌🍓🍕', { tournament: true, running: true })];
    const out = noticeEntries(rooms, null);
    expect(out.map((n) => n.code)).toEqual(['🐸🐧🦄🐢', '🐶🐱🦊🐻', '🌈⭐🚀🎈']);
    expect(out.map((n) => n.watch)).toEqual([false, true, true]);
    expect(out[1]!.label).toBe('👀 ♞ Schach · 🦊 Fuchs · läuft');
  });

  it('nur echte Raumcodes kommen in die Adresse', () => {
    expect(isListingCode('🐶🐱🦊🐻')).toBe(true);
    expect(isListingCode('<a>')).toBe(false);
    expect(isListingCode('🐶🐱🦊')).toBe(false);
  });

  it('hängt an der Wand bzw. vor dem Regal, im Raum', () => {
    expect(NOTICE_BOARD.position[0]).toBeCloseTo(-ROOM.halfX + 0.03);
    expect(insideRoom(SHELF_SPOT.position)).toBe(true);
  });
});

describe('Anleitungen im Regal', () => {
  it('bricht an Wortgrenzen um und teilt überlange Wörter', () => {
    expect(wrapText('eins zwei drei vier', 9)).toEqual(['eins zwei', 'drei vier']);
    expect(wrapText('Donaudampfschifffahrt', 8)).toEqual(['Donaudam', 'pfschiff', 'fahrt']);
  });

  it('Seiten: Absätze beginnen neu, nichts geht verloren, keine Seite zu lang', () => {
    const paragraphs = ['a '.repeat(60).trim(), 'b '.repeat(30).trim(), 'c'];
    const pages = bookPages(paragraphs, 20, 5);
    for (const p of pages) expect(p.length).toBeLessThanOrEqual(5);
    const words = pages.flat().join(' ').split(/\s+/).filter(Boolean);
    expect(words.length).toBe(60 + 30 + 1);
    expect(bookPages([])).toEqual([['(Keine Anleitung)']]);
  });
});
