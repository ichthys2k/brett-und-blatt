import { afterEach, describe, expect, it, vi } from 'vitest';

const load = () => {
  vi.resetModules();
  return import('../src/lib/passDeletedFlag');
};

describe('Bestätigung nach „Pass überall löschen“', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('gilt genau für das nächste Laden', async () => {
    const items = new Map<string, string>();
    vi.stubGlobal('window', {
      sessionStorage: {
        getItem: (key: string) => items.get(key) ?? null,
        setItem: (key: string, value: string) => void items.set(key, value),
        removeItem: (key: string) => void items.delete(key),
      },
    });
    expect((await load()).takePassDeleted()).toBeNull();
    (await load()).markPassDeleted(['Ein Hinweis.']);
    const reloaded = await load();
    expect(reloaded.takePassDeleted()).toEqual(['Ein Hinweis.']);
    // Im selben Laden darf die Meldung neu gezeichnet werden, nach dem nächsten ist sie weg.
    expect(reloaded.takePassDeleted()).toEqual(['Ein Hinweis.']);
    expect((await load()).takePassDeleted()).toBeNull();
  });
});
