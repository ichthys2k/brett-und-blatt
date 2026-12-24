import { createHash } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';

import { GRAUKARTE_1KM, URACHER_KESSEL, createRound, playBotRound, type MapSpec, type RoundState, type SquadSize } from '../src';
import { loadUrach } from './hoehen';

beforeAll(loadUrach);

/*
 * Die klassische Runde darf sich durch neue Spielarten nicht ändern: Diese Prüfsummen über den Endstand ganzer Bot-Runden stammen
 * vom Stand vor den Spielarten (23.12.2026). Wer die Regeln oder Bots der klassischen Runde absichtlich ändert, trägt neue ein.
 * Neu seit „Bots hängen nicht fest“ (23.12.2026): „Uracher Kessel, 16 zu viert“ (zwei Bots kamen ihrem Streifziel über eine Minute lang
 * nicht näher und nehmen jetzt ein neues) und „Graukarte, 32 zu zweit“ (ein Streifziel lag in einem Kasten).
 * Neu seit 24.12.2026: beide Runden im Uracher Kessel, weil ein Fund in der Ruine nicht mehr in der Mauer liegt, sondern daneben. Der
 * Verlauf ist sonst gleich.
 * Neu seit „bergab werfen“ (24.12.2026): alle drei, weil Bots auch unter die Waagerechte werfen und beim Vorhalt die schräge Strecke zählt.
 * Neu seit Bewegungskern (24.12.2026): alle drei, weil Laufen mit Anlauf und 5,5 m/s rechnet und Bots außerhalb des Sturmkreises rennen.
 */
const print = (s: RoundState): string =>
  createHash('sha256').update(JSON.stringify([s.tick, s.rng, s.winner, s.stats, s.squads, s.storm, s.figures, s.items, s.sleds, s.drops, s.area, s.ship])).digest('hex').slice(0, 16);

const CASES: readonly [name: string, map: MapSpec, slots: number, squadSize: SquadSize, tick: number, hash: string][] = [
  ['Uracher Kessel, 16 allein', URACHER_KESSEL, 16, 1, 14867, '690f7b7c852c1900'],
  ['Uracher Kessel, 16 zu viert', URACHER_KESSEL, 16, 4, 15833, '7fca0e8a7da9bd62'],
  ['Graukarte, 32 zu zweit', GRAUKARTE_1KM, 32, 2, 16087, '0653cdd81f601eab'],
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
