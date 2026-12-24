// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';

/** „Sticker“ ist Standard; eine alte Wahl „Schlicht“ wird einmal je Pass entfernt (22.11.2026). */
async function lade(store: Record<string, string>) {
  vi.resetModules();
  vi.stubGlobal('window', {
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    localStorage: {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => void (store[k] = v),
      removeItem: (k: string) => void delete store[k],
    },
  });
  vi.stubGlobal('document', { documentElement: { dataset: {} }, querySelectorAll: () => [] });
  return import('../src/lib/look');
}

afterEach(() => vi.unstubAllGlobals());

describe('Sticker als Standard', () => {
  it('ohne Eintrag gilt „Sticker“', async () => {
    const look = await lade({});
    expect(look.activeLook()).toBe('sticker');
  });

  it('wer das entfernte Aussehen „Taverne“ gewählt hatte, sieht „Sticker“; der Eintrag bleibt', async () => {
    const store: Record<string, string> = { 'brett-und-blatt:aussehen': 'tavern' };
    const look = await lade(store);
    expect(look.activeLook()).toBe('sticker');
    expect(store['brett-und-blatt:aussehen']).toBe('tavern');
  });

  it('eine alte Wahl „Schlicht“ wird einmal zurückgesetzt', async () => {
    const store: Record<string, string> = { 'brett-und-blatt:aussehen': 'plain' };
    const look = await lade(store);
    expect(look.activeLook()).toBe('sticker');
    expect(store['brett-und-blatt:aussehen']).toBeUndefined();
    expect(store['brett-und-blatt:aussehen-taverne']).toBe('1');
  });

  it('wer danach wieder „Schlicht“ wählt, behält es', async () => {
    const store: Record<string, string> = { 'brett-und-blatt:aussehen': 'plain', 'brett-und-blatt:aussehen-taverne': '1' };
    const look = await lade(store);
    expect(look.activeLook()).toBe('plain');
  });
});
