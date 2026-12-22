/** Tischbeschreibung (Tisch-Baukasten #966). */
import { tableContractChecks } from '@brett-und-blatt/engine/testing';
import type { TableOf } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { gameModule } from '../src';
import { CELL, PLATE, table } from '../src/tisch';

describe('Tisch', () => {
  for (const check of tableContractChecks(gameModule, table as TableOf, { seatCounts: [6], randomGames: 2 })) it(check.name, check.run);

  it('dreht die eigene Armee nach vorn, und alle Felder liegen auf der Sechseckplatte', () => {
    const view = gameModule.setup(6, { mode: 'ffa', roundLimit: '30' }, undefined as never);
    for (let seat = 0; seat < 6; seat++) {
      const zone = table(view, [], seat).zones[0]!;
      if (zone.kind !== 'points') throw new Error('Punktbrett erwartet');
      const own = view.board.flatMap((p, i) => (p?.s === seat ? [zone.points[i]!] : []));
      const middle = own.reduce(([x, z], p) => [x + p[0] / own.length, z + p[1] / own.length], [0, 0]);
      expect(middle[1]).toBeGreaterThan(Math.abs(middle[0]));
      // Sechseckplatte mit Ecken vorn und hinten: Abstand zu jeder der sechs Kanten.
      for (const [x, z] of zone.points)
        for (let n = 0; n < 6; n++) {
          const a = Math.PI / 6 + (n * Math.PI) / 3;
          expect(x * Math.sin(a) + z * Math.cos(a) + CELL / 2).toBeLessThanOrEqual((PLATE / 2) * Math.cos(Math.PI / 6));
        }
    }
  });
});
