import { describe, expect, it } from 'vitest';
import {
  FEST_GUILDS,
  awardBirthdayWishes,
  birthdayWishes,
  birthdayWreathYears,
  createBrezelbach,
  earnedAchievements,
  festCounter,
  festGame,
  hasFestItem,
  mergeBrezelbach,
  sanitizeBrezelbach,
  type BirthdayContext,
  type BrezelbachState,
} from '../src';

const at = (y: number, m: number, d: number, h = 12): number => new Date(y, m - 1, d, h).getTime();
const born = at(2026, 11, 28);
const day = at(2027, 11, 28);
const base = (): BrezelbachState => {
  const s = createBrezelbach();
  s.devices.a = { earned: 1e12, spent: 0, clicks: 1, bought: {}, lastTick: 0, days: {}, born };
  return s;
};
const ctx: BirthdayContext = { oldestGame: 'skat', newGuild: 'court' };

/** Eine gewertete Partie samt Wünschen, die an Daten hängen (so macht es der Rekorder). */
const play = (s: BrezelbachState, guild: string, gameId: string, when = day, c: BirthdayContext = ctx): BrezelbachState => awardBirthdayWishes(festGame(s, 'a', guild, when, gameId).state, 'a', when, c);

describe('Geburtstagswünsche aus dem Rückblick (#958)', () => {
  it('außerhalb der Woche keine Wünsche', () => {
    expect(birthdayWishes(base(), at(2027, 6, 1), ctx)).toEqual([]);
    expect(awardBirthdayWishes(base(), 'a', at(2027, 6, 1), ctx)).toEqual(base());
  });

  it('das älteste Spiel: erst wenn genau dieses Spiel in der Woche gespielt wird', () => {
    let s = play(base(), 'baker', 'uno');
    const wishes = () => birthdayWishes(s, day, ctx);
    expect(wishes()[1]).toMatchObject({ index: 1, done: false, target: 'skat' });
    expect(hasFestItem(s, 'geburtstag', 1)).toBe(false);
    s = play(s, 'innkeeper', 'skat');
    expect(wishes()[1]!.done).toBe(true);
    expect(hasFestItem(s, 'geburtstag', 1)).toBe(true);
    expect(festCounter(s, 'geburtstag:2027:p-skat')).toBe(1);
  });

  it('eine neue Zunft: erst wenn ein Spiel dieser Zunft gespielt wird', () => {
    let s = play(base(), 'baker', 'uno');
    expect(birthdayWishes(s, day, ctx)[2]).toMatchObject({ index: 2, done: false, target: 'court' });
    s = play(s, 'court', 'color-sorter');
    expect(birthdayWishes(s, day, ctx)[2]!.done).toBe(true);
    expect(hasFestItem(s, 'geburtstag', 2)).toBe(true);
  });

  it('ohne Kontext gelten Ersatzwünsche: drei Partien und drei Zünfte', () => {
    let s = base();
    const none: BirthdayContext = {};
    s = play(s, 'baker', 'uno', day, none);
    s = play(s, 'baker', 'uno', day, none);
    expect(hasFestItem(s, 'geburtstag', 1)).toBe(false);
    s = play(s, 'miller', 'dame', day, none);
    expect(hasFestItem(s, 'geburtstag', 1)).toBe(true);
    expect(hasFestItem(s, 'geburtstag', 2)).toBe(false);
    s = play(s, 'merchant', 'rechenmauer', day, none);
    expect(hasFestItem(s, 'geburtstag', 2)).toBe(true);
  });

  it('Kranz: alle fünf Wünsche in einem Jahr, auch wenn die Kerzen schon aus früheren Jahren stammen', () => {
    let s = base();
    expect(birthdayWreathYears(s)).toEqual([]);
    s = play(s, 'baker', 'skat');
    for (const g of FEST_GUILDS.slice(1)) s = play(s, g, 'x-' + g);
    for (let i = 0; i < 6; i++) s = play(s, 'baker', 'uno');
    expect(birthdayWishes(s, day, ctx).every((w) => w.done)).toBe(true);
    expect(birthdayWreathYears(s)).toEqual([2027]);
    expect(earnedAchievements(s)).toContain('geburtstagskranz');
    // zweites Jahr: die Kerzen gibt es nur einmal, der Kranz des Jahres zählt trotzdem
    const born2: BrezelbachState = { ...s, devices: { a: { ...s.devices.a!, born: at(2026, 12, 20) } } };
    const next = at(2028, 12, 20);
    let t = born2;
    t = play(t, 'baker', 'skat', next);
    for (const g of FEST_GUILDS.slice(1)) t = play(t, g, 'x-' + g, next);
    for (let i = 0; i < 6; i++) t = play(t, 'baker', 'uno', next);
    expect(birthdayWreathYears(t)).toEqual([2028, 2027]);
  });

  it('Zähler reisen mit dem Abgleich, nichts doppelt', () => {
    const a = play(base(), 'baker', 'skat');
    const b = play(base(), 'court', 'color-sorter');
    const ab = mergeBrezelbach(a, b);
    expect(festCounter(ab, 'geburtstag:2027:p-skat')).toBe(1);
    expect(festCounter(ab, 'geburtstag:2027:g-court')).toBe(1);
    expect(JSON.stringify(mergeBrezelbach(ab, ab))).toBe(JSON.stringify(ab));
    expect(festCounter(sanitizeBrezelbach(JSON.parse(JSON.stringify(ab))), 'geburtstag:2027:p-skat')).toBe(1);
  });
});
