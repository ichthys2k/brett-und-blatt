import { describe, expect, it, vi } from 'vitest';
import { MEDIA_BOOK_KEY, MEDIA_PURGE_KEY, queueMediaPurge, runMediaPurge } from '../src/mediaStore';
import { createPassBook } from '../../../../apps/web/src/lib/passes';

const memory = () => {
  const map = new Map<string, string>();
  return { map, get: (k: string) => map.get(k) ?? null, set: (k: string, v: string) => void map.set(k, v), remove: (k: string) => void map.delete(k), keys: () => [...map.keys()] };
};

describe('grosser-preis: Dateien und Pässe', () => {
  it('merkt das Dateibuch vor und löscht es, sonst bleibt es für den nächsten Start', async () => {
    const store = memory();
    store.set(MEDIA_BOOK_KEY, JSON.stringify({ id: 'buch' }));
    queueMediaPurge(store);
    queueMediaPurge(store);
    expect(store.get(MEDIA_PURGE_KEY)).toBe('["buch"]');
    const purge = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
    await runMediaPurge(store, purge);
    expect(store.get(MEDIA_PURGE_KEY)).toBe('["buch"]');
    await runMediaPurge(store, purge);
    expect(store.get(MEDIA_PURGE_KEY)).toBe('[]');
  });

  it('beim Entfernen eines Passes wird sein Dateibuch vorgemerkt; „Pass schicken“ nimmt nichts mit', () => {
    const store = memory();
    const passes = createPassBook(store);
    const first = passes.touch({ name: 'A', avatar: '🙂', hasCode: false })!;
    store.set(MEDIA_BOOK_KEY, JSON.stringify({ id: 'buch-a' }));
    expect(passes.exportPass(first)!.data).not.toHaveProperty(MEDIA_BOOK_KEY);
    passes.createNew({ name: 'A', avatar: '🙂', hasCode: false });
    expect(store.get(MEDIA_BOOK_KEY)).toBeNull();
    passes.remove(first);
    expect(store.get(MEDIA_PURGE_KEY)).toBe('["buch-a"]');
  });
});
