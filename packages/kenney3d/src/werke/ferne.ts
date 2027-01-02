/*
 * El Castillo in Chichén Itzá (neun Terrassen, vier Treppen, Tempel, Schlangenköpfe) und eine Pagode nach der hölzernen
 * Achteck-Pagode von Yingxian.
 */
import { Netz, rauschen, ton, type F, type V3 } from './netz';

const KALK: F = [194, 188, 170];
const KALK_HELL: F = [216, 210, 192];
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

/** Achteckiger Ring mit Eckradius `r`, eine Seite zeigt nach Süden. */
function achteck(r: number, y: number): V3[] {
  return Array.from({ length: 8 }, (_, i) => {
    const a = ((i + 0.5) * Math.PI) / 4;
    return [Math.sin(a) * r, y, Math.cos(a) * r] as const;
  });
}

/** Achteckiges Ziegeldach mit weitem, an den Ecken leicht aufgebogenem Überstand und Konsolen darunter. */
function schirm(b: Netz, y: number, innen: number, aussen: number, h: number): void {
  const ziegel: F = [98, 98, 96];
  const holz: F = [106, 62, 40];
  const traufe = achteck(aussen, y + 0.22);
  const knick = achteck((innen + aussen) / 2, y + h * 0.4);
  const first = achteck(innen, y + h);
  const unten = achteck(innen, y - 0.5);
  for (let i = 0; i < 8; i += 1) {
    const j = (i + 1) % 8;
    b.quad(traufe[i]!, traufe[j]!, knick[j]!, knick[i]!, ziegel);
    b.quad(knick[i]!, knick[j]!, first[j]!, first[i]!, ton(ziegel, 1.12));
    b.quad(unten[i]!, unten[j]!, traufe[j]!, traufe[i]!, ton(holz, 0.75));
    b.stab(traufe[i]!, traufe[j]!, 0.16, ton(ziegel, 0.65));
    b.stab(first[i]!, knick[i]!, 0.22, ton(ziegel, 0.65));
    b.stab(knick[i]!, [traufe[i]![0] * 1.04, y + 0.55, traufe[i]![2] * 1.04], 0.22, ton(ziegel, 0.65));
    b.stab(unten[i]!, traufe[i]!, 0.2, holz);
  }
}

/** Nach der Holzpagode von Yingxian (1056): achteckig, fünf Dächer, Galerien, dunkelrotes Holz. */
export function pagode(b: Netz): void {
  const stein: F = [172, 160, 140];
  const holz: F = [146, 82, 50];
  const pfosten: F = [112, 54, 36];
  const feld: F = [196, 150, 104];
  const eisen: F = [84, 74, 66];
  b.prisma(0, 0, 0, 8, 8.2, 8, 0.8, stein);
  b.prisma(0, 0.8, 0, 8, 7, 6.8, 0.8, ton(stein, 1.08));
  for (let i = 0; i < 3; i += 1) b.box(0, 0, 8.4 - i * 0.5, 3.4, 0.4 + i * 0.4, 0.7, stein);
  let y = 1.6;
  for (let i = 0; i < 5; i += 1) {
    const r = 4.9 - i * 0.5;
    const hoch = i === 0 ? 3.6 : 2.3;
    b.prisma(0, y, 0, 8, r, r, hoch, holz);
    const ecken = achteck(r + 0.04, y);
    for (let k = 0; k < 8; k += 1) {
      const [x0, , z0] = ecken[k]!;
      const [x1, , z1] = ecken[(k + 1) % 8]!;
      for (const t of [0, 1 / 3, 2 / 3]) {
        const x = x0 + (x1 - x0) * t;
        const z = z0 + (z1 - z0) * t;
        b.stab([x, y, z], [x, y + hoch, z], t ? 0.17 : 0.28, pfosten);
      }
      // Helle Füllungen und Galerie mit Geländer.
      const mx = (x0 + x1) / 2;
      const mz = (z0 + z1) / 2;
      const tx = (x1 - x0) / 7;
      const tz = (z1 - z0) / 7;
      const auf = 1.004;
      b.quad([(mx - tx) * auf, y + 0.9, (mz - tz) * auf], [(mx + tx) * auf, y + 0.9, (mz + tz) * auf], [(mx + tx) * auf, y + hoch - 0.6, (mz + tz) * auf], [(mx - tx) * auf, y + hoch - 0.6, (mz - tz) * auf], feld);
      if (i) {
        const g = (r + 0.75) / (r + 0.04);
        b.stab([x0 * g, y + 0.75, z0 * g], [x1 * g, y + 0.75, z1 * g], 0.13, holz);
        for (const t of [0, 0.25, 0.5, 0.75]) {
          const x = (x0 + (x1 - x0) * t) * g;
          const z = (z0 + (z1 - z0) * t) * g;
          b.stab([x, y, z], [x, y + 0.75, z], 0.1, pfosten);
        }
      }
    }
    if (i) b.prisma(0, y - 0.15, 0, 8, r + 0.85, r + 0.85, 0.18, pfosten);
    b.prisma(0, y + hoch - 0.3, 0, 8, r + 0.35, r + 0.35, 0.3, pfosten);
    if (i === 0) b.fenster(0, y, r * 0.93, 1.4, 2.4, [58, 34, 26]);
    y += hoch;
    schirm(b, y + 0.35, r - 0.5, r + (i ? 1.5 : 2.4), i === 4 ? 2.2 : 1.1);
    y += i === 4 ? 2.4 : 1.35;
  }
  b.prisma(0, y, 0, 8, 1.3, 0.8, 0.8, eisen);
  b.prisma(0, y + 0.8, 0, 8, 0.45, 0.95, 0.5, eisen);
  b.prisma(0, y + 1.3, 0, 6, 0.14, 0.1, 3.4, eisen);
  for (let i = 0; i < 5; i += 1) b.prisma(0, y + 1.7 + i * 0.4, 0, 10, 0.55 - i * 0.07, 0.55 - i * 0.07, 0.14, eisen);
  b.prisma(0, y + 3.8, 0, 8, 0.1, 0.38, 0.35, eisen);
  b.prisma(0, y + 4.15, 0, 8, 0.38, 0, 0.8, eisen);
}
