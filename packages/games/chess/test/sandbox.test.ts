import { describe, expect, it } from 'vitest';
import { gameModule, toPgn, validateFen, type ChessMove } from '../src';
import { Chess } from 'chess.js';

const mv = (from: string, to: string): ChessMove => ({ type: 'move', from, to });
// Türme und Könige: ein einfaches Endspiel, in dem Weiß Matt setzen kann.
const ENDGAME = '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1';

describe('Sandbox: selbst aufgebaute Stellung', () => {
  it('beginnt in der gewünschten Stellung', () => {
    const state = gameModule.setup(2, { fen: ENDGAME }, 'test');
    expect(state.fen).toBe(ENDGAME);
    expect(state.startFen).toBe(ENDGAME);
    expect(state.history).toEqual([]);
    expect(gameModule.currentPlayers(state)).toEqual([0]);
  });

  it('lässt Schwarz beginnen, wenn die Stellung es verlangt', () => {
    const state = gameModule.setup(2, { fen: '4k3/8/8/8/8/8/4P3/4K3 b - - 0 1' }, 'test');
    expect(gameModule.currentPlayers(state)).toEqual([1]);
  });

  it('spielt von dort weiter bis zum Matt', () => {
    let state = gameModule.setup(2, { fen: ENDGAME }, 'test');
    state = gameModule.applyMove(state, 0, mv('a1', 'a8')).state;
    expect(state.end).toBe('checkmate');
    expect(state.winner).toBe(0);
    expect(state.startFen).toBe(ENDGAME);
  });

  it('nimmt die Grundstellung, wenn nichts oder Unsinn eingestellt ist', () => {
    expect(gameModule.setup(2, {}, 'test').startFen).toBeUndefined();
    expect(gameModule.setup(2, { fen: 'quatsch' }, 'test').fen.startsWith('rnbqkbnr')).toBe(true);
    // Die Grundstellung selbst bekommt keine Sandbox-Markierung.
    const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    expect(gameModule.setup(2, { fen: start }, 'test').startFen).toBeUndefined();
  });

  it('prüft die Stellung mit verständlichen Fehlern', () => {
    expect(() => validateFen('8/8/8/8/8/8/8/8 w - - 0 1')).toThrow();
    expect(() => validateFen('4k3/8/8/8/8/8/8/8 w - - 0 1')).toThrow(); // Weiß ohne König
    expect(() => validateFen('4k3/8/8/8/8/8/8/3KK3 w - - 0 1')).toThrow(); // zwei Könige
    expect(() => validateFen('P3k3/8/8/8/8/8/8/4K3 w - - 0 1')).toThrow(); // Bauer auf der letzten Reihe
    expect(() => validateFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')).toThrow(/zu Ende/); // patt
    expect(() => validateFen('4k3/8/8/8/8/8/8/4K3 w - - 0 1')).toThrow(/gewinnen/); // nur Könige
  });

  it('lehnt eine Stellung ab, in der der Gegner im Schach steht', () => {
    // Weiß am Zug könnte den schwarzen König sofort schlagen.
    expect(() => validateFen('4k3/8/8/8/8/8/4R3/4K3 w - - 0 1')).toThrow();
  });

  it('akzeptiert auch nur die Figurenreihe', () => {
    expect(validateFen('4k3/8/8/8/8/8/4P3/4K3')).toBe('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1');
  });

  it('schreibt die Ausgangsstellung in die PGN-Datei', () => {
    let state = gameModule.setup(2, { fen: ENDGAME }, 'test');
    state = gameModule.applyMove(state, 0, mv('a1', 'a8')).state;
    const pgn = toPgn(state, ['A', 'B'], new Date('2026-11-21'));
    expect(pgn).toContain(`[FEN "${ENDGAME}"]`);
    expect(pgn).toContain('[SetUp "1"]');
    const reread = new Chess();
    reread.loadPgn(pgn);
    expect(reread.history()).toEqual(['Ra8#']);
  });

  it('behält die Ausgangsstellung über viele Züge', () => {
    let state = gameModule.setup(2, { fen: '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1' }, 'test');
    for (const [a, b] of [['e1', 'd1'], ['e8', 'd8']] as const) state = gameModule.applyMove(state, gameModule.currentPlayers(state)[0] as 0 | 1, mv(a, b)).state;
    expect(state.startFen).toBe('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1');
  });
});
