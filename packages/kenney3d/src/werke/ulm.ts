/*
 * Ulmer Münster nach Fotos: Westturm mit drei Portalen, Martinsfenster, Galerien, Achteck und durchbrochenem Helm,
 * dahinter das hohe Langhaus mit Seitenschiffen, Strebewerk und den zwei schlanken Chortürmen.
 */
import { Netz, type V3 } from './netz';

const STEIN = [178, 150, 116] as const;
const DUNKEL = [146, 122, 96] as const;
const HELL = [204, 182, 148] as const;
const LOCH = [58, 48, 46] as const;
const GLAS = [74, 92, 128] as const;
const DACH = [128, 66, 54] as const;

/** Fiale: dünner Pfosten mit Spitze. */
function fiale(b: Netz, x: number, y: number, z: number, h: number, w = 0.6): void {
  b.turm(x, y, z, w, w, h * 0.4, STEIN);
  b.turm(x, y + h * 0.4, z, w * 1.15, 0, h * 0.6, HELL);
}

/** Durchbrochener Helm: acht Rippen, Ringe und Krabben, man sieht den Himmel hindurch. */
function helm(b: Netz, x: number, y: number, z: number, r: number, h: number, ringe: number, dick: number): void {
  const P = (i: number, k: number): V3 => {
    const a = ((i + 0.5) * Math.PI) / 4;
    const rr = r * (1 - k) + 0.18;
    return [x + rr * Math.cos(a), y + h * k, z - rr * Math.sin(a)];
  };
  for (let i = 0; i < 8; i += 1) {
    b.stab(P(i, 0), P(i, 0.96), dick, HELL);
    for (let j = 0; j < ringe; j += 1) {
      const k = j / ringe;
      b.stab(P(i, k), P(i + 1, k), dick * 0.7, STEIN);
      b.stab(P(i, k), P(i + 1, k + 0.9 / ringe), dick * 0.4, DUNKEL);
    }
  }
  b.prisma(x, y + h * 0.9, z, 8, 0.5, 0, h * 0.16, HELL);
  b.prisma(x, y + h * 1.03, z, 6, 0.35, 0.35, 0.4, [226, 184, 72]);
}

export function ulm(b: Netz): void {
  const z = -12;
  // Viereck des Westturms in zwei Geschossen.
  b.box(0, 0, z, 9, 30, 9, STEIN);
  // Dreifaches Portal mit Vorhalle und Wimperg.
  for (const s of [-1, 0, 1]) {
    b.fenster(s * 2.7, 0, -7.15, 2.1, 4.2, LOCH, 's', 2.1);
    b.stab([s * 2.7 - 1.35, 4.4, -7.2], [s * 2.7, 7.6, -7.2], 0.3, HELL);
    b.stab([s * 2.7, 7.6, -7.2], [s * 2.7 + 1.35, 4.4, -7.2], 0.3, HELL);
  }
  for (const x of [-4.05, -1.35, 1.35, 4.05]) { b.box(x, 0, -6.9, 0.55, 5.4, 0.8, HELL); fiale(b, x, 5.4, -6.9, 2.6, 0.5); }
  // Martinsfenster mit Stäben.
  b.fenster(0, 8.4, -7.5, 4.2, 8.6, GLAS, 's', 2.8);
  for (const x of [-1.05, 0, 1.05]) b.box(x, 8.4, -7.42, 0.18, x ? 9.6 : 11, 0.14, HELL);
  b.box(0, 13, -7.42, 4.2, 0.18, 0.14, HELL);
  // Obere Turmfenster.
  for (const blick of ['s', 'o', 'w'] as const) {
    const [x, zz] = blick === 's' ? [0, -7.5] : [blick === 'o' ? 4.5 : -4.5, z];
    b.reihe(x, 21, zz, 2, 2.9, 1.7, 6, LOCH, blick, 1.6);
    for (const a of [-1.45, 1.45]) b.box(blick === 's' ? a : x, 21, blick === 's' ? -7.43 : z + a, 0.16, 7.4, 0.16, HELL);
  }
  // Galerien.
  for (const [y, w] of [[19, 10.4], [29.6, 10.2]] as const) {
    b.box(0, y, z, w, 0.5, w, HELL);
    for (let i = 0; i <= 8; i += 1) { const a = -w / 2 + 0.2 + (i * (w - 0.4)) / 8; b.box(a, y + 0.5, z + w / 2 - 0.15, 0.16, 0.9, 0.16, DUNKEL); }
    b.box(0, y + 1.4, z + w / 2 - 0.15, w, 0.18, 0.2, HELL);
  }
  // Eckstrebepfeiler, nach oben abgetreppt, mit Fialen.
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const x = sx * 4.9;
      const zz = z + sz * 4.9;
      b.box(x, 0, zz, 1.9, 11, 1.9, DUNKEL); fiale(b, x + sx * 0.5, 11, zz + sz * 0.5, 3.4);
      b.box(x - sx * 0.25, 11, zz - sz * 0.25, 1.5, 11, 1.5, DUNKEL); fiale(b, x + sx * 0.2, 22, zz + sz * 0.2, 3);
      b.box(x - sx * 0.45, 22, zz - sz * 0.45, 1.1, 8, 1.1, DUNKEL); fiale(b, x - sx * 0.4, 30, zz - sz * 0.4, 6, 0.9);
    }
  // Achteck mit hohen Öffnungen und vier Treppentürmchen.
  b.prisma(0, 30, z, 8, 3.7, 3.5, 12.5, STEIN);
  for (const blick of ['s', 'o', 'w', 'n'] as const) {
    const [dx, dz] = { s: [0, 3.33], o: [3.33, 0], w: [-3.33, 0], n: [0, -3.33] }[blick];
    b.fenster(dx!, 32, z + dz!, 1.5, 7.5, LOCH, blick, 1.7);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { b.prisma(sx * 3, 30, z + sz * 3, 6, 0.75, 0.65, 11, DUNKEL); helm(b, sx * 3, 41, z + sz * 3, 0.8, 5.5, 2, 0.14); }
  b.prisma(0, 42.5, z, 8, 4.1, 4.1, 0.5, HELL);
  for (let i = 0; i < 8; i += 1) { const a = (i * Math.PI) / 4 + Math.PI / 8; fiale(b, 3.8 * Math.cos(a), 43, z - 3.8 * Math.sin(a), 3.2, 0.45); }
  helm(b, 0, 43, z, 3.3, 20, 7, 0.38);

  // Langhaus: Mittelschiff mit steilem Dach, Seitenschiffe mit Pultdächern.
  b.box(0, 0, -23.75, 8, 17, 14.5, STEIN);
  b.sattel(0, 17, -23.75, 8, 14.5, 8.5, DACH, STEIN, 'z', 0.2);
  for (const s of [-1, 1]) {
    b.box(s * 5.75, 0, -23.75, 3.5, 8, 14.5, STEIN);
    const [i, a] = [s * 4, s * 7.7];
    const pult: readonly [V3, V3, V3, V3] = s > 0 ? [[a, 8, -16.5], [a, 8, -31], [i, 11, -31], [i, 11, -16.5]] : [[a, 8, -31], [a, 8, -16.5], [i, 11, -16.5], [i, 11, -31]];
    b.quad(...pult, DACH);
    b.tri(s > 0 ? [i, 8, -16.5] : [a, 8, -16.5], s > 0 ? [a, 8, -16.5] : [i, 8, -16.5], [i, 11, -16.5], STEIN);
    for (let zz = -19; zz >= -30; zz -= 2.7) {
      b.box(s * 7.9, 0, zz, 0.9, 10.5, 0.7, DUNKEL);
      fiale(b, s * 7.9, 10.5, zz, 2.8);
      b.stab([s * 7.8, 10, zz], [s * 4, 14.5, zz], 0.35, HELL);
      b.fenster(s * 7.5, 1.5, zz - 1.6, 1.3, 4.5, GLAS, s > 0 ? 'o' : 'w', 1.2);
      b.fenster(s * 4, 11.8, zz - 1.6, 1.1, 3.4, GLAS, s > 0 ? 'o' : 'w', 1);
    }
    b.fenster(s * 5.9, 1.8, -16.5, 1.8, 4, GLAS, 's', 1.5);
    // Chorturm.
    const x = s * 6.2;
    b.turm(x, 0, -29, 3, 2.8, 24, STEIN);
    b.box(x, 24, -29, 3.3, 0.4, 3.3, HELL);
    b.prisma(x, 24.4, -29, 8, 1.45, 1.35, 6, STEIN);
    b.fenster(x, 25, -31.66, 0.7, 3.8, LOCH, 's', 0.7);
    for (const y of [8, 15]) b.fenster(x, y, -31.52, 0.8, 4, LOCH, 's', 0.9);
    for (const a of [-1, 1]) for (const c of [-1, 1]) fiale(b, x + a * 1.4, 24.4, -29 + c * 1.4, 3.6, 0.45);
    helm(b, x, 30.4, -29, 1.4, 10, 4, 0.22);
  }
  b.prisma(0, 0, -31, 8, 4.2, 4.2, 14, STEIN);
  b.prisma(0, 14, -31, 8, 4.4, 0, 7, DACH);
}
