import { HUD_VIOLENCE_WORDS, hudContractChecks } from '@brett-und-blatt/hud/light';
import { describe, expect, it } from 'vitest';

import { ARENA_HUD, ARENA_PAD_EXCEPTIONS } from '../src/hud';
import { meta } from '../src/meta';

describe('Schneeball-Arena: HUD-Vertrag', () => {
  for (const check of hudContractChecks(ARENA_HUD, { world: 'schneeball-arena', padExceptions: ARENA_PAD_EXCEPTIONS })) it(check.name, check.run);

  it('Anleitung und Steckbrief sind freundlich', () => {
    const text = [meta.description, ...meta.howToPlay].join(' ').toLowerCase();
    for (const w of HUD_VIOLENCE_WORDS) expect(text).not.toContain(w);
  });
});
