/*
 * Sticker-Stil der 2D-Spielfigur („knuffige Papierfigur“): neue Maße, Innenlinien und Stanzrand. Reine
 * Textumformung der eigenen Zeichnung aus `figureSvg.ts`; Skelett, Clips und 3D-Figur bleiben, wie sie sind.
 */

export const STICKER_INK = '#2b2233';

/** Statisch skalieren um einen Punkt (liegt innerhalb oder außerhalb der Gelenke, nie dazwischen animiert). */
export const scaleAt = (x: number, y: number, sx: number, sy = sx): string => `translate(${x} ${y}) scale(${sx} ${sy}) translate(${-x} ${-y})`;
export const within = (transform: string, inner: string): string => `<g transform="${transform}">${inner}</g>`;

/** Kopf etwas größer, um das Kinn. */
export const HEAD_GROW = 1.18;
export const HEAD_AT = 132;
/** Oberkörper rutscht um so viel nach unten, weil die Beine kürzer sind. */
export const DROP = 16;
/** Beine: kürzer und etwas breiter, die Sohle bleibt bei y = 250. */
export const LEG_X = 1.12;
export const LEG_Y = 0.66;
export const legY = (y: number): number => Math.round((250 - (250 - y) * LEG_Y) * 10) / 10;
/** Tier größer und etwas nach rechts gerückt. */
export const PET_GROW = 1.25;
export const PET_SHIFT = 14;

const SHAPE = /<(path|circle|ellipse|rect|polygon)\b([^>]*?)\/>/g;
const attr = (attrs: string, name: string): string | undefined => new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(attrs)?.[1];

/** Tuschelinien um die einzelnen Teile: nur gefüllte, größere Formen ohne eigene Linie; Gelenkkreise und Gesicht nie. */
export function inkLines(markup: string): string {
  return markup.replace(SHAPE, (all, tag: string, attrs: string) => {
    const fill = attr(attrs, 'fill');
    if (!fill?.startsWith('#') || attr(attrs, 'stroke') || attr(attrs, 'opacity') || /\sdata-(?:joint|noline)/.test(attrs)) return all;
    const small = (name: string, min: number) => {
      const value = attr(attrs, name);
      return value !== undefined && Number(value) < min;
    };
    if (small('r', 7) || small('rx', 6.5) && tag === 'ellipse' || tag === 'rect' && (small('width', 11) || small('height', 11))) return all;
    return `<${tag}${attrs} stroke="${STICKER_INK}" stroke-width="2" stroke-linejoin="round"/>`;
  });
}

/** Nimmt Formen (etwa das Gesicht) von den Innenlinien aus. */
export const noLine = (markup: string): string => markup.replace(/<(path|circle|ellipse|rect|polygon)\b/g, '<$1 data-noline="1"');

/** Silhouette in einer Farbe: jede Form gefüllt und um `extra` breiter umrandet; Gruppen und Gelenke bleiben. */
export function silhouette(markup: string, paint: string, extra: number): string {
  return markup
    .replace(/<g\b[^>]*>/g, (open) => open.replace(/\s(?:fill|stroke|stroke-width|opacity)="[^"]*"/g, ''))
    .replace(SHAPE, (_all, tag: string, attrs: string) => {
      const lined = attr(attrs, 'stroke') !== undefined && attr(attrs, 'stroke') !== 'none';
      const own = lined ? Number(attr(attrs, 'stroke-width') ?? 1) : 0;
      const open = attr(attrs, 'fill') === 'none';
      const rest = attrs.replace(/\s(?:fill|stroke|stroke-width|stroke-linejoin|stroke-linecap|stroke-dasharray|opacity|fill-rule)="[^"]*"/g, '');
      return `<${tag}${rest} fill="${open ? 'none' : paint}" stroke="${paint}" stroke-width="${Math.round((own + extra) * 10) / 10}" stroke-linejoin="round" stroke-linecap="round"/>`;
    });
}

/**
 * Voller Rand: zusätzlich weicher Schatten und eigene Tuschekontur um den weißen Stanzrand. Jede dieser Schichten ist eine
 * ganze Kopie der Figur, die mitbewegt wird; ohne sie zeichnen ältere Geräte deutlich schneller. `true` stellt den
 * früheren Rand wieder her.
 */
export const FULL_RIM = false;

/** Aufkleber: weißer Stanzrand (im vollen Rand mit Schatten und Tuschekontur) und obenauf die Zeichnung. `rim` verbreitert den Rand (kleine Anzeigen). */
export function asSticker(rimShape: string, drawing: string, rim = 1, scale = 1): string {
  const white = (20 * rim) / scale;
  return (
    (FULL_RIM ? `<g data-sticker="schatten" transform="translate(3 5)" opacity=".2">${silhouette(rimShape, '#1b1530', white)}</g>` : '') +
    `<g data-sticker="rand">${silhouette(rimShape, '#fff', white)}</g>` +
    (FULL_RIM ? `<g data-sticker="kontur">${silhouette(rimShape, STICKER_INK, 7 / scale)}</g>` : '') +
    drawing
  );
}
