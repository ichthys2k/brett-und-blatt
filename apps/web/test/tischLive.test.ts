import type { OpenRoomListing } from '@brett-und-blatt/online';
import { describe, expect, it } from 'vitest';
import { claimTischLive, isCrowdedError, liveRoomCode, releaseTischLive, summarizeLive } from '../src/lib/tischLive';

const room = (over: Partial<OpenRoomListing>): OpenRoomListing => ({ code: 'A', gameId: 'tic-tac-toe', gameName: 'Tic-Tac-Toe', gameEmoji: 'x', hostName: 'h', hostAvatar: 'a', totalSeats: 2, filledSeats: 2, createdAt: 1, updatedAt: 1, running: true, ...over });

describe('Zuschauen am Tisch (lib)', () => {
  it('hält höchstens eine Verbindung je Gerät', () => {
    const a = Symbol('a');
    const b = Symbol('b');
    expect(claimTischLive(a)).toBe(true);
    expect(claimTischLive(a)).toBe(true);
    expect(claimTischLive(b)).toBe(false);
    releaseTischLive(b);
    expect(claimTischLive(b)).toBe(false);
    releaseTischLive(a);
    expect(claimTischLive(b)).toBe(true);
    releaseTischLive(b);
  });

  it('nimmt bei mehreren laufenden Runden die mit den meisten Spielenden, ignoriert wartende', () => {
    const rooms = [room({ code: 'W', running: false, filledSeats: 1 }), room({ code: 'K', filledSeats: 2 }), room({ code: 'G', gameId: 'skat', filledSeats: 3 }), room({ code: 'V', filledSeats: 4, totalSeats: 4 })];
    expect(liveRoomCode(rooms, 'tic-tac-toe')).toBe('V');
    expect(liveRoomCode(rooms, 'mühle')).toBeNull();
    expect(liveRoomCode(null, 'tic-tac-toe')).toBeNull();
  });

  it('fasst Namen und Zug zu einer Zeile zusammen', () => {
    const seats = [{ name: 'Anna' }, { name: 'Ben' }];
    expect(summarizeLive(seats, [1], false).line).toBe('Anna gegen Ben, Ben am Zug');
    expect(summarizeLive(seats, [], true).line).toBe('Anna gegen Ben, Partie beendet');
    expect(summarizeLive([...seats, { name: 'C' }, { name: 'D' }, { name: 'E' }], [0], false).line).toBe('Anna, Ben, C und 2 weitere, Anna am Zug');
  });

  it('erkennt die Meldung „Tisch umringt“', () => {
    expect(isCrowdedError('Es sind schon genug Tisch-Bildschirme verbunden.')).toBe(true);
    expect(isCrowdedError(null)).toBe(false);
  });
});
