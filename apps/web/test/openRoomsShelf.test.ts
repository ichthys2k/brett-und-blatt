import { describe, expect, it } from 'vitest';
import type { OpenRoomListing } from '@brett-und-blatt/online';
import { openRoomHref, sortOpenRooms } from '../src/console/openRooms';

const room = (code: string, extra: Partial<OpenRoomListing> = {}): OpenRoomListing => ({
  code,
  gameId: 'chess',
  gameName: 'Schach',
  gameEmoji: '♞',
  hostName: 'Mira',
  hostAvatar: '🦊',
  totalSeats: 2,
  filledSeats: 1,
  createdAt: 0,
  updatedAt: 0,
  ...extra,
});

describe('Offene Runden auf der Startseite (#679)', () => {
  it('sortiert: Mitspieler gesucht, laufend, Turnier; sonst jüngste zuerst', () => {
    const sorted = sortOpenRooms([room('T', { tournament: true, updatedAt: 9 }), room('L', { running: true, updatedAt: 8 }), room('A', { updatedAt: 1 }), room('B', { updatedAt: 5 })]);
    expect(sorted.map((r) => r.code)).toEqual(['B', 'A', 'L', 'T']);
  });

  it('Turniere führen zum Turnier, sonst in den Raum', () => {
    expect(openRoomHref(room('ABC', { tournament: true }))).toContain('turnier');
    expect(openRoomHref(room('ABC'))).toContain('raum');
  });
});
