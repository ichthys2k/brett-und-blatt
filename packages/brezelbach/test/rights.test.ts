import { describe, expect, it } from 'vitest';
import {
  CITY_RANKS,
  GUILDS,
  GUILD_DAY_MS,
  MAX_ERA,
  MAX_RANK,
  cityRank,
  jubileesOf,
  needFor,
  stageOf,
  arrivedResidents,
  glazeFactor,
  balance,
  buildingRate,
  buy,
  buyUpgrade,
  canRise,
  click,
  createBrezelbach,
  earnedAchievements,
  eraEarned,
  everOwned,
  guildDayUntil,
  hasUpgrade,
  mergeBrezelbach,
  owned,
  production,
  rankFactor,
  rankOf,
  rise,
  sameBrezelbach,
  sanitizeBrezelbach,
  tick,
  totalClicks,
  totalEarned,
  type BrezelbachState,
} from '../src';

const NOW = Date.UTC(2026, 10, 27, 12, 0, 0);

/** Ein Stand mit Geld für den ersten Aufstieg: zuerst ein Gebäude und eine Verbesserung, dann viel Vorrat. */
function rich(device = 'a'): BrezelbachState {
  let s = createBrezelbach();
  s = click(s, device);
  s = { ...s, devices: { ...s.devices, [device]: { ...s.devices[device]!, earned: 500 } } };
  s = buy(s, device, 'dough-bowl', 10);
  s = { ...s, devices: { ...s.devices, [device]: { ...s.devices[device]!, earned: s.devices[device]!.earned + CITY_RANKS[1]!.need } } };
  return s;
}

describe('Stadtrecht (#843)', () => {
  it('beginnt als Marktflecken und steigt nur mit genug gebackenen Brezeln auf', () => {
    expect(rankOf(createBrezelbach())).toBe(0);
    expect(canRise(createBrezelbach())).toBe(false);
    expect(canRise(rich())).toBe(true);
    expect(rise(createBrezelbach(), 'a', NOW)).toEqual(createBrezelbach());
  });

  it('beginnt beim Aufstieg das Backen neu und behält das Verdiente', () => {
    let s = rich();
    s = buyUpgrade(s, 'a', 'dough-bowl-1');
    expect(hasUpgrade(s, 'dough-bowl-1')).toBe(true);
    const lifetime = totalEarned(s);
    const after = rise(s, 'a', NOW);
    expect(rankOf(after)).toBe(1);
    expect(balance(after)).toBe(0);
    expect(owned(after, 'dough-bowl')).toBe(0);
    expect(hasUpgrade(after, 'dough-bowl-1')).toBe(false);
    expect(eraEarned(after)).toBe(0);
    expect(totalEarned(after)).toBe(lifetime);
    expect(totalClicks(after)).toBe(1);
    expect(everOwned(after, 'dough-bowl')).toBe(10);
  });

  it('behält Bewohner und Stempel', () => {
    const s = rich();
    const residents = arrivedResidents(s);
    const stamps = earnedAchievements(s);
    const after = rise(s, 'a', NOW);
    expect(arrivedResidents(after)).toEqual(expect.arrayContaining(residents));
    expect(earnedAchievements(after)).toEqual(expect.arrayContaining(stamps));
  });

  it('lässt alle Gebäude dauerhaft mehr backen', () => {
    expect(rankFactor(0)).toBe(1);
    expect(rankFactor(2)).toBe(1.5);
    let s = rise(rich(), 'a', NOW);
    s = buy({ ...s, devices: { ...s.devices, a: { ...s.devices.a!, earned: 100 } } }, 'a', 'dough-bowl');
    const g = glazeFactor(s);
    expect(buildingRate(s, 'dough-bowl')).toBeCloseTo(0.1 * 1.25 * g);
    expect(production(s)).toBeCloseTo(0.125 * g);
  });

  it('feiert das Brezelfest: alle Zünfte haben einen Zunfttag', () => {
    const after = rise(rich(), 'a', NOW);
    for (const g of GUILDS) expect(guildDayUntil(after, g.id)).toBe(NOW + GUILD_DAY_MS);
  });

  it('geht nach der Residenzstadt mit Jubiläumsfesten weiter', () => {
    let s = rich();
    for (let i = 0; i < MAX_RANK; i += 1) {
      s = { ...s, devices: { ...s.devices, a: { ...s.devices.a!, earned: s.devices.a!.earned + needFor(i + 1) } } };
      s = rise(s, 'a', NOW);
    }
    expect(rankOf(s)).toBe(MAX_RANK);
    expect(canRise(s)).toBe(false);
    s = { ...s, devices: { ...s.devices, a: { ...s.devices.a!, earned: needFor(MAX_RANK + 1) } } };
    expect(canRise(s)).toBe(true);
    const jubilee = rise(s, 'a', NOW);
    expect(rankOf(jubilee)).toBe(MAX_RANK + 1);
    expect(balance(jubilee)).toBe(0);
    expect(rankFactor(MAX_RANK + 1)).toBeCloseTo(2.1);
    expect(canRise(jubilee)).toBe(false);
  });

  it('needFor, stageOf, jubileesOf', () => {
    expect(needFor(1)).toBe(1e9);
    expect(needFor(4)).toBe(1e15);
    expect(needFor(5)).toBe(1e16);
    expect(needFor(6)).toBe(1e17);
    expect(stageOf(7)).toBe(MAX_RANK);
    expect(jubileesOf(4)).toBe(0);
    expect(jubileesOf(7)).toBe(3);
    expect(cityRank(9).id).toBe('residenz');
  });

  it('kommt am zweiten Gerät an: der alte Abschnitt zählt dort nicht mehr, ein veralteter Abgleich bringt ihn nicht zurück', () => {
    const before = rich('a');
    const second = { ...before, devices: { ...before.devices, b: { ...before.devices.a!, earned: 7 } } };
    const risen = rise(second, 'a', NOW);
    // Das zweite Gerät hat noch den alten Abschnitt: sein Vorrat zählt nicht.
    expect(balance(risen)).toBe(0);
    // Ein veralteter Stand des ersten Geräts bringt weder Vorrat noch Gebäude zurück.
    const merged = mergeBrezelbach(second, risen);
    expect(rankOf(merged)).toBe(1);
    expect(balance(merged)).toBe(0);
    expect(owned(merged, 'dough-bowl')).toBe(0);
    expect(totalEarned(merged)).toBe(totalEarned(risen));
    // Der Abgleich ist unabhängig von der Reihenfolge und wiederholbar.
    expect(sameBrezelbach(merged, mergeBrezelbach(risen, second))).toBe(true);
    expect(sameBrezelbach(merged, mergeBrezelbach(merged, second))).toBe(true);
    // Sobald das zweite Gerät etwas tut, schließt es seinen alten Abschnitt ab, nichts geht verloren.
    const later = tick(merged, 'b', NOW + 1000).state;
    expect(rankOf(later)).toBe(1);
    expect(balance(later)).toBe(0);
    expect(totalEarned(later)).toBe(totalEarned(merged));
  });

  it('überlebt Speichern und Laden', () => {
    const s = rise(rich(), 'a', NOW);
    expect(sameBrezelbach(sanitizeBrezelbach(JSON.parse(JSON.stringify(s))), s)).toBe(true);
    expect(rankOf(sanitizeBrezelbach({ ...s, devices: { a: { ...s.devices.a, rank: 500 } } }))).toBe(MAX_ERA);
  });
});
