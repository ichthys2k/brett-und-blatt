import { describe, expect, it } from 'vitest';
import { figureClip } from '../src/player-figure-clips';

describe('Sitzen in 3D', () => {
  it('streckt die Oberschenkel und Arme nach vorn und lässt die Unterschenkel hängen', () => {
    const t = figureClip('sitzen')!.tracks;
    for (const bone of ['legL', 'legR', 'armL', 'armR'] as const) expect(t[bone]![0]!.rx!).toBeGreaterThan(0);
    for (const [ober, unter] of [['legL', 'shinL'], ['legR', 'shinR']] as const) expect(t[ober]![0]!.rx! + t[unter]![0]!.rx!).toBe(0);
  });
});
