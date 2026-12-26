import { GeoBuilder, MOVE, TEAM, TEAM_DARK, roundRect, type Vec3 } from '../geo';
import { BLUSH, CREAM, INK, SKIN, face, feet, hand } from '../kit';

/** Augen eines Dominosteins als flache Punkte auf der Vorderseite. */
export function pips(b: GeoBuilder, spots: readonly (readonly [number, number])[], z: number, r: number): void {
  for (const [x, y] of spots) b.tube(r, r, 0.02, INK, { at: [x, y, z] as Vec3, rot: [Math.PI / 2, 0, 0] }, 7);
}

/** Dora Domino: ein Dominostein mit Gesicht, Zöpfen und großer Schleife. */
export function dora(b: GeoBuilder): void {
  feet(b, 0.19, 0.16, '#3f5d9e', 0.06);
  for (const s of [1, -1]) b.tube(0.08, 0.08, 0.3, '#3f5d9e', { at: [s * 0.19, 0.3, 0] }, 7);
  b.slab(roundRect(0.82, 1.32, 0.13), 0.3, CREAM, { at: [0, 1.08, 0] }, 0.04, 3);
  b.box(0.7, 0.05, 0.34, TEAM, { at: [0, 0.98, 0] });
  pips(b, [[-0.2, 0.62], [0.2, 0.62], [0, 0.75], [-0.2, 0.86], [0.2, 0.86]], 0.19, 0.06);
  for (const s of [1, -1]) {
    b.eye([s * 0.17, 1.38, 0.2], 0.12, [-0.05, 0, 0], [-0.1 * s, 0.02, 0]);
    b.ball(0.07, BLUSH, { at: [s * 0.3, 1.21, 0.19], scale: [1, 0.7, 0.3] }, 6, 3);
    b.moving(MOVE.soft, [s * 0.42, 1.55, 0], () => b.tube(0.1, 0.03, 0.5, '#7a3b1e', { at: [s * 0.5, 1.36, -0.02], rot: [0, 0, s * 0.45] }, 7));
    b.tube(0.04, 0.17, 0.28, TEAM_DARK, { at: [s * 0.17, 1.83, 0], rot: [0, 0, (s * Math.PI) / 2], scale: [1, 1, 0.7] }, 8);
  }
  b.ball(0.09, TEAM, { at: [0, 1.83, 0] }, 7, 5);
  b.ring(0.09, 0.025, '#8a3b32', { at: [0, 1.21, 0.2], rot: [0, 0, Math.PI] }, 8, 3, Math.PI);
  for (const [s, move] of [[-1, MOVE.tool], [1, MOVE.hand]] as const) {
    b.moving(move, [s * 0.42, 1.05, 0], () => {
      b.tube(0.06, 0.06, 0.32, CREAM, { at: [s * 0.52, 0.95, 0.08], rot: [-0.3, 0, s * 0.7] }, 6);
      hand(b, [s * 0.63, 0.83, 0.16], 0.1, SKIN);
    });
  }
}
