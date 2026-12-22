import { describe, expect, it } from 'vitest';

import { emptyWorldInput, worldContractChecks } from '@brett-und-blatt/welt3d/light';
import { LOBBY_SECONDS, FLIGHT_SECONDS } from '../src/tuning';
import { worldModule } from '../src/world';

describe('Schneegestöber: Weltvertrag', () => {
  for (const check of worldContractChecks(worldModule, { steps: 60 })) it(check.name, check.run);

  it('Stick nach oben bewegt die eigene Figur nach der Landung nach Norden', () => {
    let s = worldModule.setup(1, {}, 'probe');
    for (let i = 0; i < (LOBBY_SECONDS + FLIGHT_SECONDS + 15) * 4; i += 1) s = worldModule.step(s, new Map(), 0.25).state;
    const before = worldModule.contextOf(s, 'p0').player!.pos;
    const input = new Map([['p0', { ...emptyWorldInput(), move: [0, 1] as const }]]);
    for (let i = 0; i < 8; i += 1) s = worldModule.step(s, input, 0.25).state;
    expect(worldModule.contextOf(s, 'p0').player!.pos[2]).toBeLessThan(before[2] - 1);
  });
});
