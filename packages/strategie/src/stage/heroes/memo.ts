import { GeoBuilder, MOVE, TEAM, TEAM_DARK, roundRect } from '../geo';
import { CREAM, GOLD, INK, SKIN, face, feet, hand } from '../kit';

/** Memo Merkur: Kind mit runder Brille und Schiebermütze, in jeder Hand eine Karte, auf dem Rücken ein Kartenstapel. */
export function memo(b: GeoBuilder): void {
  const blue = '#5a6fd0';
  feet(b, 0.19, 0.16, INK, 0.08);
  for (const s of [1, -1]) b.tube(0.1, 0.1, 0.34, '#394a63', { at: [s * 0.15, 0.32, 0] }, 7);
  b.lathe([[0, 0.45], [0.33, 0.5], [0.3, 0.9], [0.24, 1.14], [0, 1.18]], blue, {}, 14);
  b.ring(0.27, 0.06, TEAM, { at: [0, 1.13, 0], rot: [Math.PI / 2, 0, 0] }, 12, 5);
  b.ball(0.35, SKIN, { at: [0, 1.48, 0.02] }, 12, 8);
  face(b, 1.45, 0.35, 0.11, { z: 0.02, up: 0.06 });
  for (const s of [1, -1]) b.ring(0.095, 0.016, INK, { at: [s * 0.14, 1.48, 0.38], rot: [0, s * 0.3, 0] }, 10, 3);
  b.box(0.1, 0.02, 0.02, INK, { at: [0, 1.49, 0.4] });
  b.dome(0.37, TEAM, { at: [0, 1.66, -0.02], scale: [1.05, 0.65, 1.05] }, 12, 4);
  b.box(0.34, 0.05, 0.24, TEAM_DARK, { at: [0, 1.67, 0.36], rot: [0.12, 0, 0] });
  b.ball(0.06, GOLD, { at: [0, 1.91, -0.02] }, 6, 4);
  const card = (x: number, y: number, z: number, tilt: number): void => {
    b.slab(roundRect(0.3, 0.44, 0.04), 0.03, CREAM, { at: [x, y, z], rot: [0, 0, tilt] });
    b.slab(roundRect(0.22, 0.36, 0.03), 0.05, TEAM, { at: [x, y, z], rot: [0, 0, tilt] });
    b.ball(0.05, GOLD, { at: [x, y, z + 0.035], scale: [1, 1, 0.3] }, 6, 4);
  };
  for (let i = 0; i < 2; i += 1) card(0.02 * i - 0.02, 0.86 + 0.03 * i, -0.36 - 0.05 * i, 0.12 * (i - 1));
  b.moving(MOVE.tool, [-0.28, 1.0, 0], () => {
    hand(b, [-0.44, 0.84, 0.2], 0.11, SKIN);
    card(-0.5, 1.06, 0.26, 0.25);
  });
  b.moving(MOVE.hand, [0.28, 1.0, 0], () => {
    hand(b, [0.44, 0.84, 0.2], 0.11, SKIN);
    card(0.5, 1.06, 0.26, -0.25);
  });
}
