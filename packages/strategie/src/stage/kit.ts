import { GeoBuilder, MOVE, TEAM, TEAM_DARK, type Paint, type Vec3 } from './geo';

/* Gemeinsame Bauteile der Figuren (`figures.ts` und `heroes/`). */

export const SKIN = '#ffe2bd';
export const CREAM = '#fff3dc';
export const WOOD = '#a86a38';
export const WOOD_DARK = '#6e4022';
export const GOLD = '#ffc93c';
export const STRAW = '#f3cf6b';
export const RED = '#e2434f';
export const BLUSH = '#ff9d8f';
export const INK = '#2a2536';

export function feet(b: GeoBuilder, dx: number, r: number, color: string, z = 0.06): void {
  b.moving(MOVE.footL, [dx, 0, 0], () => b.ball(r, color, { at: [dx, r * 0.55, z], scale: [0.85, 0.62, 1.25] }, 7, 4));
  b.moving(MOVE.footR, [-dx, 0, 0], () => b.ball(r, color, { at: [-dx, r * 0.55, z], scale: [0.85, 0.62, 1.25] }, 7, 4));
}

/** Augenpaar auf einem Kopf mit Mitte `y`, Halbmesser `R`; leicht nach oben gedreht, damit es von schräg oben lacht. */
export function face(b: GeoBuilder, y: number, R: number, size: number, opts: { z?: number; up?: number; spread?: number; cheeks?: boolean; mouth?: boolean } = {}): void {
  const up = opts.up ?? 0.3;
  const spread = opts.spread ?? 0.42;
  const z0 = opts.z ?? 0;
  for (const side of [1, -1]) {
    const x = Math.sin(spread) * R * side;
    const z = Math.cos(spread) * Math.cos(up) * R;
    b.eye([x, y + Math.sin(up) * R, z0 + z * 0.97], size, [-up, spread * side, 0], [-0.1 * side, 0, 0]);
    if (opts.cheeks !== false) b.cap(size * 0.5, BLUSH, { at: [x * 1.55, y - size * 0.55, z0 + z * 0.84], scale: [1, 0.7, 0.4], rot: [0, spread * side * 1.6, 0] }, 8, 1);
  }
  if (opts.mouth !== false) b.ring(size * 0.5, size * 0.13, '#8a3b32', { at: [0, y - size * 0.55, z0 + R * 0.97], rot: [0.05, 0, Math.PI] }, 6, 3, Math.PI);
}

/** Runder Fuß einer Schachfigur. */
export function chessBase(b: GeoBuilder, r: number, y = 0.12): void {
  b.lathe([[0, y], [r, y], [r * 1.05, y + r * 0.16], [r * 0.93, y + r * 0.34], [r * 0.7, y + r * 0.42]], TEAM_DARK, {}, 14);
  b.ring(r * 0.86, r * 0.07, CREAM, { at: [0, y + r * 0.37, 0], rot: [Math.PI / 2, 0, 0] }, 14, 4);
}

export function hand(b: GeoBuilder, at: Vec3, r: number, color: Paint): void {
  b.ball(r, color, { at }, 6, 4);
}

export function brush(b: GeoBuilder, length: number, head: number): void {
  b.tube(0.045, 0.055, length, WOOD, { at: [0, length / 2, 0] }, 6);
  b.tube(head * 0.62, head * 0.5, head * 0.5, '#c9ced8', { at: [0, length + head * 0.2, 0], scale: [1, 1, 0.55] }, 8);
  b.lathe([[head * 0.62, 0], [head * 0.8, head * 0.5], [head * 0.62, head * 1.05], [0, head * 1.5]], TEAM, { at: [0, length + head * 0.42, 0], scale: [1, 1, 0.6] }, 8);
}

export function bobbleHat(b: GeoBuilder, y: number, R: number, trim = CREAM): void {
  b.dome(R * 1.06, TEAM, { at: [0, y, 0], scale: [1, 1.05, 1] }, 12, 4);
  b.ring(R * 1.02, R * 0.17, trim, { at: [0, y + R * 0.04, 0], rot: [Math.PI / 2, 0, 0] }, 12, 5);
  b.moving(MOVE.soft, [0, y + R, 0], () => b.ball(R * 0.36, trim, { at: [0, y + R * 1.28, -R * 0.05] }, 7, 5));
}

export function scarf(b: GeoBuilder, y: number, r: number, thick: number, tail: number, paint: Paint = TEAM): void {
  b.ring(r, thick, paint, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.9] }, 12, 5);
  b.moving(MOVE.soft, [r * 0.4, y, -r], () => {
    b.box(thick * 2.1, tail, thick * 0.7, paint, { at: [r * 0.45, y - tail * 0.35, -r - tail * 0.35], rot: [0.75, 0.1, 0.15] });
    b.box(thick * 2.2, thick * 0.9, thick * 0.8, CREAM, { at: [r * 0.52, y - tail * 0.68, -r - tail * 0.66], rot: [0.75, 0.1, 0.15] });
  });
}

export function crown(b: GeoBuilder, y: number, r: number, h: number, points = 6): void {
  b.tube(r * 1.16, r, h * 0.55, GOLD, { at: [0, y + h * 0.27, 0] }, 12, true);
  b.tube(r * 1.1, r * 0.96, h * 0.5, '#c98d12', { at: [0, y + h * 0.27, 0], scale: [-1, 1, 1] }, 12, true);
  for (let i = 0; i < points; i += 1) {
    const a = (i / points) * Math.PI * 2 + Math.PI / points;
    const x = Math.sin(a) * r * 1.13;
    const z = Math.cos(a) * r * 1.13;
    b.tube(0, r * 0.3, h * 0.6, GOLD, { at: [x, y + h * 0.75, z] }, 4);
    b.ball(r * 0.17, i % 2 ? RED : '#ffffff', { at: [x, y + h * 1.12, z] }, 5, 3);
  }
}

