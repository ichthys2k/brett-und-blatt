import { describe, expect, it } from 'vitest';
import {
  GUILD_DAY_LONG_MS,
  GUILD_DAY_MS,
  GUILDS,
  PRIVILEGES,
  START_KIT,
  buy,
  buyPrivilege,
  buyUpgrade,
  buildingRate,
  canBuyPrivilege,
  clickValue,
  createBrezelbach,
  everOwned,
  guildDayUntil,
  hasPrivilege,
  mergeBrezelbach,
  needFor,
  owned,
  rise,
  sanitizeBrezelbach,
  sealsEarned,
  sealsFor,
  seals,
  sameBrezelbach,
  startGuildDay,
  upgradeCost,
  upgradeById,
  type BrezelbachState,
} from '../src';

const NOW = new Date(2026, 10, 27, 12).getTime();

/** Stand, der schon `ranks` Aufstiege hinter sich hat. */
function risen(ranks: number, deviceId = 'a'): BrezelbachState {
  let s = createBrezelbach();
  s.devices[deviceId] = { earned: 0, spent: 0, clicks: 0, bought: {}, lastTick: 0, days: {} };
  for (let r = 1; r <= ranks; r += 1) {
    s = { ...s, devices: { ...s.devices, [deviceId]: { ...s.devices[deviceId]!, earned: needFor(r) } } };
    s = rise(s, deviceId, NOW);
  }
  return s;
}

describe('Siegel und Privilegien (#882)', () => {
  it('Siegel: 1, 2, 3, 4, danach je Jubiläum 3', () => {
    expect([1, 2, 3, 4, 5, 6].map(sealsFor)).toEqual([1, 2, 3, 4, 3, 3]);
    expect(sealsEarned(risen(4))).toBe(10);
    expect(sealsEarned(risen(5))).toBe(13);
    expect(PRIVILEGES.reduce((n, p) => n + p.cost, 0)).toBe(19);
  });

  it('Kauf gesperrt ohne genug Siegel, danach sinkt der Vorrat an Siegeln', () => {
    let s = risen(1);
    expect(seals(s)).toBe(1);
    expect(canBuyPrivilege(s, 'long-guild-day')).toBe(false);
    expect(buyPrivilege(s, 'a', 'long-guild-day')).toBe(s);
    s = risen(2);
    s = buyPrivilege(s, 'a', 'long-guild-day');
    expect(hasPrivilege(s, 'long-guild-day')).toBe(true);
    expect(seals(s)).toBe(1);
    expect(buyPrivilege(s, 'a', 'long-guild-day')).toBe(s);
    expect(buyPrivilege(s, 'a', 'gibt-es-nicht')).toBe(s);
  });

  it('Privilegien bleiben nach dem Aufstieg und werden zwischen Kassenbüchern verschiedener Stufe vereinigt', () => {
    let s = risen(2);
    s = buyPrivilege(s, 'a', 'long-guild-day');
    const later = rise({ ...s, devices: { ...s.devices, a: { ...s.devices.a!, earned: needFor(3) } } }, 'a', NOW);
    expect(hasPrivilege(later, 'long-guild-day')).toBe(true);
    // Zweites Gerät, älterer Abschnitt, anderes Privileg.
    const other = risen(2, 'b');
    const bought = buyPrivilege(other, 'b', 'starter-kit');
    const merged = mergeBrezelbach(later, bought);
    expect(hasPrivilege(merged, 'long-guild-day')).toBe(true);
    expect(hasPrivilege(merged, 'starter-kit')).toBe(true);
    expect(sameBrezelbach(merged, mergeBrezelbach(bought, later))).toBe(true);
    expect(sameBrezelbach(sanitizeBrezelbach(JSON.parse(JSON.stringify(merged))), merged)).toBe(true);
  });

  it('Grundausstattung zählt einmal, auch mit zwei Geräten', () => {
    let s = risen(2);
    s = { ...s, devices: { ...s.devices, b: { ...s.devices.a! } } };
    s = buyPrivilege(s, 'a', 'starter-kit');
    s = buyPrivilege(s, 'b', 'starter-kit');
    expect(owned(s, 'dough-bowl')).toBe(START_KIT['dough-bowl']);
    expect(owned(s, 'oven')).toBe(START_KIT.oven);
    expect(everOwned(s, 'dough-bowl')).toBe(0);
    expect(seals(s)).toBe(1);
  });

  it('Langer Zunfttag, Großes Brezelfest, Königliche Hand, Zunftbund, Lehrlinge', () => {
    let s = risen(4);
    const later = NOW + 3 * 3600_000; // das Brezelfest des Aufstiegs ist dann vorbei
    expect(guildDayUntil(startGuildDay(s, 'a', 'baker', later), 'baker')).toBe(later + GUILD_DAY_MS);
    s = buyPrivilege(s, 'a', 'long-guild-day');
    expect(guildDayUntil(startGuildDay(s, 'a', 'baker', later), 'baker')).toBe(later + GUILD_DAY_LONG_MS);
    s = buyPrivilege(s, 'a', 'royal-hand'); // 3 Siegel
    expect(clickValue(s)).toBeCloseTo(1);
    s = { ...s, devices: { ...s.devices, a: { ...s.devices.a!, earned: 1e12 } } };
    s = buy(s, 'a', 'oven', 2);
    expect(clickValue(s)).toBeCloseTo(1 + (buildingRate(s, 'oven') * owned(s, 'oven') * 2) / 100 * 1, 5);

    const up = upgradeById('dough-bowl-1')!;
    const base = risen(4);
    expect(upgradeCost(base, up)).toBe(up.cost);
    const cheap = buyPrivilege(buyPrivilege(buyPrivilege(base, 'a', 'apprentices'), 'a', 'long-fest'), 'a', 'guild-league');
    expect(hasPrivilege(cheap, 'guild-league')).toBe(false); // 10 Siegel reichen nicht für 4 + 5 + 3
    const part = buyPrivilege(buyPrivilege(base, 'a', 'apprentices'), 'a', 'long-fest');
    expect(upgradeCost(part, up)).toBeCloseTo(up.cost * 0.9);
    const festival = rise({ ...part, devices: { ...part.devices, a: { ...part.devices.a!, earned: needFor(5) } } }, 'a', NOW);
    for (const g of GUILDS) expect(guildDayUntil(festival, g.id)).toBe(NOW + 2 * GUILD_DAY_MS);
  });

  it('Zunftbund verdoppelt Synergien', () => {
    let s = risen(4);
    s = { ...s, devices: { ...s.devices, a: { ...s.devices.a!, earned: 1e12 } } };
    s = buy(s, 'a', 'mill', 10);
    s = buy(s, 'a', 'pretzel-shop', 5);
    s = buyUpgrade(s, 'a', 'synergy-miller');
    const single = buildingRate(s, 'mill');
    const league = buyPrivilege(buyPrivilege(s, 'a', 'guild-league'), 'a', 'long-guild-day');
    expect(hasPrivilege(league, 'guild-league')).toBe(true);
    // Synergie +2 % und Müller Dachs +1 % je Brezelstube (#926): beide wirken doppelt
    expect(buildingRate(league, 'mill') / single).toBeCloseTo((1 + 0.03 * 5 * 2) / (1 + 0.03 * 5), 5);
  });

  it('Ein Gerät, das einen Aufstieg verpasst hat, schließt auch nach einem Jubiläum richtig ab', () => {
    const before = risen(4);
    const second = { ...before, devices: { ...before.devices, b: { ...before.devices.a!, earned: 5 } } };
    const jub = rise({ ...second, devices: { ...second.devices, a: { ...before.devices.a!, earned: needFor(5) } } }, 'a', NOW);
    expect(owned(jub, 'dough-bowl')).toBe(0);
    const touched = buy({ ...jub, devices: { ...jub.devices, b: { ...jub.devices.b!, earned: 99 } } }, 'b', 'dough-bowl');
    expect(touched).toBeDefined();
  });
});
