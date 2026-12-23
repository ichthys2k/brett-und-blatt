import { describe, expect, it } from 'vitest';
import { hasPrivateOptions, OWN_WORDS_MAX, ownWordsCount, ownWordsOptionSpec, parseOwnWords, publicOptions, sharedGoalOptions, sharedPercent, sharedResult, sharedTargetOf, withoutPrivateOptions, type GameModule } from '../src';

describe('Gemeinsames Klassenziel (#2346)', () => {
  it('Standard ist die Rangliste; das Ziel rundet ab', () => {
    expect(sharedGoalOptions('x')[0]!.default).toBe('ranking');
    expect(sharedTargetOf({})).toBeUndefined();
    expect(sharedTargetOf({ scoring: 'shared' })).toBe(60);
    expect(sharedTargetOf({ scoring: 'shared', classGoal: '80' })).toBe(80);
    expect(sharedPercent(599, 1000)).toBe(59);
    expect(sharedResult(599, 1000, 60, [0, 1]).kind).toBe('loss');
    expect(sharedResult(600, 1000, 60, [0, 1])).toMatchObject({ kind: 'win', winners: [0, 1] });
  });
});

describe('Eigene Wörter (#2346)', () => {
  const module = { options: [ownWordsOptionSpec({ min: 3, hint: 'x' })] } as unknown as GameModule<unknown, unknown>;

  it('liest je Zeile ein Wort, ohne Doppelte und begrenzt', () => {
    expect(parseOwnWords(' Apfel \n\nBirne\napfel\n')).toEqual(['Apfel', 'Birne']);
    expect(parseOwnWords(Array.from({ length: 150 }, (_, i) => `w${i}`).join('\n'))).toHaveLength(OWN_WORDS_MAX);
  });

  it('öffentliche Optionen zeigen nur die Anzahl, fremde Räume bekommen sie nicht', () => {
    const options = { ownWords: 'Geheimwort\nZweites\nDrittes' };
    const shown = publicOptions(module, options);
    expect(JSON.stringify(shown)).not.toContain('Geheimwort');
    expect(ownWordsCount(shown.ownWords, module.options[0]!.words!)).toBe(3);
    expect(parseOwnWords(shown.ownWords)).toEqual([]);
    expect(hasPrivateOptions(module, options)).toBe(true);
    expect(hasPrivateOptions(module, { ownWords: '' })).toBe(false);
    expect(JSON.stringify(withoutPrivateOptions(module, options))).not.toContain('Geheimwort');
  });
});
