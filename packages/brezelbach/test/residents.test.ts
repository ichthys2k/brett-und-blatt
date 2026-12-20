import { describe, expect, it } from 'vitest';
import { RESIDENTS, arrivedResidents, buy, click, createBrezelbach, startGuildDay, type BrezelbachState } from '../src';

const village = (bought: BrezelbachState['devices'][string]['bought']): BrezelbachState => ({ version: 1, devices: { a: { earned: 0, spent: 0, clicks: 0, bought, lastTick: 0, days: {} } }, credited: [] });

describe('Bewohner (#836)', () => {
  it('haben eindeutige Kennungen, Namen und Hinweise', () => {
    expect(new Set(RESIDENTS.map((r) => r.id)).size).toBe(RESIDENTS.length);
    for (const r of RESIDENTS) expect(r.name && r.text && r.hint && r.emoji).toBeTruthy();
  });

  it('ein leeres Dorf hat keine Bewohner, die erste Mutschel bringt den Ausrufer', () => {
    expect(arrivedResidents(createBrezelbach())).toEqual([]);
    expect(arrivedResidents(click(createBrezelbach(), 'a'))).toEqual(['herald']);
  });

  it('Gebäude und der erste Zunfttag bringen weitere, in fester Reihenfolge', () => {
    const s = startGuildDay(village({ 'pretzel-shop': 1, mill: 2, 'royal-bakery': 1 }), 'a', 'miller', 1);
    expect(arrivedResidents(s)).toEqual(['gans', 'dachs', 'eule', 'king']);
  });

  it('wer da ist, bleibt (nur wachsende Zähler)', () => {
    const s = buy({ ...village({}), devices: { a: { earned: 100, spent: 0, clicks: 0, bought: {}, lastTick: 0, days: {} } } }, 'a', 'dough-bowl');
    expect(arrivedResidents(s)).toEqual([]);
  });
});
