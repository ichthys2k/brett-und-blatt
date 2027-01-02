/*
 * Schloss Hohentübingen nach dem Unteren Tor: Renaissance-Triumphbogen mit vier Säulen, Gebälk, großem Wappen mit
 * Helmzier und Voluten, davor nichts, dahinter die Flügel mit Fensterreihen und Zwerchgiebeln, an den Ecken Rundtürme.
 */
import { Netz, type F } from './netz';

const PUTZ: F = [232, 214, 174];
const STEIN: F = [206, 186, 146];
const HELL: F = [236, 226, 200];
const ZIEGEL: F = [172, 88, 58];
const GLAS: F = [68, 68, 76];
const GOLD: F = [214, 170, 66];
const ROT: F = [170, 58, 46];
const SCHWARZ: F = [48, 44, 44];

function fluegel(b: Netz, x: number, z: number, w: number): void {
  b.box(x, 0, z, w, 6.4, 3.6, PUTZ);
  b.box(x, 3.15, z, w + 0.15, 0.22, 3.75, STEIN);
  const n = Math.floor(w / 1.7);
  for (const y of [1.1, 4]) {
    b.reihe(x, y - 0.1, z + 1.8, n, w / n, 0.85, 1.55, HELL);
    b.reihe(x, y, z + 1.82, n, w / n, 0.65, 1.35, GLAS);
  }
  b.sattel(x, 6.4, z, w, 3.6, 2.8, ZIEGEL, PUTZ, 'x', 0.25);
  for (const a of [-w / 4, w / 4]) {
    b.box(x + a, 6.4, z + 1.4, 1.7, 1.3, 0.8, PUTZ);
    b.sattel(x + a, 7.7, z + 1.4, 1.7, 0.8, 1.1, ZIEGEL, PUTZ, 'z', 0.15);
    b.fenster(x + a, 6.75, z + 1.8, 0.65, 0.85, GLAS);
  }
}

function rundturm(b: Netz, x: number, z: number, r: number): void {
  b.prisma(x, 0, z, 12, r * 1.14, r, 2, STEIN);
  b.prisma(x, 2, z, 12, r, r, 7.2, PUTZ);
  b.prisma(x, 9.2, z, 12, r * 1.15, r * 1.15, 0.35, STEIN);
  for (const y of [3.4, 6.4]) { b.fenster(x, y, z + r * 0.97, 0.6, 1.2, HELL); b.fenster(x, y + 0.1, z + r * 0.975, 0.4, 1, GLAS); }
  b.prisma(x, 9.55, z, 12, r * 1.2, r * 0.45, 2.6, ZIEGEL);
  b.prisma(x, 12.15, z, 8, r * 0.45, 0, 2.2, ZIEGEL);
  b.box(x, 14.2, z, 0.1, 1, 0.1, GOLD);
}

export function hohentuebingen(b: Netz): void {
  const z = -15.2;
  // Torbau: zwei Pfeiler und der Bogen.
  for (const s of [-1, 1]) b.box(s * 3.15, 0, z, 3.1, 5.8, 2, STEIN);
  b.box(0, 4.4, z - 0.4, 3.2, 1.4, 1.2, STEIN);
  b.fenster(0, 0, z - 0.9, 3.2, 3.2, SCHWARZ, 's', 1.2);
  for (let i = 0; i <= 8; i += 1) {
    const a = Math.PI * (i / 8);
    const c = Math.PI * ((i + 1) / 8);
    if (i < 8) b.stab([1.75 * Math.cos(a), 3 + 1.75 * Math.sin(a), z + 1.05], [1.75 * Math.cos(c), 3 + 1.75 * Math.sin(c), z + 1.05], 0.4, HELL);
  }
  for (const s of [-1, 1]) {
    b.box(s * 1.75, 0, z + 1.05, 0.4, 3, 0.4, HELL);
    // Säulenpaare auf Sockeln.
    for (const dx of [2.3, 4.1]) {
      b.box(s * dx, 0, z + 1.35, 0.85, 1.1, 0.85, HELL);
      b.prisma(s * dx, 1.1, z + 1.35, 10, 0.32, 0.26, 4.2, HELL);
      b.box(s * dx, 5.3, z + 1.35, 0.8, 0.35, 0.8, HELL);
    }
    // Nische mit Wappenschild zwischen den Säulen und Zwickel.
    b.fenster(s * 3.2, 1.9, z + 1, 0.9, 1.9, ton2(STEIN), 's', 0.5);
    b.fenster(s * 3.2, 2.3, z + 1.02, 0.55, 0.9, ROT);
    b.prisma(s * 1.6, 4.5, z + 1, 8, 0.35, 0.35, 0.5, GOLD);
  }
  // Gebälk.
  b.box(0, 5.65, z + 0.5, 9.4, 0.4, 2.2, HELL);
  b.box(0, 6.05, z + 0.4, 9, 0.75, 1.9, STEIN);
  for (let x = -3.9; x <= 3.9; x += 1.3) b.fenster(x, 6.2, z + 1.35, 0.5, 0.45, GOLD);
  b.box(0, 6.8, z + 0.5, 9.5, 0.3, 2.2, HELL);
  // Aufsatz mit dem großen Wappen.
  b.box(0, 7.1, z, 5, 3.6, 1.2, STEIN);
  for (const s of [-1, 1]) {
    b.box(s * 2.75, 7.1, z + 0.2, 0.5, 3.6, 1, HELL);
    b.stab([s * 4.5, 7.2, z + 0.4], [s * 3.1, 8.2, z + 0.4], 0.45, HELL);
    b.stab([s * 3.1, 8.2, z + 0.4], [s * 2.8, 9.6, z + 0.4], 0.45, HELL);
    b.prisma(s * 4.3, 7.1, z + 0.4, 8, 0.35, 0.1, 1.1, HELL);
  }
  const w = z + 0.65;
  b.quad([-1.2, 8.2, w], [0, 7.4, w], [0, 9.6, w], [-1.2, 9.6, w], GOLD);
  b.quad([0, 7.4, w], [1.2, 8.2, w], [1.2, 9.6, w], [0, 9.6, w], ROT);
  for (const [x, y, f] of [[-0.6, 9, SCHWARZ], [0.6, 9, GOLD], [-0.6, 8.2, ROT], [0.6, 8.2, SCHWARZ]] as const) b.fenster(x, y, w + 0.02, 0.75, 0.42, f);
  for (const s of [-1, 1]) { b.prisma(s * 0.7, 9.65, w, 8, 0.38, 0.3, 0.6, HELL); b.prisma(s * 0.7, 10.25, w, 6, 0.18, 0, 0.9, s > 0 ? ROT : GOLD); }
  b.box(0, 10.7, z, 5.8, 0.35, 1.7, HELL);
  b.tri([-2.4, 11.05, z + 0.6], [2.4, 11.05, z + 0.6], [0, 12.8, z + 0.6], STEIN);
  b.stab([-2.5, 11.1, z + 0.65], [0, 12.9, z + 0.65], 0.25, HELL);
  b.stab([0, 12.9, z + 0.65], [2.5, 11.1, z + 0.65], 0.25, HELL);
  b.prisma(0, 12.8, z + 0.4, 8, 0.3, 0, 1.2, GOLD);
  fluegel(b, -9.4, -16.6, 8.8);
  fluegel(b, 9.4, -16.6, 8.8);
  rundturm(b, -16, -15.5, 2.4);
  rundturm(b, 16, -15.5, 2.2);
}

function ton2(f: F): F {
  return [f[0] * 0.75, f[1] * 0.75, f[2] * 0.75];
}
