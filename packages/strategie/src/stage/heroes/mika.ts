import { GeoBuilder, MOVE, TEAM, TEAM_DARK, TEAM_LIGHT } from '../geo';
import { CREAM, GOLD, INK, RED, SKIN, WOOD, face, feet, hand } from '../kit';

const stick = '#f0d9a0';

/** Mika Mikado: ruhiger Blick, Haarknoten mit zwei Stäbchen und ein Köcher voller Mikado. */
export function mika(b: GeoBuilder): void {
  const red = '#b8433f';
  feet(b, 0.19, 0.16, INK, 0.08);
  b.lathe([[0, 0.14], [0.45, 0.18], [0.36, 0.6], [0.27, 0.95], [0.24, 1.14], [0, 1.2]], red, {}, 14);
  b.ring(0.3, 0.07, TEAM, { at: [0, 0.86, 0], rot: [Math.PI / 2, 0, 0] }, 14, 5);
  b.ring(0.26, 0.06, CREAM, { at: [0, 1.15, 0], rot: [Math.PI / 2, 0, 0] }, 12, 5);
  b.ball(0.34, SKIN, { at: [0, 1.47, 0.02] }, 12, 8);
  face(b, 1.44, 0.34, 0.11, { z: 0.02, up: 0.08 });
  b.ball(0.33, INK, { at: [0, 1.56, -0.08] }, 10, 7);
  b.ball(0.17, INK, { at: [0, 1.9, -0.08] }, 9, 6);
  b.ring(0.14, 0.04, TEAM_LIGHT, { at: [0, 1.8, -0.08], rot: [Math.PI / 2, 0, 0] }, 10, 4);
  for (const s of [1, -1]) {
    b.tube(0.02, 0.02, 0.62, stick, { at: [0, 1.93, -0.08], rot: [0, 0, s * 0.9] }, 4);
    b.ball(0.035, RED, { at: [-s * 0.24, 2.12, -0.08] }, 5, 3);
  }
  // Köcher auf dem Rücken.
  b.tube(0.18, 0.15, 0.55, TEAM_DARK, { at: [0.12, 1.0, -0.38], rot: [0.2, 0, -0.3] }, 8);
  for (const [x, z, c] of [[0.24, -0.42, RED], [0.3, -0.45, GOLD], [0.18, -0.48, TEAM], [0.27, -0.38, RED]] as const) {
    b.tube(0.018, 0.018, 0.5, stick, { at: [x, 1.45, z], rot: [0.2, 0, -0.3] }, 4);
    b.tube(0.022, 0.022, 0.1, c, { at: [x + 0.07, 1.66, z + 0.045], rot: [0.2, 0, -0.3] }, 4);
  }
  b.moving(MOVE.tool, [-0.28, 1.0, 0], () => {
    hand(b, [-0.44, 0.88, 0.22], 0.11, SKIN);
    b.tube(0.02, 0.02, 0.9, stick, { at: [-0.46, 1.0, 0.34], rot: [1.0, 0, 0] }, 4);
    for (const z of [-0.33, 0.33]) b.tube(0.026, 0.026, 0.12, TEAM, { at: [-0.46, 1.0 + z * 0.54, 0.34 + z * 0.84], rot: [1.0, 0, 0] }, 4);
  });
  b.moving(MOVE.hand, [0.28, 1.0, 0], () => hand(b, [0.42, 0.86, 0.18], 0.11, SKIN));
  b.box(0.3, 0.1, 0.05, WOOD, { at: [0, 0.72, 0.36] });
}

/** Ein Mikadostäbchen am Boden, in Blickrichtung. */
export function stab(b: GeoBuilder): void {
  b.tube(0.045, 0.045, 1.0, stick, { at: [0, 0.14, 0], rot: [Math.PI / 2, 0, 0] }, 6);
  for (const s of [1, -1]) {
    b.tube(0, 0.045, 0.2, stick, { at: [0, 0.14, s * 0.6], rot: [(s * Math.PI) / 2, 0, 0] }, 6);
    b.tube(0.058, 0.058, 0.13, TEAM, { at: [0, 0.14, s * 0.36], rot: [Math.PI / 2, 0, 0] }, 6);
  }
  b.tube(0.058, 0.058, 0.08, RED, { at: [0, 0.14, 0], rot: [Math.PI / 2, 0, 0] }, 6);
}
