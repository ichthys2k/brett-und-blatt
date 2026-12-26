import { GeoBuilder, MOVE, TEAM, TEAM_DARK } from '../geo';
import { CREAM, SKIN, WOOD_DARK, bobbleHat, face, feet, hand } from '../kit';

/** Zenzi Zurück: Mädchen im roten Kittel mit Zöpfen, in der Hand ein großer Würfel mit der Sechs, am Rücken ein Spielkegel. */
export function zenzi(b: GeoBuilder): void {
  const red = '#d84a3a';
  feet(b, 0.19, 0.16, WOOD_DARK, 0.07);
  b.lathe([[0, 0.14], [0.46, 0.2], [0.3, 0.7], [0.24, 1.1], [0, 1.18]], red, {}, 14);
  b.ring(0.3, 0.06, TEAM, { at: [0, 0.78, 0], rot: [Math.PI / 2, 0, 0] }, 14, 4);
  b.ball(0.34, SKIN, { at: [0, 1.46, 0.02] }, 12, 8);
  face(b, 1.43, 0.34, 0.11, { z: 0.02, up: 0.08 });
  for (const s of [1, -1]) {
    b.ball(0.13, '#8a5530', { at: [s * 0.36, 1.38, -0.06] }, 8, 6);
    b.ball(0.1, '#8a5530', { at: [s * 0.45, 1.2, -0.04] }, 7, 5);
    b.ball(0.06, TEAM, { at: [s * 0.49, 1.09, -0.03] }, 6, 4);
  }
  bobbleHat(b, 1.62, 0.33);
  // Spielkegel auf dem Rücken.
  b.tube(0.08, 0.19, 0.5, TEAM_DARK, { at: [0, 1.0, -0.38], rot: [-0.15, 0, 0] }, 10);
  b.ball(0.14, TEAM_DARK, { at: [0, 1.32, -0.43] }, 8, 6);
  b.moving(MOVE.tool, [-0.28, 1.0, 0], () => {
    hand(b, [-0.46, 0.84, 0.2], 0.11, SKIN);
    b.box(0.34, 0.34, 0.34, CREAM, { at: [-0.56, 1.02, 0.28] });
    for (const [x, y] of [[-0.08, 0.09], [-0.08, 0], [-0.08, -0.09], [0.08, 0.09], [0.08, 0], [0.08, -0.09]] as const) b.ball(0.035, red, { at: [-0.56 + x, 1.02 + y, 0.45] }, 5, 3);
    b.ball(0.05, red, { at: [-0.56, 1.2, 0.28] }, 5, 3);
  });
  b.moving(MOVE.hand, [0.28, 1.0, 0], () => hand(b, [0.42, 0.86, 0.16], 0.11, SKIN));
}
