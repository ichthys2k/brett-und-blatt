import { describe, expect, it } from 'vitest';
import { SHOP_MIN_PRETZELS_PER_MINUTE, balance, bookReward, buyShop, canBuyShop, createBrezelbach, grantShop, mergeBrezelbach, sanitizeBrezelbach, shopCost, shopOwned } from '../src';

const now = new Date(2026, 11, 15, 12).getTime();
const rich = (pretzels: number) => bookReward(createBrezelbach(), 'a', { sessionId: 's1', gameId: 'g', seconds: 600, pretzels, now });

describe('Laden der Spielfigur (#1603)', () => {
  it('der Preis ist mindestens der Sockelpreis', () => {
    expect(shopCost(createBrezelbach(), 60)).toBe(60 * SHOP_MIN_PRETZELS_PER_MINUTE);
  });

  it('Kaufen bucht Brezeln und merkt das Teil im selben Kassenbuch', () => {
    const state = rich(1000);
    const before = balance(state);
    expect(canBuyShop(state, 60)).toBe(true);
    const bought = buyShop(state, 'a', 'hut:muetze', 60);
    expect(shopOwned(bought).has('hut:muetze')).toBe(true);
    expect(balance(bought)).toBe(before - shopCost(state, 60));
    // Ein zweiter Kauf desselben Teils kostet nichts.
    expect(buyShop(bought, 'a', 'hut:muetze', 60)).toBe(bought);
  });

  it('ohne genug Vorrat passiert nichts', () => {
    const state = createBrezelbach();
    expect(canBuyShop(state, 600)).toBe(false);
    expect(buyShop(state, 'a', 'oben:wappenrock', 600)).toBe(state);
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
