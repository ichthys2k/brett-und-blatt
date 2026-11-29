/** Tischbeschreibung (Tisch-Baukasten S9, #966). */
import { tableContractChecks } from '@brett-und-blatt/engine/testing';
import type { TableOf } from '@brett-und-blatt/engine';
import { describe, it } from 'vitest';
import { gameModule } from '../src';
import { table } from '../src/tisch';

const { min, max } = gameModule.info.players;

describe('Tisch', () => {
  for (const check of tableContractChecks(gameModule, table as TableOf, { seatCounts: [1], randomGames: 3, maxMoves: 120, offTable: (m) => (m as { type?: string }).type === 'moveCard' })) it(check.name, check.run);
});
