import { GeoBuilder, MOVE, TEAM, TEAM_DARK, TEAM_LIGHT, polyShape } from '../geo';
import { CREAM, GOLD, face } from '../kit';

/** Gretel Greif: junger Greif mit weißem Federkopf, goldenem Schnabel, großen Flügeln und Löwenschwanz. */
export function gretel(b: GeoBuilder): void {
  const fur = '#b58a4a';
  for (const s of [1, -1]) {
    b.moving(s > 0 ? MOVE.footL : MOVE.footR, [s * 0.22, 0.4, 0], () => {
      b.tube(0.08, 0.1, 0.36, fur, { at: [s * 0.22, 0.26, 0.08] }, 7);
      b.ball(0.13, GOLD, { at: [s * 0.22, 0.08, 0.14], scale: [0.9, 0.6, 1.3] }, 7, 4);
    });
  }
  b.ball(0.4, fur, { at: [0, 0.72, -0.06], scale: [0.95, 1, 1.15] }, 12, 8);
  b.ball(0.3, CREAM, { at: [0, 0.8, 0.22], scale: [1, 1.15, 0.8] }, 10, 7);
  b.ring(0.28, 0.06, TEAM, { at: [0, 1.07, 0.1], rot: [Math.PI / 2 - 0.25, 0, 0] }, 12, 5);
  b.ball(0.36, '#fdfaf2', { at: [0, 1.42, 0.1] }, 13, 9);
  face(b, 1.45, 0.36, 0.12, { z: 0.1, up: 0.14, mouth: false, cheeks: false });
  b.tube(0, 0.13, 0.3, GOLD, { at: [0, 1.32, 0.52], rot: [Math.PI / 2 + 0.25, 0, 0] }, 7);
  for (const [x, z, r] of [[0, -0.02, 0.09], [0.14, -0.1, 0.07], [-0.14, -0.1, 0.07]] as const) b.tube(0, r, 0.24, '#fdfaf2', { at: [x, 1.82, z], rot: [-0.45, 0, -x] }, 5);
  for (const s of [1, -1]) {
    b.moving(s > 0 ? MOVE.hand : MOVE.tool, [s * 0.3, 1.0, -0.1], () => {
      b.slab(polyShape([[0, 0], [s * 0.35, 0.42], [s * 0.75, 0.5], [s * 0.62, 0.22], [s * 0.66, 0.08], [s * 0.45, 0], [s * 0.45, -0.16], [s * 0.2, -0.18]]), 0.07, TEAM, { at: [s * 0.3, 0.9, -0.24], rot: [0, s * 0.25, 0] });
      b.slab(polyShape([[0, 0], [s * 0.3, 0.3], [s * 0.45, 0.14], [s * 0.3, -0.1]]), 0.04, TEAM_LIGHT, { at: [s * 0.34, 0.9, -0.19], rot: [0, s * 0.25, 0] });
    });
  }
  b.moving(MOVE.soft, [0, 0.65, -0.45], () => {
    b.tube(0.04, 0.05, 0.6, fur, { at: [0, 0.72, -0.72], rot: [-1.0, 0, 0] }, 6);
    b.ball(0.12, TEAM_DARK, { at: [0, 0.9, -0.98] }, 8, 6);
  });
}
