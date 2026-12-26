import { GeoBuilder, MOVE, TEAM, TEAM_LIGHT, polyShape } from '../geo';
import { CREAM, GOLD, RED, SKIN, WOOD, WOOD_DARK, face, feet, hand } from '../kit';

/** Minna Minigolf: Schirmmütze, Ringelpulli und ein Schläger, der fast so groß ist wie sie. */
export function minna(b: GeoBuilder): void {
  const teal = '#2f9e8f';
  feet(b, 0.19, 0.16, '#ffffff', 0.08);
  for (const s of [1, -1]) b.tube(0.09, 0.09, 0.34, SKIN, { at: [s * 0.16, 0.32, 0] }, 7);
  b.lathe([[0, 0.46], [0.46, 0.5], [0.3, 0.76]], CREAM, {}, 14);
  b.lathe([[0.31, 0.72], [0.3, 0.92], [0.25, 1.14], [0, 1.18]], teal, {}, 14);
  for (const y of [0.82, 0.98]) b.ring(0.31, 0.04, TEAM, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0] }, 14, 4);
  b.ball(0.35, SKIN, { at: [0, 1.48, 0.02] }, 12, 8);
  face(b, 1.45, 0.35, 0.115, { z: 0.02, up: 0.08 });
  b.ball(0.33, '#c96a2b', { at: [0, 1.52, -0.1] }, 10, 7);
  b.moving(MOVE.soft, [0, 1.6, -0.35], () => b.ball(0.17, '#c96a2b', { at: [0, 1.45, -0.45], scale: [0.8, 1.6, 0.8], rot: [0.5, 0, 0] }, 7, 5));
  b.dome(0.37, TEAM, { at: [0, 1.67, -0.01], scale: [1, 0.75, 1] }, 12, 4);
  b.box(0.44, 0.05, 0.32, TEAM_LIGHT, { at: [0, 1.68, 0.42], rot: [0.15, 0, 0] });
  b.moving(MOVE.tool, [-0.3, 1.0, 0], () => {
    hand(b, [-0.46, 0.86, 0.22], 0.11, SKIN);
    b.tube(0.035, 0.035, 1.2, '#c9ced8', { at: [-0.54, 0.68, 0.26], rot: [0, 0, -0.14] }, 6);
    b.tube(0.05, 0.05, 0.22, WOOD_DARK, { at: [-0.47, 1.19, 0.26], rot: [0, 0, -0.14] }, 6);
    b.box(0.3, 0.13, 0.14, RED, { at: [-0.7, 0.1, 0.3] });
  });
  b.moving(MOVE.hand, [0.3, 1.0, 0], () => {
    hand(b, [0.45, 0.86, 0.18], 0.11, SKIN);
    b.ball(0.13, '#ffffff', { at: [0.47, 1.02, 0.24] }, 10, 7);
  });
}

/** Kleine Rampe mit Pfeil in Laufrichtung (+z). */
export function rampe(b: GeoBuilder): void {
  b.slab(polyShape([[-0.65, 0.02], [0.65, 0.02], [0.65, 0.6]]), 1.0, WOOD, { rot: [0, -Math.PI / 2, 0] });
  for (const x of [-0.5, 0.5]) b.box(0.08, 0.08, 1.4, TEAM, { at: [x, 0.33, 0], rot: [-0.43, 0, 0] });
  for (const [z, w] of [[-0.3, 0.5], [0.0, 0.34], [0.28, 0.18]] as const) b.box(w, 0.04, 0.16, GOLD, { at: [0, 0.33 + z * 0.45, z], rot: [-0.43, 0, 0] });
}
