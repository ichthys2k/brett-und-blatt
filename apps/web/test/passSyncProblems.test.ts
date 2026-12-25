import { describe, expect, it, vi } from 'vitest';

vi.stubGlobal('window', { localStorage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined, key: () => null, length: 0 }, addEventListener: () => undefined, removeEventListener: () => undefined });

describe('Was der Abgleich nicht sichern konnte', () => {
  it('zu große Blöcke stehen als „nicht gesichert“ da, bis ein Abgleich sie wieder sichert', async () => {
    const { notePassSyncResult, passSyncProblems, passSyncProblemText } = await import('../src/lib/playerPass');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(passSyncProblemText(passSyncProblems())).toBeNull();

    notePassSyncResult({ synced: ['album'], failed: { lernen: 'zu groß', bibliothek: 'zu groß', chronik: 'offline' }, tooLarge: ['lernen', 'bibliothek'], aborted: false });
    expect(passSyncProblems().tooLarge).toEqual(['Lernstand', 'Eigene Sammlung']);
    expect(passSyncProblemText(passSyncProblems())).toMatch(/^Nicht gesichert: Lernstand, Eigene Sammlung\./);
    expect(warn).toHaveBeenCalled();

    // Ein abgebrochener Abgleich sagt nichts über die übrigen Blöcke: Der Hinweis bleibt.
    notePassSyncResult({ synced: [], failed: {}, tooLarge: [], aborted: true });
    expect(passSyncProblems().tooLarge).toHaveLength(2);

    notePassSyncResult({ synced: ['lernen', 'bibliothek'], failed: {}, tooLarge: [], aborted: false });
    expect(passSyncProblemText(passSyncProblems())).toBeNull();
    warn.mockRestore();
  });
});
