/** Tischbeschreibung (Tisch-Baukasten S3e, #966). */
import { tableContractChecks } from '@brett-und-blatt/engine/testing';
import type { TableOf } from '@brett-und-blatt/engine';
import { describe, it } from 'vitest';
import { gameModule } from '../src';
import { table } from '../src/tisch';

const { min, max } = gameModule.info.players;

describe('Tisch', () => {
  for (const check of tableContractChecks(gameModule, table as TableOf, { seatCounts: [...new Set([min, max])], randomGames: 2, maxMoves: 200 })) it(check.name, check.run);
});
