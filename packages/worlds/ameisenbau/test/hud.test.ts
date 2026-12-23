import { hudContractChecks } from '@brett-und-blatt/hud/light';
import { describe, expect, it } from 'vitest';
import { AMEISENBAU_HUD, ANT_ACTIONS, ANT_PAD_EXCEPTIONS } from '../src/hud';

describe('HUD-Vertrag von Ameisenbau', () => {
  for (const check of hudContractChecks(AMEISENBAU_HUD, { world: 'ameisenbau', padExceptions: ANT_PAD_EXCEPTIONS })) it(check.name, check.run);

  it('jede Controller-Aktion ist belegt', () => {
    const bound = new Set(AMEISENBAU_HUD.bindings.map((b) => b.action));
    for (const id of Object.values(ANT_ACTIONS)) if (id !== ANT_ACTIONS.map) expect(bound.has(id), id).toBe(true);
  });
});
