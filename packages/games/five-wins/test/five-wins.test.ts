import { computeBotMove } from '@brett-und-blatt/engine';
import { gameContractChecks } from '@brett-und-blatt/engine/testing';
import { describe, expect, it } from 'vitest';
import { gameModule, type FiveWinsMove, type FiveWinsState } from '../src';
import { MAX_SPAN, openSpots, SHIFTS_PER_SEAT, viewWindow, type Tile } from '../src/rules';

const place = (x: number, y: number): FiveWinsMove => ({ type: 'place', x, y });
const tile = (seat: number, x: number, y: number, n: number): Tile => ({ id: `${seat}-${n}`, seat, x, y });

function start(extra: Partial<FiveWinsState> = {}): FiveWinsState {
  return { ...gameModule.setup(2, { tiles: '8' }, 'test'), ...extra };
}

function play(moves: FiveWinsMove[]): FiveWinsState {
  let state = start();
  for (const move of moves) state = gameModule.applyMove(state, state.turn, move).state;
  return state;
}

describe('Legen', () => {
  it('beginnt in der Mitte und schließt nur über Kanten an', () => {
    expect(gameModule.legalMoves(start(), 0)).toEqual([place(0, 0)]);
    const state = play([place(0, 0)]);
    expect(gameModule.legalMoves(state, 1)).toHaveLength(4);
    expect(() => gameModule.applyMove(state, 1, place(1, 1))).toThrow();
  });

  it('fünf in einer Reihe gewinnen', () => {
    const moves = [0, 1, 2, 3].flatMap((x) => [place(x, 0), place(x, 1)]);
    const state = play([...moves, place(4, 0)]);
    expect(gameModule.result(state)).toEqual({ kind: 'win', winners: [0] });
    expect(state.winLine).toHaveLength(5);
  });

  it('zählt auch diagonal', () => {
    const tiles = [0, 1, 2, 3].flatMap((i) => [tile(0, i, i, i), tile(1, i + 1, i, i)]);
    const next = gameModule.applyMove(start({ tiles, supply: [4, 4] }), 0, place(4, 4)).state;
    expect(next.winner).toBe(0);
  });

  it('die Fläche bleibt höchstens elf Felder breit', () => {
    const tiles = Array.from({ length: MAX_SPAN }, (_, x) => tile(x % 2, x, 0, x));
    expect(openSpots(tiles).every(([x]) => x >= 0 && x < MAX_SPAN)).toBe(true);
    // Ein Rand mehr, weil ein Endplättchen auf die andere Seite wandern darf.
    expect(viewWindow(start({ tiles })).size).toBe(MAX_SPAN + 2);
  });
});

describe('Versetzen', () => {
  const tiles = [tile(0, 0, 0, 0), tile(1, 1, 0, 0), tile(0, 2, 0, 1)];

  it('beginnt, wenn die eigenen Plättchen gelegt sind, und zerreißt das Feld nicht', () => {
    const moves = gameModule.legalMoves(start({ tiles, supply: [0, 0] }), 0);
    expect(moves.length).toBeGreaterThan(0);
    expect(moves.every((m) => m.type === 'shift')).toBe(true);
    // Vom Platz des mittleren Plättchens aus darf nichts abreißen: Es gehört Blau und hält beide Seiten.
    expect(gameModule.legalMoves(start({ tiles, supply: [0, 0], turn: 1 }), 1)).toEqual([]);
  });

  it('wer nichts versetzen kann, setzt aus', () => {
    const state = start({ tiles, supply: [0, 0] });
    const next = gameModule.applyMove(state, 0, { type: 'shift', fromX: 0, fromY: 0, x: 2, y: 1 }).state;
    expect(gameModule.legalMoves(next, next.turn).length).toBeGreaterThan(0);
  });

  it('endet nach zu vielen Versetzungen unentschieden', () => {
    const state = start({ tiles, supply: [0, 0], shifts: SHIFTS_PER_SEAT * 2 });
    expect(gameModule.result(state)?.kind).toBe('draw');
  });
});

describe('Bot', () => {
  const ask = (state: FiveWinsState, level: 'medium' | 'hard') =>
    computeBotMove(gameModule, { gameId: 'five-wins', botId: 'five-wins', level, seat: state.turn, view: state, seed: 'x', timeBudgetMs: 500 }) as FiveWinsMove;
  const four = [0, 1, 2, 3].flatMap((x) => [tile(0, x, 0, x), tile(1, x, 1, x)]);

  it('nimmt die fünf, wenn er kann', () => {
    expect(gameModule.applyMove(start({ tiles: four, supply: [4, 4] }), 0, ask(start({ tiles: four, supply: [4, 4] }), 'medium')).state.winner).toBe(0);
  });

  it('blockt eine offene Vier', () => {
    const tiles = [0, 1, 2, 3].map((x) => tile(0, x, 0, x)).concat(tile(1, -1, 0, 0), tile(1, 0, 1, 1), tile(1, 1, 1, 2));
    const move = ask(start({ tiles, supply: [4, 5], turn: 1 }), 'hard');
    expect(move).toEqual(place(4, 0));
  });
});

describe('Vertrag für Spielmodule', () => {
  for (const check of gameContractChecks(gameModule)) it(check.name, check.run);
});
