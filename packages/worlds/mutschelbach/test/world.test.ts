import { emptyWorldInput, worldContractChecks } from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';
import { SPAWN, STADT_R } from '../src/spec';
import { moveDirection, worldModule } from '../src/world';

describe('Weltmodul Mutschelbach in Kenney-Optik (#2101)', () => {
  for (const check of worldContractChecks(worldModule)) it(check.name, check.run);

  it('läuft vorwärts von der Kamera weg und durch das Tübinger Tor', () => {
    expect(moveDirection([0, -1], Math.PI)[1]).toBeGreaterThan(0.99);
    let state = worldModule.setup(1, {}, 'x');
    const input = { ...emptyWorldInput(), move: [0, -1] as [number, number], lookYaw: Math.PI };
    for (let i = 0; i < 60 * 12; i += 1) state = worldModule.step(state, new Map([['p0', input]]), 1 / 60).state;
    const p = state.players[0]!;
    expect(p.pos[2]).toBeGreaterThan(STADT_R + 10);
    expect(Math.abs(p.pos[0])).toBeLessThan(6);
    expect(SPAWN[1]).toBeLessThan(STADT_R);
  });

  it('bleibt vor der Mauer stehen, wenn man seitlich dagegen läuft', () => {
    let state = worldModule.setup(1, {}, 'x');
    const input = { ...emptyWorldInput(), move: [1, 0] as [number, number], lookYaw: Math.PI };
    for (let i = 0; i < 60 * 20; i += 1) state = worldModule.step(state, new Map([['p0', input]]), 1 / 60).state;
    expect(Math.abs(state.players[0]!.pos[0])).toBeLessThan(STADT_R);
  });
});
