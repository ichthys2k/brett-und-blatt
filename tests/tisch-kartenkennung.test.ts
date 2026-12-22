/// <reference types="vite/client" />
/*
 * Kartenkennung für den Bewegungsplan (`motion.ts`): `CardObject.card` gibt es nur bei bekannter Vorderseite und
 * je Tisch nur einmal. Geprüft in Zufallspartien über alle Spiele mit `tisch.ts`.
 */
import { describe, expect, it } from 'vitest';
import { resolveOptions } from '../packages/engine/src/module-helpers';
import { Rng } from '../packages/engine/src/random';
import { isCard, type TableOf } from '../packages/engine/src/table/types';
import type { AnyGameModule } from '../packages/engine/src/types';

const modules = import.meta.glob<AnyGameModule>('../packages/games/*/src/index.ts', { eager: true, import: 'gameModule' });
const tables = import.meta.glob<TableOf>('../packages/games/*/src/tisch.ts', { eager: true, import: 'table' });

describe('Tisch: Kartenkennung', () => {
  for (const [path, table] of Object.entries(tables)) {
    const id = path.split('/')[3]!;
    it(id, () => {
      const module = modules[path.replace('tisch.ts', 'index.ts')]!;
      const seats = module.info.players.max;
      const options = resolveOptions(module, {});
      for (let game = 0; game < 2; game++) {
        const seed = `kennung/${game}`;
        const rng = Rng.fromSeed(seed, 'züge');
        let state = module.setup(seats, options, seed);
        for (let step = 0; step < 150 && !module.result(state); step++) {
          for (let seat = 0; seat < seats; seat++) {
            const spec = table(module.playerView(state, seat), module.legalMoves(state, seat), seat);
            const keys = spec.objects.filter(isCard).flatMap((c) => {
              if (c.card === undefined) return [];
              expect(c.face, `${c.id} ist verdeckt, hat aber eine Kennung`).not.toBeNull();
              return [c.card];
            });
            expect(new Set(keys).size, `doppelte Kennung: ${keys.join(' ')}`).toBe(keys.length);
          }
          const actor = rng.pick(module.currentPlayers(state));
          const moves = module.legalMoves(state, actor);
          state = module.applyMove(state, actor, actor === 'system' ? moves[0] : rng.pick(moves)).state;
        }
      }
    });
  }
});
