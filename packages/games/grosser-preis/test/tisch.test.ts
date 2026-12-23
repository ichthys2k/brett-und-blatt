import type { TableOf } from '@brett-und-blatt/engine';
import { tableContractChecks } from '@brett-und-blatt/engine/testing';
import { describe, it } from 'vitest';
import { gameModule } from '../src';
import { table } from '../src/tisch';

describe('grosser-preis: Tisch', () => {
  for (const check of tableContractChecks(gameModule, table as TableOf, { seatCounts: [1, 3], offTable: (move) => ['text', 'skip', 'mark', 'release', 'clock', 'timeUp', 'time', 'task'].includes((move as { type: string }).type) })) it(check.name, check.run, 120_000);
});
