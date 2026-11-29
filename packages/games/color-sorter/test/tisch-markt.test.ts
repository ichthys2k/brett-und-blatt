/** Hofmarkt am Tisch (#1025): Angebote liegen als Plättchen, Kaufen = antippen. */
import { checkTable } from '@brett-und-blatt/engine/testing';
import { describe, expect, it } from 'vitest';
import { gameModule } from '../src';
import { MODS } from '../src/mods';
import { table } from '../src/tisch';

describe('Hofmarkt', () => {
  it('Angebote sind Plättchen, jeder Kauf ist eine Handlung', () => {
    const state = gameModule.setup(1, {}, 'markt');
    const run = state.runs[0]!;
    const keys = Object.keys(MODS);
    run.phase = 'shop';
    run.current = null;
    run.tokens = 99;
    run.shop = { offers: [{ type: 'mod', key: keys[0]!, price: 4 }, null, { type: 'mod', key: keys[1]!, price: 6 }], packs: [], tool: null, rerollCost: 5 };
    const moves = gameModule.legalMoves(state, 0);
    const spec = table(gameModule.playerView(state, 0), moves, 0);
    expect(spec.zones.some((z) => z.id === 'markt')).toBe(true);
    expect(spec.objects.filter((o) => o.id.startsWith('markt-'))).toHaveLength(2);
    expect(spec.actions.filter((a) => a.path[0]?.zone === 'markt')).toHaveLength(moves.filter((m) => m.type === 'buy').length);
    checkTable(spec, moves, (m) => (m as { type: string }).type === 'moveCard', 'markt');
  });
});
