import { GeoBuilder, MOVE, TEAM, TEAM_DARK, TEAM_LIGHT } from '../geo';
import { CREAM, GOLD, WOOD, WOOD_DARK, face, hand } from '../kit';

/** Kalle Kreisel: ein bunter Spielkreisel auf seiner Spitze, mit Griff als Haarschopf. */
export function kalle(b: GeoBuilder): void {
  const orange = '#e8743a';
  b.tube(0.02, 0.11, 0.2, '#c9ced8', { at: [0, 0.1, 0] }, 8);
  // Kegel nach unten, breiter Bauch in Streifen, flacher Deckel.
  b.lathe([[0, 0.16], [0.14, 0.24], [0.42, 0.55], [0.66, 0.86]], orange, {}, 16);
  b.tube(0.76, 0.66, 0.16, CREAM, { at: [0, 0.94, 0] }, 16, true);
  b.lathe([[0.76, 1.02], [0.8, 1.14], [0.72, 1.28]], TEAM, {}, 16);
  b.lathe([[0.72, 1.28], [0.52, 1.44], [0.24, 1.55], [0, 1.58]], orange, {}, 16);
  b.ring(0.8, 0.05, GOLD, { at: [0, 1.14, 0], rot: [Math.PI / 2, 0, 0] }, 18, 4);
  b.ring(0.45, 0.06, TEAM_LIGHT, { at: [0, 1.49, 0], rot: [Math.PI / 2, 0, 0] }, 14, 4);
  face(b, 1.1, 0.8, 0.17, { up: 0.06, spread: 0.33, cheeks: true, mouth: false });
  b.ring(0.13, 0.035, '#8a3b32', { at: [0, 0.92, 0.75], rot: [0.1, 0, Math.PI] }, 8, 3, Math.PI);
  // Griff zum Aufziehen.
  b.tube(0.09, 0.11, 0.34, WOOD, { at: [0, 1.72, 0] }, 8);
  b.ball(0.19, WOOD_DARK, { at: [0, 1.95, 0], scale: [1, 0.8, 1] }, 10, 6);
  // Bänder, die beim Drehen fliegen.
  b.moving(MOVE.soft, [0, 1.8, 0], () => {
    for (const s of [1, -1]) b.box(0.46, 0.05, 0.11, TEAM, { at: [s * 0.3, 1.8, -0.08], rot: [0, s * 0.45, s * -0.35] });
  });
  for (const [s, move] of [[-1, MOVE.tool], [1, MOVE.hand]] as const) {
    b.moving(move, [s * 0.74, 1.1, 0], () => {
      b.tube(0.07, 0.07, 0.3, CREAM, { at: [s * 0.88, 1.02, 0.08], rot: [-0.2, 0, s * 1.1] }, 6);
      hand(b, [s * 1.0, 0.95, 0.12], 0.14, TEAM_DARK);
    });
  }
}
