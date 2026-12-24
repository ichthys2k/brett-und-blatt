import { describe, expect, it } from 'vitest';
import { createRecordedList } from '../src/lib/passRecorder';

function fakeStorage() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
}

describe('Partieende wird je Partie einmal verbucht', () => {
  it('dieselbe Partie zählt nur beim ersten Mal, eine andere wieder', () => {
    const list = createRecordedList(fakeStorage());
    expect(list.claim('partie-1')).toBe(true);
    expect(list.claim('partie-1')).toBe(false);
    expect(list.claim('partie-2')).toBe(true);
  });

  it('gilt auch nach dem Neuladen desselben Fensters', () => {
    const storage = fakeStorage();
    expect(createRecordedList(storage).claim('RAUM/1')).toBe(true);
    const reloaded = createRecordedList(storage);
    expect(reloaded.claim('RAUM/1')).toBe(false);
    expect(reloaded.claim('RAUM/2')).toBe(true);
  });

  it('ohne oder mit unlesbarem Speicher gilt die Liste bis zum Neuladen', () => {
    const none = createRecordedList(null);
    expect(none.claim('a')).toBe(true);
    expect(none.claim('a')).toBe(false);
    const broken = createRecordedList({ getItem: () => '{kaputt', setItem: () => { throw new Error('voll'); } });
    expect(broken.claim('a')).toBe(true);
    expect(broken.claim('a')).toBe(false);
  });
});
