/**
 * Grundformen für die Figurenstile „kantig“ und „wild“. Zeichenfläche wie in `svg.ts`
 * (x um 101, Boden bei y = 228, sichtbar -6…212 × -6…240). Gelenke: `head`, `body`, `arm-h`, `arm-v`, `feet`, `eye`.
 */
import type { FigureId, Mood } from '../types';

export type FigureDraw = (mood: Mood) => string;
export type FigureSet = Partial<Record<FigureId, FigureDraw>>;

export const INK = '#17121f';
const attr = (extra: Record<string, string | number>) =>
  Object.entries(extra)
    .map(([k, v]) => ` ${k}="${v}"`)
    .join('');

/** Fläche mit Umriss. */
export const P = (d: string, fill: string, width = 4, stroke = INK) => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/>`;
/** Fläche ohne Umriss (Schatten, Glanz). */
export const F = (d: string, fill: string, opacity = 1) => `<path d="${d}" fill="${fill}" opacity="${opacity}"/>`;
/** Strich. */
export const L = (d: string, color = INK, width = 4) => `<path class="bn2-line" d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
export const C = (cx: number, cy: number, r: number, fill: string, extra: Record<string, string | number> = {}) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"${attr(extra)}/>`;
export const E = (cx: number, cy: number, rx: number, ry: number, fill: string, extra: Record<string, string | number> = {}) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}"${attr(extra)}/>`;
export const G = (joint: 'head' | 'body' | 'arm-h' | 'arm-v' | 'feet' | 'eye', ...content: string[]) => `<g class="bn2-${joint}">${content.join('')}</g>`;
export const posed = (transform: string, ...content: string[]) => `<g transform="${transform}">${content.join('')}</g>`;

/**
 * Stil „kantig“: schmales Auge mit schrägem Lid und Schlitzpupille. `dir` 1 = linkes, -1 = rechtes Auge.
 * Gewonnen: lachend zugekniffen; müde: fast geschlossen.
 */
export function sharpEye(mood: Mood, x: number, y: number, dir: 1 | -1, iris: string): string {
  const s = dir;
  if (mood === 'won') return G('eye', L(`M${x - 13} ${y + 5} Q${x} ${y - 8} ${x + 13} ${y + 5}`, INK, 5));
  if (mood === 'down') return G('eye', P(`M${x - 13} ${y + 1} L${x + 13} ${y + 1} Q${x} ${y + 10} ${x - 13} ${y + 1}Z`, '#fff6dc', 3), F(`M${x - 3} ${y + 1} h6 v5 h-6Z`, iris));
  return G(
    'eye',
    P(`M${x - 14 * s} ${y - 7} L${x + 13 * s} ${y + 1} Q${x + 9 * s} ${y + 9} ${x - 3 * s} ${y + 8} Q${x - 12 * s} ${y + 5} ${x - 14 * s} ${y - 7}Z`, '#fff6dc', 3),
    F(`M${x - 4} ${y - 2} h9 v7 q-4 4 -9 0Z`, iris),
    F(`M${x - 0.5} ${y - 1} h2.5 v9 h-2.5Z`, INK),
  );
}

/** Stil „wild“: glühendes Auge ohne Pupille. Gewonnen: glühende Bögen; müde: schwaches Glimmen. */
export function glowEye(mood: Mood, x: number, y: number, dir: 1 | -1, color: string): string {
  const s = dir;
  const halo = E(x, y + 2, 20, 12, color, { opacity: mood === 'down' ? 0.12 : 0.28 });
  if (mood === 'won') return G('eye', halo, L(`M${x - 12} ${y + 5} Q${x} ${y - 8} ${x + 12} ${y + 5}`, color, 5));
  if (mood === 'down') return G('eye', halo, P(`M${x - 12} ${y + 2} L${x + 12} ${y + 2} Q${x} ${y + 8} ${x - 12} ${y + 2}Z`, color, 2.5));
  return G('eye', halo, P(`M${x - 13 * s} ${y - 6} L${x + 12 * s} ${y + 2} Q${x} ${y + 11} ${x - 13 * s} ${y - 6}Z`, color, 2.5), F(`M${x - 3 * s} ${y} l${7 * s} 3 l${-4 * s} 3Z`, '#fff', 0.95));
}

/** Schräge Brauen über den Augen: grimmig, beim Gewinnen gehoben, müde nach außen hängend. */
export function brows(mood: Mood, y: number, left = 62, right = 138, inner = 16, color = INK, width = 7): string {
  const [li, ri] = [101 - inner / 2 - 3, 101 + inner / 2 + 3];
  if (mood === 'won') return L(`M${left + 6} ${y - 2} Q${(left + li) / 2} ${y - 10} ${li} ${y - 2}`, color, 4) + L(`M${ri} ${y - 2} Q${(ri + right) / 2} ${y - 10} ${right - 6} ${y - 2}`, color, 4);
  const [outer, mid] = mood === 'down' ? [y + 10, y - 2] : [y - 4, y + 10];
  return L(`M${left} ${outer} L${li} ${mid}`, color, width) + L(`M${right} ${outer} L${ri} ${mid}`, color, width);
}
