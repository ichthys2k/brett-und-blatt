import { describe, expect, it } from 'vitest';
import {
  FEST_GUILDS,
  RACE_MEDALS,
  RHYTHM_BEAT_MS,
  RHYTHM_MEDALS,
  RHYTHM_WINDOW_MS,
  awardFestItem,
  createBrezelbach,
  festGame,
  hasFestItem,
  paradesFor,
  rhythmBeats,
  rhythmScore,
  summerGuilds,
  winRace,
  type BrezelbachState,
} from '../src';

const at = (y: number, m: number, d: number, h = 12): number => new Date(y, m - 1, d, h).getTime();
const base = (): BrezelbachState => {
  const s = createBrezelbach();
  s.devices.a = { earned: 1e12, spent: 0, clicks: 1, bought: {}, lastTick: 0, days: {} };
  return s;
};

describe('Wettschlingen im Takt (#957)', () => {
  it('Schläge: 100 je Minute, in 30 Sekunden 50', () => {
    expect(RHYTHM_BEAT_MS).toBe(600);
    expect(rhythmBeats(30)).toBe(50);
  });

  it('wer genau im Takt tippt, trifft jeden Schlag; Gold ab 42', () => {
    const perfect = Array.from({ length: 50 }, (_, i) => i * RHYTHM_BEAT_MS);
    expect(rhythmScore(perfect, 30)).toBe(50);
    expect(rhythmScore(perfect.slice(0, 42), 30)).toBe(42);
    expect(rhythmScore(perfect.slice(0, 19), 30)).toBe(19);
  });

  it('Genauigkeit zählt, nicht Tempo: wildes Klicken trifft nicht mehr als ein Takt hergibt', () => {
    const wild = Array.from({ length: 400 }, (_, i) => i * 75);
    expect(rhythmScore(wild, 30)).toBeLessThanOrEqual(rhythmBeats(30));
    // zehn Tipps auf denselben Schlag zählen einmal
    expect(rhythmScore(Array.from({ length: 10 }, (_, i) => 1200 + i * 5), 30)).toBe(1);
  });

  it('Toleranz: knapp daneben trifft, weit daneben nicht; Tipps außerhalb der Zeit zählen nicht', () => {
    expect(rhythmScore([RHYTHM_BEAT_MS + RHYTHM_WINDOW_MS], 30)).toBe(1);
    expect(rhythmScore([RHYTHM_BEAT_MS + RHYTHM_WINDOW_MS + 5], 30)).toBe(0);
    expect(rhythmScore([-RHYTHM_WINDOW_MS], 30)).toBe(1);
    expect(rhythmScore([-RHYTHM_WINDOW_MS - 1, 31_000, NaN, Infinity], 30)).toBe(0);
    expect(rhythmScore([], 30)).toBe(0);
  });

  it('Medaillen im Takt: eigene Schwellen, dieselben Fundstücke, nur in der Festwoche', () => {
    const day = at(2027, 7, 12);
    expect(RHYTHM_MEDALS).toEqual([20, 32, 42]);
    expect(winRace(base(), 'a', 19, day, 'rhythm').medals).toEqual([]);
    expect(winRace(base(), 'a', 32, day, 'rhythm').medals).toEqual([7, 8]);
    const gold = winRace(base(), 'a', 50, day, 'rhythm');
    expect(gold.medals).toEqual([7, 8, 9]);
    expect(hasFestItem(gold.state, 'sommer', 9)).toBe(true);
    expect(winRace(gold.state, 'a', 50, day, 'rhythm').medals).toEqual([]);
    expect(winRace(base(), 'a', 50, at(2027, 7, 20), 'rhythm').medals).toEqual([]);
    // schnell bleibt wie bisher
    expect(RACE_MEDALS).toEqual([60, 100, 140]);
    expect(winRace(base(), 'a', 60, day).medals).toEqual([7]);
    expect(winRace(base(), 'a', 60, day, 'fast').medals).toEqual([7]);
  });
});

describe('Umzüge im Dorfbild (#957)', () => {
  it('Festumzug im Sommer: ab vier verschiedenen Zünften, wächst mit den Zünften', () => {
    let s = base();
    const day = at(2027, 7, 12);
    expect(paradesFor(s, day)).toEqual([]);
    for (const g of FEST_GUILDS.slice(0, 3)) s = festGame(s, 'a', g, day).state;
    expect(summerGuilds(s, day)).toBe(3);
    expect(paradesFor(s, day)).toEqual([]);
    s = festGame(s, 'a', FEST_GUILDS[3]!, day).state;
    s = festGame(s, 'a', FEST_GUILDS[3]!, day).state;
    const p = paradesFor(s, day);
    expect(p).toHaveLength(1);
    expect(p[0]!.fest).toBe('sommer');
    expect(p[0]!.figures.filter((f) => f === '🛒')).toHaveLength(4);
    expect(p[0]!.label).toContain('4 Wagen');
    // außerhalb der Festwoche zieht er nicht
    expect(paradesFor(s, at(2027, 7, 25))).toEqual([]);
    expect(summerGuilds(s, at(2027, 7, 25))).toBe(0);
  });

  it('Narrensprung am Aschermittwoch: je Maske eine Figur, nur an diesem Tag und mit Masken', () => {
    let s = base();
    expect(paradesFor(s, at(2027, 2, 10))).toEqual([]);
    for (let i = 0; i < 3; i++) s = awardFestItem(s, 'a', 'fasching', i);
    const p = paradesFor(s, at(2027, 2, 10));
    expect(p).toHaveLength(1);
    expect(p[0]!.fest).toBe('fasching');
    expect(p[0]!.figures.filter((f) => f === '🎭')).toHaveLength(3);
    expect(paradesFor(s, at(2027, 2, 9))).toEqual([]);
  });

  it('Umzug des Mutschelsonntags wächst mit den Teilen', () => {
    let s = base();
    const day = at(2027, 3, 3);
    expect(paradesFor(s, day)).toEqual([]);
    s = awardFestItem(s, 'a', 'brezelsonntag', 0);
    s = awardFestItem(s, 'a', 'brezelsonntag', 1);
    const p = paradesFor(s, day);
    expect(p[0]!.figures).toEqual(['🚩', '⛪']);
    expect(p[0]!.label).toContain('2 von 5');
    expect(paradesFor(s, at(2027, 3, 20))).toEqual([]);
  });
});
