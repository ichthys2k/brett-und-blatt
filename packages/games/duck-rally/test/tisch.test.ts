/** Tischbeschreibung (Tisch-Baukasten S7, #1024). Weitere Beispielzüge der Antwort sind frei wählbar. */
import { sampleLearnOptions, tableContractChecks } from '@brett-und-blatt/engine/testing';
import type { TableOf } from '@brett-und-blatt/engine';
import { describe, it } from 'vitest';
import { gameModule } from '../src';
import { table } from '../src/tisch';

describe('Tisch', () => {
  for (const check of tableContractChecks(gameModule, table as TableOf, { seatCounts: [1, 3], randomGames: 3, offTable: (m) => (m as { type: string }).type === 'answer' })) it(check.name, check.run);
  // Eigener Lernstoff (#1139): Auswahl statt Zahl.
  for (const check of tableContractChecks(gameModule, table as TableOf, { options: sampleLearnOptions('choice', 12), seatCounts: [1, 3], randomGames: 3, offTable: (m) => (m as { type: string }).type === 'answer' })) it(`Lernstoff: ${check.name}`, check.run);
});
