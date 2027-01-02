/*
 * Burg Hohenzollern nach Fotos: Ringmauer mit Bastionen, darauf der Palas aus gelbem Sandstein mit Staffelgiebeln und
 * vielen unterschiedlich hohen Türmen mit spitzen Schieferhelmen; rechts der eigenständige Torturm.
 */
import { Netz, ton, type F } from './netz';

const STEIN: F = [206, 166, 112];
const HELL: F = [226, 196, 146];
const MAUER: F = [194, 158, 110];
const SCHIEFER: F = [82, 90, 108];
const GLAS: F = [60, 52, 56];

/** Zinnen entlang einer Mauerkrone parallel zu x. */
function zinnen(b: Netz, x0: number, x1: number, y: number, z: number): void {
  for (let x = x0 + 0.5; x < x1; x += 1.5) b.box(x, y, z, 0.8, 0.7, 0.8, HELL);
}

/** Achteckturm mit Gesims, Fenstern, Kranz und Helm; `spitze` ist die Helmhöhe. */
function turm(b: Netz, x: number, z: number, y: number, r: number, h: number, spitze: number): void {
  b.prisma(x, y, z, 8, r, r, h, STEIN);
  for (let k = 3; k < h - 2; k += 3.2) b.fenster(x, y + k, z + r * 0.924, r * 0.35, 1.3, GLAS, 's', 0.4);
  b.prisma(x, y + h - 0.6, z, 8, r * 1.22, r * 1.22, 0.6, HELL);
  for (let i = 0; i < 8; i += 2) { const a = (i * Math.PI) / 4; b.box(x + r * 1.05 * Math.cos(a), y + h, z - r * 1.05 * Math.sin(a), 0.45, 0.8, 0.45, HELL); }
  b.prisma(x, y + h, z, 8, r * 1.08, 0, spitze, SCHIEFER);
  b.box(x, y + h + spitze - 0.4, z, 0.12, 1.4, 0.12, SCHIEFER);
}

/** Schlanke Fiale mit Nadelhelm. */
const nadel = (b: Netz, x: number, y: number, z: number, h = 5): void => {
  b.prisma(x, y, z, 6, 0.45, 0.45, h * 0.45, STEIN);
  b.prisma(x, y + h * 0.45, z, 6, 0.6, 0, h * 0.55, SCHIEFER);
};

/** Flügel des Palas: Wände, Fensterreihen nach Süden, Schieferdach, Zwerchgiebel. */
function fluegel(b: Netz, x: number, y: number, z: number, w: number, h: number, d: number, giebel: number): void {
  b.box(x, y, z, w, h, d, STEIN);
  const n = Math.floor(w / 2.1);
  for (let k = 1.4; k < h - 2; k += 2.9) b.reihe(x, y + k, z + d / 2, n, w / n, 0.7, 1.5, GLAS, 's', 0.45);
  b.box(x, y + h - 0.4, z, w + 0.3, 0.4, d + 0.3, HELL);
  zinnen(b, x - w / 2, x + w / 2, y + h, z + d / 2 - 0.2);
  b.sattel(x, y + h, z - 0.4, w, d - 1.2, d * 0.55, SCHIEFER, STEIN);
  for (let i = 0; i < giebel; i += 1) {
    const gx = x + (i - (giebel - 1) / 2) * (w / giebel);
    // Staffelgiebel.
    for (let s = 0; s < 3; s += 1) b.box(gx, y + h + s * 1.1, z + d / 2 - 0.3, 3 - s * 0.9, 1.1, 0.5, s % 2 ? STEIN : HELL);
    b.fenster(gx, y + h + 0.3, z + d / 2 - 0.05, 0.8, 1.2, GLAS, 's', 0.5);
    nadel(b, gx, y + h + 3.3, z + d / 2 - 0.3, 2.4);
  }
}

export function zollern(b: Netz): void {
  // Bastionen: Mauerring mit vorspringenden Ecken.
  b.box(0, 0, -23, 40, 5, 20, MAUER);
  b.box(0, 4.6, -12.8, 40, 0.4, 0.6, HELL);
  zinnen(b, -20, 20, 5, -13);
  for (const [x, z, r] of [[-20, -13, 4], [20, -13, 4], [0, -12.4, 3.2], [-21, -30, 3.6], [21, -30, 3.6]] as const) {
    b.prisma(x, 0, z, 6, r * 1.08, r, 5.4, ton(MAUER, 0.95), 0);
    b.prisma(x, 5.4, z, 6, r * 1.05, r * 1.05, 0.5, HELL, 0);
  }
  const y = 5;
  fluegel(b, -8.5, y, -21, 13, 11, 9, 2);
  fluegel(b, 7, y, -24, 14, 9.5, 8, 2);
  fluegel(b, 0, y, -29, 16, 10, 7, 1);
  // Michaelskapelle: heller, mit Strebepfeilern.
  b.box(1, y, -18.5, 4.6, 6.5, 5, [196, 182, 156]);
  b.sattel(1, y + 6.5, -18.5, 4.6, 5, 3, SCHIEFER, [196, 182, 156], 'z');
  b.fenster(1, y + 1.5, -16, 1.4, 3, GLAS, 's', 1.4);
  for (const s of [-1, 1]) { b.box(1 + s * 2.5, y, -16, 0.6, 5.5, 0.9, HELL); nadel(b, 1 + s * 2.5, y + 5.5, -16, 2.6); }
  // Die großen Türme (links der höchste).
  turm(b, -15.5, -24, y, 1.9, 22, 10);
  turm(b, -15, -16.8, y, 2.4, 13.5, 8);
  turm(b, -4.5, -26, y, 2.5, 16, 9);
  turm(b, -1.8, -16.8, y, 1.9, 10.5, 3.6);
  turm(b, 13.8, -20, y, 1.7, 13, 6);
  turm(b, 14, -29, y, 2.2, 14, 7);
  for (const [x, z, h] of [[-12, -17, 15], [-8.5, -26, 20], [-2.5, -20, 14], [4, -20.5, 13.5], [10, -20.5, 15], [7, -27, 17], [-10, -30, 16]] as const) nadel(b, x, y + h - 4, z, 7.5);
  // Rundtürmchen mit Zinnen.
  b.prisma(-11.6, y, -23, 8, 1.6, 1.6, 20, STEIN);
  b.prisma(-11.6, y + 20, -23, 8, 2, 2, 0.8, HELL);
  for (let i = 0; i < 8; i += 2) { const a = (i * Math.PI) / 4; b.box(-11.6 + 1.6 * Math.cos(a), y + 20.8, -23 - 1.6 * Math.sin(a), 0.6, 0.8, 0.6, HELL); }
  // Torturm rechts: quadratisch mit vier Ecktürmchen.
  b.turm(20.5, 5, -20, 4, 3.8, 11, STEIN);
  b.box(20.5, 15.6, -20, 4.5, 0.6, 4.5, HELL);
  for (const k of [2.5, 6.5]) b.fenster(20.5, y + k, -18.05, 1, 1.8, GLAS, 's', 0.7);
  for (const a of [-1, 1]) for (const c of [-1, 1]) nadel(b, 20.5 + a * 1.9, 16.2, -20 + c * 1.9, 3.6);
  b.turm(20.5, 16.2, -20, 2.8, 0, 3, SCHIEFER);
}

/** Niedrige Flankenmauer mit Wehrtürmchen, von z = -10 bis 10 um den Ursprung. */
export function zollernMauer(b: Netz): void {
  b.box(0, 0, 0, 1.6, 3.4, 20, MAUER);
  for (let z = -9.5; z <= 10; z += 1.6) b.box(0, 3.4, z, 1.7, 0.7, 0.8, HELL);
  for (const z of [-10, 10]) { b.prisma(0, 0, z, 8, 1.7, 1.5, 5, MAUER); b.prisma(0, 5, z, 8, 1.8, 0, 3, SCHIEFER); }
}
