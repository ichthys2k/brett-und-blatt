import { describe, expect, it } from 'vitest';
import {
  BREZELBACH_MAX_CHARS,
  applyReward,
  balance,
  buy,
  click,
  compactBrezelbach,
  createBrezelbach,
  mergeBrezelbach,
  owned,
  production,
  rise,
  sameBrezelbach,
  sanitizeBrezelbach,
  tick,
  totalClicks,
  type BrezelbachState,
} from '../src';

const NOON = new Date(2026, 10, 26, 12, 0, 0).getTime();

function clicks(state: BrezelbachState, device: string, n: number): BrezelbachState {
  let s = state;
  for (let i = 0; i < n; i++) s = click(s, device);
  return s;
}

describe('Abgleich zwischen Geräten (#824)', () => {
  it('zwei Geräte verdienen und kaufen gleichzeitig – nichts geht verloren', () => {
    // Gemeinsamer Ausgangsstand, auf beiden Geräten vorhanden.
    const base = clicks(createBrezelbach(), 'handy', 30);
    // Handy kauft eine Teigschüssel und schlingt weiter, Laptop schlingt und kauft ebenfalls.
    const handy = clicks(buy(base, 'handy', 'dough-bowl'), 'handy', 5);
    const laptop = buy(clicks(base, 'laptop', 20), 'laptop', 'dough-bowl');
    const a = mergeBrezelbach(handy, laptop);
    const b = mergeBrezelbach(laptop, handy);
    expect(sameBrezelbach(a, b)).toBe(true);
    expect(totalClicks(a)).toBe(55);
    expect(owned(a, 'dough-bowl')).toBe(2);
    // Beide Käufe zum Preis von 10 → 55 − 20.
    expect(balance(a)).toBeCloseTo(35);
  });

  it('Reihenfolge und Wiederholung des Abgleichs sind egal', () => {
    const x = clicks(createBrezelbach(), 'x', 3);
    const y = clicks(createBrezelbach(), 'y', 4);
    const z = clicks(createBrezelbach(), 'z', 5);
    const one = mergeBrezelbach(mergeBrezelbach(x, y), z);
    const two = mergeBrezelbach(x, mergeBrezelbach(z, y));
    expect(sameBrezelbach(one, two)).toBe(true);
    expect(sameBrezelbach(mergeBrezelbach(one, one), one)).toBe(true);
    expect(sameBrezelbach(mergeBrezelbach(one, x), one)).toBe(true);
    expect(totalClicks(one)).toBe(12);
  });

  it('der Vorrat kann kurz negativ sein, dann ist Kaufen gesperrt', () => {
    const base = clicks(createBrezelbach(), 'a', 10);
    const a = buy(base, 'a', 'dough-bowl');
    const b = buy(base, 'b', 'dough-bowl');
    const merged = mergeBrezelbach(a, b);
    expect(balance(merged)).toBeLessThan(0);
    expect(owned(merged, 'dough-bowl')).toBe(2);
    expect(buy(merged, 'a', 'dough-bowl')).toBe(merged);
  });

  it('gutgeschriebene Partien und Tagesbuch reisen mit, keine doppelte Gutschrift', () => {
    const input = { sessionId: 'p1', gameId: 'skat', outcome: 'win' as const, durationMs: 600_000, opponent: 'medium' as const };
    const a = applyReward(createBrezelbach(), 'a', input, NOON).state;
    const merged = mergeBrezelbach(a, createBrezelbach());
    expect(merged.credited).toContain('p1');
    expect(applyReward(merged, 'b', input, NOON).reward.duplicate).toBe(true);
  });

  it('Abwesenheit zählt nach dem Abgleich nur einmal', () => {
    let a = buy(clicks(createBrezelbach(), 'a', 10), 'a', 'dough-bowl');
    a = tick(a, 'a', NOON).state;
    const b = tick(mergeBrezelbach(a, createBrezelbach()), 'b', NOON + 600_000);
    const a2 = tick(mergeBrezelbach(b.state, a), 'a', NOON + 600_000);
    expect(b.gained).toBeCloseTo(production(a) * 600);
    expect(a2.gained).toBe(0);
  });

  it('das Ergebnis ist ein gültiger Stand', () => {
    const merged = mergeBrezelbach(clicks(createBrezelbach(), 'a', 2), clicks(createBrezelbach(), 'b', 3));
    expect(sanitizeBrezelbach(JSON.parse(JSON.stringify(merged)))).toEqual(merged);
  });

  it('bleibt unter der Größengrenze', () => {
    let s = createBrezelbach();
    for (let d = 0; d < 32; d++) {
      const days = Object.fromEntries(
        Array.from({ length: 7 }, (_, i) => [`2026-11-${String(10 + i).padStart(2, '0')}`, { seconds: 100, games: Object.fromEntries(Array.from({ length: 40 }, (_, g) => [`spiel-mit-langem-namen-${g}`, 3])) }]),
      );
      s.devices[`geraet-${d}`] = { earned: 1e9, spent: 1e8, clicks: 1000, bought: { 'dough-bowl': 10 }, lastTick: NOON, days };
    }
    s = { ...s, credited: Array.from({ length: 200 }, (_, i) => `sitzung-${i}-0123456789abcdef`) };
    const compact = compactBrezelbach(s);
    expect(JSON.stringify(compact).length).toBeLessThanOrEqual(BREZELBACH_MAX_CHARS);
    expect(balance(compact)).toBe(balance(s));
  });
});

describe('Lebenszähler (#881)', () => {
  const ledger = (extra: Partial<BrezelbachState['devices'][string]>) => ({ earned: 0, spent: 0, clicks: 0, bought: {}, lastTick: 0, days: {}, ...extra });
  const state = (l: BrezelbachState['devices'][string]): BrezelbachState => ({ version: 1, devices: { a: l }, credited: [] });

  it('Zähler größerer Wert, Mengen vereinigt – auch zwischen Stufen', () => {
    const a = state(ledger({ heraldCount: 3, gamesEver: ['skat'] }));
    const b = state(ledger({ heraldCount: 5, gamesEver: ['uno', 'skat'] }));
    for (const [x, y] of [[a, b], [b, a]] as const) {
      const m = mergeBrezelbach(x, y);
      expect(m.devices.a!.heraldCount).toBe(5);
      expect(m.devices.a!.gamesEver).toEqual(['skat', 'uno']);
      expect(sameBrezelbach(mergeBrezelbach(m, m), m)).toBe(true);
    }
    const high = state(ledger({ rank: 1, heraldCount: 2, gamesEver: ['uno'] }));
    const low = state(ledger({ heraldCount: 7, gamesEver: ['skat'] }));
    for (const [x, y] of [[high, low], [low, high]] as const) {
      const m = mergeBrezelbach(x, y).devices.a!;
      expect(m.rank).toBe(1);
      expect(m.heraldCount).toBe(7);
      expect(m.gamesEver).toEqual(['skat', 'uno']);
    }
  });

  it('kaputte Werte werden bereinigt', () => {
    const clean = sanitizeBrezelbach({ version: 1, devices: { a: { heraldCount: -4, gamesEver: [1, '', 'skat', 'skat', { x: 1 }] } }, credited: [] });
    expect(clean.devices.a!.heraldCount).toBeUndefined();
    expect(clean.devices.a!.gamesEver).toEqual(['skat']);
    const kaputt = sanitizeBrezelbach({ version: 1, devices: { a: { heraldCount: 'viel', gamesEver: 'skat' } }, credited: [] });
    expect(kaputt.devices.a!.heraldCount).toBeUndefined();
    expect(kaputt.devices.a!.gamesEver).toBeUndefined();
  });

  it('beim Aufstieg bleiben sie erhalten', () => {
    const s = rise(state(ledger({ earned: 1e9, heraldCount: 4, gamesEver: ['skat'] })), 'a', 0);
    expect(s.devices.a!.heraldCount).toBe(4);
    expect(s.devices.a!.gamesEver).toEqual(['skat']);
  });
});

describe('sanitizeMutschelbach: Obergrenzen (PKG-12)', () => {
  it('beschneidet absurde Zahlen, lässt gültige Stände unverändert', async () => {
    const { sanitizeBrezelbach } = await import('../src/sanitize');
    const { STATE_VERSION } = await import('../src/state');
    const huge = sanitizeBrezelbach({ version: STATE_VERSION, devices: { g1: { earned: 1e300, spent: 1e300, clicks: 1e300, bought: { 'dough-bowl': 1e300 }, playSec: 1e300 } } });
    const ledger = huge.devices.g1!;
    expect(Number.isFinite(ledger.earned) && ledger.earned <= 1e30).toBe(true);
    expect(ledger.clicks).toBeLessThanOrEqual(1e12);
    expect(ledger.bought['dough-bowl']).toBe(5_000);
    expect(1.12 ** ledger.bought['dough-bowl']!).toBeLessThan(Infinity);
    const ok = sanitizeBrezelbach({ version: STATE_VERSION, devices: { g1: { earned: 123456789.5, clicks: 4242, bought: { 'dough-bowl': 300 } } } });
    expect(ok.devices.g1).toMatchObject({ earned: 123456789.5, clicks: 4242, bought: { 'dough-bowl': 300 } });
  });
});

describe('Zwei Geräte geben denselben Vorrat aus', () => {
  const rich = (): BrezelbachState => ({ ...createBrezelbach(), devices: { a: { earned: 1000, spent: 0, clicks: 0, bought: {}, lastTick: 1, days: {} } } });

  it('führt ohne Abgleich ins Minus, behält beide Käufe und sperrt weitere', () => {
    const merged = mergeBrezelbach(buy(rich(), 'a', 'oven', 6), buy(rich(), 'b', 'oven', 6));
    expect(balance(merged)).toBeLessThan(0);
    expect(owned(merged, 'oven')).toBe(12);
    expect(buy(merged, 'a', 'oven')).toBe(merged);
  });

  it('bleibt nicht unter null, wenn vor dem Kauf abgeglichen wurde', () => {
    const synced = mergeBrezelbach(buy(rich(), 'a', 'oven', 6), rich());
    const after = buy(synced, 'b', 'oven', 6);
    expect(after).toBe(synced);
    expect(balance(after)).toBeGreaterThanOrEqual(0);
  });
});
