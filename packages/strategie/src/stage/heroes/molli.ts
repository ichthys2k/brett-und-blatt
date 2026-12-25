import { GeoBuilder, MOVE, TEAM, TEAM_DARK } from '../geo';
import { CREAM, GOLD, INK, WOOD_DARK, face, feet, hand, scarf } from '../kit';

/** Molli Maulwurf: rundes Fell, rosa Nase, große Grabeschaufeln und ein Grubenhelm in Teamfarbe. */
export function molli(b: GeoBuilder): void {
  const fur = '#6b5b73';
  const belly = '#b7a6bd';
  const pink = '#ff9fb0';
  feet(b, 0.24, 0.18, pink, 0.1);
  b.lathe([[0, 0.14], [0.52, 0.2], [0.58, 0.55], [0.46, 0.95], [0.3, 1.2], [0, 1.28]], fur, {}, 14);
  b.ball(0.36, belly, { at: [0, 0.6, 0.27], scale: [1, 1.2, 0.75] }, 10, 7);
  scarf(b, 1.18, 0.33, 0.1, 0.55, TEAM);
  b.ball(0.4, fur, { at: [0, 1.5, 0] }, 12, 8);
  // Lange Schnauze mit rosa Nase und Barthaaren.
  b.tube(0.1, 0.24, 0.3, belly, { at: [0, 1.4, 0.44], rot: [Math.PI / 2, 0, 0] }, 10);
  b.ball(0.12, pink, { at: [0, 1.41, 0.62] }, 8, 6);
  for (const s of [1, -1]) for (const y of [1.36, 1.44]) b.box(0.26, 0.015, 0.015, CREAM, { at: [s * 0.24, y, 0.5], rot: [0, -s * 0.35, s * (y - 1.4)] });
  face(b, 1.56, 0.4, 0.075, { up: 0.18, spread: 0.38, mouth: false, cheeks: false });
  b.box(0.13, 0.1, 0.03, '#ffffff', { at: [0, 1.27, 0.48] });
  // Helm mit Lampe.
  b.dome(0.41, TEAM, { at: [0, 1.66, -0.02], scale: [1, 0.85, 1] }, 12, 4);
  b.ring(0.43, 0.05, TEAM_DARK, { at: [0, 1.67, -0.02], rot: [Math.PI / 2, 0, 0] }, 14, 4);
  b.tube(0.12, 0.1, 0.12, INK, { at: [0, 1.8, 0.35], rot: [Math.PI / 2, 0, 0] }, 8);
  b.ball(0.09, GOLD, { at: [0, 1.8, 0.42] }, 8, 5);
  for (const [s, move] of [[-1, MOVE.tool], [1, MOVE.hand]] as const) {
    b.moving(move, [s * 0.45, 1.0, 0], () => {
      b.tube(0.1, 0.12, 0.3, fur, { at: [s * 0.55, 0.92, 0.12], rot: [-0.4, 0, s * 0.7] }, 7);
      hand(b, [s * 0.68, 0.78, 0.24], 0.17, pink);
      for (const k of [-0.09, 0, 0.09]) b.tube(0, 0.04, 0.16, WOOD_DARK, { at: [s * 0.68 + k, 0.66, 0.34], rot: [Math.PI - 0.7, 0, 0] }, 4);
    });
  }
}
