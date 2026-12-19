import { describe, expect, it } from 'vitest';
import { answerForm } from '../src/anki/learnItems';

describe('Antwortform als Hinweisstufe 1 (#1902)', () => {
  it('nennt nur die Schreibweise', () => {
    expect(answerForm('bruch', true, undefined)).toContain('gekürzt');
    expect(answerForm('gemischt', false, undefined)).toContain('gemischte Zahl');
    expect(answerForm('dezimal', false, undefined)).toContain('Komma');
    expect(answerForm('prozent', false, undefined)).toContain('Prozent');
  });
  it('Einheit geht vor Format; ohne Besonderheit gibt es keinen Hinweis', () => {
    expect(answerForm('groesse', false, { id: 'cm' })).toBe('mit Einheit');
    expect(answerForm('auto', false, undefined)).toBeUndefined();
    expect(answerForm(undefined, undefined, undefined)).toBeUndefined();
  });
  it('enthält nie Ziffern aus einer Lösung (nur Beispiele)', () => {
    for (const f of ['bruch', 'gemischt', 'dezimal', 'prozent', 'geld', 'wurzel', 'rest']) expect(answerForm(f, true, undefined)).toBeTruthy();
  });
});
