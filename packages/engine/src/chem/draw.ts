/* Zeichenhelfer der Chemie-Figuren (#2006): SVG-Bausteine mit `currentColor`, festem Orange und Blau. Nur Zahlen und feste Texte. */
import { MathError } from '../math/rational';

export const ACCENT = '#e8590c';
export const BLUE = '#457b9d';
export const INK = 'currentColor';

export const fmt = (x: number): string => String(Math.round(x * 100) / 100);
export const de = (x: number): string => String(Math.round(x * 1000) / 1000).replace('-', '−').replace('.', ',');
export const need = (ok: boolean, msg: string): void => {
  if (!ok) throw new MathError(msg);
};
export const intIn = (x: number, lo: number, hi: number, what: string): void => need(Number.isInteger(x) && x >= lo && x <= hi, `${what} muss eine ganze Zahl von ${lo} bis ${hi} sein, nicht ${de(x)}`);

export const line = (x1: number, y1: number, x2: number, y2: number, width = 2, color = INK, extra = ''): string =>
  `<line x1="${fmt(x1)}" y1="${fmt(y1)}" x2="${fmt(x2)}" y2="${fmt(y2)}" stroke="${color}" stroke-width="${width}" stroke-linecap="round"${extra}/>`;
export const text = (x: number, y: number, s: string, size = 10, extra = '', anchor = 'middle', color = INK): string =>
  `<text x="${fmt(x)}" y="${fmt(y)}" font-size="${size}" text-anchor="${anchor}" fill="${color}" font-family="system-ui, sans-serif"${extra}>${s}</text>`;
export const BOLD = ' font-weight="700"';
/** Rechteck, Kreis, Ellipse und Pfad mit Füllung und Rand (`none`, wenn leer). */
const paint = (fill: string, opacity: number, stroke: string, width: number): string => ` fill="${fill}"${opacity < 1 && fill !== 'none' ? ` fill-opacity="${opacity}"` : ''}${width > 0 ? ` stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"` : ''}`;
export const rect = (x: number, y: number, w: number, h: number, fill = 'none', opacity = 1, width = 2, stroke = INK, rx = 0): string =>
  `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}"${rx ? ` rx="${rx}"` : ''}${paint(fill, opacity, stroke, width)}/>`;
export const circle = (cx: number, cy: number, r: number, fill = 'none', opacity = 1, width = 2, stroke = INK): string => `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(r)}"${paint(fill, opacity, stroke, width)}/>`;
export const ellipse = (cx: number, cy: number, rx: number, ry: number, fill = 'none', opacity = 1, width = 2, stroke = INK): string =>
  `<ellipse cx="${fmt(cx)}" cy="${fmt(cy)}" rx="${fmt(rx)}" ry="${fmt(ry)}"${paint(fill, opacity, stroke, width)}/>`;
export const path = (d: string, fill = 'none', opacity = 1, width = 2, stroke = INK): string => `<path d="${d}"${paint(fill, opacity, stroke, width)}/>`;
/** Pfeil mit gefüllter Spitze. */
export function arrow(x1: number, y1: number, x2: number, y2: number, width = 2, color = INK): string {
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const [ux, uy] = [(x2 - x1) / len, (y2 - y1) / len];
  const [bx, by] = [x2 - ux * 8, y2 - uy * 8];
  return line(x1, y1, bx, by, width, color) + path(`M${fmt(x2)} ${fmt(y2)} L${fmt(bx - uy * 4)} ${fmt(by + ux * 4)} L${fmt(bx + uy * 4)} ${fmt(by - ux * 4)} Z`, color, 1, 0);
}
