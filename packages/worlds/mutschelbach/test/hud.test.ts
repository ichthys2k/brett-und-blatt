import { hudContractChecks } from '@brett-und-blatt/hud/light';
import { describe, it } from 'vitest';
import { MUTSCHEL_DIG_HUD } from '../src/graben';
import { MUTSCHEL_HUD } from '../src/hud';

describe('HUD von Mutschelbach', () => {
  for (const check of hudContractChecks(MUTSCHEL_HUD, { world: 'mutschelbach' })) it(check.name, check.run);
});

describe('HUD von Mutschelbach beim Graben', () => {
  for (const check of hudContractChecks(MUTSCHEL_DIG_HUD, { world: 'mutschelbach' })) it(check.name, check.run);
});
