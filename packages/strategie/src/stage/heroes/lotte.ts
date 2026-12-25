import { GeoBuilder, MOVE, TEAM, TEAM_DARK, TEAM_LIGHT } from '../geo';
import { CREAM, GOLD, face, feet, hand, scarf } from '../kit';

/** Lotte Läufer: schlanke Schach-Läuferin mit hoher Mitra, schrägem Schlitz und langem Schal. */
export function lotte(b: GeoBuilder): void {
  const teal = '#2fb8b0';
  const dark = '#14766f';
  feet(b, 0.2, 0.17, dark, 0.12);
  for (const s of [1, -1]) b.tube(0.075, 0.09, 0.42, CREAM, { at: [s * 0.18, 0.36, 0] }, 7);
  b.lathe([[0, 0.48], [0.4, 0.5], [0.36, 0.62], [0.22, 0.86], [0.18, 1.14], [0.27, 1.24]], teal, {}, 12);
  b.ring(0.385, 0.045, CREAM, { at: [0, 0.55, 0], rot: [Math.PI / 2, 0, 0] }, 12, 4);
  // Schräge Schärpe: ihr Zeichen ist die Diagonale.
  b.box(0.11, 0.82, 0.06, TEAM, { at: [0, 0.89, 0.215], rot: [-0.09, 0, -0.7] });
  scarf(b, 1.24, 0.22, 0.11, 0.95, TEAM);
  b.ball(0.33, '#ffe2bd', { at: [0, 1.54, 0.02] }, 12, 8);
  face(b, 1.5, 0.33, 0.12, { z: 0.02, up: 0.08, spread: 0.43 });
  for (const s of [1, -1]) b.ball(0.13, '#e3a13c', { at: [s * 0.3, 1.5, -0.08], scale: [0.75, 1.5, 0.9] }, 7, 5);
  // Mitra mit schrägem Schlitz.
  b.lathe([[0.355, 0], [0.37, 0.09], [0.3, 0.34], [0.15, 0.58], [0, 0.68]], teal, { at: [0, 1.7, -0.03], rot: [-0.12, 0, 0] }, 12);
  b.ring(0.35, 0.05, TEAM, { at: [0, 1.72, -0.03], rot: [Math.PI / 2 - 0.12, 0, 0] }, 12, 4);
  b.box(0.07, 0.58, 0.26, CREAM, { at: [0.08, 2.08, 0.13], rot: [-0.45, 0, -0.6] });
  b.ball(0.1, GOLD, { at: [0, 2.42, -0.12] }, 7, 5);
  for (const [s, move] of [[-1, MOVE.tool], [1, MOVE.hand]] as const) {
    b.moving(move, [s * 0.24, 1.1, 0], () => {
      b.tube(0.065, 0.08, 0.34, teal, { at: [s * 0.34, 0.98, 0.04], rot: [-0.2, 0, s * 0.55] }, 6);
      hand(b, [s * 0.45, 0.82, 0.1], 0.1, CREAM);
    });
  }
  // Fahrtwind-Bänder hinten: Von oben sieht man, wohin sie gerannt ist.
  b.moving(MOVE.soft, [0, 0.7, -0.3], () => {
    for (const s of [1, -1]) b.box(0.1, 0.05, 0.56, s > 0 ? TEAM_LIGHT : TEAM_DARK, { at: [s * 0.22, 0.62, -0.55], rot: [-0.25, s * 0.25, 0] });
  });
}
