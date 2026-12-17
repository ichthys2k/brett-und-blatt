import { describe, expect, it } from 'vitest';
import type { ButtonState } from '../src/rules';
import { companionReaction } from '../src/ui';

const base = { phase: 'ask', round: 0, buzzer: null, solver: null, last: null, scores: [0, 0], locked: [], ruledOut: [], gained: [0, 0] } as unknown as ButtonState;
const with_ = (patch: Partial<ButtonState>) => ({ ...base, ...patch }) as ButtonState;

describe('Begleiter am Tisch (#1600)', () => {
  it('Buzzer, richtig, falsch, Gewinn', () => {
    expect(companionReaction(base, with_({ phase: 'answer', buzzer: 1 }), 1)).toBe('buzz');
    expect(companionReaction(base, with_({ phase: 'answer', buzzer: 1 }), 0)).toBeUndefined();
    expect(companionReaction(with_({ phase: 'answer', buzzer: 0 }), with_({ phase: 'reveal', solver: 0 }), 0)).toBe('right');
    expect(companionReaction(with_({ phase: 'answer', buzzer: 0 }), with_({ phase: 'ask', last: { seat: 0, option: 2, ok: false } }), 0)).toBe('wrong');
    expect(companionReaction(base, with_({ phase: 'finished', scores: [10, 0] }), 0)).toBe('win');
    expect(companionReaction(base, with_({ phase: 'finished', scores: [10, 0] }), 1)).toBe('lose');
  });
  it('wiederholt nichts, wenn sich nichts ändert', () => {
    const wrong = with_({ phase: 'ask', last: { seat: 0, option: 2, ok: false } });
    expect(companionReaction(wrong, wrong, 0)).toBeUndefined();
  });
});
