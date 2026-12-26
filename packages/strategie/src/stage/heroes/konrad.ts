import { GeoBuilder, MOVE, TEAM, TEAM_DARK, TEAM_LIGHT } from '../geo';
import { CREAM, SKIN, WOOD_DARK, bobbleHat, face, feet, hand, scarf } from '../kit';

/** Konrad Kugel: kräftiger Junge im dicken Anorak mit großen Fäustlingen, immer am Schieben. */
export function konrad(b: GeoBuilder): void {
  const blue = '#4c8cbf';
  feet(b, 0.24, 0.2, WOOD_DARK, 0.06);
  for (const s of [1, -1]) b.tube(0.14, 0.15, 0.32, '#394a63', { at: [s * 0.2, 0.32, 0] }, 8);
  b.lathe([[0, 0.42], [0.46, 0.5], [0.52, 0.82], [0.38, 1.14], [0, 1.22]], blue, {}, 14);
  b.ring(0.5, 0.06, TEAM, { at: [0, 0.6, 0], rot: [Math.PI / 2, 0, 0] }, 16, 5);
  b.box(0.05, 0.6, 0.05, CREAM, { at: [0, 0.86, 0.5], rot: [-0.1, 0, 0] });
  scarf(b, 1.2, 0.3, 0.1, 0.5, TEAM);
  b.ball(0.36, SKIN, { at: [0, 1.52, 0.02] }, 12, 8);
  face(b, 1.5, 0.36, 0.115, { z: 0.02, up: 0.1 });
  bobbleHat(b, 1.68, 0.36);
  for (const [s, move] of [[-1, MOVE.tool], [1, MOVE.hand]] as const) {
    b.moving(move, [s * 0.42, 1.05, 0], () => {
      b.tube(0.11, 0.13, 0.44, blue, { at: [s * 0.45, 0.93, 0.24], rot: [-1.0, 0, s * 0.35] }, 8);
      b.ball(0.17, TEAM_DARK, { at: [s * 0.48, 0.82, 0.48] }, 9, 6);
    });
  }
}

/** Seine Rollkugel: fester Schnee mit zwei Streifen in Teamfarbe (die große Kugel der Gasse ist weiß und viel größer). */
export function schubkugel(b: GeoBuilder): void {
  b.ball(0.5, '#e8f4ff', { at: [0, 0.5, 0] }, 14, 10);
  b.ring(0.505, 0.035, TEAM, { at: [0, 0.5, 0], rot: [0, 0.5, 0] }, 20, 4);
  b.ring(0.505, 0.035, TEAM_LIGHT, { at: [0, 0.5, 0], rot: [Math.PI / 2 - 0.5, 0, 0] }, 20, 4);
  for (const [x, y, z] of [[0.3, 0.82, 0.2], [-0.34, 0.7, 0.24], [0.1, 0.3, 0.45], [-0.12, 0.86, -0.3], [0.38, 0.4, -0.25]] as const) b.ball(0.09, '#ffffff', { at: [x, y, z] }, 6, 4);
}

/** Konrad balanciert oben auf der Kugel. */
export function konradoben(b: GeoBuilder): void {
  b.group({ scale: 1.6 }, () => schubkugel(b));
  b.group({ at: [0, 1.45, 0], scale: 0.7 }, () => konrad(b));
}
