import { GeoBuilder, MOVE, TEAM, TEAM_DARK, starShape } from '../geo';
import { CREAM, SKIN, WOOD, WOOD_DARK, face, feet, hand } from '../kit';

/** Balduin Backofen: runder Bäcker mit hoher Mütze, Schieber und einer Mutschel. */
export function balduin(b: GeoBuilder): void {
  const crust = '#d99a45';
  feet(b, 0.24, 0.2, WOOD_DARK, 0.08);
  for (const s of [1, -1]) b.tube(0.12, 0.13, 0.28, '#6b7488', { at: [s * 0.23, 0.3, 0] }, 7);
  b.lathe([[0, 0.34], [0.5, 0.4], [0.6, 0.68], [0.52, 1.0], [0.32, 1.24], [0, 1.3]], TEAM, {}, 14);
  // Weiße Schürze.
  b.ball(0.46, '#ffffff', { at: [0, 0.68, 0.19], scale: [0.95, 1.05, 0.95] }, 12, 8);
  b.ring(0.57, 0.05, TEAM_DARK, { at: [0, 0.86, 0], rot: [Math.PI / 2, 0, 0] }, 16, 4);
  b.ball(0.38, SKIN, { at: [0, 1.52, 0.03] }, 12, 8);
  face(b, 1.5, 0.38, 0.125, { z: 0.03, up: 0.12, spread: 0.4, mouth: false });
  // Schnauzbart.
  for (const s of [1, -1]) b.ball(0.11, '#8a5a32', { at: [s * 0.11, 1.38, 0.39], scale: [1.35, 0.55, 0.6], rot: [0, 0, s * -0.3] }, 7, 4);
  b.ball(0.075, '#ff9d8f', { at: [0, 1.46, 0.43] }, 7, 4);
  // Bäckermütze: Band und bauschiger Kopf.
  b.tube(0.33, 0.33, 0.26, '#ffffff', { at: [0, 1.9, -0.02] }, 14, true);
  b.ring(0.335, 0.035, TEAM, { at: [0, 1.83, -0.02], rot: [Math.PI / 2, 0, 0] }, 14, 4);
  b.ball(0.3, '#ffffff', { at: [0, 2.14, -0.03], scale: [1.25, 0.8, 1.2] }, 10, 6);
  for (const s of [1, -1]) b.ball(0.2, '#ffffff', { at: [s * 0.24, 2.12, -0.02] }, 8, 5);
  // Backschieber in der rechten Hand.
  b.moving(MOVE.tool, [-0.48, 1.05, 0], () => {
    hand(b, [-0.66, 0.82, 0.2], 0.13, SKIN);
    b.tube(0.04, 0.04, 1.3, WOOD, { at: [-0.68, 1.12, 0.14], rot: [-0.15, 0, 0.08] }, 6);
    b.box(0.34, 0.42, 0.05, CREAM, { at: [-0.73, 1.92, 0.0], rot: [-0.15, 0, 0.08] });
  });
  // Mutschel in der linken: der Stern mit acht Zacken.
  b.moving(MOVE.hand, [0.48, 1.05, 0], () => {
    hand(b, [0.64, 0.86, 0.26], 0.13, SKIN);
    b.slab(starShape(8, 0.3, 0.19), 0.12, crust, { at: [0.68, 1.1, 0.36], rot: [-0.45, 0, 0] }, 0.03);
    b.ball(0.11, '#f0c26c', { at: [0.68, 1.12, 0.42], scale: [1, 1, 0.6] }, 8, 5);
  });
}
