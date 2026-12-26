import { GeoBuilder, MOVE, TEAM, TEAM_DARK, polyShape } from '../geo';
import { CREAM, GOLD, INK, face } from '../kit';

/** Funkel: rundlicher kleiner Drache mit Bauchschuppen, Flügelchen, Hörnchen und einem Stück Eierschale auf dem Kopf. */
export function funkel(b: GeoBuilder): void {
  const skin = '#e2663b';
  const belly = '#ffd9a0';
  // Getaute Pfütze unter ihm.
  b.tube(0.6, 0.6, 0.03, '#a9dcf5', { at: [0, 0.02, 0] }, 14);
  for (const s of [1, -1]) b.moving(s > 0 ? MOVE.footL : MOVE.footR, [s * 0.24, 0.3, 0], () => b.ball(0.18, skin, { at: [s * 0.24, 0.14, 0.12], scale: [0.9, 0.7, 1.3] }, 8, 5));
  b.ball(0.42, skin, { at: [0, 0.62, 0], scale: [1, 1.15, 0.95] }, 14, 9);
  b.ball(0.3, belly, { at: [0, 0.57, 0.2], scale: [1, 1.2, 0.75] }, 10, 7);
  b.ball(0.4, skin, { at: [0, 1.32, 0.04] }, 13, 9);
  b.ball(0.2, belly, { at: [0, 1.2, 0.34], scale: [1.2, 0.8, 1] }, 9, 6);
  face(b, 1.36, 0.4, 0.125, { z: 0.04, up: 0.16, mouth: false });
  for (const s of [1, -1]) {
    b.ball(0.035, INK, { at: [s * 0.08, 1.24, 0.53] }, 5, 3);
    b.tube(0, 0.08, 0.28, GOLD, { at: [s * 0.24, 1.7, -0.08], rot: [-0.3, 0, -s * 0.35] }, 6);
    b.moving(MOVE.soft, [s * 0.3, 0.95, -0.25], () => b.slab(polyShape([[0, 0], [s * 0.55, 0.35], [s * 0.45, -0.02], [s * 0.3, 0.06], [s * 0.16, -0.14]]), 0.05, TEAM, { at: [s * 0.28, 0.82, -0.34] }));
  }
  // Eierschale als Mützchen.
  b.dome(0.24, CREAM, { at: [0.04, 1.68, 0.02], rot: [0, 0, -0.2], scale: [1, 0.75, 1] }, 10, 3);
  for (const [y, z, r] of [[0.95, -0.38, 0.11], [0.7, -0.44, 0.1], [0.45, -0.46, 0.09]] as const) b.tube(0, r, 0.2, TEAM_DARK, { at: [0, y, z], rot: [-1.2, 0, 0] }, 5);
  b.moving(MOVE.soft, [0, 0.35, -0.35], () => {
    b.tube(0.06, 0.18, 0.6, skin, { at: [0, 0.26, -0.6], rot: [-1.35, 0, 0] }, 8);
    b.tube(0, 0.12, 0.2, TEAM, { at: [0, 0.34, -0.96], rot: [-1.3, 0, 0] }, 5);
  });
  for (const [s, move] of [[-1, MOVE.tool], [1, MOVE.hand]] as const) b.moving(move, [s * 0.34, 0.85, 0], () => b.ball(0.12, skin, { at: [s * 0.45, 0.72, 0.18] }, 7, 5));
}
