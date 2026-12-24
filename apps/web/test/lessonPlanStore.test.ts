// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';

/* Unterrichtsstunden im Gerätespeicher und Pass-Block (#2247, Etappe 5). */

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

describe('Stunden speichern', () => {
  it('legt an, kopiert, löscht mit Löschmarke und führt einen Stand ein', async () => {
    const store: Record<string, string> = {};
    stubStorage(store);
    const m = await import('../src/lib/lessonPlanStore');
    const lesson = m.addLesson()!;
    const copy = m.addLesson(lesson)!;
    expect(copy.title).toBe('Unterrichtsstunde (Kopie)');
    expect(copy.phases).toEqual(lesson.phases);
    expect(m.liveLessons(m.loadLessons())).toHaveLength(2);
    expect(m.removeLesson(copy.id)).toBe(true);
    expect(m.liveLessons(m.loadLessons()).map((l) => l.id)).toEqual([lesson.id]);
    // Ein älterer Stand bringt Gelöschtes nicht zurück.
    m.receiveLessons([copy]);
    expect(m.liveLessons(m.loadLessons())).toHaveLength(1);
    expect(m.syncedLessons(m.loadLessons())).toHaveLength(2);
    expect(Object.keys(store)).toEqual([m.LESSONS_KEY]);
  });

  it('gehört zum Pass und übersteht kaputte Daten', async () => {
    stubStorage({ 'brett-und-blatt:stunden': '{kaputt' });
    const { loadLessons, LESSONS_KEY } = await import('../src/lib/lessonPlanStore');
    const { SCOPED_KEYS, DEVICE_ONLY_KEYS } = await import('../src/lib/passes');
    expect(loadLessons()).toEqual([]);
    expect(SCOPED_KEYS).toContain(LESSONS_KEY);
    expect(DEVICE_ONLY_KEYS).not.toContain(LESSONS_KEY);
  });
});

describe('Adressen des Stundenplaners', () => {
  it('führen zur Liste, zur Stunde und zum Beamer', async () => {
    stubStorage({});
    const { parseRoute, paths } = await import('../src/lib/router');
    expect(parseRoute(paths.lessons)).toEqual({ name: 'learnHub', part: 'blaetter', lessons: true });
    expect(parseRoute(paths.lesson('ab12'))).toEqual({ name: 'learnHub', part: 'blaetter', lessons: true, lesson: 'ab12' });
    expect(parseRoute(paths.lessonPresent('ab12'))).toEqual({ name: 'learnHub', part: 'blaetter', lessons: true, lesson: 'ab12', present: true });
  });
});
