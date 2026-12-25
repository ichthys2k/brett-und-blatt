// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';

/*
 * Antworten beim Lösen eines Arbeitsblatts bleiben auf dem Gerät (#2247, Etappe 6): nicht in Pass-Blöcke, nicht in die Übertragung eines
 * Passes, nicht an den Server, nicht in Lernstand, Statistik oder Quests.
 * Einzige Ausnahme (Weg C, Schalter `blatt-abgabe`): Bei einem Blatt der Klasse gibt `console/classes/SheetSubmit.tsx` sie auf Knopfdruck
 * verschlüsselt ab (`test/classSheets.test.ts`); die Dateien unter `learn/solve/` selbst sprechen weiter mit keinem Server.
 */

const sources = import.meta.glob<string>('../src/**/*.{ts,tsx}', { eager: true, query: '?raw', import: 'default' });

function stubStorage(store: Record<string, string>) {
  const localStorage = {
    getItem: (k: string) => store[k] ?? null,
    setItem: (k: string, v: string) => void (store[k] = v),
    removeItem: (k: string) => void delete store[k],
    key: (i: number) => Object.keys(store)[i] ?? null,
    get length() {
      return Object.keys(store).length;
    },
  };
  vi.stubGlobal('window', { localStorage, addEventListener() {}, removeEventListener() {} });
}

afterEach(() => vi.unstubAllGlobals());

describe('Antworten zum Arbeitsblatt', () => {
  it('speichert je Blatt, löscht auf Wunsch und spricht mit keinem Server', async () => {
    const store: Record<string, string> = {};
    stubStorage(store);
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const m = await import('../src/lib/worksheetAnswers');
    const ref = m.answersRef('blatt1', 'A');
    expect(m.saveSheetAnswers(ref, { answers: { a: 'Geheimwort' }, checked: ['a'], self: { a: 'yes' } })).toBe(true);
    expect(m.loadSheetAnswers(ref)).toEqual({ answers: { a: 'Geheimwort' }, checked: ['a'], self: { a: 'yes' } });
    expect(m.loadSheetAnswers(m.answersRef('blatt1', 'B')).answers).toEqual({});
    expect(Object.keys(store)).toEqual([m.WORKSHEET_ANSWERS_KEY]);
    m.clearSheetAnswers(ref);
    expect(store).toEqual({});
    expect(fetch).not.toHaveBeenCalled();
  });

  it('wandert beim Passwechsel mit, aber nie auf ein anderes Gerät', async () => {
    stubStorage({});
    const { createPassBook, DEVICE_ONLY_KEYS } = await import('../src/lib/passes');
    const { WORKSHEET_ANSWERS_KEY, RECEIVED_SHEETS_KEY } = await import('../src/lib/worksheetAnswers');
    expect(DEVICE_ONLY_KEYS).toEqual(expect.arrayContaining([WORKSHEET_ANSWERS_KEY, RECEIVED_SHEETS_KEY, 'brett-und-blatt:karte-punkte', 'brett-und-blatt:karte-dungeons', 'brett-und-blatt:karte-mutschelland', 'brett-und-blatt:preis-tafeln', 'brett-und-blatt:preis-medien']));
    const data = new Map<string, string>();
    const book = createPassBook({ get: (k) => data.get(k) ?? null, set: (k, v) => void data.set(k, v), remove: (k) => void data.delete(k), keys: () => [...data.keys()] });
    const me = { name: 'Kim', avatar: 'x', hasCode: false };
    const first = book.touch(me)!;
    data.set(WORKSHEET_ANSWERS_KEY, 'Geheimwort');
    expect(JSON.stringify(book.exportPass(first))).not.toContain('Geheimwort');
    // Ein neuer Pass sieht die Antworten des anderen nicht; auch beiseite gelegt werden sie nicht übertragen.
    book.createNew(me);
    expect(data.get(WORKSHEET_ANSWERS_KEY)).toBeUndefined();
    expect(JSON.stringify(book.exportPass(first))).not.toContain('Geheimwort');
    const entry = { name: 'Alex', avatar: 'y', hasCode: false };
    book.importPass({ entry, data: { [WORKSHEET_ANSWERS_KEY]: 'Untergeschoben' } });
    expect([...data.values()]).not.toContain('Untergeschoben');
    book.switchTo(first, me);
    expect(data.get(WORKSHEET_ANSWERS_KEY)).toBe('Geheimwort');
  });

  it('nur die Lösen-Ansicht fasst die Antworten an, und sie meldet nichts weiter', () => {
    const files = Object.entries(sources);
    const users = files.filter(([file, text]) => /worksheetAnswers'/.test(text) && !file.endsWith('lib/worksheetAnswers.ts')).map(([file]) => file.replace('../src/', ''));
    expect(users.sort()).toEqual(['console/learn/solve/ConsoleSheetSolve.tsx', 'console/learn/solve/SolveSheet.tsx']);
    const named = files.filter(([, text]) => text.includes('brett-und-blatt:blatt-antworten')).map(([file]) => file.replace('../src/', ''));
    expect(named.sort()).toEqual(['lib/passes.ts', 'lib/worksheetAnswers.ts']);
    for (const [file, text] of files.filter(([f]) => f.includes('/learn/solve/') || f.endsWith('lib/worksheetAnswers.ts'))) {
      const imports = [...text.matchAll(/from '([^']+)'/g)].map((m) => m[1]!);
      expect(imports.filter((i) => /learnStore|quest|Stats|stamps|sync|playerPass|passBlocks|online|server|telemetr|classLearning|practice/i.test(i)), file).toEqual([]);
      expect(text, file).not.toMatch(/\bfetch\(|sendBeacon|WebSocket/);
    }
  });
});
