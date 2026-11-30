import { Rng } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { setup } from '../src/rules';
import { gameUi } from '../src/ui';

describe('Eins!: Musik je Kartenseite (#51)', () => {
  it('im Flip-Modus meldet die Oberfläche die aktive Seite, sonst nichts', () => {
    const flip = setup(2, Rng.fromSeed('musik'), { variant: 'flip' });
    expect(gameUi.musicVariant?.(flip)).toBe('light');
    expect(gameUi.musicVariant?.({ ...flip, activeSide: 'dark' })).toBe('dark');
    expect(gameUi.musicVariant?.(setup(2, Rng.fromSeed('musik')))).toBeNull();
  });
});
