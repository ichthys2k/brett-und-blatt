import { afterEach, describe, expect, it } from 'vitest';
import {
  ACHIEVEMENTS,
  FESTIVALS,
  FEST_IDS,
  FEST_YEARS_KEPT,
  activeFests,
  awardFestItem,
  bestFestYear,
  createBrezelbach,
  disabledFests,
  earnedAchievements,
  festDay,
  festGame,
  festYear,
  foolRule,
  hasFestItem,
  mergeBrezelbach,
  sanitizeBrezelbach,
  setDisabledFests,
  todaysEggSpots,
  type BrezelbachState,
} from '../src';

const at = (y: number, m: number, d: number, h = 12): number => new Date(y, m - 1, d, h).getTime();
const base = (): BrezelbachState => {
  const s = createBrezelbach();
  s.devices.a = { earned: 1e12, spent: 0, clicks: 1, bought: {}, lastTick: 0, days: {} };
  return s;
};

afterEach(() => setDisabledFests([]));

describe('Abgeschaltete Feste (#955)', () => {
  it('ein abgeschaltetes Fest läuft nie: Kalender, Eier, Narrenregel und Funde ruhen', () => {
    expect(disabledFests()).toEqual([]);
    expect(activeFests(new Date(at(2027, 3, 22)))).toEqual(['ostern']);
    setDisabledFests(['ostern', 'fasching']);
    expect(disabledFests()).toEqual(['ostern', 'fasching']);
    expect(activeFests(new Date(at(2027, 3, 22)))).toEqual([]);
    expect(festYear('ostern', new Date(at(2027, 3, 22)))).toBeNull();
    expect(festDay('ostern', new Date(at(2027, 3, 22)))).toBeNull();
    expect(todaysEggSpots(at(2027, 3, 22))).toEqual([]);
    expect(foolRule(at(2027, 2, 5))).toBeNull();
    expect(festGame(base(), 'a', 'baker', at(2027, 3, 22)).found).toEqual([]);
    // andere Feste laufen weiter
    expect(festGame(base(), 'a', 'baker', at(2027, 5, 1)).state).not.toBe(base());
    expect(activeFests(new Date(at(2027, 5, 1)))).toEqual(['mai']);
  });

  it('wieder einschalten, Gefundenes bleibt in jedem Fall', () => {
    const found = awardFestItem(base(), 'a', 'ostern', 2, at(2027, 3, 22));
    setDisabledFests([...FEST_IDS]);
    expect(activeFests(new Date(at(2027, 3, 22)))).toEqual([]);
    expect(hasFestItem(found, 'ostern', 2)).toBe(true);
    setDisabledFests([]);
    expect(activeFests(new Date(at(2027, 3, 22)))).toEqual(['ostern']);
  });
});

describe('Stempel der Feste (#955)', () => {
  it('Alles gesammelt: Stempel je Fest', () => {
    let s = base();
    expect(earnedAchievements(s)).not.toContain('fest-voll-erntedank');
    for (let i = 0; i < FESTIVALS.erntedank.items.length; i++) s = awardFestItem(s, 'a', 'erntedank', i);
    expect(earnedAchievements(s)).toContain('fest-voll-erntedank');
    expect(earnedAchievements(s)).not.toContain('fest-voll-ostern');
    for (const id of FEST_IDS) expect(ACHIEVEMENTS.some((a) => a.id === `fest-voll-${id}`)).toBe(true);
  });

  it('Mutschelbacher Jahr: aus mindestens sechs Festen in einem Kalenderjahr etwas gefunden', () => {
    let s = base();
    FEST_IDS.slice(0, 5).forEach((id, i) => {
      s = awardFestItem(s, 'a', id, 0, at(2027, 1 + i, 3));
    });
    expect(bestFestYear(s)).toBe(5);
    expect(earnedAchievements(s)).not.toContain('brezelbacher-jahr');
    // ein sechstes in einem anderen Jahr zählt nicht dazu
    const other = awardFestItem(s, 'a', FEST_IDS[5]!, 0, at(2028, 7, 3));
    expect(bestFestYear(other)).toBe(5);
    s = awardFestItem(s, 'a', FEST_IDS[5]!, 0, at(2027, 7, 3));
    expect(bestFestYear(s)).toBe(6);
    expect(earnedAchievements(s)).toContain('brezelbacher-jahr');
    // dasselbe Fest zweimal zählt einmal
    expect(bestFestYear(awardFestItem(s, 'a', FEST_IDS[5]!, 1, at(2027, 7, 4)))).toBe(6);
  });

  it('Jahre: Abgleich als ODER, höchstens fünf, Bereinigung', () => {
    const start = base();
    const two: BrezelbachState = { ...start, devices: { ...start.devices, b: { ...start.devices.a! } } };
    const a = awardFestItem(two, 'a', 'ostern', 0, at(2027, 3, 22));
    const b = awardFestItem(two, 'b', 'mai', 0, at(2027, 5, 2));
    const ab = mergeBrezelbach(a, b);
    expect(bestFestYear(ab)).toBe(2);
    expect(bestFestYear(mergeBrezelbach(b, a))).toBe(2);
    expect(bestFestYear(sanitizeBrezelbach(JSON.parse(JSON.stringify(ab))))).toBe(2);
    let many = base();
    for (let y = 2020; y < 2020 + FEST_YEARS_KEPT + 3; y++) many = awardFestItem(many, 'a', 'ostern', y - 2020, at(y, 3, 22));
    expect(Object.keys(many.devices.a!.festYears!)).toHaveLength(FEST_YEARS_KEPT);
    expect(Object.keys(many.devices.a!.festYears!).sort()[0]).toBe(String(2020 + 3));
    const dirty = sanitizeBrezelbach({ version: 1, devices: { a: { festYears: { '2027': 999999999, abc: 3, '2028': -1 } } }, credited: [] });
    expect(Object.keys(dirty.devices.a!.festYears!)).toEqual(['2027']);
    expect(dirty.devices.a!.festYears!['2027']).toBe(999999999 & ((1 << FEST_IDS.length) - 1));
  });
});
