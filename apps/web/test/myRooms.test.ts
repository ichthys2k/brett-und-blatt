import { describe, expect, it } from 'vitest';
import { MY_ROOMS_MAX, cleanMyRooms, forgetMyRoom, rememberMyRoom, type MyRoom } from '../src/lib/myRoomsCore';

const H = 60 * 60 * 1000;
const room = (code: string, seenAt: number, extra: Partial<MyRoom> = {}): MyRoom => ({ code, gameId: 'chess', name: 'Schach', emoji: '♞', phase: 'playing', seenAt, ...extra });

describe('Meine Partien (#687)', () => {
  it('nimmt auf, frischt auf und stellt den jüngsten Raum vorn', () => {
    let list = rememberMyRoom([], room('A', 1 * H), 2 * H);
    list = rememberMyRoom(list, room('B', 2 * H), 2 * H);
    list = rememberMyRoom(list, room('A', 3 * H, { phase: 'lobby' }), 3 * H);
    expect(list.map((r) => r.code)).toEqual(['A', 'B']);
    expect(list[0]!.phase).toBe('lobby');
  });

  it('vergisst Räume', () => {
    expect(forgetMyRoom([room('A', 0), room('B', 0)], 'A').map((r) => r.code)).toEqual(['B']);
  });

  it('gewöhnliche Räume nach einem Tag weg, Fernpartien nach zwei Wochen', () => {
    const now = 30 * 24 * H;
    const list = cleanMyRooms([room('alt', now - 25 * H), room('neu', now - 2 * H), room('fern', now - 10 * 24 * H, { correspondence: true }), room('uralt', now - 15 * 24 * H, { correspondence: true })], now);
    expect(list.map((r) => r.code)).toEqual(['neu', 'fern']);
  });

  it('verwirft Unsinn und begrenzt die Länge', () => {
    expect(cleanMyRooms('kaputt', 0)).toEqual([]);
    expect(cleanMyRooms([{ code: 1 }, null, room('ok', 0, { phase: 'x' as never })], 0)).toEqual([]);
    const many = Array.from({ length: 20 }, (_, i) => room(`R${i}`, i));
    expect(cleanMyRooms(many, 30)).toHaveLength(MY_ROOMS_MAX);
  });
});
