/*
 * Tübinger Neckarfront nach Fotos: Ufermauer mit Grün, das kleine weiße Haus, der gelbe Hölderlinturm mit rundem Turm
 * und Schieferhaube, die schmalen Giebelhäuser, dahinter die großen Bauten am Hang, die Stiftskirche und die Trauerweide.
 */
import { Netz, rauschen, type F } from './netz';

const ZIEGEL: F = [178, 92, 58];
const ZIEGEL_ALT: F = [142, 90, 66];
const SCHIEFER: F = [96, 102, 114];
const GLAS: F = [72, 78, 92];
const WEISS: F = [244, 240, 230];
const MAUER: F = [172, 156, 128];
const LAUB: F = [86, 128, 56];

/** So weit reichen Ufermauer, Turm und Weidenstamm unter die Standfläche: am Ufer fällt der Boden bis ins Flussbett. */
const FUSS = 4.5;

/** Ein Haus: Wand, Fenster mit Rahmen (und Läden), Dach als Giebel zum Fluss (`z`) oder Traufe zum Fluss (`x`). */
function haus(b: Netz, x: number, y: number, z: number, w: number, h: number, d: number, wand: F, dach: F, form: 'x' | 'z' | 'walm', firsthoehe: number, laden?: F): void {
  b.box(x, y, z, w, h, d, wand);
  const n = Math.max(2, Math.round(w / (laden ? 1.7 : 1.25)));
  for (let k = 0.6; k < h - 1.3; k += 1.9) {
    b.reihe(x, y + k, z + d / 2, n, (w - 0.5) / n, 0.56, 1.08, WEISS);
    b.reihe(x, y + k + 0.08, z + d / 2 + 0.02, n, (w - 0.5) / n, 0.4, 0.92, GLAS);
    if (laden) for (let i = 0; i < n; i += 1) for (const s of [-1, 1]) b.fenster(x + (i - (n - 1) / 2) * ((w - 0.5) / n) + s * 0.44, y + k, z + d / 2, 0.27, 1.08, laden);
  }
  if (form === 'walm') b.walmdach(x, y + h, z, w, d, firsthoehe, w * 0.22, dach);
  else b.sattel(x, y + h, z, w, d, firsthoehe, dach, wand, form);
  if (form === 'z') { b.fenster(x, y + h + 0.35, z + d / 2, 0.5, 0.8, WEISS); b.fenster(x, y + h + 0.42, z + d / 2 + 0.02, 0.34, 0.66, GLAS); }
  b.box(x + w * 0.22, y + h + firsthoehe * 0.4, z - d * 0.18, 0.45, firsthoehe * 0.85, 0.45, wand);
}

function gaube(b: Netz, x: number, y: number, z: number): void {
  b.box(x, y, z, 0.85, 0.95, 0.9, WEISS);
  b.fenster(x, y + 0.14, z + 0.45, 0.5, 0.66, GLAS);
  b.walmdach(x, y + 0.95, z, 0.9, 0.9, 0.45, 0.35, ZIEGEL);
}

function stiftskirche(b: Netz): void {
  const [x, z] = [-5, -24];
  const stein: F = [190, 182, 164];
  const hell: F = [220, 212, 194];
  b.box(x, 0, z, 5.6, 19, 5.6, stein);
  for (const s of [-1, 1]) {
    b.box(x + s * 2.9, 0, z + 2.6, 0.8, 17, 1.2, hell);
    b.fenster(x + s * 1.15, 13.4, z + 2.8, 0.8, 3.6, GLAS, 's', 1.2);
  }
  // Übergang ins Achteck mit Uhren.
  b.tri([x - 2.8, 19, z + 2.8], [x, 19, z + 2.8], [x - 1.4, 22, z + 2.5], hell);
  b.tri([x, 19, z + 2.8], [x + 2.8, 19, z + 2.8], [x + 1.4, 22, z + 2.5], hell);
  b.prisma(x, 19, z, 8, 2.9, 2.75, 5.6, stein);
  const vorn = z + 2.65;
  b.prisma(x, 22, vorn - 0.05, 4, 0.01, 0.01, 0.01, stein);
  for (const [r, f, t] of [[1.05, [232, 196, 92], 0.05], [0.9, [148, 190, 214], 0.09]] as const) {
    for (let i = 0; i < 10; i += 1) {
      const P = (k: number) => [x + r * Math.cos((k * Math.PI) / 5), 22 + r * Math.sin((k * Math.PI) / 5), vorn + t] as const;
      b.tri([x, 22, vorn + t], P(i), P(i + 1), f as F);
    }
  }
  b.box(x, 21.95, vorn + 0.12, 0.1, 0.75, 0.04, [60, 50, 40]);
  b.box(x + 0.25, 21.95, vorn + 0.12, 0.55, 0.1, 0.04, [60, 50, 40]);
  b.prisma(x, 24.6, z, 8, 3.05, 3.05, 0.25, hell);
  for (let i = 0; i < 16; i += 1) { const a = (i * Math.PI) / 8; b.box(x + 2.85 * Math.cos(a), 24.85, z - 2.85 * Math.sin(a), 0.2, 0.75, 0.2, hell); }
  b.prisma(x, 25.6, z, 8, 3, 3, 0.18, hell, 22.5, false);
  b.prisma(x, 24.85, z, 8, 2, 1.85, 3.8, hell);
  b.fenster(x, 25.9, z + 1.8, 0.55, 1.3, [160, 64, 52]);
  b.prisma(x, 28.6, z, 8, 2.35, 0.75, 3.4, SCHIEFER);
  for (const s of [-1, 1]) for (const t of [-1, 1]) { b.prisma(x + s * 1.35, 29, z + t * 1.35, 6, 0.32, 0.3, 1.5, SCHIEFER); b.prisma(x + s * 1.35, 30.5, z + t * 1.35, 6, 0.42, 0, 1.3, SCHIEFER); }
  b.prisma(x, 32, z, 8, 0.75, 0.35, 2.8, SCHIEFER);
  b.prisma(x, 34.8, z, 8, 0.85, 0.5, 0.4, SCHIEFER);
  b.prisma(x, 35.2, z, 8, 0.45, 0, 2.8, SCHIEFER);
  b.box(x, 37.6, z, 0.1, 1.6, 0.1, [226, 184, 72]);
  // Kirchenschiff mit großem Dach nach Osten.
  b.box(4.5, 0, -25.5, 13, 13.5, 6, stein);
  b.sattel(4.5, 13.5, -25.5, 13, 6, 5.5, [202, 106, 58], stein);
}

function weide(b: Netz, x: number, z: number): void {
  b.prisma(x, -FUSS, z, 6, 0.45, 0.3, 3.2 + FUSS, [102, 82, 58]);
  b.loft([[x, 2.6, z, 2.3, 1.7], [x, 4, z, 2.5, 1.9], [x, 5.2, z, 1.6, 1.3], [x, 5.9, z, 0.2, 0.2]], 10, [126, 164, 72], 0.12, 3);
  // Hängende Zweige.
  for (let i = 0; i < 46; i += 1) {
    const a = (i * 2 * Math.PI) / 23 + rauschen(i) * 0.2;
    const r = 2.1 + rauschen(i + 7) * 0.8 - (i >= 23 ? 0.5 : 0);
    const oben = [x + Math.cos(a) * r, 3.4 + rauschen(i + 2) * 0.9, z - Math.sin(a) * r * 0.75] as const;
    const unten = 0.5 + rauschen(i + 5) * 1.4;
    b.stab(oben, [oben[0] + Math.cos(a) * 0.35, unten, oben[2] - Math.sin(a) * 0.3], 0.24, i % 2 ? [112, 150, 62] : [140, 176, 80]);
  }
}

export function neckar(b: Netz): void {
  // Ufermauer und Hecken.
  b.box(0, -FUSS, -10.8, 28.6, 1.7 + FUSS, 1, MAUER);
  b.box(0, 1.7, -10.8, 28.6, 0.18, 1.2, [196, 182, 156]);
  b.box(0, -FUSS, -17, 28.6, 1.7 + FUSS, 11.4, [118, 132, 84]);
  for (let i = 0; i < 22; i += 3) {
    const x = -13.6 + i * 1.3;
    b.loft([[x, 0.3 + rauschen(i) * 0.4, -10.25, 0.6, 0.3], [x, 1 + rauschen(i + 4) * 0.4, -10.3, 0.65, 0.35], [x, 1.4 + rauschen(i + 8) * 0.5, -10.5, 0.2, 0.15]], 6, LAUB, 0.25, i);
  }
  const u = 1.7;
  // Vorn, von West nach Ost.
  haus(b, -11.2, u, -13.6, 5, 2.4, 3.6, [222, 228, 228], ZIEGEL_ALT, 'walm', 2.2, [120, 146, 166]);
  gaube(b, -12.2, u + 3, -12.4);
  gaube(b, -10.2, u + 3, -12.4);
  // Hölderlinturm: gelbes Haus mit rundem Turm zum Fluss.
  haus(b, -5.6, u - 1, -13.8, 5.4, 5.4, 3.8, [240, 204, 98], ZIEGEL_ALT, 'x', 2.6, [128, 138, 128]);
  b.prisma(-3.1, -FUSS, -11.6, 12, 1.75, 1.75, 6.3 + FUSS, [240, 204, 98]);
  for (const y of [2.6, 4.5]) for (const s of [-0.65, 0.65]) { b.fenster(-3.1 + s, y, -9.98 - Math.abs(s) * 0.12, 0.6, 1.1, WEISS); b.fenster(-3.1 + s, y + 0.08, -9.96 - Math.abs(s) * 0.12, 0.44, 0.94, GLAS); }
  b.prisma(-3.1, 6.3, -11.6, 12, 2.15, 1.25, 1.1, SCHIEFER);
  b.prisma(-3.1, 7.4, -11.6, 12, 1.25, 0.12, 2.9, SCHIEFER);
  b.box(-3.1, 10.2, -11.6, 0.1, 1, 0.1, SCHIEFER);
  haus(b, 1.4, u, -14.6, 3.6, 5, 4, [206, 214, 186], ZIEGEL_ALT, 'z', 2.5, [76, 124, 96]);
  haus(b, 5.3, u, -14.2, 4, 7, 4, [230, 226, 206], ZIEGEL, 'z', 3, [128, 92, 72]);
  haus(b, 9.4, u, -14.4, 4, 5.4, 4, [238, 228, 212], ZIEGEL, 'x', 2.8, [196, 140, 60]);
  haus(b, 12.65, u, -14, 2.8, 7.4, 3.8, [232, 196, 180], ZIEGEL_ALT, 'z', 2.4, [164, 62, 52]);
  // Hintere Reihe am Hang: rosa Burse, ockergelber Bau mit Mansarddach, weißes Giebelhaus.
  haus(b, -10.9, u, -20, 6.4, 10.4, 4.4, [220, 168, 156], [198, 108, 62], 'x', 3.4);
  haus(b, -3.2, u, -19.6, 8.2, 10, 4, [234, 204, 132], ZIEGEL, 'walm', 4.2, [146, 92, 66]);
  for (let i = -2; i <= 2; i += 1) { gaube(b, -3.2 + i * 1.5, u + 10.7, -17.8); if (Math.abs(i) < 2) gaube(b, -3.2 + i * 1.5, u + 12.3, -18.7); }
  haus(b, 1.6, u, -17.6, 4.2, 8.2, 3, [238, 226, 226], ZIEGEL_ALT, 'z', 3.2);
  stiftskirche(b);
  weide(b, 0.4, -9.9);
}
