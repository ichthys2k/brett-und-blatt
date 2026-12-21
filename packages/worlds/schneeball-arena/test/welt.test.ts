import { describe, expect, it } from 'vitest';

import { emptyWorldInput, worldContractChecks } from '@brett-und-blatt/welt3d/light';
import { worldModule } from '../src/world';

describe('Schneeball-Arena: Weltvertrag', () => {
  for (const check of worldContractChecks(worldModule)) it(check.name, check.run);

  it('Stick nach oben bewegt die eigene Figur nach Norden', () => {
    let s = worldModule.setup(1, { bots: 'leicht' }, 'probe');
    const before = worldModule.contextOf(s, 'p0').player!.pos;
    const input = new Map([['p0', { ...emptyWorldInput(), move: [0.6, 0.6] as const }]]);
    for (let i = 0; i < 60; i += 1) s = worldModule.step(s, input, 1 / 60).state;
    const after = worldModule.contextOf(s, 'p0').player!.pos;
    expect(after[2]).toBeLessThan(before[2] - 1);
    expect(after[0]).toBeGreaterThan(before[0] + 1);
  });
});
