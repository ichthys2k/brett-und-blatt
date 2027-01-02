/*
 * Heuneburg (rekonstruierte Lehmziegelmauer mit Wehrgang und
 * rechteckigen, strohgedeckten Pfostenhäusern).
 */
import { Netz, rauschen, ton, type F } from './netz';

const HOLZ: F = [142, 100, 66];
const HOLZ_ALT: F = [104, 76, 56];
const BOHLE: F = [180, 146, 104];
const REET: F = [156, 128, 86];
const LOCH: F = [52, 40, 34];
const LEHMWEISS: F = [240, 233, 214];
const SOCKEL: F = [178, 168, 146];

/** Strohdach: Satteldach mit dunklerem Saum, Firstwulst und gekreuzten Firsthölzern. */
function reetdach(b: Netz, x: number, y: number, z: number, w: number, d: number, h: number, giebel: F, stroh: F = REET): void {
  b.sattel(x, y, z, w, d, h, stroh, giebel, 'z', 0.45);
  b.stab([x, y + h + 0.05, z - d / 2 - 0.5], [x, y + h + 0.05, z + d / 2 + 0.5], 0.38, ton(stroh, 0.75));
  for (const s of [-1, 1]) {
    b.stab([x + s * (w / 2 + 0.45), y, z + d / 2 + 0.38], [x - s * 0.45, y + h + 0.65, z + d / 2 + 0.38], 0.13, HOLZ_ALT);
    b.stab([x + s * (w / 2 + 0.45), y - 0.05, z - d / 2], [x + s * (w / 2 + 0.45), y - 0.05, z + d / 2], 0.2, ton(stroh, 0.72));
  }
}

/** Die weiße Lehmziegelmauer: Steinsockel, glatter Kalkputz, Fensterreihe mit Läden, Schindeldach, Torturm. */
export function heuneburgMauerWerk(b: Netz): void {
  const z = -24;
  const weiss: F = [244, 239, 224];
  const schindel: F = [102, 94, 86];
  const laden: F = [110, 82, 56];
  const schindeln = (x: number, y: number, w: number, d: number, h: number) => {
    b.sattel(x, y, z, w, d, h, schindel, weiss, 'x', 0.15);
    // Schindelreihen als feine Leisten auf beiden Dachflächen.
    for (const s of [-1, 1]) for (const t of [0.25, 0.55, 0.85])
      b.stab([x - w / 2, y + h * (1 - t) + 0.04, z + s * (d / 2 + 0.15) * t], [x + w / 2, y + h * (1 - t) + 0.04, z + s * (d / 2 + 0.15) * t], 0.09, ton(schindel, 0.72 + t * 0.2));
  };
  const strecke = (x0: number, x1: number) => {
    const x = (x0 + x1) / 2;
    const w = x1 - x0;
    const n = Math.round(w / 1.2);
    for (let i = 0; i < n; i += 1) {
      const sw = w / n;
      b.box(x0 + (i + 0.5) * sw, 0, z, sw, 0.75 + rauschen(i + x0) * 0.15, 2.7, ton(SOCKEL, 0.8 + rauschen(i * 3 + x0) * 0.3));
    }
    b.box(x, 0.75, z, w, 4.85, 2.4, weiss);
    const fenster = Math.max(1, Math.round(w / 2.3));
    for (let i = 0; i < fenster; i += 1) {
      const fx = x0 + ((i + 0.5) * w) / fenster;
      b.fenster(fx, 4.1, z + 1.2, 1.05, 1.15, LOCH);
      b.box(fx, 4.05, z + 1.38, 1.15, 0.5, 0.16, laden);
    }
    schindeln(x, 5.6, w, 3.7, 1.7);
  };
  strecke(-27, -12);
  strecke(-12, -3.2);
  strecke(3.2, 12);
  strecke(12, 27);
  // Vorspringender Torbau mit eigenem, höherem Dach.
  for (const s of [-1, 1]) {
    b.box(s * 2.7, 0, z + 0.9, 1.8, 0.8, 3.6, SOCKEL);
    b.box(s * 2.7, 0.8, z + 0.9, 1.7, 5.9, 3.5, weiss);
    b.fenster(s * 2.7, 4.9, z + 2.65, 0.8, 0.9, LOCH);
    b.box(s * 1.5, 0, z - 0.4, 0.7, 4.2, 0.2, laden);
  }
  b.box(0, 4.2, z + 0.9, 3.8, 2.5, 3.5, weiss);
  b.box(0, 4, z + 2.6, 3.8, 0.35, 0.25, HOLZ_ALT);
  b.fenster(0, 4.9, z + 2.65, 1, 0.9, LOCH);
  schindeln(0, 6.7, 8, 5.2, 2.2);
}

/** Rechteckiges Pfostenhaus: Flechtwerkwand mit sichtbaren Pfosten, hohes Strohdach; First nach Süden. */
export function keltenhaus(b: Netz): void {
  const lehm: F = [206, 172, 122];
  b.box(0, 0, 0, 6, 2.2, 7, lehm);
  for (const x of [-2.9, -1.45, 1.45, 2.9]) b.box(x, 0, 3.52, 0.24, 2.3, 0.14, HOLZ_ALT);
  b.fenster(0, 0, 3.53, 1.2, 1.9, LOCH);
  b.box(0, 2.15, 3.5, 6.1, 0.22, 0.2, HOLZ_ALT);
  reetdach(b, 0, 2.2, 0, 6.4, 7.4, 3.9, ton(lehm, 0.92), [112, 94, 70]);
  for (const s of [-1, 1]) b.stab([s * 1.9, 2.3, 3.8], [0, 4.6, 3.8], 0.15, HOLZ_ALT);
  b.box(0, 2.3, 3.75, 0.18, 3.4, 0.14, HOLZ_ALT);
}
