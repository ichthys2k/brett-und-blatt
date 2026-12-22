import { HUD_VIOLENCE_WORDS, hudContractChecks } from '@brett-und-blatt/hud/light';
import { describe, expect, it } from 'vitest';

import { SNOW_HUD } from '../src/hud';
import { ITEMS } from '../src/items';
import { meta } from '../src/meta';
import { PHRASES } from '../src/types';

describe('Schneegestöber: HUD-Vertrag', () => {
  for (const check of hudContractChecks(SNOW_HUD, { world: 'schneegestoeber' })) it(check.name, check.run);

  it('Anleitung, Steckbrief, Gegenstände und feste Sätze sind freundlich', () => {
    const text = [meta.description, ...meta.howToPlay, ...PHRASES, ...Object.values(ITEMS).map((i) => i.name)].join(' ').toLowerCase();
    for (const w of [...HUD_VIOLENCE_WORDS, 'gegner besiegen']) expect(text).not.toContain(w);
  });
});
