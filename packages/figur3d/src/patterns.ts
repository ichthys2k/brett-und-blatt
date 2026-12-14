import type { BlockPaint } from '@brett-und-blatt/engine';

/*
 * Muster der Klötzchen als kleine Pixelbilder (16 × 16, RGBA, Zeile 0 oben). Rein, damit die Tests sie ohne Browser
 * prüfen können; `textures.ts` macht daraus Texturen. Jede Seite eines Quaders zeigt dasselbe Bild.
 */

export const PATTERN_SIZE = 16;

function rgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Welche Farbe hat ein Bildpunkt? `base` = Grundfarbe (mit `alpha`), `accent` = Zweitfarbe, `clear` = durchsichtig. */
type Ink = 'base' | 'accent' | 'clear';

function inkAt(pattern: BlockPaint['pattern'], x: number, y: number): Ink {
  const cx = x + 0.5 - PATTERN_SIZE / 2;
  const cy = y + 0.5 - PATTERN_SIZE / 2;
  switch (pattern) {
    case 'streifen':
      return y % 4 < 2 ? 'accent' : 'base';
    case 'ringel':
      return y % 6 < 3 ? 'accent' : 'base';
    case 'punkte': {
      const shift = Math.floor(y / 6) % 2 === 0 ? 0 : 3;
      return (x + shift) % 6 >= 1 && (x + shift) % 6 <= 2 && y % 6 >= 1 && y % 6 <= 2 ? 'accent' : 'base';
    }
    case 'rauten':
      return Math.abs((x % 8) - 3.5) + Math.abs((y % 8) - 3.5) < 4 ? 'accent' : 'base';
    case 'halb':
      return x < PATTERN_SIZE / 2 ? 'base' : 'accent';
    case 'kreuz':
      return Math.abs(cx) < 2 || Math.abs(y + 0.5 - 6.5) < 2 ? 'accent' : 'base';
    case 'sohle':
      return y >= 12 ? 'accent' : 'base';
    case 'rahmen':
      return x < 2 || y < 2 || x >= PATTERN_SIZE - 2 || y >= PATTERN_SIZE - 2 ? 'accent' : 'base';
    case 'rahmenRund': {
      const r = Math.hypot(cx, cy);
      return r > 7.9 ? 'clear' : r > 5.6 ? 'accent' : 'base';
    }
    case 'stern': {
      const angle = Math.atan2(cy, cx) + Math.PI / 2;
      const reach = 3.4 + 4.2 * Math.abs(Math.cos((angle * 5) / 2));
      return Math.hypot(cx, cy) < reach ? 'accent' : 'base';
    }
    case 'herz': {
      const u = cx / 6.5;
      const v = -cy / 6.5 + 0.2;
      return (u * u + v * v - 1) ** 3 - u * u * v ** 3 <= 0 ? 'accent' : 'base';
    }
    case 'maske':
      return Math.hypot(cx + 3.5, cy) < 2.4 || Math.hypot(cx - 3.5, cy) < 2.4 ? 'clear' : Math.abs(cx) < 1 ? 'accent' : 'base';
    case 'nase':
      return x >= 5 && x <= 10 && y >= 1 && y <= 4 ? 'accent' : 'base';
    default:
      return 'base';
  }
}

/**
 * Pixelbild eines Anstrichs. Rahmen, Stern und Herz zeigen die Zweitfarbe (sonst die Grundfarbe) als festen Rand bzw.
 * feste Form, das Innere in der Grundfarbe mit `alpha` (Brillengläser).
 */
export function patternPixels(paint: BlockPaint): Uint8ClampedArray {
  const data = new Uint8ClampedArray(PATTERN_SIZE * PATTERN_SIZE * 4);
  const base = rgb(paint.color);
  const outline = paint.pattern === 'rahmen' || paint.pattern === 'rahmenRund' || paint.pattern === 'stern' || paint.pattern === 'herz';
  const accent = rgb(paint.accent ?? (outline ? paint.color : paint.color));
  const baseAlpha = Math.round((paint.alpha ?? 1) * 255);
  for (let y = 0; y < PATTERN_SIZE; y++) {
    for (let x = 0; x < PATTERN_SIZE; x++) {
      const ink = inkAt(paint.pattern, x, y);
      const at = (y * PATTERN_SIZE + x) * 4;
      const color = ink === 'accent' ? accent : base;
      data[at] = color[0];
      data[at + 1] = color[1];
      data[at + 2] = color[2];
      data[at + 3] = ink === 'clear' ? 0 : ink === 'accent' ? 255 : baseAlpha;
    }
  }
  return data;
}
