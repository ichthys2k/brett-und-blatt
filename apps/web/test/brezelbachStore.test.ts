// @vitest-environment node
import { buy, click, createBrezelbach, totalClicks } from '@brett-und-blatt/brezelbach';
import { afterEach, describe, expect, it, vi } from 'vitest';

/** Speicher von Brezelbach (#823): lesen, ändern, kaputte Daten, Benachrichtigung. */
async function lade(store: Record<string, string>) {
  vi.resetModules();
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => void (store[k] = v),
      removeItem: (k: string) => void delete store[k],
    },
    addEventListener() {},
    removeEventListener() {},
  });
  return import('../src/lib/brezelbachStore');
}

afterEach(() => vi.unstubAllGlobals());

describe('brezelbachStore', () => {
  it('beginnt mit einem leeren Dorf', async () => {
    const m = await lade({});
    expect(m.loadBrezelbach()).toEqual(createBrezelbach());
    expect(m.brezelbachSummary(m.loadBrezelbach())).toBe('Der Emoji-Clicker von Brett & Blatt');
  });

  it('kaputte Daten ergeben ein leeres Dorf', async () => {
    const m = await lade({ [`brett-und-blatt:brezelbach`]: '{kaputt' });
    expect(m.loadBrezelbach()).toEqual(createBrezelbach());
  });

  it('updateBrezelbach schreibt den neuen Stand', async () => {
    const store: Record<string, string> = {};
    const m = await lade(store);
    for (let i = 0; i < 12; i++) m.updateBrezelbach((s) => click(s, 'g1'));
    expect(totalClicks(m.loadBrezelbach())).toBe(12);
    m.updateBrezelbach((s) => buy(s, 'g1', 'dough-bowl'));
    const saved = JSON.parse(store[m.BREZELBACH_KEY]!);
    expect(saved.devices.g1.bought['dough-bowl']).toBe(1);
    expect(m.brezelbachSummary(m.loadBrezelbach())).toBe('2 🥨 · 0,1/s');
  });

  it('liest Änderungen von außen (anderer Tab, Abgleich)', async () => {
    const store: Record<string, string> = {};
    const m = await lade(store);
    m.updateBrezelbach((s) => click(s, 'g1'));
    store[m.BREZELBACH_KEY] = JSON.stringify(click(click(createBrezelbach(), 'g2'), 'g2'));
    expect(totalClicks(m.loadBrezelbach())).toBe(2);
  });
});

describe('Kaufmenge (#876)', () => {
  it('merkt die Wahl und fällt bei Unbekanntem auf ×1', async () => {
    const store: Record<string, string> = {};
    const m = await lade(store);
    expect(m.loadBulk()).toBe(1);
    m.saveBulk('max');
    expect(m.loadBulk()).toBe('max');
    store[m.BREZELBACH_BULK_KEY] = '7';
    expect(m.loadBulk()).toBe(1);
  });
});
