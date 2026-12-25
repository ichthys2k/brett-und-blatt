import { describe, expect, it } from 'vitest';
import { storePackFile, type UploadStore } from '../src/libraryUpload';

const bytes = (text: string): ArrayBuffer => new TextEncoder().encode(text).buffer as ArrayBuffer;

function fake() {
  const state = { open: true, file: null as string | null, deleted: 0 };
  const store: UploadStore = {
    mayUpload: async () => state.open,
    put: async (data) => {
      state.file = new TextDecoder().decode(data);
    },
    markUploaded: async () => {
      if (!state.open) return false;
      state.open = false;
      return true;
    },
    delete: async () => {
      state.file = null;
      state.deleted += 1;
    },
  };
  return { state, store };
}

describe('Datei zu einer Einreichung', () => {
  it('schreibt nur geprüfte Dateien', async () => {
    const { state, store } = fake();
    expect(await storePackFile(store, new Set(), 'a', bytes('kein zip'), 8)).toBe('invalid');
    expect(await storePackFile(store, new Set(), 'a', bytes('PK34'), 5)).toBe('invalid');
    expect(state.file).toBeNull();
    expect(await storePackFile(store, new Set(), 'a', bytes('PK34'), 4)).toBe('ok');
    expect(state.file).toBe('PK34');
  });

  it('ein zweites Hochladen rührt die erste Datei nicht an', async () => {
    const { state, store } = fake();
    const inFlight = new Set<string>();
    const results = await Promise.all([storePackFile(store, inFlight, 'a', bytes('PK-1'), 4), storePackFile(store, inFlight, 'a', bytes('PK-2'), 4)]);
    expect(results).toEqual(['ok', 'denied']);
    expect(await storePackFile(store, inFlight, 'a', bytes('PK-3'), 4)).toBe('denied');
    expect(state.file).toBe('PK-1');
    expect(state.deleted).toBe(0);
  });
});
