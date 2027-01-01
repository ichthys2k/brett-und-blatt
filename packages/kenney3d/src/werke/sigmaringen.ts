/*
 * Schloss Sigmaringen nach Fotos: heller Putzbau mit steilen roten Dächern und Gauben auf dem Kalkfels, links der hohe
 * Wilhelmsbau mit Volutengiebel und Dachreiter, in der Mitte der Uhrturm, rechts der lange Flügel und ein schlankes Türmchen.
 */
import { Netz, rauschen, type F } from './netz';

const WAND: F = [226, 208, 178];
const WAND_2: F = [214, 190, 156];
const SIMS: F = [240, 230, 208];
const DACH: F = [188, 86, 52];
const DUNKEL: F = [66, 54, 56];
const LADEN: F = [140, 66, 56];
const GRUEN: F = [86, 112, 102];
const FELS: F = [186, 172, 146];
const LAUB: F = [82, 118, 62];

function gauben(b: Netz, x: number, y: number, z: number, n: number, abstand: number): void {
  for (let i = 0; i < n; i += 1) {
    const gx = x + (i - (n - 1) / 2) * abstand;
    b.box(gx, y, z, 0.9, 0.9, 0.9, WAND);
    b.fenster(gx, y + 0.15, z + 0.45, 0.45, 0.6, DUNKEL);
    b.sattel(gx, y + 0.9, z, 0.9, 0.9, 0.6, DACH, WAND, 'z', 0.15);
  }
}

function bau(b: Netz, x: number, y: number, z: number, w: number, h: number, d: number, dach: number, wand: F, laeden = false): void {
  b.box(x, y, z, w, h, d, wand);
  const n = Math.max(1, Math.floor(w / 1.9));
  for (let k = 1.2; k < h - 1.6; k += 2.5) b.reihe(x, y + k, z + d / 2, n, w / n, 0.6, 1.25, DUNKEL, 's', 0, laeden && k > 5 && k < 9 ? LADEN : undefined);
  b.box(x, y + h - 0.35, z, w + 0.25, 0.35, d + 0.25, SIMS);
  b.sattel(x, y + h, z, w, d, dach, DACH, wand);
  const g = Math.max(1, Math.floor(w / 2.8));
  gauben(b, x, y + h + dach * 0.12, z + d / 2 - 0.9, g, w / g);
  gauben(b, x, y + h + dach * 0.48, z + d / 2 - d * 0.26, Math.max(1, g - 1), w / g);
  for (const s of [-0.3, 0.25]) b.box(x + s * w, y + h + dach * 0.6, z - 0.6, 0.8, dach * 0.6, 0.8, WAND_2);
}

/** Renaissance-Giebel mit Stufen, Schnecken und Obelisken. */
function giebel(b: Netz, x: number, y: number, z: number, w: number): void {
  for (let s = 0; s < 3; s += 1) {
    const ws = w * (1 - s * 0.3);
    b.box(x, y + s * 1.6, z, ws, 1.6, 0.6, WAND);
    b.box(x, y + s * 1.6 + 1.4, z, ws + 0.4, 0.22, 0.8, SIMS);
    b.reihe(x, y + s * 1.6 + 0.3, z + 0.3, 3 - s, ws / (3.4 - s), 0.4, 0.85, DUNKEL);
    for (const q of [-1, 1]) { b.prisma(x + (q * ws) / 2, y + s * 1.6 + 1.6, z, 6, 0.4, 0.15, 0.7, SIMS); b.prisma(x + (q * ws) / 2, y + s * 1.6 + 2.3, z, 4, 0.14, 0, 0.9, SIMS); }
  }
  b.tri([x - w * 0.2, y + 4.8, z + 0.3], [x + w * 0.2, y + 4.8, z + 0.3], [x, y + 6.2, z + 0.3], SIMS);
  b.prisma(x, y + 6, z, 4, 0.16, 0, 1.4, DUNKEL);
}

/** Dachreiter mit Laterne und grünem Helm. */
function laterne(b: Netz, x: number, y: number, z: number, r: number): void {
  b.prisma(x, y, z, 8, r, r, 2, GRUEN);
  for (let i = 0; i < 8; i += 1) { const a = (i * Math.PI) / 4; b.box(x + r * 0.75 * Math.cos(a), y + 2, z - r * 0.75 * Math.sin(a), 0.16, 1.3, 0.16, SIMS); }
  b.prisma(x, y + 3.3, z, 8, r * 1.15, r * 0.35, 1.3, GRUEN);
  b.prisma(x, y + 4.6, z, 8, r * 0.35, 0, 2, GRUEN);
  b.box(x, y + 6.4, z, 0.1, 1.2, 0.1, DUNKEL);
}

function busch(b: Netz, x: number, y: number, z: number, r: number, saat: number): void {
  b.loft([[x, y, z, r * 0.7, r * 0.7], [x, y + r * 0.7, z, r, r], [x, y + r * 1.5, z, r * 0.65, r * 0.65], [x, y + r * 1.9, z, r * 0.1, r * 0.1]], 7, LAUB, 0.22, saat);
}

export function sigmaringen(b: Netz): void {
  // Der Fels: ein zerklüfteter Rücken, vorn mit Nasen und Bewuchs.
  b.loft([[0, 0, -20, 26, 8.5], [0, 3, -20.4, 23.5, 7.4], [0, 6, -20.6, 22.5, 7], [0, 8, -20.8, 22, 6.6]], 22, FELS, 0.09, 5);
  for (const [x, z, r, h] of [[-19, -15, 4, 9.5], [-11, -13.6, 2.8, 8], [-5, -14.4, 2, 6], [6, -14, 2.4, 5], [17, -15, 3.4, 7]] as const)
    b.loft([[x, 0, z, r, r * 0.8], [x + 0.4, h * 0.55, z - 0.4, r * 0.7, r * 0.6], [x, h, z - 0.8, r * 0.45, r * 0.4]], 7, FELS, 0.18, Math.round(x * 3 + 70));
  for (let i = 0; i < 26; i += 1) {
    const x = -23 + i * 1.85 + rauschen(i) * 1.2;
    busch(b, x, rauschen(i + 40) < 0.3 ? 3.5 : 0, -12.4 - rauschen(i + 9) * 1.4 - (Math.abs(x) > 18 ? 1.5 : 0), 1.1 + rauschen(i + 3) * 1.2, i * 11);
  }
  const y = 8;
  // Wilhelmsbau links.
  bau(b, -13.5, y, -20, 11, 13, 9, 7, WAND);
  giebel(b, -11, y + 13, -15.6, 5.2);
  giebel(b, -17, y + 12, -15.65, 3.2);
  laterne(b, -14.5, y + 18.5, -20, 1.3);
  laterne(b, -18.4, y + 14.5, -18, 0.75);
  b.prisma(-19, y - 3, -15.9, 8, 1.4, 1.4, 15, WAND);
  b.prisma(-19, y + 12, -15.9, 8, 1.65, 0, 4, DACH);
  // Mittelbau und Uhrturm.
  bau(b, -3, y, -21, 10, 9, 8, 5, WAND_2, true);
  b.box(2.6, y, -23, 4.4, 17, 4.4, WAND_2);
  b.box(2.6, y + 17, -23, 5.3, 0.5, 5.3, SIMS);
  for (let i = -3; i <= 3; i += 1) b.box(2.6 + i * 0.8, y + 17.5, -20.4, 0.14, 0.8, 0.14, DUNKEL);
  b.box(2.6, y + 18.3, -20.4, 5.3, 0.16, 0.2, SIMS);
  b.prisma(2.6, y + 14.8, -20.76, 4, 0.01, 0.01, 0.01, DUNKEL);
  for (const [w, h, f] of [[2, 2, SIMS], [1.6, 1.6, [60, 62, 84]]] as const) b.fenster(2.6, y + 14.6 + (2 - h) / 2, -20.8 + (2 - w) * 0.15, w, h, f as F);
  b.box(2.6, y + 15.6, -20.68, 0.1, 0.7, 0.04, [226, 184, 72]);
  b.box(2.9, y + 15.55, -20.68, 0.6, 0.1, 0.04, [226, 184, 72]);
  b.prisma(2.6, y + 17.5, -23, 8, 2.1, 2, 5, WAND);
  b.fenster(2.6, y + 18.8, -21.06, 0.7, 2, DUNKEL, 's', 0.5);
  b.prisma(2.6, y + 22.5, -23, 8, 2.35, 2.35, 0.4, SIMS);
  for (let i = 0; i < 4; i += 1) { const a = (i * Math.PI) / 2 + Math.PI / 4; b.prisma(2.6 + 2.1 * Math.cos(a), y + 22.9, -23 - 2.1 * Math.sin(a), 6, 0.3, 0, 1.8, SIMS); }
  b.prisma(2.6, y + 22.9, -23, 8, 2, 0, 8.5, [118, 84, 72]);
  b.box(2.6, y + 31, -23, 0.12, 2, 0.12, DUNKEL);
  // Rundturm vor dem Mittelbau.
  b.prisma(2.2, y, -17.6, 10, 1.9, 1.9, 9.5, WAND);
  b.fenster(2.2, y + 6.5, -15.78, 0.6, 1.2, DUNKEL, 's', 0.3);
  b.prisma(2.2, y + 9.5, -17.6, 10, 2.15, 0.4, 2.6, DACH);
  b.prisma(2.2, y + 12.1, -17.6, 6, 0.4, 0, 1.6, GRUEN);
  // Langer Flügel rechts mit Zwerchhaus.
  bau(b, 11, y, -20, 14, 8, 8, 5.5, WAND, false);
  b.box(8, y, -16.4, 3.6, 10, 1.4, WAND);
  b.sattel(8, y + 10, -16.4, 3.6, 1.4, 2.6, DACH, WAND, 'z', 0.2);
  b.reihe(8, y + 8.2, -15.7, 2, 1.2, 0.5, 1, DUNKEL);
  // Schlankes Türmchen am Ende.
  b.turm(20, y - 2, -18, 2.4, 2.3, 11, WAND);
  b.prisma(20, y + 9, -18, 8, 1.35, 1.35, 3, WAND);
  b.fenster(20, y + 9.6, -16.75, 0.5, 1.4, DUNKEL, 's', 0.4);
  b.prisma(20, y + 12, -18, 8, 1.7, 0, 6, DUNKEL);
}
