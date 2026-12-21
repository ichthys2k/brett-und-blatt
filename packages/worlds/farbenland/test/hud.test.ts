import { hudContractChecks } from '@brett-und-blatt/hud/light';
import { describe, expect, it } from 'vitest';
import { FARBENLAND_HUD, LAND_ACTIONS, LAND_PAD_EXCEPTIONS } from '../src/hud';

describe('HUD-Vertrag von Farbenland', () => {
  for (const check of hudContractChecks(FARBENLAND_HUD, { world: 'farbenland', padExceptions: LAND_PAD_EXCEPTIONS })) it(check.name, check.run);
});

describe('HudSpec von Farbenland', () => {
  it('jede Controller-Aktion ist belegt', () => {
    const bound = new Set(FARBENLAND_HUD.bindings.map((b) => b.action));
    for (const id of Object.values(LAND_ACTIONS)) if (id !== LAND_ACTIONS.map) expect(bound.has(id), id).toBe(true);
  });
});
