import { GeoBuilder, MOVE, TEAM, TEAM_DARK, polyShape } from '../geo';
import { GOLD, INK, SKIN, WOOD, face, feet, hand } from '../kit';

/** Nachtwächterin Nele: langer blauer Umhang, breiter Hut und eine leuchtende Laterne an der Stange. */
export function nele(b: GeoBuilder): void {
  const night = '#44579e';
  const deep = '#2d3a70';
  feet(b, 0.17, 0.15, INK, 0.1);
  b.lathe([[0, 0.14], [0.52, 0.16], [0.42, 0.46], [0.28, 0.92], [0.22, 1.18], [0, 1.24]], night, {}, 14);
  b.ring(0.505, 0.045, TEAM, { at: [0, 0.2, 0], rot: [Math.PI / 2, 0, 0] }, 14, 4);
  // Umhang hinten, offen nach vorn.
  b.moving(MOVE.soft, [0, 1.2, -0.2], () => b.slab(polyShape([[-0.22, 0], [0.22, 0], [0.5, -0.95], [-0.5, -0.95]]), 0.08, TEAM, { at: [0, 1.2, -0.33], rot: [0.28, 0, 0] }));
  b.ring(0.25, 0.09, TEAM_DARK, { at: [0, 1.18, 0], rot: [Math.PI / 2, 0, 0] }, 12, 5);
  b.ball(0.32, SKIN, { at: [0, 1.48, 0.03] }, 12, 8);
  face(b, 1.45, 0.32, 0.11, { z: 0.03, up: 0.06, spread: 0.43 });
  b.ball(0.33, '#5a3522', { at: [0, 1.5, -0.09], scale: [1.08, 1.05, 0.9] }, 10, 6);
  // Breiter Hut.
  b.lathe([[0, 0.02], [0.56, -0.02], [0.57, 0.04], [0.3, 0.09], [0.26, 0.34], [0, 0.4]], deep, { at: [0, 1.75, -0.02], rot: [-0.12, 0, 0] }, 16);
  b.tube(0.28, 0.3, 0.09, TEAM, { at: [0, 1.89, -0.03], rot: [-0.12, 0, 0] }, 14, true);
  b.ball(0.07, GOLD, { at: [0, 1.92, 0.27] }, 6, 4);
  // Laterne an der Stange.
  b.moving(MOVE.tool, [-0.28, 1.05, 0], () => {
    b.tube(0.065, 0.08, 0.34, night, { at: [-0.38, 0.98, 0.1], rot: [-0.5, 0, -0.5] }, 6);
    hand(b, [-0.52, 0.9, 0.22], 0.1, SKIN);
    b.tube(0.035, 0.035, 1.6, WOOD, { at: [-0.54, 1.05, 0.22] }, 6);
    b.box(0.3, 0.05, 0.05, WOOD, { at: [-0.66, 1.86, 0.22] });
    b.box(0.26, 0.32, 0.26, '#ffdf6b', { at: [-0.8, 1.62, 0.22] });
    for (const x of [-0.13, 0.13]) for (const z of [-0.13, 0.13]) b.box(0.035, 0.34, 0.035, INK, { at: [-0.8 + x, 1.62, 0.22 + z] });
    b.tube(0, 0.24, 0.16, INK, { at: [-0.8, 1.86, 0.22] }, 4);
    b.box(0.32, 0.05, 0.32, INK, { at: [-0.8, 1.45, 0.22] });
  });
  // Rufhorn.
  b.moving(MOVE.hand, [0.28, 1.05, 0], () => {
    hand(b, [0.44, 0.88, 0.2], 0.1, SKIN);
    b.tube(0.17, 0.05, 0.46, GOLD, { at: [0.48, 0.98, 0.38], rot: [1.1, 0.15, 0] }, 10, true);
  });
}
