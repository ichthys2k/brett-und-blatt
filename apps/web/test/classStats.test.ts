import { describe, expect, it } from 'vitest';
import { classKidStats, classStats, classTaskStats, classTrapStats } from '../src/lib/classStats';
import type { PackProgress, ProgressPayload } from '../src/lib/classLearning';

const pack = (id: string, over: Partial<PackProgress> = {}): PackProgress => ({ id, cards: 10, learned: 5, review: 3, due: 2, lapses: 0, answers7: 0, streak: 0, weak: [], ...over });
const state = (...packs: PackProgress[]): ProgressPayload => ({ v: 1, at: 1, packs });

describe('Klassensicht des Lernstands (#1176)', () => {
  it('fasst Pakete über alle Mitglieder zusammen', () => {
    const s = classStats([state(pack('p', { learned: 10, due: 4, answers7: 6 })), state(pack('p', { learned: 0, due: 2 })), null]);
    expect(s.members).toBe(2);
    expect(s.packs).toEqual([{ id: 'p', members: 2, learnedPercent: 50, dueAverage: 3, answers7: 6, active: 1 }]);
  });
  it('schwache Karten: erst ab zwei Mitgliedern, sortiert nach Zahl der Mitglieder', () => {
    const w = (guid: string, lapses: number): PackProgress['weak'][number] => [guid, 2, 5, lapses, 1];
    const s = classStats([state(pack('p', { weak: [w('a', 1), w('b', 3), w('c', 1)] })), state(pack('p', { weak: [w('b', 1), w('c', 2)] })), state(pack('p', { weak: [w('c', 1)] }))]);
    expect(s.weak.map((c) => [c.guid, c.kids, c.lapses])).toEqual([['c', 3, 4], ['b', 2, 4]]);
  });
  it('ohne Stände ist alles leer', () => {
    expect(classStats([])).toEqual({ members: 0, packs: [], weak: [] });
  });
});

describe('Klassenaufgaben in der Klassensicht (#1902)', () => {
  const withTasks = (...tasks: [string, number][]): ProgressPayload => ({ v: 1, at: 1, packs: [], tasks });
  it('zählt Beteiligte, erreichte Ziele und Mittelwert', () => {
    const s = classTaskStats([withTasks(['a', 20], ['b', 0]), withTasks(['a', 5]), withTasks(['b', 3]), null, state(pack('p'))], [{ id: 'a', count: 10 }, { id: 'b' }, { id: 'c' }]);
    expect(s).toEqual([
      { id: 'a', members: 2, reached: 1, average: 13, started: 2 },
      { id: 'b', members: 2, reached: 0, average: 2, started: 1 },
      { id: 'c', members: 0, reached: 0, average: 0, started: 0 },
    ]);
  });
});

describe('Fehlerarten in der Klassensicht (#1902)', () => {
  const withTraps = (...traps: [string, number][]): ProgressPayload => ({ v: 1, at: 1, packs: [], traps });
  it('zählt Kinder und Summe, sortiert nach Kindern', () => {
    const r = classTrapStats([withTraps(['nenner-addiert', 4], ['vorzeichen', 9]), withTraps(['nenner-addiert', 2]), null, { v: 1, at: 1, packs: [] }]);
    expect(r).toEqual([{ rule: 'nenner-addiert', total: 6, kids: 2 }, { rule: 'vorzeichen', total: 9, kids: 1 }]);
  });
  it('wirft ungültige Zähler weg und kürzt', () => {
    expect(classTrapStats([withTraps(['a', 0], ['b', Number.NaN], ['c', 1], ['d', 1]), withTraps(['c', 1])], 1)).toEqual([{ rule: 'c', total: 2, kids: 2 }]);
  });
});

describe('Überblick je Kind (#1902)', () => {
  const kid = (name: string, data: ProgressPayload | null) => ({ name, data });
  const full: ProgressPayload = { v: 1, at: 1, packs: [{ id: 'p', cards: 1, learned: 1, review: 0, due: 0, lapses: 0, answers7: 12, streak: 1, weak: [] }, { id: 'q', cards: 1, learned: 0, review: 0, due: 0, lapses: 0, answers7: 3, streak: 0, weak: [] }], tasks: [['a', 10], ['b', 2]], traps: [['vorzeichen', 2], ['nenner-addiert', 5], ['x', 1], ['y', 1]] };
  it('summiert Antworten, zählt Ziele und nennt die häufigsten Fehlerarten', () => {
    const r = classKidStats([kid('Zoe', full), kid('Ali', null)], [{ id: 'a', count: 10 }, { id: 'b', count: 5 }, { id: 'c' }]);
    expect(r.map((k) => k.name)).toEqual(['Ali', 'Zoe']);
    expect(r[0]).toEqual({ name: 'Ali', answers7: 0, goalsReached: 0, goalsTotal: 2, traps: [] });
    expect(r[1]).toMatchObject({ answers7: 15, goalsReached: 1, goalsTotal: 2 });
    expect(r[1]!.traps).toEqual([['nenner-addiert', 5], ['vorzeichen', 2], ['x', 1]]);
  });
});
