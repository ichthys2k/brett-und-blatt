import { describe, expect, it } from 'vitest';
import { roundAt, roundKitContractChecks } from '@brett-und-blatt/welt3d/light';
import { ROUND_DURATION_MS, SAMMEL_ROUND_PLAN } from '../src';

describe('Sammelfieber im Runden-Rahmen', () => {
  for (const check of roundKitContractChecks(SAMMEL_ROUND_PLAN)) it(check.name, check.run);
  it('Etappe dauert so lang wie die Welt-Uhr', () => {
    expect(roundAt(SAMMEL_ROUND_PLAN, 1000)).toMatchObject({ phase: 'run', stageId: 'sammeln', runMs: 1000 });
    expect(roundAt(SAMMEL_ROUND_PLAN, ROUND_DURATION_MS).round).toBe(1);
  });
});
