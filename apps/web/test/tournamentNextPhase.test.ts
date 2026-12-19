import { describe, expect, it } from 'vitest';
import { nextPhaseChoices, nextPhaseFormats } from '../src/lib/tournamentManage';

describe('Nächste Phase: Mindestzahl der Form (TUR-8)', () => {
  it('bietet keine Teilnehmerzahl unter der Mindestzahl an', () => {
    expect(nextPhaseChoices(20, 'knockout')).toEqual([4, 6, 8, 12, 16]);
    expect(nextPhaseChoices(20, 'world')).toEqual([6, 8, 12, 16]);
    expect(nextPhaseChoices(20, 'league')).toEqual([3, 4, 6, 8, 12, 16]);
  });
  it('bietet nur Formen an, die mit so vielen starten können', () => {
    expect(nextPhaseFormats(4)).not.toContain('world');
    expect(nextPhaseFormats(6)).toContain('world');
  });
});
