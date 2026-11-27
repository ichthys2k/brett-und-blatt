import { describe, expect, it } from 'vitest';
import { GUILDS, TREATS, balance, buy, buyTreat, canBuyTreat, earnedAchievements, hasTreat, production, treatCost, treatCount, treatFactor, treatsOf, bookReward, canCelebrate, canOpenDoor, celebrate, createBrezelbach, doorIsOpen, doorsTaken, feastIsDone, feastsOpen, guildDayUntil, mergeBrezelbach, openDoor, sameBrezelbach, sanitizeBrezelbach, secondsOn, dayKey, totalEarned, DAILY_CAP_SECONDS, DOOR_SECONDS, xmasOf } from '../src';

const at = (y: number, m: number, day: number) => new Date(y, m - 1, day, 12).getTime();

describe('Adventskalender und Feste (W3, #888)', () => {
  it('Türchen öffnen sich nur bis zum heutigen Tag, nur in der Saison, nur einmal', () => {
    const s = createBrezelbach();
    expect(canOpenDoor(s, at(2026, 11, 30), 1)).toBe(false);
    expect(canOpenDoor(s, at(2026, 12, 3), 3)).toBe(true);
    expect(canOpenDoor(s, at(2026, 12, 3), 4)).toBe(false);
    expect(canOpenDoor(s, at(2026, 7, 3), 1)).toBe(false);
    const { state, reward } = openDoor(s, 'a', at(2026, 12, 3), 3);
    expect(reward?.pretzels).toBeGreaterThan(0);
    expect(reward?.seconds).toBe(DOOR_SECONDS);
    expect(doorIsOpen(state, 2026, 3)).toBe(true);
    expect(openDoor(state, 'a', at(2026, 12, 3), 3).reward).toBeNull();
  });

  it('verpasste Türchen lassen sich bis zum Saisonende nachholen', () => {
    let s = createBrezelbach();
    for (const d of [1, 2, 24]) s = openDoor(s, 'a', at(2027, 1, 4), d).state;
    expect(doorsTaken(s, 2026)).toBe(3);
    expect(canOpenDoor(s, at(2027, 1, 7), 5)).toBe(false);
  });

  it('Belohnung bleibt in der Tagesration, Heiligabend feiern alle Zünfte', () => {
    let s = createBrezelbach();
    const now = at(2026, 12, 24);
    s = bookReward(s, 'a', { sessionId: 'x', gameId: 'g', seconds: DAILY_CAP_SECONDS - 30, pretzels: 1, now });
    expect(canOpenDoor(s, now, 5)).toBe(false);
    const { state, reward } = openDoor(s, 'a', now, 24);
    expect(reward?.seconds).toBe(30);
    expect(secondsOn(state, dayKey(now))).toBe(DAILY_CAP_SECONDS);
    for (const g of GUILDS) expect(guildDayUntil(state, g.id)).toBeGreaterThan(now);
  });

  it('Feste: Nikolaus am 6./7. Dezember, Neujahr 31.12. bis 2.1., je einmal', () => {
    expect(feastsOpen(new Date(2026, 11, 6))).toEqual(['nikolaus']);
    expect(feastsOpen(new Date(2026, 11, 8))).toEqual([]);
    expect(feastsOpen(new Date(2027, 0, 1))).toEqual(['neujahr']);
    expect(feastsOpen(new Date(2027, 0, 3))).toEqual([]);
    const s = createBrezelbach();
    const now = at(2026, 12, 6);
    expect(canCelebrate(s, now, 'neujahr')).toBe(false);
    const { state, reward } = celebrate(s, 'a', now, 'nikolaus');
    expect(reward?.guilds).toBe(true);
    expect(totalEarned(state)).toBeGreaterThan(0);
    expect(feastIsDone(state, 2026, 'nikolaus')).toBe(true);
    expect(celebrate(state, 'a', now, 'nikolaus').reward).toBeNull();
    // das Neujahrsfest des Januars gehört zum Saisonjahr davor
    expect(celebrate(state, 'a', at(2027, 1, 1), 'neujahr').reward).not.toBeNull();
  });

  it('Abgleich: Bits vereinigt, nichts geht verloren, idempotent', () => {
    const a = openDoor(createBrezelbach(), 'a', at(2026, 12, 5), 1).state;
    const b = openDoor(createBrezelbach(), 'a', at(2026, 12, 5), 2).state;
    const m = mergeBrezelbach(a, b);
    expect(xmasOf(m, 2026).doors).toBe(3);
    expect(sameBrezelbach(m, mergeBrezelbach(b, a))).toBe(true);
    expect(sameBrezelbach(m, mergeBrezelbach(m, m))).toBe(true);
    expect(sameBrezelbach(m, sanitizeBrezelbach(JSON.parse(JSON.stringify(m))))).toBe(true);
  });

  it('kaputte Daten fallen weg', () => {
    const raw = { version: 1, devices: { a: { xmas: { '2026': { doors: -4, feasts: 99 }, x: { doors: 1 }, '2025': { doors: 5.5, feasts: 1 } } } }, credited: [] };
    const s = sanitizeBrezelbach(JSON.parse(JSON.stringify(raw)));
    expect(xmasOf(s, 2026).doors).toBe(0);
    expect(xmasOf(s, 2025).feasts).toBe(1);
  });
});

describe('Weihnachtsgebäck (W4, #889)', () => {
  const rich = (now: number) => bookReward(createBrezelbach(), 'a', { sessionId: 's', gameId: 'g', seconds: 60, pretzels: 1e9, now });

  it('kaufen geht nur in der Saison, einmal, mit genug Brezeln', () => {
    const now = at(2026, 12, 10);
    const s = rich(now);
    expect(canBuyTreat(s, at(2026, 7, 10), 'lebkuchen')).toBe(false);
    expect(canBuyTreat(createBrezelbach(), now, 'lebkuchen')).toBe(false);
    const bought = buyTreat(s, 'a', now, 'lebkuchen');
    expect(hasTreat(bought, 'lebkuchen')).toBe(true);
    expect(balance(bought)).toBe(balance(s) - treatCost(s, TREATS[0]!));
    expect(buyTreat(bought, 'a', now, 'lebkuchen')).toBe(bought);
  });

  it('jede Sorte lässt alle Gebäude 1 % mehr backen und bleibt nach der Saison und dem Aufstieg', () => {
    const now = at(2026, 12, 10);
    let s = rich(now);
    s = buy(s, 'a', 'dough-bowl', 1);
    const before = production(s);
    s = buyTreat(s, 'a', now, 'lebkuchen');
    expect(treatFactor(s)).toBeCloseTo(1.01);
    expect(production(s)).toBeCloseTo(before * 1.01, 8);
    // nach der Saison weiter wirksam, Kaufen aber nicht mehr
    expect(hasTreat(s, 'lebkuchen')).toBe(true);
    expect(canBuyTreat(s, at(2027, 3, 1), 'spekulatius')).toBe(false);
  });

  it('Preis folgt dem Ertrag, mindestens der Sockelpreis, und steigt mit jeder Sorte', () => {
    const s = createBrezelbach();
    expect(treatCost(s, TREATS[0]!)).toBe(TREATS[0]!.floor);
    let last = 0;
    for (const t of TREATS) {
      expect(treatCost(s, t)).toBeGreaterThan(last);
      last = treatCost(s, t);
    }
  });

  it('Abgleich und Bereinigung: Bits vereinigt', () => {
    const now = at(2026, 12, 10);
    const a = buyTreat(rich(now), 'a', now, 'lebkuchen');
    const b = buyTreat(rich(now), 'a', now, 'zimtstern');
    const m = mergeBrezelbach(a, b);
    expect(treatCount(m)).toBe(2);
    expect(sameBrezelbach(m, mergeBrezelbach(b, a))).toBe(true);
    expect(treatCount(sanitizeBrezelbach(JSON.parse(JSON.stringify(m))))).toBe(2);
    const bad = sanitizeBrezelbach({ version: 1, devices: { a: { treats: 99999 } }, credited: [] });
    expect(treatsOf(bad) & ~255).toBe(0);
  });

  it('Stempel für Sammlung, Kalender und Feste', () => {
    let s = createBrezelbach();
    expect(earnedAchievements(s)).not.toContain('advent-24');
    for (let d = 1; d <= 24; d += 1) s = openDoor(s, 'a', at(2027, 1, 5), d).state;
    expect(earnedAchievements(s)).toContain('advent-24');
    const now = at(2026, 12, 10);
    let r = rich(now);
    for (const t of TREATS) r = buyTreat(r, 'a', now, t.id);
    expect(earnedAchievements(r)).toContain('weihnachtsbaecker');
  });
});
