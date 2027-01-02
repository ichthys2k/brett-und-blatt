/*
 * Schloss Hohentübingen nach Fotos: das Untere Tor (1606) mit großer Durchfahrt, Pforte, vier Säulen, Wappen im
 * Rundfeld und zwei Wächtern vor dunklem Stein mit Eckerkern; dahinter die Flügel mit roten Dächern und Rundtürme.
 */
import { Netz, rauschen, type F } from './netz';

const PUTZ: F = [232, 214, 174];
const STEIN: F = [206, 186, 146];
const HELL: F = [236, 226, 200];
const ZIEGEL: F = [172, 88, 58];
const GLAS: F = [68, 68, 76];
const GOLD: F = [214, 170, 66];
const ROT: F = [170, 58, 46];
const SCHWARZ: F = [48, 44, 44];
const DUNKEL: F = [112, 104, 94];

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

/** Stehende Wappenhalter mit Lanze, wie auf den äußeren Säulen. */
function waechter(b: Netz, x: number, y: number, z: number, s: number): void {
  for (const a of [-0.17, 0.17]) b.box(x + a, y, z, 0.2, 0.75, 0.24, HELL);
  b.prisma(x, y + 0.7, z, 8, 0.42, 0.3, 0.85, HELL);
  b.prisma(x, y + 1.55, z, 8, 0.2, 0.2, 0.34, HELL);
  b.prisma(x, y + 1.86, z, 8, 0.28, 0.05, 0.25, STEIN);
  b.stab([x - s * 0.55, y + 0.2, z + 0.3], [x + s * 0.35, y + 2.1, z + 0.3], 0.09, STEIN);
}

/** Flacher Ring oder Scheibe auf der Wand. */
function scheibe(b: Netz, x: number, y: number, z: number, r: number, f: F): void {
  for (let i = 0; i < 16; i += 1) {
    const a = (i * Math.PI) / 8;
    const c = ((i + 1) * Math.PI) / 8;
    b.tri([x, y, z], [x + r * Math.cos(a), y + r * Math.sin(a), z], [x + r * Math.cos(c), y + r * Math.sin(c), z], f);
  }
}

export function hohentuebingen(b: Netz): void {
  const z = -15.2;
  // Torhaus aus dunklem, grob gequadertem Stein mit Gesims.
  for (const s of [-1, 1]) b.box(s * 3.95, 0, z, 4.1, 5.2, 2, DUNKEL);
  b.box(0, 3.4, z - 0.4, 3.8, 1.8, 1.2, DUNKEL);
  b.box(0, 5.2, z, 12, 4.4, 2, DUNKEL);
  for (let i = 0; i < 60; i += 1) {
    const x = (rauschen(i) - 0.5) * 11.2;
    const y = 0.3 + rauschen(i + 31) * 8.8;
    if (Math.abs(x) > 5 || y > 8.2) b.fenster(x, y, z + 1.01, 0.5 + rauschen(i + 5) * 0.4, 0.3, ton2(DUNKEL, 0.8 + rauschen(i + 9) * 0.5));
  }
  b.box(0, 9.6, z, 12.5, 0.5, 2.4, STEIN);
  for (let x = -5.8; x <= 5.8; x += 0.8) b.box(x, 9.25, z + 1.1, 0.3, 0.35, 0.3, STEIN);
  for (const s of [-1, 1]) {
    // Eckerker mit roter Haube.
    b.prisma(s * 6.1, 6.6, z + 0.8, 8, 0.4, 0.95, 1.1, STEIN);
    b.prisma(s * 6.1, 7.7, z + 0.8, 8, 0.95, 0.95, 2.5, PUTZ);
    b.fenster(s * 6.1, 8.5, z + 1.72, 0.35, 0.7, GLAS);
    b.prisma(s * 6.1, 10.2, z + 0.8, 8, 1.2, 0, 1.6, ZIEGEL);
  }
  const w = z + 1;
  // Helle Renaissance-Rahmung.
  for (const s of [-1, 1]) b.box(s * 3.3, 0, w + 0.05, 3.1, 5.2, 0.16, STEIN);
  b.box(0, 3.9, w + 0.05, 3.6, 1.3, 0.16, STEIN);
  // Große Durchfahrt mit Rundbogen und kleine Fußgängerpforte links.
  b.fenster(0, 0, z - 0.75, 3.5, 3.4, SCHWARZ, 's', 1.4);
  for (let i = 0; i < 10; i += 1) {
    const a = (Math.PI * i) / 10;
    const c = (Math.PI * (i + 1)) / 10;
    b.stab([1.95 * Math.cos(a), 2 + 1.95 * Math.sin(a), w + 0.2], [1.95 * Math.cos(c), 2 + 1.95 * Math.sin(c), w + 0.2], 0.4, HELL);
  }
  for (const s of [-1, 1]) b.box(s * 1.95, 0, w + 0.2, 0.4, 2, 0.4, HELL);
  b.fenster(-3.35, 0, w + 0.14, 1.2, 2, SCHWARZ, 's', 0.6);
  // Vier verzierte Säulen auf Sockeln.
  for (const x of [-4.6, -2.45, 2.45, 4.6]) {
    b.box(x, 0, w + 0.45, 0.85, 1.3, 0.85, HELL);
    b.prisma(x, 1.3, w + 0.45, 10, 0.34, 0.32, 1.4, STEIN);
    b.prisma(x, 2.7, w + 0.45, 10, 0.38, 0.38, 0.16, HELL);
    b.prisma(x, 2.86, w + 0.45, 10, 0.28, 0.24, 2, HELL);
    b.box(x, 4.86, w + 0.45, 0.8, 0.34, 0.8, HELL);
    b.box(x, 5.2, w + 0.35, 0.75, 0.55, 0.65, STEIN);
  }
  // Gebälk mit Löwenkopf als Schlussstein.
  b.box(0, 5.2, w + 0.1, 10.2, 0.5, 0.5, STEIN);
  b.box(0, 5.75, w + 0.25, 10.4, 0.28, 0.9, HELL);
  for (let x = -4.6; x <= 4.6; x += 0.55) b.box(x, 5.55, w + 0.45, 0.2, 0.2, 0.2, HELL);
  b.prisma(0, 4.1, w + 0.35, 8, 0.38, 0.45, 0.75, STEIN);
  // Wappen im Rundfeld mit Helmzier, beiderseits Rollwerk.
  scheibe(b, 0, 7.6, w + 0.22, 1.65, HELL);
  scheibe(b, 0, 7.6, w + 0.24, 1.22, [150, 122, 92]);
  for (const [x, y, f] of [[-0.35, 7.2, GOLD], [0.35, 7.2, SCHWARZ], [-0.35, 6.75, ROT], [0.35, 6.75, GOLD]] as const) b.fenster(x, y, w + 0.28, 0.7, 0.45, f);
  for (const a of [-0.45, 0, 0.45]) b.prisma(a, 7.75, w + 0.3, 6, 0.2, 0.08, a ? 0.55 : 0.8, HELL);
  for (const s of [-1, 1]) {
    for (const [x0, y0, x1, y1] of [[1.6, 7, 2.6, 6.3], [2.6, 6.3, 3.9, 6.5], [1.7, 8.2, 2.5, 7.4], [2.5, 7.4, 3.3, 7.5], [3.3, 7.5, 3.5, 8.4], [1.9, 8.2, 2.2, 8.8]] as const)
      b.stab([s * x0, y0, w + 0.25], [s * x1, y1, w + 0.25], 0.32, HELL);
    b.fenster(s * 2.6, 6, w + 0.18, 2.4, 1, STEIN);
    b.prisma(s * 2.7, 7.9, w + 0.3, 6, 0.18, 0, 0.8, HELL);
    waechter(b, s * 4.6, 6.03, w + 0.4, s);
  }
  b.prisma(0, 9.05, w + 0.25, 8, 0.45, 0, 0.55, HELL);
  fluegel(b, -10.6, -17.4, 8.8);
  fluegel(b, 10.6, -17.4, 8.8);
  rundturm(b, -16.2, -15.5, 2.4);
  rundturm(b, 16.2, -15.5, 2.2);
}

function ton2(f: F, k: number): F {
  return [f[0] * k, f[1] * k, f[2] * k];
}
