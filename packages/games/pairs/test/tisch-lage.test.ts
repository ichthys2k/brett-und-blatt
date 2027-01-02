import { describe, expect, it } from 'vitest';
import { gameModule } from '../src';
import { table } from '../src/tisch';

describe('Memory am 3D-Tisch', () => {
  it('kippt ein hochkantes Raster und behält für jede Karte ihren Zug und ihre gemeinsame Nummer', () => {
    const state = gameModule.setup(2, { size: '24' }, 'lage');
    const moves = gameModule.legalMoves(state, 0);
    const spec = table(gameModule.playerView(state, 0), moves, 0);
    const zone = spec.zones[0]!;
    if (zone.kind !== 'grid') throw new Error('Raster erwartet');
    expect([zone.cols, zone.rows]).toEqual([6, 4]);
    expect(new Set(spec.objects.map((o) => o.spot.at)).size).toBe(24);
    for (const action of spec.actions) expect(zone.shared!.at![action.path[0]!.at]).toBe(moves[action.move]!.card);
  });
});
