/**
 * VR-App: Eingabe- und Quizspiele am Tisch (S7, #1024). Am Tisch dürfen keine Züge verloren gehen: Was der Tisch als
 * Handlung führt, steht nicht mehr im Fenster – es muss also antippbar sein oder über die Eingabe (`inputPlan`) gehen.
 */
import { describe, expect, it } from 'vitest';
import type { AnyGameModule } from '../packages/engine/src';
import { describeMoves, isLegalMove, resolveOptions, withSet } from '../packages/engine/src';
import type { GameMessage } from '../packages/online/src';
import { onlineGames } from '../apps/server/src/games';
import { hiddenMoveIndexes, inputPlan } from '../apps/xr/src/scene/input-spec';
import { drawnTable, tableFor } from '../apps/xr/src/tables';

const GAMES = ['category-sprint', 'duck-rally', 'estimate', 'monastery-garden', 'quiz-monastery-garden', 'number-wall', 'target-number', 'timeline', 'tower-climb', 'who-has', 'word-salad'];

/** Jede Einstellung einmal gegen die Standardwerte. */
function variants(module: AnyGameModule): Record<string, string>[] {
  return [{}, ...(module.options ?? []).flatMap((o) => ('choices' in o && o.choices ? o.choices.filter((c) => c.value !== o.default).map((c) => ({ [o.id]: String(c.value) })) : []))];
}

describe('VR-Tisch für Eingabespiele', () => {
  for (const id of GAMES) {
    it(`${id}: jeder Zug ist am Tisch oder über die Eingabe erreichbar`, () => {
      const module = onlineGames.find((m) => m.info.id === id) as AnyGameModule;
      let states = 0;
      for (const [v, chosen] of variants(module).entries()) {
        for (const seats of [...new Set([module.info.players.min, Math.min(module.info.players.max, 4)])]) {
          let state: unknown;
          try {
            state = module.setup(seats, resolveOptions(module, chosen), `xr-${id}-${v}-${seats}`);
          } catch {
            continue; // Einstellung braucht eigenen Lernstoff oder eine andere Platzzahl
          }
          for (let step = 0; step < 150 && !module.result(state); step++) {
            const actors = module.currentPlayers(state);
            const seatsNow = actors.filter((a): a is number => a !== 'system');
            if (seatsNow.length === 0) {
              const system = module.legalMoves(state, 'system');
              if (system.length === 0) break;
              state = module.applyMove(state, 'system', system[step % system.length]).state;
              continue;
            }
            const seat = seatsNow[step % seatsNow.length]!;
            const view = module.playerView(state, seat);
            const legalMoves = module.legalMoves(state, seat);
            if (legalMoves.length === 0) break;
            const message = { gameId: id, yourSeat: seat, seats: Array.from({ length: seats }, () => ({ kind: 'human', name: 'P', memberId: null })), view, legalMoves, moveLabels: describeMoves(module, view, legalMoves) ?? undefined, result: null } as unknown as GameMessage;
            states++;
            const spec = tableFor(message)!;
            expect(spec).not.toBeNull();
            const plan = inputPlan(message);
            const hidden = hiddenMoveIndexes(message);
            const drawn = drawnTable(message)!;
            const tappable = new Set(drawn.actions.filter((a) => a.kind !== 'enter').map((a) => a.move));
            const listed = new Set(spec.actions.map((a) => a.move));
            legalMoves.forEach((move, i) => {
              const reachable = tappable.has(i) || (plan !== null && hidden.has(i)) || !listed.has(i);
              expect(reachable, `Schritt ${step}: ${JSON.stringify(move)}`).toBe(true);
            });
            // Knöpfe mit gesetztem Wert (`set`) liefern erlaubte Züge.
            for (const a of spec.actions) if (a.kind !== 'enter' && a.set) expect(isLegalMove(module, state, seat, withSet(legalMoves[a.move], a.set))).toBe(true);
            state = module.applyMove(state, seat, legalMoves[(step * 7 + 3) % legalMoves.length]).state;
            // Echtzeit-Spiele nennen neben den Plätzen auch die Spielleitung: ab und zu ihr Zug, damit die Phasen weitergehen.
            if (actors.includes('system') && step % 3 === 2 && !module.result(state)) {
              const system = module.legalMoves(state, 'system');
              if (system.length > 0) state = module.applyMove(state, 'system', system[0]).state;
            }
          }
        }
      }
      expect(states).toBeGreaterThan(0);
    }, 30_000);
  }
});
