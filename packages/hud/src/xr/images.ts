/*
 * Gegenstandsbilder auf den VR-Tafeln (#1802): Die Tafeln sind Canvas-Zeichnungen, Bildadressen müssen dafür erst geladen
 * sein. Der Haken lädt jede Adresse einmal und zählt hoch, sobald eine fertig ist, damit die Tafel neu gezeichnet wird.
 */
import { useEffect, useState } from 'react';
import type { HudIcon } from '../light/items';

const geladen = new Map<string, HTMLImageElement>();

/** Bildadresse eines Symbols, die sich so auf die Tafel zeichnen lässt (keine Formen in Textfarbe). */
export const xrImageSrc = (icon: HudIcon | null | undefined): string | null => (icon?.kind === 'image' && !icon.mask ? icon.src : null);

/** Fertig geladene Bilder zu `srcs`; `loaded` ändert sich, sobald eines dazukommt. */
export function useXrImages(srcs: readonly (string | null | undefined)[]): { get: (src: string | null | undefined) => HTMLImageElement | null; loaded: number } {
  const [, setTick] = useState(0);
  const wanted = srcs.filter((s): s is string => Boolean(s));
  const key = wanted.join('\n');
  useEffect(() => {
    let alive = true;
    for (const src of wanted) {
      if (geladen.has(src)) continue;
      const image = new Image();
      image.onload = () => {
        geladen.set(src, image);
        if (alive) setTick((t) => t + 1);
      };
      image.src = src;
    }
    return () => {
      alive = false;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return { get: (src) => (src ? (geladen.get(src) ?? null) : null), loaded: wanted.filter((s) => geladen.has(s)).length };
}
