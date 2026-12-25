import { GeoBuilder, MOVE, TEAM, TEAM_DARK } from '../geo';
import { CREAM, GOLD, WOOD, face, feet, hand } from '../kit';

/** Klara Klingel: eine goldene Handglocke mit Holzgriff und einem Kranz aus fünf Früchten. */
export function klara(b: GeoBuilder): void {
  const berry = '#c9409a';
  feet(b, 0.2, 0.16, berry, 0.1);
  for (const s of [1, -1]) b.tube(0.08, 0.09, 0.26, CREAM, { at: [s * 0.2, 0.28, 0] }, 7);
  b.lathe([[0, 0.34], [0.66, 0.36], [0.68, 0.46], [0.55, 0.58], [0.45, 0.9], [0.4, 1.2], [0.26, 1.4], [0, 1.45]], GOLD, {}, 16);
  b.ring(0.66, 0.065, TEAM, { at: [0, 0.45, 0], rot: [Math.PI / 2, 0, 0] }, 18, 4);
  b.ring(0.43, 0.045, TEAM, { at: [0, 1.14, 0], rot: [Math.PI / 2, 0, 0] }, 16, 4);
  b.moving(MOVE.soft, [0, 0.5, 0], () => b.ball(0.14, '#c98d12', { at: [0, 0.27, -0.06] }, 8, 5));
  face(b, 0.87, 0.47, 0.145, { up: 0.06, spread: 0.36 });
  // Holzgriff mit Schleife.
  b.tube(0.1, 0.13, 0.5, WOOD, { at: [0, 1.7, 0] }, 8);
  b.ball(0.16, WOOD, { at: [0, 2.0, 0] }, 9, 6);
  for (const s of [1, -1]) b.tube(0.04, 0.13, 0.26, berry, { at: [s * 0.16, 1.53, 0.05], rot: [0, 0, (s * Math.PI) / 2] }, 7);
  b.ball(0.085, TEAM_DARK, { at: [0, 1.53, 0.1] }, 7, 5);
  // Fünf Früchte im Kranz: Erdbeere, Banane, Pflaume, Zitrone, Kiwi.
  const fruits = ['#e2434f', '#ffd93d', '#7b4fb0', '#f7f05a', '#8cc63f'];
  for (const [i, color] of fruits.entries()) {
    const a = (i / fruits.length) * Math.PI * 2 + Math.PI / 5;
    const banana = i === 1;
    b.ball(0.13, color, { at: [Math.sin(a) * 0.47, 1.3, Math.cos(a) * 0.47], scale: banana ? [1.5, 0.6, 0.6] : [1, 1.1, 1], rot: [0, a, banana ? 0.5 : 0] }, 8, 5);
    b.ball(0.05, '#4f9a3c', { at: [Math.sin(a) * 0.47, 1.45, Math.cos(a) * 0.47], scale: [1.4, 0.5, 1] }, 5, 3);
  }
  for (const [s, move] of [[-1, MOVE.tool], [1, MOVE.hand]] as const) {
    b.moving(move, [s * 0.48, 0.95, 0], () => {
      b.tube(0.06, 0.07, 0.34, GOLD, { at: [s * 0.62, 0.85, 0.08], rot: [-0.25, 0, s * 0.8] }, 6);
      hand(b, [s * 0.76, 0.73, 0.13], 0.11, CREAM);
    });
  }
}
