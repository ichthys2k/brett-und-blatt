import { describe, expect, it } from 'vitest';
import { moveSteps, parsePlacement, pendingMoves, squareIndex, squareName, type PlayedMove } from '../src/choreo';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const move = (m: Partial<PlayedMove>): PlayedMove => ({ from: 'e2', to: 'e4', piece: 'p', color: 'w', flags: 'b', after: START, ...m });

describe('3D-Schach: Hilfen', () => {
  it('nummeriert Felder wie das 2D-Brett', () => {
    expect(squareIndex('a8')).toBe(0);
    expect(squareIndex('h1')).toBe(63);
    expect(squareName(squareIndex('e4'))).toBe('e4');
    expect(squareIndex('z9')).toBe(-1);
  });

  it('liest die Grundstellung', () => {
    const pieces = parsePlacement(START);
    expect(pieces.size).toBe(32);
    expect(pieces.get(60)).toEqual({ type: 'k', white: true });
    expect(pieces.get(3)).toEqual({ type: 'q', white: false });
  });

  it('kennt Rochade, en passant und Springer', () => {
    expect(moveSteps(move({ from: 'e1', to: 'g1', piece: 'k', flags: 'k' })).rook).toEqual({ from: 63, to: 61 });
    expect(moveSteps(move({ from: 'e8', to: 'c8', piece: 'k', color: 'b', flags: 'q' })).rook).toEqual({ from: 0, to: 3 });
    expect(moveSteps(move({ from: 'e5', to: 'd6', captured: 'p', flags: 'e' })).victim).toBe(squareIndex('d5'));
    expect(moveSteps(move({ from: 'c4', to: 'd3', color: 'b', captured: 'p', flags: 'e' })).victim).toBe(squareIndex('d4'));
    expect(moveSteps(move({ from: 'e4', to: 'd5', captured: 'p', flags: 'c' })).victim).toBe(squareIndex('d5'));
    expect(moveSteps(move({ from: 'g1', to: 'f3', piece: 'n' })).jump).toBe(true);
  });

  it('spielt nur kleine Schritte vorwärts als Szene', () => {
    const a = move({ after: 'A' });
    const b = move({ after: 'B' });
    expect(pendingMoves([a], 0, START)).toEqual([a]);
    expect(pendingMoves([a, b], 1, 'A')).toEqual([b]);
    expect(pendingMoves([a, b], 1, 'X')).toBeNull();
    expect(pendingMoves([a], 1, 'A')).toBeNull();
    expect(pendingMoves([a, b, a, b, a], 0, START)).toBeNull();
  });
});
