import { GeoBuilder, MOVE, TEAM, TEAM_DARK } from '../geo';
import { CREAM, SKIN, WOOD, WOOD_DARK, bobbleHat, face, feet, hand } from '../kit';

/** Meta Mühle: Müllerin mit mehliger Schürze, Bommelmütze und einem Mühlespiel als Schild. */
export function meta(b: GeoBuilder): void {
  const brown = '#8c5a3c';
  feet(b, 0.2, 0.17, WOOD_DARK, 0.08);
  b.lathe([[0, 0.14], [0.48, 0.18], [0.44, 0.55], [0.3, 0.95], [0.24, 1.15], [0, 1.2]], brown, {}, 14);
  b.box(0.42, 0.66, 0.06, CREAM, { at: [0, 0.6, 0.42], rot: [-0.2, 0, 0] });
  b.ring(0.27, 0.07, TEAM, { at: [0, 1.14, 0], rot: [Math.PI / 2, 0, 0] }, 12, 5);
  b.ball(0.34, SKIN, { at: [0, 1.47, 0.02] }, 12, 8);
  face(b, 1.44, 0.34, 0.11, { z: 0.02, up: 0.08 });
  b.ball(0.2, '#6d4a2c', { at: [0, 1.42, -0.3] }, 9, 6);
  bobbleHat(b, 1.63, 0.33);
  // Spielbrett der Mühle in der Hand.
  b.moving(MOVE.tool, [-0.28, 1.0, 0], () => {
    hand(b, [-0.5, 0.84, 0.2], 0.11, SKIN);
    b.box(0.5, 0.5, 0.05, WOOD, { at: [-0.62, 1.05, 0.28] });
    for (const s of [0.19, 0.09]) {
      for (const k of [-1, 1]) {
        b.box(s * 2, 0.022, 0.02, WOOD_DARK, { at: [-0.62, 1.05 + k * s, 0.31] });
        b.box(0.022, s * 2, 0.02, WOOD_DARK, { at: [-0.62 + k * s, 1.05, 0.31] });
      }
    }
    for (const [x, y] of [[-0.19, 0.19], [0, 0.19], [0.19, 0.19]] as const) b.ball(0.05, TEAM_DARK, { at: [-0.62 + x, 1.05 + y, 0.32] }, 6, 4);
  });
  b.moving(MOVE.hand, [0.28, 1.0, 0], () => hand(b, [0.44, 0.86, 0.16], 0.11, SKIN));
}
