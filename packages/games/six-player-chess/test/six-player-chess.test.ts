import { computeBotMove, resolveOptions } from '@brett-und-blatt/engine';
import { gameContractChecks } from '@brett-und-blatt/engine/testing';
import { describe, expect, it } from 'vitest';
import { CELLS, cellAt, gameModule, isPromotionCell, type Piece, type SixChessMove, type SixChessState } from '../src';
import { MATE_POINTS } from '../src/rules';
/** Aus der Vorlage (Prototyp) ausgelesen: Felder, Grundstellung, Startzüge und Umwandlungsfelder. */
import vorlage from './vorlage.json';

const start = (options: Record<string, string> = {}) => gameModule.setup(6, resolveOptions(gameModule, options), 'test');
const key = (i: number) => `${CELLS[i]!.q},${CELLS[i]!.r}`;

/** Leeres Brett mit den genannten Figuren; `[q, r, Platz, Art]`. */
function position(pieces: [number, number, number, Piece['t']][], patch: Partial<SixChessState> = {}, options: Record<string, string> = {}): SixChessState {
  const state = start(options);
  state.board.fill(null);
  for (const [q, r, s, t] of pieces) {
    const i = cellAt(q, r);
    expect(i, `${q},${r}`).toBeGreaterThanOrEqual(0);
    state.board[i] = { s, t, m: true };
  }
  return { ...state, ...patch };
}
const move = (state: SixChessState, from: [number, number], to: [number, number]) =>
  gameModule.applyMove(state, state.turn, { t: 'm', f: cellAt(...from), to: cellAt(...to) });
/** Je ein König für die genannten Plätze, weit auseinander in den Armen. */
const kings = (...seats: number[]): [number, number, number, Piece['t']][] => {
  const home: [number, number][] = [[1, 7], [-7, 8], [-8, 1], [-1, -7], [7, -8], [8, -1]];
  return seats.map((s) => [home[s]![0], home[s]![1], s, 'K']);
};

describe('Brett wie in der Vorlage', () => {
  it('hat dieselben 235 Felder', () => {
    expect(CELLS.map((c) => [c.q, c.r, c.arm, c.row].join(',')).sort()).toEqual(vorlage.cells);
  });

  it('hat dieselbe Grundstellung', () => {
    const state = start();
    expect(state.board.flatMap((p, i) => (p ? [`${key(i)},${p.s}${p.t}`] : [])).sort()).toEqual(vorlage.pieces);
  });

  it('hat dieselben 52 Startzüge je Platz', () => {
    for (let seat = 0; seat < 6; seat++) {
      const moves = gameModule.legalMoves({ ...start(), turn: seat }, seat) as Extract<SixChessMove, { t: 'm' }>[];
      expect(moves.map((m) => `${key(m.f)}>${key(m.to)}`).sort()).toEqual(vorlage.moves[seat]);
      expect(moves).toHaveLength(52);
    }
  });

  it('wandelt auf denselben Feldern um', () => {
    for (let seat = 0; seat < 6; seat++) expect(CELLS.flatMap((_, i) => (isPromotionCell(seat, i) ? [key(i)] : [])).sort()).toEqual(vorlage.promotion[seat]);
  });
});

describe('Regeln', () => {
  it('Rot beginnt, danach Blau; der alte Spielstand bleibt', () => {
    const state = start();
    const before = JSON.stringify(state);
    expect(gameModule.currentPlayers(state)).toEqual([0]);
    const { state: next, events } = gameModule.applyMove(state, 0, gameModule.legalMoves(state, 0)[0]!);
    expect(JSON.stringify(state)).toBe(before);
    expect(gameModule.currentPlayers(next)).toEqual([1]);
    expect(events[0]).toMatchObject({ type: 'moved', seat: 0 });
  });

  it('Schlagen bringt Punkte, eine umgewandelte Dame nur 1', () => {
    const state = position([...kings(0, 1, 2), [0, 0, 0, 'R'], [1, 0, 1, 'N']]);
    expect(move(state, [0, 0], [1, 0]).state.scores[0]).toBe(3);
    state.board[cellAt(1, 0)] = { s: 1, t: 'Q', pr: true };
    expect(move(state, [0, 0], [1, 0]).state.scores[0]).toBe(1);
  });

  it('ein geschlagener König bringt 20 und räumt die Farbe ab', () => {
    const state = position([...kings(0, 2), [0, 0, 0, 'R'], [3, 0, 1, 'K'], [-3, 0, 1, 'Q']]);
    const { state: next, events } = move(state, [0, 0], [3, 0]);
    expect(next.scores[0]).toBe(20);
    expect(next.out[1]).toBe('king');
    expect(next.board.some((p) => p?.s === 1)).toBe(false);
    expect(events).toContainEqual({ type: 'out', seat: 1, reason: 'king' });
    expect(next.turn).toBe(2);
  });

  it('Matt wird erst festgestellt, wenn die Farbe am Zug ist, und bringt 20 Punkte', () => {
    // Blau (nur König in der Armspitze) wird von zwei roten Damen eingesperrt.
    const tip: [number, number, number, Piece['t']] = [-10, 8, 1, 'K'];
    expect(cellAt(-10, 8)).toBeGreaterThanOrEqual(0);
    const state = position([...kings(0, 2), tip]);
    let found = false;
    const free = CELLS.map((_, i) => i).filter((i) => !state.board[i]);
    // Sucht zwei Damenfelder, die zusammen matt setzen.
    search: for (const a of free) {
      for (const b of free) {
        if (b <= a) continue;
        const board = state.board.slice();
        board[a] = { s: 0, t: 'Q' };
        board[b] = { s: 0, t: 'Q' };
        const probe = { ...state, board, turn: 1 };
        if (gameModule.legalMoves(probe, 1).length) continue;
        // Ein ruhiger roter Zug: Der König geht einen Schritt, danach ist Blau dran.
        const red = { ...state, board };
        for (const m of gameModule.legalMoves(red, 0) as Extract<SixChessMove, { t: 'm' }>[]) {
          if (board[m.f]!.t !== 'K') continue;
          const { state: next } = gameModule.applyMove(red, 0, m);
          if (next.out[1] !== 'mate') continue;
          expect(next.scores[0]).toBe(MATE_POINTS);
          expect(next.board.some((p) => p?.s === 1)).toBe(false);
          expect(next.turn).toBe(2);
          found = true;
          break search;
        }
      }
    }
    expect(found).toBe(true);
  });

  it('in Teams kann man Partner nicht schlagen', () => {
    const state = position([...kings(0, 1), [0, 0, 0, 'R'], [1, 0, 2, 'N']], {}, { mode: 'teams' });
    expect(gameModule.legalMoves(state, 0)).not.toContainEqual({ t: 'm', f: cellAt(0, 0), to: cellAt(1, 0) });
  });

  it('Rundengrenze: die meisten Punkte unter den Verbliebenen gewinnen, Gleichstand teilt', () => {
    const state = position(kings(0, 1, 5), { turn: 5, round: 30, out: [null, null, 'mate', 'mate', 'resign', null], scores: [4, 9, 50, 0, 90, 9] });
    const to = gameModule.legalMoves(state, 5)[0]!;
    const { state: next } = gameModule.applyMove(state, 5, to);
    expect(gameModule.result(next)).toMatchObject({ kind: 'win', winners: [1, 5], reason: 'rounds' });
  });

  it('Teams: die Punktsumme entscheidet, gleich viel ist unentschieden', () => {
    const base = position(kings(0, 1, 5), { turn: 5, round: 20, out: [null, null, 'mate', 'mate', 'mate', null] }, { mode: 'teams', roundLimit: '20' });
    const end = (scores: number[]) => {
      const s = { ...base, scores };
      return gameModule.result(gameModule.applyMove(s, 5, gameModule.legalMoves(s, 5)[0]!).state);
    };
    expect(end([1, 0, 2, 0, 0, 0])).toMatchObject({ kind: 'win', winners: [0, 2, 4] });
    expect(end([1, 1, 0, 0, 0, 0])).toMatchObject({ kind: 'draw' });
  });

  it('Teams: sind alle drei gegnerischen Könige weg, gewinnt das Team', () => {
    const state = position([...kings(0, 2), [0, 0, 0, 'R'], [3, 0, 1, 'K']], { out: [null, null, null, 'mate', null, 'mate'] }, { mode: 'teams' });
    const { state: next } = move(state, [0, 0], [3, 0]);
    expect(gameModule.result(next)).toMatchObject({ kind: 'win', winners: [0, 2, 4], reason: 'team' });
  });

  it('Aufgeben: nur die eigene Farbe scheidet aus, wer als Letzter bleibt, gewinnt', () => {
    let state = start();
    // Blau gibt auf, obwohl Rot am Zug ist.
    state = gameModule.applyMove(state, 1, gameModule.resignMove!(state, 1)!).state;
    expect(state.out[1]).toBe('resign');
    expect(state.turn).toBe(0);
    expect(gameModule.resignMove!(state, 1)).toBeNull();
    for (const seat of [0, 3, 4, 5]) state = gameModule.applyMove(state, seat, gameModule.resignMove!(state, seat, 'time')!).state;
    expect(gameModule.result(state)).toMatchObject({ kind: 'win', winners: [2], reason: 'last' });
  });

  it('Aufgeben im Teammodus: das ganze Team verliert', () => {
    const state = start({ mode: 'teams' });
    const next = gameModule.applyMove(state, 1, gameModule.resignMove!(state, 1)!).state;
    expect(gameModule.result(next)).toMatchObject({ kind: 'win', winners: [0, 2, 4], reason: 'resign' });
  });

  it('Aufgeben steht nicht in den erlaubten Zügen', () => {
    expect(gameModule.legalMoves(start(), 0).some((m) => m.t === 'resign')).toBe(false);
  });
});

describe('Bot', () => {
  const ask = (view: SixChessState, level: 'easy' | 'medium' | 'hard', seed: string) =>
    computeBotMove(gameModule, { gameId: 'six-player-chess', botId: 'six-player-chess', level, seat: view.turn, view, seed, timeBudgetMs: 500 }) as SixChessMove;

  it('liefert auf jeder Stufe erlaubte Züge', () => {
    for (const level of ['easy', 'medium', 'hard'] as const) expect(gameModule.legalMoves(start(), 0)).toContainEqual(ask(start(), level, level));
  });

  it('schlägt eine ungedeckte Dame', () => {
    const state = position([...kings(0, 1, 2), [0, 0, 0, 'R'], [3, 0, 1, 'Q']]);
    for (const level of ['medium', 'hard'] as const) expect(ask(state, level, level)).toEqual({ t: 'm', f: cellAt(0, 0), to: cellAt(3, 0) });
  });

  it('stellt die Dame nicht einfach ein', () => {
    const state = position([...kings(0, 1, 2), [0, 0, 0, 'Q'], [3, -3, 1, 'R']]);
    for (let n = 0; n < 10; n++)
      for (const level of ['easy', 'medium', 'hard'] as const) {
        const m = ask(state, level, `${level}${n}`) as Extract<SixChessMove, { t: 'm' }>;
        const { state: next } = gameModule.applyMove(state, 0, m);
        const queen = next.board.findIndex((p) => p?.s === 0 && p.t === 'Q');
        const attacked = (gameModule.legalMoves(next, next.turn) as Extract<SixChessMove, { t: 'm' }>[]).some((x) => x.to === queen);
        expect(attacked, `${level} ${n}`).toBe(false);
      }
  });
});

describe('Vertrag für Spielmodule', () => {
  for (const check of gameContractChecks(gameModule, { randomGames: 6, botMoveLimit: 40, maxMoves: 4000 })) it(check.name, check.run, 180_000);
});
