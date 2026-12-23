import { createHash } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';

import { GRAUKARTE_1KM, URACHER_KESSEL, createRound, playBotRound, type MapSpec, type RoundState, type SquadSize } from '../src';
import { loadUrach } from './hoehen';

beforeAll(loadUrach);

/*
 * Die klassische Runde darf sich durch neue Spielarten nicht ändern: Diese Prüfsummen über den Endstand ganzer Bot-Runden stammen
 * vom Stand vor den Spielarten (23.12.2026). Wer die Regeln oder Bots der klassischen Runde absichtlich ändert, trägt neue ein.
 */
const print = (s: RoundState): string =>
  createHash('sha256').update(JSON.stringify([s.tick, s.rng, s.winner, s.stats, s.squads, s.storm, s.figures, s.items, s.sleds, s.drops, s.area, s.ship])).digest('hex').slice(0, 16);

const CASES: readonly [name: string, map: MapSpec, slots: number, squadSize: SquadSize, tick: number, hash: string][] = [
  ['Uracher Kessel, 16 allein', URACHER_KESSEL, 16, 1, 13855, 'd9469c2b2e944a1c'],
  ['Uracher Kessel, 16 zu viert', URACHER_KESSEL, 16, 4, 13627, '956fcac97e48ecb3'],
  ['Graukarte, 32 zu zweit', GRAUKARTE_1KM, 32, 2, 16162, 'b09b470785dfd83b'],
];

describe('Klassische Runde: Zug für Zug wie vor den Spielarten', () => {
  for (const [name, map, slots, squadSize, tick, hash] of CASES) {
    it(name, () => {
      const s = createRound({ seed: 'vergleich', map, slots, squadSize });
      playBotRound(s);
      expect([s.tick, print(s)]).toEqual([tick, hash]);
    });
  }
});
