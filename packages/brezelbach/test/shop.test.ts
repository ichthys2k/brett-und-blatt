import { describe, expect, it } from 'vitest';
import { rewardFor, backzeitAccount, balance, bookReward, buyShop, canBuyShop, createBrezelbach, grantShop, mergeBrezelbach, sanitizeBrezelbach, shopOwned } from '../src';

const now = new Date(2026, 11, 15, 12).getTime();
const rich = (pretzels: number) => bookReward(createBrezelbach(), 'a', { sessionId: 's1', gameId: 'g', seconds: 600, pretzels, now });

describe('Laden der Spielfigur (#1603)', () => {
  it('das Konto zählt erspielte Backzeit, nicht Mutscheln', () => {
    expect(backzeitAccount(createBrezelbach())).toBe(0);
    expect(backzeitAccount(rich(1e12))).toBe(10);
  });

  it('Kaufen bucht Minuten vom Konto und merkt das Teil, Mutscheln bleiben', () => {
    const state = bookReward(createBrezelbach(), 'a', { sessionId: 's1', gameId: 'g', seconds: 7200, pretzels: 5, now });
    const before = balance(state);
    expect(backzeitAccount(state)).toBe(120);
    expect(canBuyShop(state, 100)).toBe(true);
    const bought = buyShop(state, 'a', 'hut:muetze', 100);
    expect(shopOwned(bought).has('hut:muetze')).toBe(true);
    expect(backzeitAccount(bought)).toBe(20);
    expect(balance(bought)).toBe(before);
    // Ein zweiter Kauf desselben Teils kostet nichts.
    expect(buyShop(bought, 'a', 'hut:muetze', 100)).toBe(bought);
    // Das Konto überlebt den Abgleich und den Aufstieg.
    expect(backzeitAccount(mergeBrezelbach(bought, state))).toBe(20);
  });

  it('ohne genug Backzeit passiert nichts', () => {
    const state = rich(1e12);
    expect(canBuyShop(state, 1000)).toBe(false);
    expect(buyShop(state, 'a', 'oben:wappenrock', 1000)).toBe(state);
  });

  it('Geschenke (Wertmarken) kosten nichts und doppelt ändert nichts', () => {
    const state = grantShop(createBrezelbach(), 'a', 'hut:krone');
    expect(shopOwned(state).has('hut:krone')).toBe(true);
    expect(balance(state)).toBe(0);
    expect(grantShop(state, 'b', 'hut:krone')).toBe(state);
  });

  it('beim Abgleich zweier Geräte gehören alle Teile beiden', () => {
    const a = grantShop(createBrezelbach(), 'a', 'hut:muetze');
    const b = grantShop(createBrezelbach(), 'b', 'brille:rund');
    const merged = mergeBrezelbach(a, b);
    expect([...shopOwned(merged)].sort()).toEqual(['brille:rund', 'hut:muetze']);
    expect([...shopOwned(mergeBrezelbach(b, a))].sort()).toEqual(['brille:rund', 'hut:muetze']);
  });

  it('Lesen fremder Daten behält nur gültige Kennungen', () => {
    const state = grantShop(createBrezelbach(), 'a', 'hut:muetze');
    const raw = JSON.parse(JSON.stringify(state));
    raw.devices.a.shop = ['hut:muetze', '<b>', 5, 'x'.repeat(40), 'hut:muetze', 'oben:pulli'];
    expect([...shopOwned(sanitizeBrezelbach(raw))].sort()).toEqual(['hut:muetze', 'oben:pulli']);
  });
});

describe('Welt-Runden zählen halb (E6, #1703)', () => {
  it('der Faktor halbiert die Backzeit, ohne die Tagesration zu umgehen', () => {
    const state = createBrezelbach();
    const base = { sessionId: 'x', gameId: 'welt', outcome: 'win' as const, durationMs: 300_000, opponent: 'none' as const };
    expect(rewardFor(state, base, now).seconds).toBe(300);
    expect(rewardFor(state, { ...base, factor: 0.5 }, now).seconds).toBe(150);
  });
});
