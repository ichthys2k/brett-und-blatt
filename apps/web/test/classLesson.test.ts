import { beforeEach, describe, expect, it } from 'vitest';
import { lessonRows, lessonSummary, lessonValue } from '../src/lib/classLesson';
import { classTraps, noteTraps } from '../src/lib/classTraps';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
});

const members = [
  { id: 'l', name: 'Leitung', lead: true },
  { id: 'a', name: 'Eule', lead: false },
  { id: 'b', name: 'Fuchs', lead: false },
  { id: 'c', name: 'Dachs', lead: false },
  { id: 'd', name: 'Igel', lead: false },
];
const data = (tasks: [string, number][]) => ({ v: 1 as const, at: 0, packs: [], tasks });

describe('Unterrichtsansicht', () => {
  const rows = lessonRows(members, [{ id: 'a', at: 5, data: data([['t', 5]]) }, { id: 'b', at: 6, data: data([['t', 2]]) }, { id: 'c', at: 7, data: data([]) }], { id: 't', count: 5 });
  it('je Kind eine Zeile nach Namen, ohne Leitung; fehlender Stand heißt nicht „nichts getan“', () => {
    expect(rows.map((r) => [r.name, r.state, r.answers])).toEqual([['Dachs', 'open', 0], ['Eule', 'done', 5], ['Fuchs', 'working', 2], ['Igel', 'unknown', 0]]);
  });
  it('Text je Zeile und Zusammenfassung', () => {
    expect(rows.map((r) => lessonValue(r, 5))).toEqual(['⬜ 0 von 5', '✅ 5 von 5', '✏️ 2 von 5', '– kein Stand']);
    expect(lessonSummary(rows, 5)).toBe('1 fertig · 1 dabei · 1 noch nicht · 1 ohne Stand');
    expect(lessonValue({ id: 'x', name: 'x', state: 'working', answers: 3 })).toBe('✏️ 3 richtig');
  });
});

describe('Fehlerarten nur zu Themen der Klassenpakete', () => {
  it('andere Themen bleiben auf dem Gerät', () => {
    noteTraps('brueche', [{ row: 'r1', sure: false, trap: 'nenner-addiert' }, { row: 'r2', sure: true, trap: 'nenner-addiert' }]);
    noteTraps('privat', [{ row: 'r3', sure: false, trap: 'vorzeichen' }]);
    expect(classTraps(['Brüche', 'Brüche'])).toEqual({ 'nenner-addiert': 1 });
    expect(classTraps(['Römer'])).toEqual({});
  });
});
