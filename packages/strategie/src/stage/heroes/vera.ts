import { GeoBuilder, MOVE, TEAM, roundRect } from '../geo';
import { CREAM, INK, SKIN, face, feet, hand } from '../kit';

const FOUR = ['#e0483e', '#f4c531', '#4caf50', '#3b82c4'] as const;

/** Vera Vierfarb: Spielerin im Mantel aus vier Farben mit einem großen Fächer aus Farbkarten. */
export function vera(b: GeoBuilder): void {
  feet(b, 0.19, 0.16, INK, 0.08);
  b.lathe([[0, 0.14], [0.46, 0.2], [0.38, 0.48]], FOUR[0], {}, 12);
  b.lathe([[0.38, 0.46], [0.31, 0.72]], FOUR[1], {}, 12);
  b.lathe([[0.31, 0.7], [0.27, 0.94]], FOUR[2], {}, 14);
  b.lathe([[0.27, 0.92], [0.24, 1.14], [0, 1.18]], FOUR[3], {}, 14);
  b.ring(0.27, 0.06, TEAM, { at: [0, 1.14, 0], rot: [Math.PI / 2, 0, 0] }, 12, 5);
  b.ball(0.34, SKIN, { at: [0, 1.47, 0.02] }, 12, 8);
  face(b, 1.44, 0.34, 0.11, { z: 0.02, up: 0.08 });
  b.ball(0.35, '#4a2f5c', { at: [0, 1.54, -0.09] }, 12, 8);
  for (const s of [1, -1]) b.ball(0.14, '#4a2f5c', { at: [s * 0.31, 1.35, -0.1], scale: [0.8, 1.4, 0.9] }, 7, 5);
  // Stirnband in Teamfarbe mit vier Punkten.
  b.ring(0.3, 0.055, TEAM, { at: [0, 1.72, -0.02], rot: [Math.PI / 2 - 0.2, 0, 0] }, 12, 4);
  FOUR.forEach((c, i) => b.ball(0.055, c, { at: [(i - 1.5) * 0.11, 1.8, 0.24 - Math.abs(i - 1.5) * 0.04] }, 6, 4));
  b.moving(MOVE.tool, [-0.28, 1.0, 0], () => {
    hand(b, [-0.44, 0.86, 0.22], 0.11, SKIN);
    FOUR.forEach((c, i) => {
      const a = (i - 1.5) * 0.36;
      b.slab(roundRect(0.22, 0.36, 0.035), 0.03, CREAM, { at: [-0.48 - Math.sin(a) * 0.26, 0.9 + Math.cos(a) * 0.26, 0.25 + i * 0.03], rot: [0, 0, a] });
      b.slab(roundRect(0.16, 0.29, 0.025), 0.05, c, { at: [-0.48 - Math.sin(a) * 0.26, 0.9 + Math.cos(a) * 0.26, 0.25 + i * 0.03], rot: [0, 0, a] });
    });
  });
  b.moving(MOVE.hand, [0.28, 1.0, 0], () => hand(b, [0.42, 0.86, 0.18], 0.11, SKIN));
}
