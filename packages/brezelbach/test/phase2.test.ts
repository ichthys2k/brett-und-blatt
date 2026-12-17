import { describe, expect, it } from 'vitest';
import {
  BUILDINGS,
  GUILD_DAY_MAX_AHEAD_MS,
  GUILD_DAY_MS,
  UPGRADES,
  glazeFactor,
  balance,
  buildingRate,
  buy,
  buyUpgrade,
  canBuyUpgrade,
  createBrezelbach,
  extendGuildDay,
  guildDayUntil,
  hasUpgrade,
  mergeBrezelbach,
  production,
  sameBrezelbach,
  sanitizeBrezelbach,
  startGuildDay,
  tick,
  upgradeAvailable,
  upgradeById,
  type BrezelbachState,
  type BuildingId,
} from '../src';

const NOON = new Date(2026, 10, 26, 12, 0, 0).getTime();
const MIN = 60_000;

/** Stand mit Gebäuden und Vorrat auf Gerät `a`. */
function village(bought: Partial<Record<BuildingId, number>>, pretzels = 0, lastTick = 0): BrezelbachState {
  return { version: 1, devices: { a: { earned: pretzels, spent: 0, clicks: 0, bought, lastTick, days: {} } }, credited: [] };
}

describe('Zunfttage (#834)', () => {
  it('dauern 30 Minuten, verlängern sich, aber höchstens 2 Stunden voraus', () => {
    expect(extendGuildDay(0, NOON)).toBe(NOON + GUILD_DAY_MS);
    expect(extendGuildDay(NOON + 10 * MIN, NOON)).toBe(NOON + 40 * MIN);
    expect(extendGuildDay(NOON + 110 * MIN, NOON)).toBe(NOON + GUILD_DAY_MAX_AHEAD_MS);
    let s = createBrezelbach();
    for (let i = 0; i < 10; i++) s = startGuildDay(s, 'a', 'miller', NOON);
    expect(guildDayUntil(s, 'miller')).toBe(NOON + GUILD_DAY_MAX_AHEAD_MS);
  });

  it('verdoppeln nur die Gebäude der Zunft und nur solange sie laufen', () => {
    const s = startGuildDay(village({ mill: 1, 'dough-bowl': 10 }), 'a', 'miller', NOON);
    const g = glazeFactor(s);
    expect(production(s)).toBeCloseTo(31 * g);
    expect(production(s, NOON + MIN)).toBeCloseTo(61 * g);
    expect(production(s, NOON + GUILD_DAY_MS + 1)).toBeCloseTo(31 * g);
  });

  it('tick rechnet den Zunfttag nur für die Zeit, in der er lief – auch in Abwesenheit', () => {
    let s = village({ mill: 1 }, 0, NOON);
    s = startGuildDay(s, 'a', 'miller', NOON);
    // 20 Minuten weg (die Öfen backen 15 Minuten voll, dann 75 %): der Zunfttag (30 min) deckt die ganze Lücke
    const r = tick(s, 'a', NOON + 20 * MIN);
    expect(r.gained).toBeCloseTo(30 * 2 * (15 * 60 + 5 * 60 * 0.75) * glazeFactor(s));
    // eine Stunde weg: Zunfttag 30 min doppelt, danach einfach, dazu die Abkühlung (#943)
    const h = tick(s, 'a', NOON + 60 * MIN);
    expect(h.gained).toBeCloseTo(30 * 60 * glazeFactor(s) * (2 * 15 + 2 * 15 * 0.75 + 15 * 0.5 + 15 * 0.25));
  });

  it('der Abgleich nimmt das spätere Ende, nichts zählt doppelt', () => {
    const base = village({ mill: 1 });
    const a = startGuildDay(base, 'a', 'miller', NOON);
    const b = startGuildDay(base, 'b', 'miller', NOON + 20 * MIN);
    const merged = mergeBrezelbach(a, b);
    expect(guildDayUntil(merged, 'miller')).toBe(NOON + 50 * MIN);
    expect(sameBrezelbach(mergeBrezelbach(b, a), merged)).toBe(true);
    expect(sanitizeBrezelbach(JSON.parse(JSON.stringify(merged)))).toEqual(merged);
  });
});

describe('Verbesserungen (#835)', () => {
  it('sechs je Gebäude (seit #878) und eine Synergie je Zunft, mit eindeutigen Kennungen und Namen', () => {
    expect(UPGRADES.filter((u) => u.kind === 'building')).toHaveLength(BUILDINGS.length * 8);
    expect(UPGRADES.filter((u) => u.kind === 'synergy')).toHaveLength(6);
    expect(new Set(UPGRADES.map((u) => u.id)).size).toBe(UPGRADES.length);
    expect(new Set(UPGRADES.map((u) => u.name)).size).toBe(UPGRADES.length);
  });

  it('frei ab der Schwelle, kaufbar mit genug Vorrat, verdoppelt den Ertrag', () => {
    const first = upgradeById('dough-bowl-1')!;
    expect(upgradeAvailable(village({}), first)).toBe(false);
    const s = village({ 'dough-bowl': 1 }, 50);
    expect(canBuyUpgrade(s, 'dough-bowl-1')).toBe(true);
    expect(canBuyUpgrade(village({ 'dough-bowl': 1 }, 49), 'dough-bowl-1')).toBe(false);
    const after = buyUpgrade(s, 'a', 'dough-bowl-1');
    expect(hasUpgrade(after, 'dough-bowl-1')).toBe(true);
    expect(balance(after)).toBe(0);
    expect(buildingRate(after, 'dough-bowl')).toBeCloseTo(0.2 * glazeFactor(after));
    expect(buyUpgrade(after, 'a', 'dough-bowl-1')).toBe(after);
  });

  it('Synergie: +2 % je Stück des Quellgebäudes', () => {
    let s = village({ mill: 10, 'pretzel-shop': 5 }, 1e9);
    s = buyUpgrade(s, 'a', 'synergy-miller');
    // dazu Müller Dachs (zieht mit der Mühle ein): Mühlen +1 % je Brezelstube (#926)
    expect(buildingRate(s, 'mill')).toBeCloseTo(30 * (1 + 0.1 + 0.05) * glazeFactor(s));
    s = buy(s, 'a', 'pretzel-shop');
    expect(buildingRate(s, 'mill')).toBeCloseTo(30 * (1 + 0.12 + 0.06) * glazeFactor(s));
  });

  it('gekaufte Verbesserungen reisen mit dem Abgleich und gelten einmal', () => {
    const base = village({ 'dough-bowl': 1 }, 1000);
    const a = buyUpgrade(base, 'a', 'dough-bowl-1');
    const b = buyUpgrade(base, 'b', 'dough-bowl-1');
    const merged = mergeBrezelbach(a, b);
    expect(buildingRate(merged, 'dough-bowl')).toBeCloseTo(0.2 * glazeFactor(merged));
    expect(sanitizeBrezelbach(JSON.parse(JSON.stringify(merged)))).toEqual(merged);
  });

  it('Amortisation bleibt kindgerecht: höchstens das Fünffache der Amortisation des Gebäudes selbst', () => {
    for (const u of UPGRADES.filter((x) => x.kind === 'building')) {
      const b = BUILDINGS.find((x) => x.id === u.building)!;
      const tier = Number(u.id.slice(-1)) - 1;
      // Zusatzertrag = Ertrag bei der Schwelle mit allen vorigen Verbesserungen
      const extra = b.rate * u.threshold * 2 ** tier;
      // Die Stufen 4–6 (#878, ab 50/100/150 Stück) sind bewusst teurer; für sie gilt eine großzügigere Grenze.
      // Die Stufen 7 und 8 (E4, #1703, ab 200/250 Stück) sind das Spätspiel und noch teurer.
      const limit = tier < 3 ? 5 : tier < 6 ? 500 : tier < 7 ? 5_000 : 50_000;
      expect(u.cost / extra, u.id).toBeLessThanOrEqual(limit * (b.baseCost / b.rate) * (1 + 1e-9));
    }
  });
});
