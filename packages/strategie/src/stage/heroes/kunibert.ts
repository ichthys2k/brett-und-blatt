import { GeoBuilder, MOVE, TEAM, TEAM_LIGHT } from '../geo';
import { CREAM, GOLD, RED, SKIN, WOOD_DARK, chessBase, crown, face, feet, hand } from '../kit';

/** König Kunibert: der Schachkönig mit Krone, Kreuz, Rauschebart und Hermelinmantel. */
export function kunibert(b: GeoBuilder): void {
  feet(b, 0.2, 0.17, WOOD_DARK, 0.1);
  chessBase(b, 0.5, 0.1);
  b.lathe([[0.42, 0.28], [0.3, 0.56], [0.27, 0.98], [0.34, 1.12], [0, 1.16]], CREAM, {}, 14);
  b.moving(MOVE.soft, [0, 1.15, -0.2], () => b.lathe([[0.55, 0.22], [0.42, 0.7], [0.3, 1.15]], TEAM, { at: [0, 0, -0.1], scale: [1, 1, 0.85] }, 14));
  b.ring(0.3, 0.1, '#ffffff', { at: [0, 1.14, 0], rot: [Math.PI / 2, 0, 0] }, 14, 5);
  b.ball(0.34, SKIN, { at: [0, 1.47, 0.02] }, 12, 8);
  face(b, 1.47, 0.34, 0.11, { z: 0.02, up: 0.12, spread: 0.42, mouth: false });
  b.ball(0.24, '#d9d4cc', { at: [0, 1.28, 0.2], scale: [1.1, 0.9, 0.75] }, 9, 6);
  b.ball(0.07, RED, { at: [0, 1.43, 0.37] }, 6, 4);
  crown(b, 1.73, 0.27, 0.28, 6);
  b.box(0.07, 0.28, 0.07, GOLD, { at: [0, 2.15, 0] });
  b.box(0.2, 0.07, 0.07, GOLD, { at: [0, 2.19, 0] });
  b.moving(MOVE.tool, [-0.3, 1.0, 0], () => {
    hand(b, [-0.46, 0.86, 0.18], 0.11, SKIN);
    b.tube(0.035, 0.035, 0.85, GOLD, { at: [-0.48, 1.02, 0.2] }, 6);
    b.ball(0.11, TEAM_LIGHT, { at: [-0.48, 1.5, 0.2] }, 8, 6);
  });
  b.moving(MOVE.hand, [0.3, 1.0, 0], () => hand(b, [0.45, 0.86, 0.16], 0.11, SKIN));
}
