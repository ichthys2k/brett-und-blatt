/*
 * Die Pyramiden von Gizeh und die Sphinx nach Fotos: Pyramiden aus vielen flachen Steinlagen (Chephren mit dem Rest der
 * glatten Verkleidung an der Spitze), die Sphinx als liegender Löwe mit Königskopftuch und abgebrochener Nase.
 */
import { Netz, rauschen, ton, type F } from './netz';

const SAND: F = [216, 180, 120];
const FELS: F = [200, 162, 108];
const DUNKEL: F = [96, 70, 50];

/** Pyramide der Kantenlänge `k` und Höhe `h`; `haube` = Anteil der glatten Spitze. */
export function pyramide(b: Netz, k: number, h: number, haube = 0): void {
  const lagen = Math.round(k * 0.95);
  const bis = Math.round(lagen * (1 - haube));
  const dy = h / lagen;
  for (let i = 0; i < bis; i += 1) {
    const w0 = k * (1 - i / lagen);
    const w1 = w0 - (k / lagen) * 0.4;
    b.turm(0, i * dy, 0, w0, w1, dy, ton(SAND, 0.9 + rauschen(i * 3 + k) * 0.18));
  }
  if (haube) b.turm(0, bis * dy, 0, k * haube * 1.06, 0, h - bis * dy, [238, 218, 176]);
  else b.turm(0, bis * dy - 0.01, 0, k / lagen, 0, dy, SAND);
}

export function sphinx(b: Netz): void {
  b.box(0, 0, 0.4, 6.4, 0.5, 14, ton(FELS, 0.86));
  // Rumpf mit Hinterläufen und Brust.
  b.loft([[0, 0.5, -2, 2, 4.6], [0, 1.8, -2.1, 2.2, 4.5], [0, 3, -1.8, 1.7, 3.9], [0, 3.6, -1.4, 0.9, 3]], 12, FELS, 0.04, 2);
  for (const s of [-1, 1]) {
    b.loft([[s * 1.8, 0.5, -4.6, 1.1, 1.9], [s * 1.8, 2, -4.8, 1.15, 1.7], [s * 1.6, 3, -4.9, 0.7, 1.1]], 10, SAND, 0.03, 8);
    b.box(s * 2.4, 0.5, -3.4, 0.9, 0.8, 2.6, SAND);
    // Vorderpranken mit Zehen.
    b.box(s * 1.45, 0.5, 4.4, 1.25, 1, 5, SAND);
    for (const t of [-0.4, 0, 0.4]) b.box(s * 1.45 + t, 0.5, 7.05, 0.34, 0.7, 0.4, ton(SAND, 0.92));
  }
  b.box(0, 0.5, 4.2, 0.9, 1.5, 0.3, [150, 112, 84]);
  b.loft([[0, 0.5, 1.9, 1.9, 1.4], [0, 2.4, 1.9, 1.75, 1.35], [0, 4, 1.9, 1.15, 1.05], [0, 4.6, 2, 0.95, 0.9]], 12, SAND, 0.03, 4);
  // Kopftuch (Nemes): hinten breit, seitlich bis auf die Schultern, mit Streifen.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i += 1) {
      const y = 3.5 + i * 0.5;
      b.box(s * (1.72 - i * 0.14), y, 2.25, 0.95, 0.5, 0.8, ton(SAND, i % 2 ? 0.82 : 1.02));
    }
    b.box(s * 1.15, 2.6, 2.95, 0.65, 1.3, 0.4, ton(SAND, 0.94));
  }
  b.loft([[0, 4.6, 1.5, 1.6, 0.9], [0, 5.9, 1.6, 1.55, 1], [0, 6.8, 1.8, 1.25, 1.05], [0, 7.3, 1.9, 0.6, 0.7]], 10, ton(SAND, 0.93));
  // Gesicht: Kinn, Wangen, Stirn; Nase fehlt.
  b.loft([[0, 4.25, 2.75, 0.4, 0.4], [0, 4.7, 2.75, 0.85, 0.65], [0, 5.6, 2.7, 1.05, 0.75], [0, 6.35, 2.65, 0.9, 0.7], [0, 6.6, 2.6, 0.7, 0.55]], 12, [222, 184, 128]);
  for (const s of [-1, 1]) {
    b.box(s * 0.44, 5.62, 3.42, 0.5, 0.18, 0.08, DUNKEL);
    b.box(s * 0.44, 5.9, 3.4, 0.62, 0.12, 0.1, ton(SAND, 0.8));
  }
  b.box(0, 5.05, 3.44, 0.28, 0.4, 0.08, ton(SAND, 0.72));
  b.box(0, 4.68, 3.38, 0.7, 0.14, 0.08, [168, 110, 84]);
  b.box(0, 6.5, 3.1, 1.7, 0.18, 0.35, ton(SAND, 0.84));
  b.box(0, 6.68, 3.2, 0.22, 0.45, 0.18, ton(SAND, 0.8));
}
