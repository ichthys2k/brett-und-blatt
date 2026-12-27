import { describe, expect, it } from 'vitest';
import { istMauerFarbe } from '../src/KenneyMerged';

/** Wie in den Netzen: sRGB 0..255 nach linear. */
const linear = (r: number, g: number, b: number) => [r, g, b].map((c) => (c / 255) ** 2.2) as [number, number, number];

describe('Kalksteinmauerwerk', () => {
  it('nimmt Wandfarben und lässt Dächer, Fahnen und Dunkles in Ruhe', () => {
    for (const wand of [[176, 116, 80], [205, 185, 150], [125, 135, 170], [200, 200, 205]] as const) expect(istMauerFarbe(...linear(wand[0], wand[1], wand[2])), String(wand)).toBe(true);
    for (const anderes of [[215, 60, 75], [70, 90, 180], [70, 170, 90], [50, 40, 40]] as const) expect(istMauerFarbe(...linear(anderes[0], anderes[1], anderes[2])), String(anderes)).toBe(false);
  });
});
