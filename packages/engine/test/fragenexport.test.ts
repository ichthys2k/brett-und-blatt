import { describe, expect, it } from 'vitest';
import type { LearnItem } from '../src/anki/learnItems';
import { csvDelimiter, questionsForExport, readQuestionCsv, writeQuestionFile } from '../src/fragenexport';

const dec = (b: Uint8Array) => new TextDecoder().decode(b);
const items: LearnItem[] = [
  { id: '1', kind: 'choice', question: 'Wie viel ist \\(\\frac{1}{2}\\) + 0,5?', correct: '1', wrong: ['2', '0', '3'], info: 'Brüche' },
  { id: '2', kind: 'choice', question: 'Die Erde ist rund.', correct: 'Wahr', wrong: ['Falsch'] },
  { id: '3', kind: 'pair', a: 'Hund = Tier', b: 'bellt: laut' },
  { id: '4', kind: 'cloze', text: 'Berlin ist die {{c1::Hauptstadt}}.', gaps: [{ n: 1, answer: 'Hauptstadt' }] },
  { id: '5', kind: 'poll', question: 'Lieblingsfarbe?', answers: ['rot'] },
];

describe('Lernpaket ausgeben (Engine)', () => {
  const made = questionsForExport(items);
  it('übersetzt, erkennt Wahr/Falsch, macht Formeln lesbar und meldet Umfragen', () => {
    expect(made.questions.map((q) => q.kind)).toEqual(['choice', 'truefalse', 'pair', 'cloze']);
    expect(JSON.stringify(made.questions[0])).not.toContain('\\frac');
    expect(made.skipped).toHaveLength(1);
  });
  it('GIFT maskiert Sonderzeichen', () => {
    const f = dec(writeQuestionFile('gift', made.questions, { name: 'T' }).bytes);
    expect(f).toContain('Hund \\= Tier');
    expect(f).toContain('{TRUE}');
    expect(f).toContain('{=Hauptstadt}');
  });
  it('Aiken verteilt die richtige Antwort und lässt Nicht-Auswahl weg', () => {
    const file = writeQuestionFile('aiken', questionsForExport(items, { asChoices: true }).questions, { name: 'T' });
    expect(dec(file.bytes)).toMatch(/ANSWER: [A-D]/);
    expect(file.written).toBeGreaterThanOrEqual(2);
  });
  it('Quizlet: Tab, ohne Zeilenumbrüche in Zellen, Hinweis auf entfallene Falschantworten', () => {
    const file = writeQuestionFile('quizlet', made.questions, { name: 'T' });
    expect(dec(file.bytes).split('\n')[2]).toBe('Hund = Tier\tbellt: laut');
    expect(file.notices.length).toBeGreaterThan(0);
  });
  it('Kahoot und QTI verlangen eine Zip-Funktion', () => {
    expect(() => writeQuestionFile('kahoot', made.questions, { name: 'T' })).toThrow();
    expect(() => writeQuestionFile('qti', made.questions, { name: 'T' })).toThrow();
  });
  it('CSV: Kopfzeile wird erkannt, Fragen kommen zurück', () => {
    const text = dec(writeQuestionFile('csv', made.questions, { name: 'T' }).bytes);
    expect(csvDelimiter(text)).toBe(';');
    const bank = readQuestionCsv(text, 'T.csv')!;
    expect(bank.questions.map((q) => q.type)).toEqual(['multiple-choice', 'multiple-choice', 'short-answer', 'fill-in-the-blank']);
  });
  it('gleiche Eingabe, gleiche Ausgabe', () => {
    expect(dec(writeQuestionFile('blooket', questionsForExport(items, { asChoices: true }).questions, { name: 'T' }).bytes)).toBe(dec(writeQuestionFile('blooket', questionsForExport(items, { asChoices: true }).questions, { name: 'T' }).bytes));
  });
});
