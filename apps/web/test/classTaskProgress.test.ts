import { beforeEach, describe, expect, it } from 'vitest';
import { LEDGER_MAX, noteAnswers, taskAnswers, taskProgress } from '../src/lib/classTaskProgress';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
});

describe('Fortschritt der Klassenaufgaben (#1901)', () => {
  it('zählt Antworten zum Thema seit Freischaltung', () => {
    noteAnswers([
      { kind: 'answerCorrect', at: 100, topic: 'brueche' },
      { kind: 'answerCorrect', at: 200, topic: 'brueche' },
      { kind: 'answerCorrect', at: 300, topic: 'roemer' },
      { kind: 'answerCorrect', at: 400 },
    ]);
    const ledger = JSON.parse(store.get('brett-und-blatt:aufgaben-zaehler')!);
    expect(Object.keys(ledger).sort()).toEqual(['brueche', 'roemer']);
    expect(taskAnswers({ at: 0 }, 'Brüche')).toBe(2);
    expect(taskAnswers({ at: 0, from: 150 }, 'Brüche')).toBe(1);
    expect(taskAnswers({ at: 0 }, 'Römer')).toBe(1);
  });
  it('zählt unter jedem Namen des Pakets, jede Antwort nur einmal (Thema statt Paketname)', () => {
    noteAnswers([
      { kind: 'answerCorrect', at: 10, topic: 'brueche-addieren-und-subtrahieren' },
      { kind: 'answerCorrect', at: 20, topic: 'mein-paket' },
    ]);
    expect(taskAnswers({ at: 0 }, 'Mein Paket')).toBe(1);
    expect(taskAnswers({ at: 0 }, ['Mein Paket', 'Brüche addieren und subtrahieren', 'Mein Paket'])).toBe(2);
    expect(taskProgress({ at: 0, count: 2 }, ['Mein Paket', 'Brüche addieren und subtrahieren']).reached).toBe(true);
  });
  it('Ziel erreicht erst ab der vorgegebenen Anzahl; ohne Ziel nur Zähler', () => {
    noteAnswers(Array.from({ length: 3 }, (_, i) => ({ kind: 'answerCorrect' as const, at: 10 + i, topic: 'brueche' })));
    expect(taskProgress({ at: 0, count: 3 }, 'Brüche')).toEqual({ answers: 3, target: 3, reached: true });
    expect(taskProgress({ at: 0, count: 4 }, 'Brüche')).toEqual({ answers: 3, target: 4, reached: false });
    expect(taskProgress({ at: 0 }, 'Brüche')).toEqual({ answers: 3, reached: false });
  });
  it('speichert nur Zeit und Thema und begrenzt das Strichbuch', () => {
    noteAnswers(Array.from({ length: LEDGER_MAX + 5 }, (_, i) => ({ kind: 'answerCorrect' as const, at: i, topic: 'x' })));
    const list = JSON.parse(store.get('brett-und-blatt:aufgaben-zaehler')!).x as number[];
    expect(list).toHaveLength(LEDGER_MAX);
    expect(list[0]).toBe(5);
  });
  it('kaputter Speicher stört nicht', () => {
    store.set('brett-und-blatt:aufgaben-zaehler', '{kaputt');
    expect(() => noteAnswers([{ kind: 'answerCorrect', at: 1, topic: 'a' }])).not.toThrow();
    expect(taskAnswers({ at: 0 }, 'a')).toBe(1);
  });
});
