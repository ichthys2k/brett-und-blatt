import { GeoBuilder, MOVE, TEAM, TEAM_LIGHT, diamondShape, heartShape, roundRect } from '../geo';
import { CREAM, GOLD, INK, RED, SKIN, face, feet, hand } from '../kit';

/** Poldi Pokerface: grüne Weste, Zylinder mit Spielkarte im Band, gezwirbelter Bart und ein Kartenfächer. */
export function poldi(b: GeoBuilder): void {
  const felt = '#2f8f5b';
  feet(b, 0.2, 0.17, INK, 0.1);
  for (const s of [1, -1]) b.tube(0.09, 0.1, 0.36, '#3c3a52', { at: [s * 0.18, 0.34, 0] }, 7);
  b.lathe([[0, 0.46], [0.38, 0.5], [0.36, 0.8], [0.42, 1.08], [0.24, 1.22], [0, 1.26]], felt, {}, 14);
  b.ball(0.24, CREAM, { at: [0, 1.0, 0.22], scale: [0.62, 1.1, 0.7] }, 10, 6);
  for (const y of [0.78, 0.96]) b.ball(0.05, GOLD, { at: [0, y, 0.39] }, 6, 4);
  for (const s of [1, -1]) b.tube(0.02, 0.1, 0.18, TEAM, { at: [s * 0.1, 1.23, 0.24], rot: [0, 0, (s * Math.PI) / 2] }, 6);
  b.ring(0.375, 0.05, TEAM, { at: [0, 0.58, 0], rot: [Math.PI / 2, 0, 0] }, 14, 4);
  b.ball(0.34, SKIN, { at: [0, 1.52, 0.02] }, 12, 8);
  face(b, 1.53, 0.34, 0.11, { z: 0.02, up: 0.06, spread: 0.4, mouth: false, cheeks: false });
  for (const s of [1, -1]) {
    // Halb geschlossene Lider: ein Pokergesicht.
    b.box(0.17, 0.05, 0.06, '#d9b48e', { at: [s * 0.13, 1.63, 0.33], rot: [-0.1, s * 0.4, 0] });
    b.tube(0, 0.045, 0.24, INK, { at: [s * 0.14, 1.38, 0.34], rot: [0, s * 0.35, s * -1.25] }, 6);
  }
  // Zylinder.
  b.tube(0.5, 0.5, 0.06, INK, { at: [0, 1.8, -0.02], rot: [-0.1, 0, 0] }, 16);
  b.tube(0.31, 0.29, 0.52, INK, { at: [0, 2.08, -0.05], rot: [-0.1, 0, 0] }, 14);
  b.tube(0.315, 0.3, 0.12, TEAM, { at: [0, 1.91, -0.03], rot: [-0.1, 0, 0] }, 14, true);
  b.group({ at: [0.2, 2.06, 0.22], rot: [-0.1, 0.5, -0.25] }, () => {
    b.slab(roundRect(0.2, 0.3, 0.03), 0.025, '#fffdf6', {}, 0, 1);
    b.slab(diamondShape(0.1, 0.14), 0.035, RED, {}, 0);
  });
  // Kartenfächer.
  b.moving(MOVE.tool, [-0.34, 1.05, 0], () => {
    b.tube(0.075, 0.09, 0.34, felt, { at: [-0.48, 0.98, 0.12], rot: [-0.5, 0, -0.6] }, 6);
    hand(b, [-0.62, 0.88, 0.26], 0.1, SKIN);
    for (let i = 0; i < 4; i += 1) {
      const a = (i - 1.5) * 0.4;
      b.group({ at: [-0.64, 0.9, 0.3 - i * 0.02], rot: [-0.35, 0, -a] }, () => {
        b.slab(roundRect(0.27, 0.42, 0.04), 0.025, i === 3 ? TEAM_LIGHT : '#fffdf6', { at: [0, 0.34, 0] }, 0, 1);
        b.slab(i % 2 ? heartShape(0.15) : diamondShape(0.12, 0.18), 0.03, i % 2 ? RED : INK, { at: [0, 0.38, 0.008] }, 0, 2);
      });
    }
  });
  // Das Ass, das aus dem anderen Ärmel schaut.
  b.moving(MOVE.hand, [0.34, 1.05, 0], () => {
    b.tube(0.08, 0.1, 0.36, felt, { at: [0.48, 0.96, 0.08], rot: [-0.3, 0, 0.6] }, 6);
    hand(b, [0.6, 0.8, 0.14], 0.1, SKIN);
    b.group({ at: [0.58, 0.96, 0.22], rot: [-0.2, 0, 0.45] }, () => {
      b.slab(roundRect(0.18, 0.26, 0.03), 0.02, '#fffdf6', {}, 0, 1);
      b.slab(heartShape(0.11), 0.03, RED, {}, 0, 2);
    });
  });
}
