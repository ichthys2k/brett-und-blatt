import { describe, expect, it } from 'vitest';
import { gameModule, type FourChessState } from '../src';
import { decodePosition, encodePosition, POSITION_PATTERN, POSITION_SQUARES, stateFromPosition, validatePosition } from '../src/position';
import { idx, newGame, type Piece } from '../src/legacy/engine';
import { replayStates } from '../src/ui/history';

const empty = (): (Piece | null)[] => new Array(196).fill(null);

/** Vier Könige plus ein paar Figuren: eine kleine Endspielstellung. */
function endgame(): (Piece | null)[] {
  const b = empty();
  b[idx(13, 7)] = { c: 'r', t: 'K' };
  b[idx(7, 0)] = { c: 'b', t: 'K' };
  b[idx(0, 6)] = { c: 'y', t: 'K' };
  b[idx(6, 13)] = { c: 'g', t: 'K' };
  b[idx(10, 7)] = { c: 'r', t: 'R' };
  b[idx(8, 3)] = { c: 'r', t: 'P' };
  return b;
}

describe('Sandbox: Codierung', () => {
  it('hat 160 Felder und passt auf das Optionsmuster', () => {
    expect(POSITION_SQUARES).toHaveLength(160);
    const code = encodePosition(newGame().board, 'r');
    expect(code).toHaveLength(1 + 320);
    expect(new RegExp(`^${POSITION_PATTERN}$`).test(code)).toBe(true);
  });

  it('gibt die Grundstellung unverändert zurück', () => {
    const start = newGame();
    const { board, turn } = decodePosition(encodePosition(start.board, 'y'));
    expect(turn).toBe('y');
    expect(board).toEqual(start.board);
  });

  it('lehnt kaputten Text ab', () => {
    expect(() => decodePosition('r..')).toThrow();
    expect(validatePosition('quatsch')).toMatch(/unleserlich/);
  });
});

describe('Sandbox: Stellung aufbauen', () => {
  it('baut die Grundstellung nach, auch mit Rochaderechten', () => {
    const state = stateFromPosition(encodePosition(newGame().board, 'r'));
    const fresh = newGame();
    expect(state.board).toEqual(fresh.board);
    expect(state.castle).toEqual(fresh.castle);
    expect(state.active).toEqual(fresh.active);
  });

  it('beginnt mit der gewählten Farbe und spielt Züge', () => {
    const options = { mode: 'ffa', promotion: 'any', position: encodePosition(endgame(), 'g') };
    let state = gameModule.setup(4, options, 'x');
    expect(state.start).toBe(options.position);
    expect(gameModule.currentPlayers(state)).toEqual([3]);
    const move = gameModule.legalMoves(state, 3)[0]!;
    state = gameModule.applyMove(state, 3, move).state;
    expect(gameModule.currentPlayers(state)).toEqual([0]);
    expect(state.start).toBe(options.position);
    expect(state.board[idx(10, 7)]).toEqual({ c: 'r', t: 'R' });
  });

  it('Figuren einer Farbe ohne König werden graue Hindernisse', () => {
    const b = endgame();
    b[idx(7, 0)] = null; // Blau ohne König …
    b[idx(5, 0)] = { c: 'b', t: 'R' }; // … aber mit Turm
    const state = stateFromPosition(encodePosition(b, 'r'));
    expect(state.active).toEqual({ r: true, b: false, y: true, g: true });
    expect(state.out.b).toBe('absent');
    expect(state.board[idx(5, 0)]).toMatchObject({ t: 'R', d: true });
    // Die Zugfolge überspringt Blau.
    const moved = gameModule.applyMove(state, 0, gameModule.legalMoves(state, 0)[0]!).state;
    expect(moved.turn).toBe('y');
  });

  it('zwei Könige genügen im Jeder-gegen-jeden-Spiel', () => {
    const b = empty();
    b[idx(13, 7)] = { c: 'r', t: 'K' };
    b[idx(0, 6)] = { c: 'y', t: 'K' };
    expect(validatePosition(encodePosition(b, 'r'))).toBeNull();
  });

  it('Teamspiel braucht in jedem Team einen König', () => {
    const b = empty();
    b[idx(13, 7)] = { c: 'r', t: 'K' };
    b[idx(0, 6)] = { c: 'y', t: 'K' }; // beide im Team Rot-Gelb
    expect(validatePosition(encodePosition(b, 'r'), 'teams')).toMatch(/Team/);
  });

  it('meldet verständliche Fehler', () => {
    const one = empty();
    one[idx(13, 7)] = { c: 'r', t: 'K' };
    expect(validatePosition(encodePosition(one, 'r'))).toMatch(/zwei Könige/);

    const twice = endgame();
    twice[idx(12, 7)] = { c: 'r', t: 'K' };
    expect(validatePosition(encodePosition(twice, 'r'))).toMatch(/2 Könige/);

    expect(validatePosition(encodePosition(endgame(), 'r').replace(/^r/, 'r'), 'ffa')).toBeNull();
    const noKingTurn = endgame();
    noKingTurn[idx(7, 0)] = null;
    expect(validatePosition(encodePosition(noKingTurn, 'b'))).toMatch(/keinen König/);

    const pawn = endgame();
    pawn[idx(5, 7)] = { c: 'r', t: 'P' }; // Reihe 9 aus Sicht von Rot – im Jeder-gegen-jeden-Spiel ist 8 die Umwandlungsreihe
    expect(validatePosition(encodePosition(pawn, 'r'))).toMatch(/Umwandlungsreihe/);
  });

  it('lehnt eine Stellung ohne erlaubten Zug ab (matt oder patt)', () => {
    const b = empty();
    b[idx(13, 3)] = { c: 'r', t: 'K' }; // Rot in der Ecke
    b[idx(11, 4)] = { c: 'y', t: 'Q' }; // nimmt Rot alle Felder, ohne Schach zu bieten: patt
    b[idx(0, 10)] = { c: 'y', t: 'K' };
    expect(validatePosition(encodePosition(b, 'r'))).toMatch(/keinen erlaubten Zug/);
  });

  it('Rückblick spielt von der Ausgangsstellung aus nach', () => {
    const options = { mode: 'ffa', promotion: 'any', position: encodePosition(endgame(), 'r') };
    let state: FourChessState = gameModule.setup(4, options, 'x');
    for (let i = 0; i < 3; i++) {
      const seat = gameModule.currentPlayers(state)[0] as number;
      state = gameModule.applyMove(state, seat, gameModule.legalMoves(state, seat)[0]!).state;
    }
    const states = replayStates(state);
    expect(states).not.toBeNull();
    expect(states).toHaveLength(state.log.length);
    expect(states!.at(-1)!.board).toEqual(state.board);
  });
});
