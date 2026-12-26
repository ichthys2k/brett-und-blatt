import { describe, expect, it } from 'vitest';
import { doneIn, emptyRecord, markDone, markFail, markSkipped, maySkip, nextStep, stepText } from '../src/course';
import { PUZZLES } from '../src/puzzles';

const id = (n: number) => PUZZLES[n - 1]!.id;
const all = PUZZLES.map((p) => p.id);
const none = new Set<string>();

describe('Kurs', () => {
  it('beginnt vorn und geht streng der Reihe nach', () => {
    expect(nextStep(emptyRecord(), none)).toBe(id(1));
    expect(nextStep(emptyRecord(), new Set([id(1), id(3)]))).toBe(id(2));
    expect(stepText(id(7))).toBe('Auftrag 7 von 36');
  });

  it('frühere Lösungen zählen weiter, bis man von vorn beginnt', () => {
    const solved = new Set([id(1)]);
    expect(nextStep(emptyRecord(), doneIn(emptyRecord(), solved))).toBe(id(2));
    expect(nextStep(emptyRecord(true), doneIn(emptyRecord(true), solved))).toBe(id(1));
    expect(doneIn(markDone(emptyRecord(true), id(1)), solved).has(id(1))).toBe(true);
  });

  it('erlaubt das Überspringen nach drei erfolglosen Läufen', () => {
    let record = emptyRecord();
    for (let i = 0; i < 2; i++) record = markFail(record, id(1));
    expect(maySkip(record, none, id(1))).toBe(false);
    record = markFail(record, id(1));
    expect(maySkip(record, none, id(1))).toBe(true);
    expect(maySkip(record, new Set([id(1)]), id(1))).toBe(false);
    expect(nextStep(markSkipped(record, id(1)), none, id(1))).toBe(id(2));
  });

  it('holt Übersprungene am Ende nach und endet dann', () => {
    const record = markSkipped(markSkipped(emptyRecord(), id(2)), id(5));
    const done = new Set(all.filter((p) => p !== id(2) && p !== id(5)));
    expect(nextStep(record, done, id(36))).toBe(id(2));
    expect(nextStep(record, done, id(2))).toBe(id(5));
    expect(nextStep(record, done, id(5))).toBe(id(2));
    expect(nextStep(record, new Set(all), id(5))).toBe(null);
  });
});
