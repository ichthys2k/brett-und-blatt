/** „Mit anderen spielen“: Auswahl des passenden offenen Tisches. */
import type { OpenRoomListing } from '@brett-und-blatt/online';
import { describe, expect, it } from 'vitest';
import { fittingRoom } from '../src/lib/quickMatch';

const room = (code: string, over: Partial<OpenRoomListing> = {}): OpenRoomListing => ({ code, gameId: 'skat', gameName: 'Skat', gameEmoji: '🃏', hostName: 'Lena', hostAvatar: '🦊', totalSeats: 3, filledSeats: 1, createdAt: 1, updatedAt: 1, ...over });

describe('passender Tisch', () => {
  it('nimmt den vollsten, dann den jüngsten', () => {
    expect(fittingRoom([room('a'), room('b', { filledSeats: 2 }), room('c', { updatedAt: 5 })], 'skat')?.code).toBe('b');
    expect(fittingRoom([room('a'), room('c', { updatedAt: 5 })], 'skat')?.code).toBe('c');
  });

  it('setzt niemanden an unpassende Tische', () => {
    const rooms = [
      room('a', { gameId: 'quiz-skat' }),
      room('b', { running: true }),
      room('c', { filledSeats: 3 }),
      room('d', { custom: true }),
      room('e', { cardCatalogChecksum: 'x' }),
      room('f', { tournament: true }),
      room('g', { hub: 'rumpelpfad' }),
    ];
    expect(fittingRoom(rooms, 'skat')).toBeNull();
  });
});
