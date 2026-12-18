import { describe, expect, it } from 'vitest';
import { encodePractice, PRACTICE_DEFAULT } from '@brett-und-blatt/engine';
import { parseRoute, paths } from '../src/lib/router';
import { summarizePractice, topErrorSentence, type TaskResult } from '../src/lib/practice';

/* Rechenübung (#1777): Link im Router, Auswertung am Ende. */

const r = (over: Partial<TaskResult>): TaskResult => ({ mistakes: 0, errors: [], watched: false, correct: true, ...over });

describe('Link der Übung im Router', () => {
  it('liest den Text hinter ?u= und gibt ihn unverändert zurück', () => {
    const code = encodePractice({ ...PRACTICE_DEFAULT, seed: 'abc123' });
    expect(parseRoute(paths.practice(code))).toEqual({ name: 'learnHub', part: 'rechnen', practice: code });
  });
  it('ohne Übung ist es die Seite zum Anlegen; andere Teile kennen den Parameter nicht', () => {
    expect(parseRoute('#/lernstoff/rechnen')).toEqual({ name: 'learnHub', part: 'rechnen' });
    expect(parseRoute('#/lernstoff/stoffe?u=x')).toEqual({ name: 'learnHub', part: 'stoffe' });
  });
});

describe('summarizePractice', () => {
  it('zählt gleich richtige Aufgaben und die häufigste Fehlerart', () => {
    const s = summarizePractice([r({}), r({ mistakes: 2, errors: ['carry-forgotten', 'carry-forgotten'] }), r({ mistakes: 1, errors: ['x-b'] }), r({ watched: true }), r({ correct: false, mistakes: 1 })]);
    expect(s.total).toBe(5);
    expect(s.firstTry).toBe(1);
    expect(s.withHelp).toBe(4);
    expect(s.topError).toEqual({ id: 'carry-forgotten', count: 2 });
    expect(topErrorSentence(s)).toContain('2×');
  });
  it('ohne erkannte Fehler kein Satz', () => {
    const s = summarizePractice([r({}), r({})]);
    expect(s.topError).toBeNull();
    expect(topErrorSentence(s)).toBeNull();
    expect(summarizePractice([])).toEqual({ total: 0, firstTry: 0, withHelp: 0, topError: null });
  });
});
