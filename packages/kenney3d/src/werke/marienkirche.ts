/*
 * Marienkirche Reutlingen nach Cornelius' Fotos: Westturm mit Wimpergen, Achteck und steinernem Helm mit goldenem Engel,
 * drei Westportale, basilikales Langhaus mit Strebebögen und Fialen, buntes Ziegeldach, Chor mit Schmuckgiebel und
 * zwei Osttürmchen mit geschweiften roten Hauben. Ost = +x, Süden = +z.
 */
import { Netz, rauschen, ton, type Blick, type F, type V3 } from './netz';

const STEIN: F = [188, 166, 134];
const DUNKEL: F = [146, 126, 102];
const HELL: F = [212, 196, 166];
const GLAS: F = [56, 52, 72];
const HOLZ: F = [78, 60, 46];
const DACH: F = [128, 88, 62];
const MUSTER: readonly F[] = [[188, 150, 78], [84, 98, 78], [158, 72, 48]];
const ROT: F = [166, 74, 52];
const GOLD: F = [228, 186, 70];

const SEITEN: readonly [Blick, number, number][] = [['s', 0, 1], ['n', 0, -1], ['o', 1, 0], ['w', -1, 0]];

/** Fiale: schlanker Pfeiler mit Spitze und Kreuzblume. */
function fiale(b: Netz, x: number, y: number, z: number, h: number, w = 0.42): void {
  b.turm(x, y, z, w, w, h * 0.5, HELL);
  b.turm(x, y + h * 0.5, z, w * 1.35, w * 1.35, 0.12, STEIN);
  b.turm(x, y + h * 0.5 + 0.12, z, w, 0, h * 0.5, HELL);
  b.turm(x, y + h * 0.92, z, w * 0.5, w * 0.5, 0.14, DUNKEL);
}

/** Spitzbogenfenster mit Rahmen und Mittelpfosten. */
function masswerk(b: Netz, x: number, y: number, z: number, w: number, h: number, blick: Blick): void {
  const [, nx, nz] = SEITEN.find((s) => s[0] === blick)!;
  b.fenster(x, y - 0.15, z, w + 0.4, h + 0.15, HELL, blick, w * 0.85);
  b.fenster(x + nx * 0.03, y, z + nz * 0.03, w, h, GLAS, blick, w * 0.65);
  b.fenster(x + nx * 0.06, y, z + nz * 0.06, 0.1, h + w * 0.35, HELL, blick);
  b.fenster(x + nx * 0.06, y + h - 0.12, z + nz * 0.06, w, 0.12, HELL, blick);
}

/** Wimperg: spitzer Ziergiebel über Fenster oder Portal, auf der Südseite (`blick`) einer Wand. */
function wimperg(b: Netz, x: number, y: number, z: number, w: number, h: number, blick: Blick): void {
  const [, nx, nz] = SEITEN.find((s) => s[0] === blick)!;
  const P = (a: number, yy: number, vor = 0.14): V3 => [x + nz * a + nx * vor, yy, z - nx * a + nz * vor];
  for (const s of [-1, 1]) {
    b.stab(P((s * w) / 2, y), P(0, y + h), 0.22, HELL);
    b.stab(P((s * w) / 2, y), P((s * w) / 2, y + h * 0.45), 0.2, HELL);
  }
  b.stab(P(0, y + h), P(0, y + h + 0.6), 0.14, DUNKEL);
}

function portal(b: Netz, x: number, z: number, w: number): void {
  b.fenster(x, 0, z, w + 0.9, 2.9, HELL, 'w', w * 0.95);
  b.fenster(x - 0.03, 0, z, w + 0.45, 2.7, DUNKEL, 'w', w * 0.78);
  b.fenster(x - 0.06, 0, z, w, 2.3, HOLZ, 'w');
  b.fenster(x - 0.07, 2.3, z, w, 0.35, HELL, 'w', w * 0.5);
  b.fenster(x - 0.09, 0, z, 0.12, 2.3, HELL, 'w');
  wimperg(b, x, 3.4, z, w + 1.2, 3.2, 'w');
}

function westturm(b: Netz): void {
  const x = -11;
  b.box(x, 0, 0, 6, 19, 6, STEIN);
  for (const y of [8, 13.5, 18.6]) b.box(x, y, 0, 6.35, 0.4, 6.35, HELL);
  // Strebepfeiler an den Ecken, nach oben abgetreppt, mit Fialen.
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const [px, pz] = [x + sx * 3.05, sz * 3.05];
      b.box(px, 0, pz, 1.3, 9, 1.3, DUNKEL);
      b.box(px - sx * 0.15, 9, pz - sz * 0.15, 1, 7, 1, STEIN);
      fiale(b, px - sx * 0.15, 16, pz - sz * 0.15, 5, 0.75);
    }
  for (const [blick, nx, nz] of SEITEN.filter((s) => s[0] !== 'o')) {
    masswerk(b, x + nx * 3, 9, nz * 3, 1.7, 3.2, blick);
    b.fenster(x + nx * 3, 15, nz * 3, 0.5, 2, GLAS, blick, 0.4);
  }
  // Glockengeschoss mit je zwei hohen Schallfenstern und Wimperg.
  b.box(x, 19, 0, 5, 7, 5, STEIN);
  for (const [blick, nx, nz] of SEITEN) {
    for (const a of [-0.7, 0.7]) masswerk(b, x + nx * 2.5 + nz * a, 20, nz * 2.5 - nx * a, 0.75, 4, blick);
    wimperg(b, x + nx * 2.5, 24.6, nz * 2.5, 4.2, 4.4, blick);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) fiale(b, x + sx * 2.5, 22, sz * 2.5, 7.4, 0.65);
  // Achteck und durchbrochener Helm.
  b.prisma(x, 26, 0, 8, 2.3, 2.1, 3, STEIN);
  for (const [blick, nx, nz] of SEITEN) b.fenster(x + nx * 2.05, 26.4, nz * 2.05, 0.6, 1.8, GLAS, blick, 0.45);
  b.prisma(x, 29, 0, 8, 2.45, 2.45, 0.35, HELL);
  b.prisma(x, 29.35, 0, 8, 1.9, 0.22, 9.4, STEIN);
  for (let i = 0; i < 8; i += 1) {
    const a = (Math.PI / 8) * (2 * i + 1);
    const P = (t: number): V3 => [x + Math.cos(a) * (1.9 - 1.68 * t), 29.35 + 9.4 * t, -Math.sin(a) * (1.9 - 1.68 * t)];
    b.stab(P(0), P(1), 0.14, HELL);
    for (let k = 1; k <= 5; k += 1) { const p = P(k / 6.2); b.box(p[0], p[1], p[2], 0.3, 0.22, 0.3, HELL); }
    fiale(b, x + Math.cos(a) * 2.3, 29.3, -Math.sin(a) * 2.3, 2.2, 0.28);
    // Dunkle Öffnungen im Maßwerk des Helms.
    const c = (Math.PI / 4) * i;
    for (const [y, r, h] of [[30.4, 1.6, 1.3], [32.8, 1.17, 1.1], [35, 0.78, 0.9]] as const)
      b.tri([x + Math.cos(c - 0.16) * r, y, -Math.sin(c - 0.16) * r], [x + Math.cos(c + 0.16) * r, y, -Math.sin(c + 0.16) * r], [x + Math.cos(c) * (r - 0.18 * h), y + h, -Math.sin(c) * (r - 0.18 * h)], GLAS);
  }
  b.prisma(x, 38.75, 0, 8, 0.55, 0.45, 0.35, HELL);
  // Der goldene Engel.
  b.turm(x, 39.1, 0, 0.5, 0.2, 1.1, GOLD);
  b.prisma(x, 40.2, 0, 6, 0.22, 0.16, 0.35, GOLD);
  for (const s of [-1, 1]) b.tri([x, 39.9, 0], [x, 40.6, s * 0.9], [x, 39.5, s * 0.25], GOLD), b.tri([x, 39.9, 0], [x, 39.5, s * 0.25], [x, 40.6, s * 0.9], GOLD);
}

/** Westfront der Seitenschiffe neben dem Turm und die drei Portale. */
function westfront(b: Netz): void {
  for (const s of [-1, 1]) {
    b.box(-9.2, 0, s * 4.9, 2.4, 9.6, 3.8, STEIN);
    b.box(-9.2, 9.6, s * 4.9, 2.6, 0.35, 4, HELL);
    masswerk(b, -10.4, 5.4, s * 4.9, 1.2, 2.4, 'w');
    fiale(b, -10.3, 9.9, s * 6.6, 3.6, 0.6);
    fiale(b, -10.3, 9.9, s * 3.4, 2.8, 0.45);
  }
  portal(b, -14, 0, 2.2);
  for (const s of [-1, 1]) portal(b, -10.4, s * 4.9, 1.5);
}

/** Dach des Mittelschiffs mit dem Rautenmuster der Ziegel. */
function hauptdach(b: Netz): void {
  const [x0, x1, y, h, z] = [-8, 9, 13.2, 6, 3.7];
  b.sattel((x0 + x1) / 2, y, 0, x1 - x0, z * 2, h, DACH, STEIN, 'x', 0.1);
  for (const s of [-1, 1])
    for (let r = 0; r < 3; r += 1)
      for (let i = 0; i < 11 - r; i += 1) {
        const t = 0.16 + r * 0.24;
        const x = x0 + 1 + r * 0.7 + i * 1.5;
        const P = (dx: number, dt: number): V3 => [x + dx, y + h * (t + dt) + 0.03, s * (z + 0.1 * (1 - t - dt)) * (1 - t - dt) + s * 0.03];
        const f = MUSTER[(r + i) % MUSTER.length]!;
        if (s > 0) b.tri(P(-0.55, 0), P(0.55, 0), P(0, 0.11), f), b.tri(P(0.55, 0), P(-0.55, 0), P(0, -0.11), f);
        else b.tri(P(0.55, 0), P(-0.55, 0), P(0, 0.11), f), b.tri(P(-0.55, 0), P(0.55, 0), P(0, -0.11), f);
      }
  b.box(0.5, y + h - 0.05, 0, 17, 0.22, 0.25, HELL);
}

function langhaus(b: Netz): void {
  b.box(0, 0, 0, 16.4, 13.2, 7, STEIN);
  hauptdach(b);
  for (const s of [-1, 1] as const) {
    const blick: Blick = s > 0 ? 's' : 'n';
    b.box(0, 0, s * 5, 16.4, 8, 3, STEIN);
    // Pultdach des Seitenschiffs.
    const [i, a] = [s * 3.5, s * 6.75];
    const ecken: V3[] = [[-8.2, 8, a], [8.2, 8, a], [8.2, 10, i], [-8.2, 10, i]];
    const [p, q, r, t] = s > 0 ? ecken : [ecken[1]!, ecken[0]!, ecken[3]!, ecken[2]!];
    b.quad(p!, q!, r!, t!, ton(DACH, s > 0 ? 1 : 0.85));
    b.box(0, 7.85, s * 6.55, 16.6, 0.3, 0.3, HELL);
    b.box(0, 12.95, s * 3.55, 16.6, 0.3, 0.3, HELL);
    for (let k = 0; k <= 5; k += 1) {
      const x = -7.6 + k * 3.05;
      // Strebepfeiler mit Fiale und Strebebogen zum Obergaden.
      b.box(x, 0, s * 6.9, 0.8, 7, 1.1, DUNKEL);
      b.box(x, 7, s * 6.75, 0.65, 2.6, 0.7, STEIN);
      fiale(b, x, 9.6, s * 6.75, 3.8, 0.55);
      b.stab([x, 9.4, s * 6.55], [x, 11.9, s * 3.55], 0.34, HELL);
      fiale(b, x, 13.2, s * 3.6, 2.1, 0.3);
      if (k === 5) continue;
      masswerk(b, x + 1.52, 2.4, s * 6.5, 1.5, 3.4, blick);
      b.fenster(x + 1.52, 10.4, s * 3.5, 0.95, 1.5, GLAS, blick, 0.65);
      if (rauschen(k + (s > 0 ? 7 : 0)) > 0.4) b.box(x + 1.52, 1.4, s * 6.52, 1.9, 0.2, 0.15, HELL);
    }
  }
}

/** Kleiner Ostturm mit geschweifter, rot gedeckter Haube. */
function ostturm(b: Netz, z: number): void {
  const x = 9.2;
  b.box(x, 0, z, 3.4, 15, 3.4, STEIN);
  for (const y of [7.5, 14.7]) b.box(x, y, z, 3.7, 0.35, 3.7, HELL);
  for (const [blick, nx, nz] of SEITEN) {
    if (blick === 'w') continue;
    for (const a of [-0.5, 0.5]) masswerk(b, x + nx * 1.7 + nz * a, 9.6, z + nz * 1.7 - nx * a, 0.55, 3.4, blick);
  }
  const ringe: readonly [number, number][] = [[2.5, 15.05], [1.6, 16], [0.95, 17.4], [0.45, 19.2], [0.1, 21]];
  for (let i = 0; i + 1 < ringe.length; i += 1) {
    const [r0, y0] = ringe[i]!;
    const [r1, y1] = ringe[i + 1]!;
    b.prisma(x, y0, z, 4, r0, r1, y1 - y0, ton(ROT, 1 - i * 0.04), 45, false);
  }
  b.box(x, 21, z, 0.1, 1.2, 0.1, DUNKEL);
  b.box(x + 0.25, 21.8, z, 0.55, 0.28, 0.08, GOLD);
}

function chor(b: Netz): void {
  // Vieleckiger Abschluss hinter der Giebelwand.
  b.box(8.8, 0, 0, 1.6, 13.2, 7, STEIN);
  b.box(10.4, 0, 0, 1.6, 12.2, 6.2, STEIN);
  for (const z of [-2, 0, 2]) masswerk(b, 11.2, 2.6, z, 0.95, 7.2, 'o');
  for (const z of [-3.15, -1, 1, 3.15]) {
    b.box(11.45, 0, z, 0.75, 9.5, 0.5, DUNKEL);
    fiale(b, 11.45, 9.5, z, 3.4, 0.4);
  }
  masswerk(b, 10.4, 3, 3.1, 0.9, 5.6, 's');
  masswerk(b, 10.4, 3, -3.1, 0.9, 5.6, 'n');
  b.fenster(11.2, 0, 2.9, 0.7, 2, HOLZ, 'o', 0.5);
  // Schmuckgiebel mit senkrechten Rippen.
  const [y, h, w] = [12.2, 7.4, 3.4];
  b.tri([11.25, y, w], [11.25, y, -w], [11.25, y + h, 0], STEIN);
  b.box(11.28, y, 0, 0.3, 0.3, w * 2 + 0.3, HELL);
  for (let i = -5; i <= 5; i += 1) {
    const z = i * 0.55;
    b.stab([11.34, y + 0.3, z], [11.34, y + h * (1 - Math.abs(z) / w) - 0.15, z], 0.12, HELL);
  }
  for (const s of [-1, 1]) b.stab([11.34, y, s * w], [11.34, y + h, 0], 0.28, HELL);
  fiale(b, 11.3, y + h - 0.2, 0, 2.2, 0.4);
  ostturm(b, -5);
  ostturm(b, 5);
}

export function marienkirche(b: Netz): void {
  westturm(b);
  westfront(b);
  langhaus(b);
  chor(b);
}
