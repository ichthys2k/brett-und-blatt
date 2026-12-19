/** Tischbeschreibung des Spiels (Tisch-Baukasten). */
import { tableContractChecks } from '@brett-und-blatt/engine/testing';
import type { TableOf } from '@brett-und-blatt/engine';
import { describe, it } from 'vitest';
import { gameModule } from '../src';
import { table } from '../src/tisch';

describe('Tisch', () => {
  for (const check of tableContractChecks(gameModule, table as TableOf, { seatCounts: [2, 5], randomGames: 4 })) it(check.name, check.run);
});
