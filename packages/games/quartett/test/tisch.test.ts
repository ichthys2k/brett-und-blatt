/** Tischbeschreibung (Tisch-Baukasten S6, #966). */
import { tableContractChecks } from '@brett-und-blatt/engine/testing';
import type { TableOf } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { gameModule } from '../src';
import { table } from '../src/tisch';

const { min, max } = gameModule.info.players;

describe('Tisch', () => {
  it('zeigt Quartettkarten mit Motiv, allen Werten und den verglichenen Karten', () => {
    const state = gameModule.setup(2, { mode: 'trump', set: 'tiere' }, 'tisch');
    const move = gameModule.legalMoves(state, 0)[0]!;
    const after = gameModule.applyMove(state, 0, move).state;
    const spec = table(gameModule.playerView(after, 0), [], 0);
    const shown = spec.objects.flatMap((o) => (o.kind === 'card' && o.spot.zone === 'vergleich' ? [o] : []));
    expect(shown).toHaveLength(2);
    for (const card of shown) {
      expect(card.face?.image).toMatch(/^quartett:tiere\//);
      expect(card.face?.stats).toHaveLength(5);
      expect(card.face?.stats?.filter((s) => s.chosen)).toHaveLength(1);
    }
  });
  for (const check of tableContractChecks(gameModule, table as TableOf, { seatCounts: [...new Set([min, max])], randomGames: 4 })) it(check.name, check.run);
});
