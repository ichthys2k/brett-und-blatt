/** Tischbeschreibung (Tisch-Baukasten S1, #964). */
import { tableContractChecks } from '@brett-und-blatt/engine/testing';
import type { TableOf } from '@brett-und-blatt/engine';
import { describe, it } from 'vitest';
import { gameModule } from '../src';
import { table } from '../src/tisch';

describe('Tisch', () => {
  for (const check of tableContractChecks(gameModule, table as TableOf)) it(check.name, check.run);
});

describe('Tisch mit PopOut', () => {
  for (const check of tableContractChecks(gameModule, table as TableOf, { options: { popOut: 'on' }, seed: 'popout' })) it(check.name, check.run);
});
