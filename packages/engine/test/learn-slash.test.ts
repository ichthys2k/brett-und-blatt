import { describe, expect, it } from 'vitest';
import { deriveItems, type LearnItem } from '../src/anki/learnItems.ts';
import { checkTypedChoice } from '../src/math/answer.ts';
import { Rng } from '../src/index.ts';

const choice = (id: string, correct: string, wrong: string[]): LearnItem => ({ id, kind: 'choice', question: `Frage ${id}`, correct, wrong, tags: [] }) as unknown as LearnItem;

describe('Lösungsvarianten „a / b“', () => {
  const items = [choice('1', 'auktorial / allwissend', ['personal', 'neutral', 'ich / wir']), choice('2', '2 + 2 + 3 / 3 + 2 + 2', ['2 + 5', '5 + 2', '4 + 3'])];
  const derived = deriveItems(items, 'choice', Rng.fromSeed('a'));

  it('zeigt nur die erste Variante und nimmt die übrigen beim Tippen an', () => {
    const q = derived.find((d) => d.question === 'Frage 1')!;
    expect(q.correct).toBe('auktorial');
    expect(q.wrong).toContain('ich');
    const typed = { options: [q.correct, ...q.wrong], correct: 0, aliases: q.aliases };
    expect(checkTypedChoice('allwissend', typed)).toBe(true);
    expect(checkTypedChoice('auktorial', typed)).toBe(true);
    expect(checkTypedChoice('personal', typed)).toBe(false);
  });

  it('lässt Zahlenfolgen ohne Buchstaben unverändert', () => {
    expect(derived.find((d) => d.question === 'Frage 2')!.correct).toBe('2 + 2 + 3 / 3 + 2 + 2');
  });
});
