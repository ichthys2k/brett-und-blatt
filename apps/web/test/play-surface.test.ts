import { describe, expect, it } from 'vitest';
import { isPlaySurface } from '../src/lib/playSurface';

describe('Spielflächen ohne Textauswahl', () => {
  it('gilt für Partien und Welten', () => {
    expect(isPlaySurface({ name: 'play' })).toBe(true);
    expect(isPlaySurface({ name: 'world', worldId: 'mutschelbach' })).toBe(true);
    expect(isPlaySurface({ name: 'setup', gameId: 'uno', params: { autostart: '1' } })).toBe(true);
  });

  it('lässt gewöhnliche Seiten markierbar', () => {
    expect(isPlaySurface({ name: 'menu' })).toBe(false);
    expect(isPlaySurface({ name: 'privacy' })).toBe(false);
    expect(isPlaySurface({ name: 'setup', gameId: 'uno' })).toBe(false);
  });
});
