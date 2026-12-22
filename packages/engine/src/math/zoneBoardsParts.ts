/*
 * Kleine Bildbausteine für die Schaubilder (#2006): Pfeile, Figuren, Bäume, Häuser, Wolken. Sie werden von den Bildzonen-Tafeln für Geschichte,
 * Erdkunde, Chemie und Biologie gemeinsam benutzt. Zeichenhilfen für Formen und Masken stehen in `zoneBoardsDraw.ts`.
 */
import { blob, box, INK, line, oval, paint, poly, TONE, type Pt, type Shape } from './zoneBoardsDraw';

/** Punkte an einer Stelle mit Maßstab: `at(x, y, s)([[0, 0], …])`. */
export const at = (x: number, y: number, s = 1) => (pts: readonly Pt[]): Pt[] => pts.map(([a, b]) => [x + a * s, y + b * s] as const);

/** Gerader oder geknickter Linienzug ohne Glättung. */
export const straight = (pts: readonly Pt[], width = 2, color: string = INK, extra = ''): string =>
  `<path d="M${pts.map((p) => p.map((v) => Math.round(v * 100) / 100).join(' ')).join('L')}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;

/** Rahmen: Rechteck mit rechteckigem Loch (z. B. der Umgang um einen Hof). */
export const frame = (x: number, y: number, w: number, h: number, t: number): Shape =>
  poly([x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y], [x + t, y + t], [x + t, y + h - t], [x + w - t, y + h - t], [x + w - t, y + t], [x + t, y + t]);

/** Dicker Pfeil entlang einer glatten Linie, mit dunklem Umriss; die Spitze liegt auf dem letzten Punkt. */
export function flow(pts: readonly Pt[], color: string, width = 6): string {
  const [a, b] = [pts[pts.length - 2]!, pts[pts.length - 1]!];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const [ux, uy] = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  const head = width * 1.9;
  const base: Pt = [b[0] - ux * head, b[1] - uy * head];
  const shaft = [...pts.slice(0, -1), base];
  const half = width * 1.25;
  return line(shaft, width + 3) + paint(poly(b, [base[0] - uy * half, base[1] + ux * half], [base[0] + uy * half, base[1] - ux * half]), color, 1.6) + line(shaft, width, color);
}

/** Mensch als einfache Figur; (x, y) ist die Mitte der Füße, bei `s` = 1 etwa 36 Einheiten hoch. */
export const person = (x: number, y: number, s: number, coat: string): string =>
  paint(blob(...at(x, y, s)([[-8, 0], [-8, -12], [-6, -22], [0, -25], [6, -22], [8, -12], [8, 0]])), coat, 1.6) + paint(oval(x, y - 30 * s, 5.6 * s), TONE.skin, 1.6);

export const leafTree = (x: number, y: number, s = 1, color: string = TONE.green): string =>
  paint(box(x - 1.8 * s, y - 9 * s, 3.6 * s, 9 * s), TONE.brown, 1.2) + paint(blob(...at(x, y, s)([[-9, -10], [-10, -17], [-4, -24], [4, -24], [10, -17], [9, -10], [0, -7]])), color, 1.4);

export const conifer = (x: number, y: number, s = 1): string =>
  paint(box(x - 1.5 * s, y - 5 * s, 3 * s, 5 * s), TONE.brown, 1.2) + paint(poly(...at(x, y, s)([[-8, -4], [0, -26], [8, -4]])), TONE.greenDeep, 1.4);

/** Haus von vorn; (x, y) ist die linke untere Ecke. */
export const house = (x: number, y: number, w: number, h: number, wall: string = TONE.cream, roof: string = TONE.red): string =>
  paint(box(x, y - h, w, h), wall, 1.5) + paint(poly([x - 2.5, y - h], [x + w / 2, y - h - w * 0.55], [x + w + 2.5, y - h]), roof, 1.5) + paint(box(x + w / 2 - w * 0.1, y - h * 0.55, w * 0.2, h * 0.55), TONE.brown, 1.1);

/** Umriss einer Wolke mit Mitte (x, y), bei `s` = 1 etwa 80 × 36 Einheiten. */
export const cloud = (x: number, y: number, s = 1): Shape => blob(...at(x, y, s)([[-38, 12], [-42, 2], [-32, -8], [-22, -8], [-14, -19], [4, -21], [14, -12], [28, -13], [39, -2], [38, 11], [20, 16], [-20, 16]]));

/** Weidetier (Kuh) von der Seite, nach links gewandt; (x, y) ist die Mitte am Boden. */
export const cow = (x: number, y: number, s = 1, color: string = TONE.brown): string => {
  const p = at(x, y, s);
  return (
    [-8, -4, 7, 11].map((d) => straight(p([[d, -6], [d, 0]]), 2.4 * s)).join('') +
    paint(blob(...p([[-10, -16], [10, -16], [14, -10], [12, -4], [-8, -4], [-12, -9]])), color, 1.4) +
    paint(blob(...p([[-10, -17], [-18, -17], [-21, -12], [-17, -9], [-10, -11]])), color, 1.4) +
    straight(p([[13, -14], [16, -8], [15, -4]]), 1.4 * s)
  );
};

export const sun = (x: number, y: number, r = 13): string =>
  Array.from({ length: 8 }, (_, i) => {
    const [c, s] = [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)];
    return straight([[x + c * (r + 4), y + s * (r + 4)], [x + c * (r + 10), y + s * (r + 10)]], 2.6, TONE.orange);
  }).join('') + paint(oval(x, y, r), TONE.yellow, 1.8);
