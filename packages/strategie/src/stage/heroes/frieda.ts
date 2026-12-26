import { GeoBuilder, MOVE, TEAM, TEAM_LIGHT } from '../geo';
import { SKIN, STRAW, WOOD, WOOD_DARK, face, feet, hand, scarf } from '../kit';

/** Schäferin Frieda: Strohhut, weiter Kittel, Halstuch und Hirtenstab. */
export function frieda(b: GeoBuilder): void {
  const loden = '#7f9a4f';
  feet(b, 0.18, 0.16, WOOD_DARK, 0.08);
  b.lathe([[0, 0.14], [0.46, 0.16], [0.36, 0.5], [0.25, 0.9], [0.22, 1.14], [0, 1.2]], loden, {}, 14);
  b.ring(0.45, 0.05, '#f4ead2', { at: [0, 0.19, 0], rot: [Math.PI / 2, 0, 0] }, 14, 4);
  scarf(b, 1.14, 0.22, 0.09, 0.5, TEAM);
  b.ball(0.33, SKIN, { at: [0, 1.46, 0.02] }, 12, 8);
  face(b, 1.43, 0.33, 0.11, { z: 0.02, up: 0.08 });
  b.ball(0.33, '#c07a32', { at: [0, 1.48, -0.1], scale: [1.1, 1.05, 0.88] }, 10, 6);
  b.moving(MOVE.soft, [0, 1.35, -0.35], () => b.tube(0.09, 0.03, 0.55, '#c07a32', { at: [0, 1.15, -0.4], rot: [0.3, 0, 0] }, 7));
  b.lathe([[0, 0.04], [0.56, 0], [0.57, 0.05], [0.29, 0.1], [0.25, 0.28], [0, 0.33]], STRAW, { at: [0, 1.7, -0.02], rot: [-0.12, 0, 0] }, 16);
  b.tube(0.27, 0.29, 0.08, TEAM_LIGHT, { at: [0, 1.84, -0.03], rot: [-0.12, 0, 0] }, 14, true);
  b.moving(MOVE.tool, [-0.28, 1.0, 0], () => {
    hand(b, [-0.5, 0.86, 0.18], 0.1, SKIN);
    b.tube(0.04, 0.04, 1.75, WOOD, { at: [-0.52, 0.98, 0.2] }, 6);
    b.ring(0.17, 0.04, WOOD, { at: [-0.36, 1.85, 0.2] }, 8, 4, Math.PI * 1.2);
  });
  b.moving(MOVE.hand, [0.28, 1.0, 0], () => hand(b, [0.42, 0.86, 0.14], 0.1, SKIN));
}
