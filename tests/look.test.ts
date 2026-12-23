import { describe, expect, it } from 'vitest';

// CSS liefert Vitest leer aus (auch mit `?raw`), deshalb direkt von der Platte lesen.
const fs = (globalThis as unknown as { process: { getBuiltinModule(name: 'node:fs'): { readFileSync(path: URL, encoding: 'utf8'): string } } }).process.getBuiltinModule('node:fs');
const css = fs.readFileSync(new URL('../apps/web/src/look.css', import.meta.url), 'utf8');
const blocks = [...css.matchAll(/:root\[data-look='tavern'\]\s*\{([^}]*)\}/g)].map((match) => Object.fromEntries([...match[1]!.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/g)].map((entry) => [entry[1]!, entry[2]!])));

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light! + 0.05) / (dark! + 0.05);
}

/** Vorder- und Hintergründe, die in der Oberfläche zusammen vorkommen. */
const PAIRS = [
  ['color-ink', 'color-bg'],
  ['color-ink', 'color-surface'],
  ['color-ink', 'color-surface-2'],
  ['color-muted', 'color-bg'],
  ['color-muted', 'color-surface'],
  ['color-muted', 'color-surface-2'],
  ['color-accent', 'color-bg'],
  ['color-accent', 'color-surface'],
  ['color-accent-ink', 'color-accent'],
  ['color-warning', 'color-surface'],
  ['color-danger', 'color-surface'],
  ['tavern-sign-ink', 'tavern-wood'],
  ['tavern-sign-ink', 'tavern-wood-dark'],
  ...['board', 'cards', 'family', 'math', 'oak', 'walnut', 'green-felt', 'red-felt', 'slate', 'marble'].flatMap(
    (room) => [['color-ink', `tavern-table-${room}`], ['color-muted', `tavern-table-${room}`]] as const,
  ),
] as const;

describe('Aussehen Taverne: Kontraste nach WCAG AA', () => {
  it('hat einen hellen und einen dunklen Token-Block', () => {
    expect(blocks).toHaveLength(2);
  });

  for (const [index, name] of ['hell', 'dunkel'].entries()) {
    for (const [fore, back] of PAIRS) {
      it(`${name}: ${fore} auf ${back} erreicht 4,5:1`, () => {
        expect(contrast(blocks[index]![fore]!, blocks[index]![back]!)).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});

/**
 * Gemessene dunkelste und hellste Stellen der übernommenen Tischtexturen (#313).
 * Garantiert, dass Schrift überall auf der gemalten Fläche WCAG AA (≥ 4,5:1) erreicht.
 */
const TEXTURE_EXTREMES: Record<string, { theme: 'hell' | 'dunkel'; min: string; max: string }> = {
  'oak-light': { theme: 'hell', min: '#c3a977', max: '#f1d9a8' },
  'walnut-light': { theme: 'hell', min: '#cfb18b', max: '#dfc39d' },
  'green-felt-light': { theme: 'hell', min: '#b4c1a6', max: '#c0ceae' },
  'oak-dark': { theme: 'dunkel', min: '#261609', max: '#352818' },
  'walnut-dark': { theme: 'dunkel', min: '#19100f', max: '#34251d' },
  'green-felt-dark': { theme: 'dunkel', min: '#0d2818', max: '#0f2b1b' },
  'red-felt-light': { theme: 'hell', min: '#d9aea8', max: '#e0c2b7' },
  'red-felt-dark': { theme: 'dunkel', min: '#1a0707', max: '#210e12' },
  'slate-light': { theme: 'hell', min: '#b2b7b8', max: '#dadedf' },
  'slate-dark': { theme: 'dunkel', min: '#111516', max: '#3c3e40' },
  'marble-light': { theme: 'hell', min: '#dfdcd2', max: '#faf9f0' },
  'marble-dark': { theme: 'dunkel', min: '#151611', max: '#343530' },
};

describe('Tischtexturen: Kontraste an dunkelster und hellster Stelle (#313)', () => {
  for (const [name, info] of Object.entries(TEXTURE_EXTREMES)) {
    const block = info.theme === 'hell' ? blocks[0]! : blocks[1]!;
    it(`${name}: color-ink auf dunkelster Stelle (${info.min}) erreicht mindestens 4,5:1`, () => {
      expect(contrast(block['color-ink']!, info.min)).toBeGreaterThanOrEqual(4.5);
    });
    it(`${name}: color-ink auf hellster Stelle (${info.max}) erreicht mindestens 4,5:1`, () => {
      expect(contrast(block['color-ink']!, info.max)).toBeGreaterThanOrEqual(4.5);
    });
  }
});

/** Mischt eine Schleierfarbe rgb(r g b / a) über eine Hintergrundfarbe (0 = Schwarz, 255 = Weiß). */
function blendOver(r: number, g: number, b: number, alpha: number, base: 0 | 255): string {
  const ch = (v: number) => Math.round(v * alpha + base * (1 - alpha)).toString(16).padStart(2, '0');
  return `#${ch(r)}${ch(g)}${ch(b)}`;
}

describe('Kulissen-Schleier: Lesbarkeit nach WCAG AA (#755)', () => {
  // Sucht die beiden Schleier-Regeln für `.kns-scene` (Einrichtung und Lobby: zuerst hell, dann dunkel).
  const veils = [
    ...css.matchAll(
      /\[data-scene\] \.kns-scene\s*\{\s*(?:\/\*[\s\S]*?\*\/\s*)?background-image:\s*linear-gradient\(rgb\((\d+)\s+(\d+)\s+(\d+)\s*\/\s*([\d.]+)\),\s*rgb\((\d+)\s+(\d+)\s+(\d+)\s*\/\s*([\d.]+)\)\)/g,
    ),
  ];

  it('hat einen hellen und einen dunklen Schleier für .kns-scene', () => {
    expect(veils).toHaveLength(2);
  });

  it('hell: color-ink erreicht auch auf dunkelstem Hintergrundbild (#000) mindestens 4,5:1', () => {
    const [, r1, g1, b1, a1, r2, g2, b2, a2] = veils[0]!;
    const top = blendOver(Number(r1), Number(g1), Number(b1), Number(a1), 0);
    const bottom = blendOver(Number(r2), Number(g2), Number(b2), Number(a2), 0);
    expect(contrast(blocks[0]!['color-ink']!, top)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(blocks[0]!['color-ink']!, bottom)).toBeGreaterThanOrEqual(4.5);
  });

  it('dunkel: color-ink erreicht auch auf hellstem Hintergrundbild (#fff) mindestens 4,5:1', () => {
    const [, r1, g1, b1, a1, r2, g2, b2, a2] = veils[1]!;
    const top = blendOver(Number(r1), Number(g1), Number(b1), Number(a1), 255);
    const bottom = blendOver(Number(r2), Number(g2), Number(b2), Number(a2), 255);
    expect(contrast(blocks[1]!['color-ink']!, top)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(blocks[1]!['color-ink']!, bottom)).toBeGreaterThanOrEqual(4.5);
  });

  it('blendet Kulissen bei prefers-contrast: more aus', () => {
    expect(css).toMatch(/@media\s*\(prefers-contrast:\s*more\)[^{]*\{[\s\S]*?\.kns-scene[\s\S]*?background-image:\s*none/);
  });
});



describe('Aussehen Sticker: Kontraste nach WCAG AA', () => {
  const sticker = fs.readFileSync(new URL('../apps/web/src/sticker.css', import.meta.url), 'utf8');
  const tokens = [...sticker.matchAll(/:root\[data-look='sticker'\]\s*\{([^}]*)\}/g)].map((match) => Object.fromEntries([...match[1]!.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\b/g)].map((entry) => [entry[1]!, entry[2]!])));
  const tiles = [1, 2, 3, 4, 5, 6].map((n) => `stk-tile-${n}`);
  const pairs = [
    ...PAIRS.filter(([, back]) => back.startsWith('color-')),
    ['color-ink', 'stk-highlight'],
    ...tiles.map((tile) => ['color-ink', tile] as const),
  ] as const;

  it('hat einen hellen und einen dunklen Token-Block', () => {
    expect(tokens).toHaveLength(2);
  });

  for (const [index, name] of ['hell', 'dunkel'].entries()) {
    for (const [fore, back] of pairs) {
      it(`${name}: ${fore} auf ${back} erreicht 4,5:1`, () => {
        expect(contrast(tokens[index]![fore]!, tokens[index]![back]!)).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});
