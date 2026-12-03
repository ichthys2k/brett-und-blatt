import { describe, expect, it } from 'vitest';
import { FRIEND_DATA_MAX, FRIEND_KEEP_MS, FRIEND_READ_MAX, FRIEND_SHARDS, friendShard, groupByShard, isFriendData, isFriendEntryStale, isFriendSlot, parseFriendRead, parseFriendWrite } from '../src/friends';

const slot = (c: string) => c.repeat(43);

describe('Freunde (#1120): Fächer und Zettel', () => {
  it('Fächer sind 43 Zeichen base64url, nichts anderes', () => {
    expect(isFriendSlot(slot('A'))).toBe(true);
    expect(isFriendSlot('A'.repeat(42))).toBe(false);
    expect(isFriendSlot(`${'A'.repeat(42)}/`)).toBe(false);
    expect(isFriendSlot(7)).toBe(false);
  });

  it('Zettel: base64url mit Punkten, nicht leer, nicht zu lang', () => {
    expect(isFriendData('abc.DEF-_')).toBe(true);
    expect(isFriendData('')).toBe(false);
    expect(isFriendData('<script>')).toBe(false);
    expect(isFriendData('a'.repeat(FRIEND_DATA_MAX + 1))).toBe(false);
    expect(parseFriendWrite({ data: 'x.y' })).toBe('x.y');
    expect(parseFriendWrite({ data: 5 })).toBeNull();
    expect(parseFriendWrite(null)).toBeNull();
  });

  it('Abruf: gültige, verschiedene Fächer, nicht zu viele', () => {
    expect(parseFriendRead({ slots: [slot('A'), slot('A'), slot('B')] })).toEqual([slot('A'), slot('B')]);
    expect(parseFriendRead({ slots: [] })).toBeNull();
    expect(parseFriendRead({ slots: [slot('A'), 'kaputt'] })).toBeNull();
    expect(parseFriendRead({ slots: Array.from({ length: FRIEND_READ_MAX + 1 }, (_, i) => `${String(i).padStart(3, '0')}${'A'.repeat(40)}`) })).toBeNull();
    expect(parseFriendRead({})).toBeNull();
  });

  it('verteilt Fächer auf die Speicher und gruppiert Abrufe', () => {
    for (const c of 'AZaz09-_') expect(friendShard(slot(c))).toBeLessThan(FRIEND_SHARDS);
    const groups = groupByShard([slot('A'), slot('Q'), slot('B')]);
    expect([...groups.values()].flat().sort()).toEqual([slot('A'), slot('B'), slot('Q')].sort());
    expect(groups.get(friendShard(slot('A')))).toContain(slot('A'));
  });

  it('räumt unberührte Fächer nach der Frist weg', () => {
    expect(isFriendEntryStale({ data: 'x', at: 0 }, FRIEND_KEEP_MS - 1)).toBe(false);
    expect(isFriendEntryStale({ data: 'x', at: 0 }, FRIEND_KEEP_MS)).toBe(true);
  });
});
