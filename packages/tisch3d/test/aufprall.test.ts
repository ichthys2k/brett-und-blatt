import { describe, expect, it } from 'vitest';
import { impactKindOf } from '../src/TableView';

describe('Aufprallart eines Spielsteins', () => {
  it('Scheiben und Damesteine sind Chips, Murmeln und flache Steine Stein, Figuren Holz', () => {
    expect(impactKindOf('disc')).toBe('chip');
    expect(impactKindOf('checker')).toBe('chip');
    expect(impactKindOf('stone')).toBe('stone');
    expect(impactKindOf('marble')).toBe('stone');
    for (const s of ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king', 'peg', 'cross', 'ring'] as const) expect(impactKindOf(s), s).toBe('wood');
  });
});
