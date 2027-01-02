/*
 * El Castillo in Chichén Itzá (neun Terrassen, vier Treppen, Tempel, Schlangenköpfe) und eine ostasiatische Pagode mit
 * geschwungenen Dächern und aufgebogenen Ecken.
 */
import { Netz, rauschen, ton, type F, type V3 } from './netz';

const KALK: F = [204, 194, 168];
const KALK_HELL: F = [224, 216, 192];
const MOOS: F = [128, 138, 96];
const LOCH: F = [48, 42, 36];

export function castillo(b: Netz): void {
  const h = 1.55;
  for (let i = 0; i < 9; i += 1) {
    const k = 26 - i * 1.85;
    b.turm(0, i * h, 0, k, k - 0.7, h - 0.18, ton(KALK, 0.9 + rauschen(i) * 0.12 - (i < 2 ? 0.04 : 0)));
    b.turm(0, i * h + h - 0.18, 0, k - 0.45, k - 0.45, 0.18, KALK_HELL);
    // Vertiefte Felder beiderseits der Treppen.
    for (const s of [-1, 1]) for (let a = 3.6; a < k / 2 - 1.4; a += 2.1) {
      b.fenster(s * a, i * h + 0.3, k / 2 - 0.18, 1.2, 0.75, ton(KALK, 0.78));
      b.fenster(k / 2 - 0.18, i * h + 0.3, s * a, 1.2, 0.75, ton(KALK, 0.7), 'o');
      b.fenster(-k / 2 + 0.18, i * h + 0.3, s * a, 1.2, 0.75, ton(KALK, 0.7), 'w');
    }
  }
  const oben = 9 * h;
  // Treppen auf allen vier Seiten mit Wangen.
  const stufen = 28;
  for (const [dx, dz] of [[0, 1], [1, 0], [0, -1], [-1, 0]] as const) {
    for (let i = 0; i < stufen; i += 1) {
      const y = (i * oben) / stufen;
      const aus = 14.6 - (i * 9) / stufen;
      b.box(dx * (aus - 1.1), y, dz * (aus - 1.1), dx ? 2.2 : 4.2, oben / stufen, dz ? 2.2 : 4.2, i % 2 ? KALK_HELL : ton(KALK, 0.93));
    }
    for (const s of [-1, 1]) {
      const q = s * 2.4;
      b.stab([dx * 14.7 + dz * q, 0.35, dz * 14.7 + dx * q], [dx * 5.7 + dz * q, oben + 0.2, dz * 5.7 + dx * q], 0.7, KALK_HELL);
    }
  }
  // Schlangenköpfe am Fuß der Südtreppe.
  for (const s of [-1, 1]) {
    b.box(s * 2.4, 0, 15.3, 1.1, 0.9, 1.9, KALK);
    b.box(s * 2.4, 0.9, 15.9, 0.9, 0.35, 0.9, KALK_HELL);
    b.fenster(s * 2.4, 0.2, 16.25, 0.8, 0.3, LOCH);
    for (const a of [-0.3, 0.3]) b.box(s * 2.4 + a, 0.95, 15.8, 0.18, 0.18, 0.18, LOCH);
  }
  // Tempel mit drei Eingängen, Gesims und Dachkamm.
  b.box(0, oben, 0, 8, 3.4, 6.4, KALK);
  for (const x of [-1.9, 0, 1.9]) b.fenster(x, oben, 3.2, x ? 1 : 1.4, 2.3, LOCH);
  for (const x of [-0.95, 0.95]) b.prisma(x, oben, 3.25, 8, 0.24, 0.24, 2.4, KALK_HELL);
  b.fenster(4, oben, 0, 1.4, 2.3, LOCH, 'o');
  b.box(0, oben + 3.4, 0, 8.6, 0.35, 7, KALK_HELL);
  b.turm(0, oben + 3.75, 0, 7.4, 6.8, 1, ton(KALK, 0.92));
  b.box(0, oben + 4.75, 0, 7.6, 0.3, 6.6, KALK_HELL);
  for (let x = -3; x <= 3; x += 1.5) b.box(x, oben + 5.05, 2.9, 0.6, 0.7, 0.4, KALK);
  // Bewuchs in den Fugen.
  for (let i = 0; i < 26; i += 1) {
    const e = Math.floor(rauschen(i + 2) * 5);
    const k = 26 - e * 1.85 - 0.8;
    b.box((rauschen(i) - 0.5) * (k - 2), e * h + h, k / 2 - 0.35, 0.5 + rauschen(i + 7), 0.12, 0.35, MOOS);
  }
}

/** Geschwungenes Walmdach einer Etage: flache Traufe, steiler Ansatz, Ecken aufgebogen. */
function schirm(b: Netz, y: number, innen: number, aussen: number, h: number, ziegel: F, holz: F): void {
  const ring = (r: number, yy: number, ecke: number): V3[] =>
    [[-1, 1], [0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0]].map(([sx, sz]) => [sx! * r, yy + (sx && sz ? ecke : 0), sz! * r] as const);
  const traufe = ring(aussen, y, 0.75);
  const knick = ring((innen + aussen) / 2, y + h * 0.35, 0.18);
  const first = ring(innen, y + h, 0);
  const unten = ring(innen, y - 0.1, 0);
  for (let i = 0; i < 8; i += 1) {
    const j = (i + 1) % 8;
    b.quad(traufe[i]!, traufe[j]!, knick[j]!, knick[i]!, ziegel);
    b.quad(knick[i]!, knick[j]!, first[j]!, first[i]!, ton(ziegel, 1.1));
    b.quad(unten[i]!, unten[j]!, traufe[j]!, traufe[i]!, holz);
    b.stab(traufe[i]!, traufe[j]!, 0.18, [214, 168, 74]);
  }
  for (const i of [0, 2, 4, 6]) {
    b.stab(first[i]!, knick[i]!, 0.26, ton(ziegel, 0.6));
    b.stab(knick[i]!, traufe[i]!, 0.26, ton(ziegel, 0.6));
    b.prisma(traufe[i]![0], traufe[i]![1] - 0.55, traufe[i]![2], 6, 0.14, 0.2, 0.35, [214, 168, 74]);
  }
}

export function pagode(b: Netz): void {
  const stein: F = [168, 158, 140];
  const weiss: F = [236, 228, 210];
  const rot: F = [166, 52, 40];
  const ziegel: F = [74, 84, 92];
  const holz: F = [110, 48, 36];
  const gold: F = [222, 180, 74];
  b.box(0, 0, 0, 13, 0.7, 13, stein);
  b.box(0, 0.7, 0, 11.4, 0.6, 11.4, ton(stein, 1.08));
  for (let i = 0; i < 3; i += 1) b.box(0, 0, 7.6 - i * 0.45, 3.4, 0.35 + i * 0.35, 0.6, stein);
  let y = 1.3;
  for (let i = 0; i < 5; i += 1) {
    const w = 7.4 - i * 0.95;
    const hoch = i === 0 ? 3.4 : 2.4;
    b.box(0, y, 0, w, hoch, w, weiss);
    for (const a of [-1, -1 / 3, 1 / 3, 1]) {
      b.box((a * w) / 2, y, w / 2, 0.3, hoch, 0.3, rot);
      b.box(w / 2, y, (a * w) / 2, 0.3, hoch, 0.3, rot);
      b.box(-w / 2, y, (a * w) / 2, 0.3, hoch, 0.3, rot);
    }
    b.fenster(0, y + (i ? 0.5 : 0), w / 2, w * 0.24, hoch * (i ? 0.55 : 0.75), holz);
    for (const s of [-1, 1]) b.fenster((s * w) / 3, y + 0.8, w / 2, w * 0.14, hoch * 0.32, LOCH);
    b.box(0, y + hoch - 0.35, 0, w + 0.5, 0.35, w + 0.5, rot);
    if (i) {
      for (const dx of [-1, 1]) b.stab([(dx * (w + 0.9)) / 2, y + 0.75, (w + 0.9) / 2], [(dx * w) / 6, y + 0.75, (w + 0.9) / 2], 0.14, rot);
      for (let a = -w / 2; a <= w / 2; a += w / 5) b.box(a, y, (w + 0.9) / 2, 0.12, 0.75, 0.12, rot);
    }
    y += hoch;
    schirm(b, y, w / 2 - 0.5, w / 2 + 1.9, 1.35, ziegel, holz);
    y += 1.1;
  }
  b.prisma(0, y, 0, 8, 1.2, 0.5, 1, ziegel);
  b.prisma(0, y + 1, 0, 6, 0.16, 0.12, 4.6, gold);
  for (let i = 0; i < 6; i += 1) b.prisma(0, y + 1.6 + i * 0.52, 0, 10, 0.8 - i * 0.09, 0.8 - i * 0.09, 0.18, gold);
  b.prisma(0, y + 5, 0, 8, 0.1, 0.42, 0.45, gold);
  b.prisma(0, y + 5.45, 0, 8, 0.42, 0, 0.9, gold);
}
