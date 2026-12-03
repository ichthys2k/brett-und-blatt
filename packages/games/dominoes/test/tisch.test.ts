/** Tischbeschreibung (Tisch-Baukasten S3e, #966): alle Varianten, auch Fünfer mit Spinner und Mexican Train. */
import { sampleLearnOptions, tableContractChecks } from '@brett-und-blatt/engine/testing';
import type { TableOf } from '@brett-und-blatt/engine';
import { describe, it } from 'vitest';
import { gameModule } from '../src';
import { table } from '../src/tisch';

describe('Tisch', () => {
  for (const variant of ['block', 'draw', 'fives', 'mexican'])
    for (const check of tableContractChecks(gameModule, table as TableOf, { options: { variant }, seatCounts: [2, 4], randomGames: 3 })) it(`${variant}: ${check.name}`, check.run);
  for (const check of tableContractChecks(gameModule, table as TableOf, { options: sampleLearnOptions('pair', 8), seatCounts: [2, 4], randomGames: 3 })) it(`Lernstoff: ${check.name}`, check.run);
});
