import { useSyncExternalStore } from 'react';
import { STICKER_SPRITE } from './stickerSprite';

/*
 * Symbole im Aussehen „Sticker“: weißer Stanzrand, dunkle Kontur, flache Farbe. Welches Aussehen gilt, steht als
 * `data-look` an `<html>`; ohne Seite (Tests, Server) und in Apps ohne Aussehen bleibt das Strich-Symbol.
 */
const INK = '#2b2233';

function subscribe(onChange: () => void): () => void {
  if (typeof MutationObserver === 'undefined' || typeof document === 'undefined') return () => {};
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-look'] });
  return () => observer.disconnect();
}

export const isStickerLook = () => typeof document !== 'undefined' && document.documentElement.dataset.look === 'sticker';

export const useStickerLook = (): boolean => useSyncExternalStore(subscribe, isStickerLook, () => false);

const group = (shapes: string, fill: string, stroke: string, width: number) =>
  shapes ? `<g fill="${fill}" stroke="${stroke}" stroke-width="${width}">${shapes}</g>` : '';

/** Innerer Teil des SVG eines Sticker-Symbols; `undefined`, wenn es den Namen nicht gibt. */
export function stickerBody(name: string): string | undefined {
  const entry = STICKER_SPRITE[name];
  return entry && stickerFrom(...entry);
}

/** Dasselbe für Zeichnungen außerhalb der Symbolschrift: Farbe, Flächen, Linien, gefüllte Punkte. */
export function stickerFrom(color: string, fills: string, lines: string, dots: string): string {
  const border = group(fills + lines + dots, 'none', '#fff', 6.4) + group(fills + dots, '#fff', '#fff', 6.4);
  // Ohne Fläche (Pfeile, Kreuze) wird die Linie selbst farbig und dunkel umrandet.
  if (!fills && !dots) return border + group(lines, 'none', INK, 4.2) + group(lines, 'none', color, 1.7);
  return border + group(fills, color, INK, 1.8) + group(dots, color, INK, 1.8) + group(lines, 'none', INK, 1.8);
}
