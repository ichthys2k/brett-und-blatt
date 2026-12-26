import { computeBotMove, isLegalMove, resolveOptions } from '@brett-und-blatt/engine';
import { gameContractChecks } from '@brett-und-blatt/engine/testing';
import { describe, expect, it } from 'vitest';
import {
  cellAt, diagnose, gameModule, MAX_BUILD_MOVES, nextSolutionMove, PUZZLES, puzzleOf, simulate, usedCells, type TinkerMove, type TinkerState,
} from '../src';

const start = (puzzle = PUZZLES[0]!.id): TinkerState => gameModule.setup(1, resolveOptions(gameModule, { puzzle }), 'test');
const apply = (state: TinkerState, move: TinkerMove): TinkerState => gameModule.applyMove(state, 0, move).state;

/** Lässt den Bot bauen, bis die Partie endet. */
function botPlays(state: TinkerState): TinkerState {
  for (let step = 0; !gameModule.result(state); step++) {
    expect(step).toBeLessThan(60);
    const move = computeBotMove(gameModule, {
      gameId: 'tinker-workshop', botId: 'tinker-workshop', level: 'medium', seat: 0, view: state, seed: `bot/${step}`, timeBudgetMs: 50,
    }) as TinkerMove;
    expect(isLegalMove(gameModule, state, 0, move)).toBe(true);
    state = apply(state, move);
  }
  return state;
}

describe('Aufträge', () => {
  it('sechs Kapitel mit je sechs Aufträgen', () => {
    expect(PUZZLES.map((p) => p.chapter)).toEqual([1, 2, 3, 4, 5, 6].flatMap((c) => Array<number>(6).fill(c)));
    expect(new Set(PUZZLES.map((p) => p.id)).size).toBe(36);
  });

  it('Kapitel 4: jede Lösung braucht eine Werkstatt zweimal', () => {
    for (const puzzle of PUZZLES.filter((p) => p.chapter === 4)) {
      for (const solution of puzzle.solutions) {
        const all = [...(puzzle.start ?? []), ...solution].flatMap((m) => (m.type === 'place' ? [m.part] : []));
        expect(all.length, puzzle.id).toBeGreaterThan(new Set(all).size);
      }
    }
  });

  it('Kapitel 5: ohne Lager gäbe es nichts abzuholen, jedes Ziel ist ein Wagen', () => {
    for (const puzzle of PUZZLES.filter((p) => p.chapter === 5)) {
      expect(puzzle.goals.every((g) => g.wagon && puzzle.fixed[g.target - 1]!.part === 'store'), puzzle.id).toBe(true);
    }
  });

  it('Kapitel 6: nur eine Lücke in der Mauer, jede Lösung sortiert', () => {
    for (const puzzle of PUZZLES.filter((p) => p.chapter === 6)) {
      const rows = puzzle.blocked.map((cell) => Math.floor(cell / 8));
      expect(new Set(rows).size, puzzle.id).toBe(1);
      expect(puzzle.blocked).toHaveLength(7);
      for (const solution of puzzle.solutions) expect(solution.some((m) => m.type === 'place' && m.part === 'sorter'), puzzle.id).toBe(true);
    }
  });

  it('wo eine Weiche oder Zusammenführung verlangt ist, geht es ohne nicht', () => {
    for (const puzzle of PUZZLES.filter((p) => p.chapter === 3)) {
      for (const solution of puzzle.solutions) {
        const routers = solution.some((m) => (m.type === 'place' && (m.part === 'splitter' || m.part === 'merger')) || (m.type === 'belt' && m.routers));
        expect(routers, puzzle.id).toBe(true);
      }
    }
  });

  for (const puzzle of PUZZLES) {
    it(`${puzzle.id}: ohne Bau nicht geschafft, mit jeder der drei Musterlösungen schon`, () => {
      const fresh = start(puzzle.id);
      expect(simulate(fresh).solved).toBe(false);
      const cells = puzzle.solutions.map((solution) => {
        const solved = solution.reduce(apply, fresh);
        expect(simulate(solved).solved).toBe(true);
        expect(diagnose({ ...solved, run: simulate(solved) })).toBeNull();
        return usedCells(solved);
      });
      expect(cells).toHaveLength(3);
      expect(cells[0]).toBeGreaterThan(cells[1]!);
      expect(cells[1]).toBeGreaterThan(cells[2]!);
    });

    it(`${puzzle.id}: der Bot löst ihn, run bleibt unter 50 ms`, () => {
      const end = botPlays(start(puzzle.id));
      expect(gameModule.result(end)).toEqual({ kind: 'win', winners: [0] });
      expect(gameModule.dailyScore!(end, 0)).toBe(usedCells(end));
      // Nach ungünstigen Zügen räumt er erst auf.
      const stray = [cellAt(4, 4), cellAt(4, 3), cellAt(2, 3), cellAt(6, 5)]
        .map((at): TinkerMove => ({ type: 'belt', cells: [{ at, dir: 0 }] }))
        .find((move) => gameModule.isLegal!(start(puzzle.id), 0, move))!;
      let messy = apply(start(puzzle.id), stray);
      messy = apply(messy, { type: 'run' });
      expect(gameModule.result(botPlays(messy))?.kind).toBe('win');
      // Warmlaufen, dann die schnellste von fünf Messungen.
      const times = Array.from({ length: 5 }, () => {
        const before = performance.now();
        simulate(end);
        return performance.now() - before;
      });
      expect(Math.min(...times)).toBeLessThan(50);
    });
  }

  it('auch ein nicht geschaffter Lauf über zehn Minuten bleibt unter 50 ms', () => {
    const times = Array.from({ length: 5 }, () => {
      const state = start('first-mutschel');
      const before = performance.now();
      expect(simulate(state).minutes).toHaveLength(10);
      return performance.now() - before;
    });
    expect(Math.min(...times)).toBeLessThan(50);
  });
});

describe('Halbfertiges Brett', () => {
  it('der Tipp baut auch wieder auf, was vom Start abgerissen wurde', () => {
    const state = start('one-for-two');
    const torn = apply(state, { type: 'remove', cells: [cellAt(4, 3)] });
    expect(gameModule.result(botPlays(torn))?.kind).toBe('win');
  });
});

describe('Teilen und Kreuzen', () => {
  it('vom Holzplatz führt nur eine Bahn weg, die Weiche ist also nötig', () => {
    const state = start('split-and-cross');
    const around = [[2, 0], [2, 1], [0, 2], [1, 2]] as const;
    const open = around.filter(([x, y]) => gameModule.isLegal!(state, 0, { type: 'belt', cells: [{ at: cellAt(x, y), dir: 1 }] }));
    expect(open).toEqual([[1, 2]]);
  });
});

describe('Tipp', () => {
  it('reißt eine eigene Lösung nicht ab, nur weil sie anders aussieht', () => {
    // Ein Feld mehr als nötig: eine lose Bahn, die in der Musterlösung fehlt.
    const own = apply(PUZZLES[0]!.solutions[0]!.reduce(apply, start()), { type: 'belt', cells: [{ at: cellAt(7, 0), dir: 0 }] });
    expect(nextSolutionMove(own)).toEqual({ type: 'run' });
    expect(nextSolutionMove(apply(own, { type: 'run' }))).toEqual({ type: 'finish' });
  });
});

describe('Züge', () => {
  const belt: TinkerMove = { type: 'belt', cells: [{ at: cellAt(3, 4), dir: 0 }] };

  it('Zurücknehmen stellt den Bau wieder her, auch nach dem Abreißen', () => {
    let state = puzzleOf('first-mutschel').solutions[0]!.reduce(apply, start('first-mutschel'));
    const { belts, buildings } = state;
    const mill = buildings[puzzleOf('first-mutschel').fixed.length]!;
    state = apply(state, { type: 'remove', cells: [mill[2]] });
    expect(state.buildings).toHaveLength(buildings.length - 1);
    state = apply(state, { type: 'undo' });
    expect({ belts: state.belts, buildings: state.buildings }).toEqual({ belts, buildings });
  });

  it('feste Gebäude, Fremdes und kaputte Züge werden abgelehnt', () => {
    const state = start();
    for (const move of [
      { type: 'remove', cells: [cellAt(0, 0)] },
      { type: 'configure', id: 1 },
      { type: 'place', part: 'mill', at: cellAt(3, 4) },
      { type: 'belt', cells: [{ at: cellAt(0, 3), dir: 0 }] },
      { type: 'belt', cells: [{ at: -1, dir: 0 }] },
      { type: 'belt', cells: [{ at: cellAt(3, 4), dir: 7 }] },
      { type: 'belt', cells: [] },
      { type: 'undo' },
      { type: 'nonsense' },
    ]) {
      expect(gameModule.isLegal!(state, 0, move as TinkerMove), JSON.stringify(move)).toBe(false);
    }
  });

  it('jede Änderung verwirft das Ergebnis, vorzeitig fertig heißt noch nicht geschafft', () => {
    let state = apply(apply(start(), { type: 'run' }), belt);
    expect(state.run).toBeNull();
    state = apply(state, { type: 'finish' });
    expect(gameModule.result(state)).toEqual({ kind: 'loss', reason: 'Noch nicht fertig' });
    expect(gameModule.dailyScore!(state, 0)).toBeNull();
  });

  it('nach 1.500 Bauzügen bleiben nur Laufen und Fertig', () => {
    const state = { ...apply(start(), belt), moves: MAX_BUILD_MOVES };
    expect(gameModule.legalMoves(state, 0).map((m) => m.type)).toEqual(['finish', 'run']);
    expect(gameModule.isLegal!(state, 0, { type: 'undo' })).toBe(false);
  });
});

describe('Vertrag für Spielmodule', () => {
  for (const check of gameContractChecks(gameModule)) it(check.name, check.run);
});
