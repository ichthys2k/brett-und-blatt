import { describe, expect, it } from 'vitest';
import {
  answerToolError,
  answerTimeFactor,
  BUB_QUIZ_NOTETYPE,
  canTypeAnswer,
  checkTypedAnswer,
  checkTypedChoice,
  decodeLearnOption,
  deriveItems,
  encodeLearnOption,
  learnItemsOf,
  orderAnswer,
  orderOfSubmission,
  orderProblem,
  orderSubmit,
  orderToolCode,
  parseAnswerTool,
  Rng,
  shuffleOrder,
  typedOption,
  wrongOrders,
  type ChoiceItem,
} from '../src';

const parts = ['Ei', 'Raupe', 'Puppe', 'Schmetterling'];
const formulas = ['\\(\\frac{1}{4}\\)', '\\(\\frac{1}{2}\\)', '\\(\\frac{3}{4}\\)'];

describe('Reihenfolge legen', () => {
  it('prüft die Teile: 3 bis 6, verschieden, nicht zu lang', () => {
    expect(orderProblem(parts)).toBeNull();
    expect(orderProblem(['a', 'b'])).toMatch(/3 bis 6/);
    expect(orderProblem(['a', 'b', 'c', 'd', 'e', 'f', 'g'])).toMatch(/3 bis 6/);
    expect(orderProblem(['a', 'a', 'b'])).toMatch(/einmal/);
    expect(orderProblem(['a', '', 'b'])).toMatch(/leer/);
    expect(orderProblem(['a → b', 'c', 'd'])).toMatch(/→/);
    expect(orderProblem(['x'.repeat(61), 'b', 'c'])).toMatch(/Zeichen/);
  });

  it('mischt aus dem Seed-Rng, nie in der richtigen Reihenfolge', () => {
    for (let i = 0; i < 50; i++) {
      const mixed = shuffleOrder(parts, Rng.fromSeed(`s${i}`, 't'));
      expect(mixed).not.toEqual(parts);
      expect([...mixed].sort()).toEqual([...parts].sort());
      expect(wrongOrders(parts, Rng.fromSeed(`s${i}`, 't'))).not.toContain(orderAnswer(parts));
    }
    expect(shuffleOrder(parts, Rng.fromSeed('x', 't'))).toEqual(shuffleOrder(parts, Rng.fromSeed('x', 't')));
  });

  it('die Abgabe passt in 40 Zeichen und zählt nur ganz richtig, auch mit Formeln', () => {
    for (const list of [parts, formulas]) {
      const answer = orderAnswer(list);
      const right = orderSubmit(list);
      expect(right.length).toBeLessThanOrEqual(40);
      expect(checkTypedAnswer(right, answer)).toBe(true);
      expect(checkTypedChoice(right, { options: [answer], correct: 0, typing: 'genau' })).toBe(true);
      const wrong = orderSubmit([...list].reverse());
      expect(checkTypedAnswer(wrong, answer)).toBe(false);
      expect(typedOption({ options: [answer, orderAnswer([...list].reverse())] }, wrong)).toBe(1);
      expect(orderOfSubmission([...list].reverse(), right)).toEqual(list);
    }
    expect(orderOfSubmission(parts, 'irgendwas')).toBeNull();
  });

  it('das Werkzeug trägt nur die gemischten Teile, keine Lösung', () => {
    const mixed = shuffleOrder(formulas, Rng.fromSeed('s', 't'));
    const spec = orderToolCode(mixed);
    expect(answerToolError(spec)).toBeNull();
    expect(parseAnswerTool(spec)).toEqual({ kind: 'reihenfolge', task: { parts: mixed } });
    expect(spec).not.toContain('⟨');
    expect(answerToolError('reihenfolge(["a","b"])')).not.toBeNull();
    expect(canTypeAnswer({ correct: orderAnswer(parts), tool: spec })).toBe(true);
    expect(answerTimeFactor(spec, true)).toBe(2);
  });

  it('Quiznotiz mit reihenfolge(…) im Feld „Richtig“ wird zur Auswahlfrage mit Werkzeug und übersteht die Option `lern`', () => {
    const note = (guid: string, question: string, correct: string) => ({ id: Number(guid.slice(1)), guid, mid: BUB_QUIZ_NOTETYPE.id, tags: [], fields: [question, correct, '', '', '', '', '', '', '', '', ''], mod: 0 });
    const col = {
      notetypes: [BUB_QUIZ_NOTETYPE],
      decks: [{ id: 1, name: 'D' }],
      notes: [note('n1', 'Vom Ei zum Falter?', `reihenfolge(${parts.join('; ')})`), ...Array.from({ length: 5 }, (_, i) => note(`n${i + 2}`, `F${i}?`, `A${i}`))],
      cards: [],
      media: [],
    } as unknown as Parameters<typeof learnItemsOf>[0];
    const items = learnItemsOf(col).filter((x): x is ChoiceItem => x.kind === 'choice');
    const item = items.find((x) => x.id === 'n1')!;
    expect(item.correct).toBe(orderAnswer(parts));
    expect(item.tool).toMatch(/^reihenfolge\(/);
    expect(item.tool).not.toBe(orderToolCode(parts));
    const derived = deriveItems(items, 'choice', Rng.fromSeed('s', 't'));
    const own = derived.find((x) => x.id === 'n1')!;
    expect(own.wrong).toHaveLength(3);
    // Reihenfolgen sind nie Falschantworten anderer Fragen.
    for (const other of derived.filter((x) => x.id !== 'n1')) expect(other.wrong.join()).not.toContain('→');
    const read = decodeLearnOption(encodeLearnOption({ name: 'x', kind: 'choice', items: derived }))!;
    expect((read.items as ChoiceItem[]).find((x) => x.id === 'n1')!.tool).toBe(item.tool);
  });
});
