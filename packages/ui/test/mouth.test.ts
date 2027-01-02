import { describe, expect, it } from 'vitest';
import { MOUTH_FPS, mouthTrack, visemes } from '../src/stammtisch/mouth';

const rate = 3000;
/** `secs` Sekunden Ton bzw. Stille. */
const part = (secs: number, level: number) => Array.from({ length: secs * rate }, (_, i) => level * Math.sin(i));

describe('Mundbewegung', () => {
  it('liest Mundformen aus dem Satz und lässt Gesten in Sternchen weg', () => {
    expect(visemes('*lacht* Mama').map((v) => v.shape)).toEqual([0, 2, 0, 2]);
    expect(visemes('Uhu fein').map((v) => v.shape)).toEqual([3, 3, 5, 2, 4, 1]);
  });

  it('hält den Mund in Pausen zu und bewegt ihn beim Ton', () => {
    const track = mouthTrack('Hallo, aha', [...part(1, 0.8), ...part(1, 0), ...part(1, 0.8)], rate);
    expect(track.length).toBe(3 * MOUTH_FPS);
    expect(track.slice(MOUTH_FPS, 2 * MOUTH_FPS).every((v) => v === 0)).toBe(true);
    expect(track.slice(0, MOUTH_FPS).some((v) => v === 2)).toBe(true);
    expect(track.slice(2 * MOUTH_FPS).some((v) => v > 0)).toBe(true);
  });

  it('bleibt bei Stille geschlossen', () => {
    expect(mouthTrack('Nichts', part(1, 0), rate).every((v) => v === 0)).toBe(true);
  });
});
