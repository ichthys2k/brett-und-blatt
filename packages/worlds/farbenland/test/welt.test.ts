import { describe, expect, it } from 'vitest';

import { emptyWorldInput, worldContractChecks } from '@brett-und-blatt/welt3d/light';
import { worldModule } from '../src/world';

describe('Farbenland: Weltvertrag', () => {
  for (const check of worldContractChecks(worldModule, { steps: 60 })) it(check.name, check.run, 30_000);

  it('die Haupttaste bildet einen Bauern aus', () => {
    let s = worldModule.setup(1, { bots: 'leicht' }, 'probe');
    const count = (): number => s.land.units.filter((u) => u.team === 1).length;
    const before = count();
    s = worldModule.step(s, new Map([['p0', { ...emptyWorldInput(), primaryPressed: true }]]), 0.05).state;
    expect(s.land.buildings[0]!.jobs).toHaveLength(1);
    for (let i = 0; i < 80; i += 1) s = worldModule.step(s, new Map(), 0.25).state;
    expect(count()).toBeGreaterThan(before);
  }, 30_000);
});
