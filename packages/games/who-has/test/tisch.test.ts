/** Tischbeschreibung (Tisch-Baukasten): Die Karten der Hand sind Knöpfe, der Bot-Zug liegt nicht auf dem Tisch. */
import type { TableOf } from '@brett-und-blatt/engine';
import { tableContractChecks } from '@brett-und-blatt/engine/testing';
import { describe, it } from 'vitest';
import { gameModule } from '../src';
import { table } from '../src/tisch';

describe('Tisch', () => {
  for (const check of tableContractChecks(gameModule, table as TableOf, { seatCounts: [8, 12], randomGames: 2, offTable: (m) => (m as { type: string }).type === 'botClaim' })) it(check.name, check.run, 60_000);
});
