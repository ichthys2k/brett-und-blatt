import { describe, expect, it } from 'vitest';
import { quietTableEligible } from '../src/lib/useStammtisch';

/** Ruhiger Tisch des Märchenstammtischs (#1069, Abschnitt 6a): wann er erscheint. */
const human = { kind: 'human', name: 'Ada' } as const;
const figure = (id: string) => ({ kind: 'bot', name: id, level: 'medium', botId: `mst-${id}` }) as const;

describe('ruhiger Tisch', () => {
  it('ein Mensch mit ein bis vier Figuren', () => {
    expect(quietTableEligible([human, figure('wolf')])).toBe(true);
    expect(quietTableEligible([human, figure('wolf'), figure('rotkaeppchen'), figure('schulz'), figure('seehas')])).toBe(true);
  });
  it('nicht mit fünf Figuren, gewöhnlichen Bots oder zwei Menschen', () => {
    expect(quietTableEligible([human, figure('wolf'), figure('rotkaeppchen'), figure('schulz'), figure('seehas'), figure('muenchhausen')])).toBe(false);
    expect(quietTableEligible([human, figure('wolf'), { kind: 'bot', name: 'Computer', level: 'medium' }])).toBe(false);
    expect(quietTableEligible([human, { ...human, name: 'Ben' }, figure('wolf')])).toBe(false);
    expect(quietTableEligible([human])).toBe(false);
  });
});
