/** Tischbeschreibung (Tisch-Baukasten S3c, #966). */
import { tableContractChecks } from '@brett-und-blatt/engine/testing';
import type { TableOf } from '@brett-und-blatt/engine';
import { describe, it } from 'vitest';
import { gameModule } from '../src';
import { table } from '../src/tisch';

const { min, max } = gameModule.info.players;

describe('Tisch', () => {
  for (const variante of ['duck', 'luisle', 'watchman', 'pasch', 'house'])
    for (const check of tableContractChecks(gameModule, table as TableOf, { seatCounts: [...new Set([min, max])], randomGames: 4, options: { variante, rounds: '1', hausWuerfe: '3' } })) it(`${variante}: ${check.name}`, check.run);
});
