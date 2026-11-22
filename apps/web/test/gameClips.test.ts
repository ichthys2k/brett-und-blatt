import { describe, expect, it } from 'vitest';
import { clipOf } from '../src/lib/gameShots';

describe('Micro-Trailer (#720)', () => {
  it('nimmt den Clip im Farbmodus des Geräts, sonst den anderen', () => {
    const index = { clips: { skat: ['hell', 'dunkel'], uno: ['hell'] } };
    expect(clipOf(index, 'skat', true)).toMatch(/bildschirmfotos\/skat\/clip-dunkel\.webm$/);
    expect(clipOf(index, 'skat', false)).toMatch(/clip-hell\.webm$/);
    expect(clipOf(index, 'uno', true)).toMatch(/uno\/clip-hell\.webm$/);
  });

  it('ohne Clip oder Liste: null', () => {
    expect(clipOf(null, 'skat', false)).toBeNull();
    expect(clipOf({ clips: {} }, 'skat', false)).toBeNull();
    expect(clipOf({ spiele: { skat: ['tv-hell'] } }, 'skat', false)).toBeNull();
  });
});
