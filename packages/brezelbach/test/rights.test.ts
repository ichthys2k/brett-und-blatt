import { describe, expect, it } from 'vitest';
import {
  CITY_RANKS,
  GUILDS,
  GUILD_DAY_MS,
  MAX_ERA,
  MAX_RANK,
  cityRank,
  sealCount,
  sealFactor,
  sealPotential,
  sealsOfPretzels,
  stageNow,
  stageOfSeals,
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
  rankOf,
  rise,
  resetBrezelbach,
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
  s = { ...s, devices: { ...s.devices, [device]: { ...s.devices[device]!, earned: s.devices[device]!.earned + 1e9 } } };
  return s;
}

describe('Stadtrecht (#843)', () => {
  it('beginnt als Marktflecken und steigt nur mit genug gebackenen Mutscheln auf', () => {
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
    expect(sealFactor(0)).toBe(1);
    expect(sealFactor(50)).toBe(1.5);
    let s = rise(rich(), 'a', NOW);
    expect(sealCount(s)).toBe(1);
    s = buy({ ...s, devices: { ...s.devices, a: { ...s.devices.a!, earned: 100 } } }, 'a', 'dough-bowl');
    const g = glazeFactor(s);
    expect(buildingRate(s, 'dough-bowl')).toBeCloseTo(0.1 * 1.01 * g);
    expect(production(s)).toBeCloseTo(0.101 * g);
  });

  it('feiert das Mutschelfest: alle Zünfte haben einen Zunfttag', () => {
    const after = rise(rich(), 'a', NOW);
    for (const g of GUILDS) expect(guildDayUntil(after, g.id)).toBe(NOW + GUILD_DAY_MS);
  });

  it('Siegel wachsen mit der Kubikwurzel; ein Aufstieg lohnt erst, wenn er ein Siegel bringt', () => {
    expect(sealsOfPretzels(0)).toBe(0);
    expect(sealsOfPretzels(1e9)).toBe(1);
    expect(sealsOfPretzels(8e9)).toBe(2);
    expect(sealsOfPretzels(1e12)).toBe(10);
    let s = rise(rich(), 'a', NOW);
    expect(canRise(s)).toBe(false);
    expect(sealPotential(s)).toBe(sealCount(s));
    s = { ...s, devices: { ...s.devices, a: { ...s.devices.a!, earned: 8e9 } } };
    expect(canRise(s)).toBe(true);
    expect(sealPotential(s)).toBe(2);
    s = rise(s, 'a', NOW);
    expect(rankOf(s)).toBe(2);
    expect(sealCount(s)).toBe(2);
  });

  it('Stufen sind Meilensteine nach Siegeln', () => {
    expect(stageOfSeals(9)).toBe(0);
    expect(stageOfSeals(10)).toBe(1);
    expect(stageOfSeals(1000)).toBe(2);
    expect(stageOfSeals(30000)).toBe(3);
    expect(stageOfSeals(200000)).toBe(MAX_RANK);
    expect(stageOfSeals(1e9)).toBe(MAX_RANK);
    expect(stageNow(createBrezelbach())).toBe(0);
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
    expect(rankOf(sanitizeBrezelbach({ ...s, devices: { a: { ...s.devices.a, rank: 5000 } } }))).toBe(MAX_ERA);
  });
});

describe('Von vorn beginnen', () => {
  it('der Neubeginn gewinnt den Abgleich in beide Richtungen und bleibt beim Speichern', () => {
    const old = rich();
    const fresh = resetBrezelbach(NOW);
    expect(totalEarned(fresh)).toBe(0);
    for (const merged of [mergeBrezelbach(fresh, old), mergeBrezelbach(old, fresh)]) {
      expect(totalEarned(merged)).toBe(0);
      expect(merged.resetAt).toBe(NOW);
    }
    expect(sanitizeBrezelbach(JSON.parse(JSON.stringify(fresh))).resetAt).toBe(NOW);
    // Danach gespielte Brezeln auf dem neuen Stand zählen wieder und überstehen den Abgleich
    const played = click(fresh, 'a');
    expect(totalClicks(mergeBrezelbach(played, fresh))).toBe(1);
    expect(mergeBrezelbach(old, played).resetAt).toBe(NOW);
  });
});
