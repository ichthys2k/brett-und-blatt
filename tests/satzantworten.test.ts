import { describe, expect, it } from 'vitest';
import { decodeLearnOption, encodeLearnOption, isSentenceAnswer, itemsForAnswerMode, typedQuestionFlags, type ChoiceItem } from '../packages/engine/src';

const item = (id: string, question: string, correct: string, extra: Partial<ChoiceItem> = {}): ChoiceItem => ({ kind: 'choice', id, question, correct, wrong: ['x', 'y', 'z'], ...extra });

describe('Satzantworten beim Tippen', () => {
  it('erkennt Sätze, Warum-Fragen und Fragen, die auf die Auswahl zeigen', () => {
    expect(isSentenceAnswer(item('a', 'Warum ist die Rechnung \\(\\frac{1}{2}\\) + \\(\\frac{1}{3}\\) = \\(\\frac{2}{5}\\) falsch?', '\\(\\frac{2}{5}\\) ist kleiner als \\(\\frac{1}{2}\\)'))).toBe(true);
    expect(isSentenceAnswer(item('b', 'Wie wurde der Aufstand beendet?', 'Sowjetische Panzer schlugen ihn nieder'))).toBe(true);
    expect(isSentenceAnswer(item('c', 'Was geschieht dann?', 'Sie wird weitergegeben.'))).toBe(true);
    expect(isSentenceAnswer(item('d', 'Welches dieser Wörter gehört nicht dazu?', 'Abseits'))).toBe(true);
    expect(isSentenceAnswer(item('e', 'Welche Aussage stimmt?', 'Wasser dehnt'))).toBe(true);
  });

  it('lässt kurze Antworten, Rechnungen, Werkzeuge und bewusst getippte Sätze stehen', () => {
    expect(isSentenceAnswer(item('a', 'Wer komponierte die „Zauberflöte“?', 'Wolfgang Amadeus Mozart'))).toBe(false);
    expect(isSentenceAnswer(item('b', 'lehren', 'docere (doceo, docui, doctum)'))).toBe(false);
    expect(isSentenceAnswer(item('c', 'Alle Teiler von 20', '1, 2, 4, 5, 10, 20'))).toBe(false);
    expect(isSentenceAnswer(item('d', 'Übersetze.', 'Ich kann gut schwimmen.', { typing: 'exact' as never }))).toBe(false);
    expect(isSentenceAnswer(item('e', 'Setze die Satzglieder.', 'Der Hund bellt sehr laut.', { tool: 'satz(x)' }))).toBe(false);
  });

  it('merkt sich das in der Option und lässt solche Fragen nur beim Tippen weg', () => {
    const items = [...Array.from({ length: 4 }, (_, i) => item(`k${i}`, `Frage ${i}?`, `Wort ${i}`)), item('s', 'Warum?', 'Weil es immer so ist')];
    const decoded = decodeLearnOption(encodeLearnOption({ name: 'T', kind: 'choice', items }))!.items as ChoiceItem[];
    expect(decoded.map((i) => !!i.long)).toEqual([false, false, false, false, true]);
    expect(itemsForAnswerMode(decoded, true, 4).map((i) => i.id)).toEqual(['k0', 'k1', 'k2', 'k3']);
    expect(itemsForAnswerMode(decoded, false, 4)).toHaveLength(5);
  });

  it('zeigt bei reinen Wörtern keinen Ziffernblock', () => {
    expect(typedQuestionFlags({ options: ['Berlin', 'Bonn'], correct: 0 }).words).toBe(true);
    expect(typedQuestionFlags({ options: ['85 kg', '8 kg'], correct: 0 }).words).toBeUndefined();
    expect(typedQuestionFlags({ options: ['12', '13'], correct: 0 }).words).toBeUndefined();
  });
});
