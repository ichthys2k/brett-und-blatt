import { beforeEach, describe, expect, it, vi } from 'vitest';

const sync = vi.hoisted(() => vi.fn());
vi.mock('../src/lib/playerPass', async (importOriginal) => ({ ...(await importOriginal<typeof import('../src/lib/playerPass')>()), passSyncSoon: sync }));

/** Album-Funde: Wiederholungen schreiben nicht und gleichen nicht ab (WEB-L-1). */
describe('saveFinds', () => {
  const data = new Map<string, string>();
  beforeEach(() => {
    data.clear();
    sync.mockClear();
    vi.stubGlobal('window', {
      localStorage: { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) },
      setTimeout,
      clearTimeout,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => true,
    });
  });
  it('gleicht nur bei neuen Funden ab', async () => {
    const { saveFinds } = await import('../src/lib/passRecorder');
    saveFinds('kapitel', 10, ['a', 'b']);
    expect(sync).toHaveBeenCalledTimes(1);
    saveFinds('kapitel', 10, ['a', 'b']);
    expect(sync).toHaveBeenCalledTimes(1);
    saveFinds('kapitel', 10, ['c']);
    expect(sync).toHaveBeenCalledTimes(2);
  }, 30_000);
});
