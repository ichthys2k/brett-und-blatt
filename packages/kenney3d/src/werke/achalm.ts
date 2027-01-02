/*
 * Gipfel der Achalm nach Cornelius' Fotos: der erhaltene Turm aus grobem, ockerfarbenem Bruchstein mit Spitzbogenfenster,
 * eisernen Zierankern, Zinnenkrone und Fahne, dazu Mauerreste der Burg auf dem Gipfel.
 */
import { Netz, rauschen, ton, type F, type V3 } from './netz';

const STEIN: F = [176, 146, 100];
const FUGE: F = [196, 176, 138];
const EISEN: F = [46, 40, 38];
const FELS: F = [196, 190, 172];
const LAUB: F = [78, 114, 50];

/** Unregelmäßige Steine auf einer Wandfläche des leicht verjüngten Turms. */
function steine(b: Netz, seite: 0 | 1 | 2 | 3, halb0: number, halb1: number, y0: number, h: number, saat: number): void {
  const a = (seite * Math.PI) / 2;
  const [nx, nz] = [Math.round(Math.sin(a)), Math.round(Math.cos(a))];
  for (let r = 0; r < h / 0.62; r += 1) {
    const y = y0 + r * 0.62;
    const halb = halb0 + ((halb1 - halb0) * (y - y0)) / h;
    let u = -halb + 0.1 + rauschen(saat + r) * 0.3;
    for (let i = 0; u < halb - 0.35; i += 1) {
      const w = Math.min(0.45 + rauschen(saat + r * 17 + i) * 0.65, halb - 0.08 - u);
      const q = rauschen(saat + r * 31 + i * 7);
      if (q > 0.38) {
        const P = (k: number, yy: number): V3 => [nx * (halb + 0.03) + nz * k, yy, nz * (halb + 0.03) - nx * k];
        b.quad(P(u, y + 0.06), P(u + w, y + 0.06), P(u + w, y + 0.52), P(u, y + 0.52), ton(q > 0.85 ? FUGE : STEIN, 0.78 + q * 0.34));
      }
      u += w + 0.08;
    }
  }
}

function turm(b: Netz): void {
  const [h, u, o] = [17, 3.7, 3.25];
  b.turm(0, 0, 0, u * 2, o * 2, h, STEIN);
  for (const s of [0, 1, 2, 3] as const) steine(b, s, u, o, 0, h, 40 + s * 97);
  // Eckquader.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let i = 0; i < 20; i += 1) {
    const y = i * 0.84;
    const halb = u + ((o - u) * (i * 0.84)) / h;
    b.box(sx * (halb - (i % 2 ? 0.25 : 0.45)), y, sz * (halb - (i % 2 ? 0.45 : 0.25)), i % 2 ? 0.7 : 1.1, 0.74, i % 2 ? 1.1 : 0.7, ton(FUGE, 0.92));
  }
  // Fenster und Anker der Südseite.
  b.fenster(0, 11.2, 3.47, 1.15, 1.7, FUGE, 's', 0.75);
  b.fenster(0, 11.35, 3.5, 0.8, 1.5, EISEN, 's', 0.55);
  for (const [x, y] of [[-1.9, 7], [1.9, 7], [0, 4]] as const) {
    const z = u + ((o - u) * y) / h + 0.12;
    for (const [dx, dy] of [[0.4, 0.5], [-0.4, 0.5], [0, 0.65]] as const) b.stab([x - dx, y - dy, z], [x + dx, y + dy, z], 0.12, EISEN);
  }
  b.fenster(0, 2.6, -u + 0.22, 1.2, 2, EISEN, 'n', 0.7);
  // Zinnenkrone und Fahne.
  const top = h;
  b.box(0, top, 0, o * 2 + 0.3, 0.3, o * 2 + 0.3, FUGE);
  for (const s of [-1, 1]) {
    for (const k of [-2.5, -0.85, 0.85, 2.5]) {
      b.box(k, top + 0.3, s * (o - 0.15), 1.35, 0.75, 0.5, STEIN);
      if (Math.abs(k) < 2) b.box(s * (o - 0.15), top + 0.3, k, 0.5, 0.75, 1.35, STEIN);
    }
  }
  b.box(0, top + 0.3, 0, 0.18, 4, 0.18, EISEN);
  for (const [i, f] of ([[30, 28, 30], [200, 50, 44], [232, 190, 60]] as const).entries()) {
    const y = top + 4.3 - (i + 1) * 0.5;
    b.box(1.3, y, 0, 2.4, 0.5, 0.06, f as F);
  }
}

/** Brüchige Mauer von `a` nach `b` mit ungleicher Krone. */
function mauerrest(b: Netz, x0: number, z0: number, x1: number, z1: number, hoch: number, saat: number): void {
  const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 1.1);
  for (let i = 0; i < n; i += 1) {
    const t = (i + 0.5) / n;
    const h = hoch * (0.35 + rauschen(saat + i) * 0.65);
    b.box(x0 + (x1 - x0) * t, 0, z0 + (z1 - z0) * t, 1.25, h, 1.25, ton(STEIN, 0.85 + rauschen(saat + i * 3) * 0.3));
  }
}

export function achalmGipfel(b: Netz): void {
  turm(b);
  mauerrest(b, -10.5, -5, -10.5, 7, 3.2, 3);
  mauerrest(b, -10, 8.5, -4, 10.5, 2.4, 31);
  mauerrest(b, 4, -10.5, 10, -7, 2.8, 61);
  mauerrest(b, 10.5, -3, 10.5, 3, 1.5, 91);
  for (let i = 0; i < 16; i += 1) {
    const a = i * 2.4 + 0.7;
    const r = 10.5 + rauschen(i) * 2.5;
    const y = 0.15;
    const g = 0.8 + rauschen(i + 3) * 1.1;
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    if (Math.abs(x) < 4 && z > 0) continue;
    b.loft([[x, y - 0.3, z, g, g], [x, y + g * 0.9, z, g * 0.85, g * 0.85], [x, y + g * 1.5, z, g * 0.15, g * 0.15]], 7, i % 3 ? LAUB : FELS, 0.22, i + 2);
  }
}
