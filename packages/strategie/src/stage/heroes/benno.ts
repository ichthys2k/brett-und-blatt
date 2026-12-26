import { GeoBuilder, MOVE, TEAM, TEAM_DARK, TEAM_LIGHT, roundRect } from '../geo';
import { CREAM, GOLD, RED, SKIN, WOOD, WOOD_DARK, face, feet, hand } from '../kit';

/** Benno Bauklotz: Latzhose, Bauhelm, unterm Arm ein bunter Klotz. */
export function benno(b: GeoBuilder): void {
  const yellow = '#d9a036';
  feet(b, 0.2, 0.18, WOOD_DARK, 0.08);
  for (const s of [1, -1]) b.tube(0.13, 0.14, 0.34, '#3f6db0', { at: [s * 0.18, 0.34, 0] }, 8);
  b.lathe([[0, 0.45], [0.38, 0.5], [0.42, 0.82], [0.32, 1.12], [0, 1.2]], '#3f6db0', {}, 14);
  b.lathe([[0.36, 0.95], [0.31, 1.14], [0.2, 1.22]], TEAM, {}, 14);
  for (const s of [1, -1]) {
    b.box(0.08, 0.34, 0.05, yellow, { at: [s * 0.17, 1.02, 0.33], rot: [-0.25, 0, 0] });
    b.ball(0.055, GOLD, { at: [s * 0.17, 0.9, 0.39] }, 6, 4);
  }
  b.ball(0.35, SKIN, { at: [0, 1.5, 0.02] }, 12, 8);
  face(b, 1.47, 0.35, 0.115, { z: 0.02, up: 0.08 });
  b.ball(0.2, '#8a5a2c', { at: [0, 1.47, -0.24] }, 9, 6);
  b.dome(0.38, yellow, { at: [0, 1.65, 0], scale: [1, 0.9, 1] }, 12, 4);
  b.ring(0.41, 0.05, yellow, { at: [0, 1.66, 0], rot: [Math.PI / 2, 0, 0] }, 14, 4);
  b.box(0.12, 0.08, 0.6, TEAM, { at: [0, 1.99, 0] });
  b.moving(MOVE.tool, [-0.32, 1.05, 0], () => {
    hand(b, [-0.5, 0.88, 0.2], 0.11, SKIN);
    b.slab(roundRect(0.36, 0.36, 0.04), 0.36, RED, { at: [-0.62, 1.04, 0.22], rot: [0, 0.3, 0] }, 0.02, 2);
    b.tube(0.09, 0.09, 0.08, CREAM, { at: [-0.62, 1.26, 0.22] }, 8);
  });
  b.moving(MOVE.hand, [0.32, 1.05, 0], () => hand(b, [0.5, 0.88, 0.16], 0.11, SKIN));
}

function block(b: GeoBuilder, x: number, y: number, z: number, s: number, paint: string | { team: number }, yaw: number): void {
  b.slab(roundRect(s, s, s * 0.1), s, paint, { at: [x, y, z], rot: [0, yaw, 0] }, 0.02, 2);
}

/** Benno oben auf seinem Klötzeturm. */
export function bennoturm(b: GeoBuilder): void {
  block(b, -0.24, 0.24, 0, 0.44, TEAM, 0.15);
  block(b, 0.24, 0.24, 0.02, 0.44, WOOD, -0.1);
  block(b, 0.02, 0.69, 0, 0.44, '#d9a036', 0.4);
  block(b, 0, 1.13, 0, 0.42, TEAM_DARK, -0.2);
  b.tube(0.42, 0.34, 0.08, TEAM_LIGHT, { at: [0, 1.39, 0] }, 10);
  b.group({ at: [0, 1.42, 0], scale: 0.74 }, () => benno(b));
}

/** Einzelner Bauklotz der Klotzrutsche. */
export function klotz(b: GeoBuilder): void {
  block(b, 0, 0.27, 0, 0.5, TEAM, 0.3);
  b.tube(0.12, 0.12, 0.1, CREAM, { at: [0, 0.57, 0] }, 8);
}

/** Schneeburg: ein niedriger Ring aus Schneeziegeln mit Fahnen; innen bleibt Platz. */
export function schneeburg(b: GeoBuilder): void {
  for (let i = 0; i < 18; i += 1) {
    const a = (i / 18) * Math.PI * 2;
    // Zwei Eingänge: vorn und hinten.
    if (i === 0 || i === 9) continue;
    b.box(0.9, i % 2 ? 0.42 : 0.6, 0.34, '#eef6ff', { at: [Math.sin(a) * 3.05, i % 2 ? 0.21 : 0.3, Math.cos(a) * 3.05], rot: [0, a, 0] });
  }
  for (const a of [Math.PI / 4, -Math.PI / 4, (3 * Math.PI) / 4, (-3 * Math.PI) / 4]) {
    const [x, z] = [Math.sin(a) * 3.05, Math.cos(a) * 3.05];
    b.tube(0.3, 0.36, 0.85, '#f7fbff', { at: [x, 0.42, z] }, 8);
    b.tube(0.03, 0.03, 0.5, WOOD, { at: [x, 1.05, z] }, 4);
    b.box(0.36, 0.2, 0.03, TEAM, { at: [x + 0.19, 1.18, z] });
  }
}
