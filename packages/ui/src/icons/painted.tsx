import type { CSSProperties } from 'react';
import { isStickerLook, useStickerLook } from './stickerLook';

const FILES = import.meta.glob<string>('./gemalt/*.webp', { eager: true, query: '?url', import: 'default' });

const STICKERS = import.meta.glob<string>('./sticker/gemalt/*.svg', { eager: true, query: '?no-inline', import: 'default' });

/** Adresse eines gemalten Symbols aus `icons/gemalt` (#1518), oder `undefined`, wenn es keines gibt. */
export function paintedUrl(name: string): string | undefined {
  const sticker = isStickerLook() ? STICKERS[`./sticker/gemalt/${name}.svg`] : undefined;
  return sticker ?? FILES[`./gemalt/${name}.webp`];
}

export interface PaintedIconProps {
  /** Dateiname ohne Endung, z. B. `rolle-wolf`. */
  name: string;
  /** Kantenlänge in px oder als CSS-Länge; ohne Angabe 1,3-mal so groß wie die Schrift. */
  size?: number | string;
  /** Name für Vorlesegeräte; ohne `label` ist das Bild reine Zierde. */
  label?: string;
  className?: string;
  style?: CSSProperties;
}

/** Ein gemaltes, mehrfarbiges Symbol in der Größe eines Emoji. */
export function PaintedIcon({ name, size = '1.3em', label, className, style }: PaintedIconProps) {
  useStickerLook();
  const url = paintedUrl(name);
  if (!url) return null;
  return (
    <img
      className={className ? `bub-painted ${className}` : 'bub-painted'}
      src={url}
      alt={label ?? ''}
      draggable={false}
      decoding="async"
      style={{ display: 'inline-block', width: size, height: size, verticalAlign: '-0.3em', objectFit: 'contain', ...style }}
    />
  );
}
