import { describe, expect, it } from 'vitest';

// Kontraste der Pass-Seite (#563, #565) in hell und dunkel, im Aussehen „Schlicht“
// (Tokens aus styles.css) und „Sticker“ (Tokens aus sticker.css); Verfahren wie tests/look.test.ts.
const fs = (globalThis as unknown as { process: { getBuiltinModule(name: 'node:fs'): { readFileSync(path: URL, encoding: 'utf8'): string } } }).process.getBuiltinModule('node:fs');
const read = (name: string) => fs.readFileSync(new URL(`../apps/web/src/${name}`, import.meta.url), 'utf8');

type Tokens = Record<string, string>;
const tokensIn = (block: string): Tokens => Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((entry) => [entry[1]!, entry[2]!]));

const styles = read('styles.css');
const plainLight = tokensIn(/@theme\s*\{([^}]*)\}/.exec(styles)![1]!);
const plainDark = tokensIn(/prefers-color-scheme: dark\)\s*\{\s*:root\s*\{([^}]*)\}/.exec(styles)![1]!);
const stickerBlocks = [...read('sticker.css').matchAll(/:root\[data-look='sticker'\]\s*\{([^}]*)\}/g)].map((match) => tokensIn(match[1]!));

const VARIANTS: Record<string, Tokens> = {
  'Schlicht hell': plainLight,
  'Schlicht dunkel': plainDark,
  'Sticker hell': stickerBlocks[0]!,
  'Sticker dunkel': stickerBlocks[1]!,
};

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

/** Schrift der Pass-Seite auf ihren Hintergründen (WCAG AA für Text: 4,5 : 1). */
const TEXT_PAIRS = [
  ['color-ink', 'color-bg'],
  ['color-ink', 'color-surface'],
  ['color-ink', 'color-surface-2'],
  ['color-muted', 'color-bg'],
  ['color-muted', 'color-surface'],
  ['color-muted', 'color-surface-2'],
  ['color-accent', 'color-surface'],
  ['color-accent', 'color-surface-2'],
  ['color-accent-ink', 'color-accent'],
  ['color-warning', 'color-surface'],
  ['color-danger', 'color-surface'],
] as const;

describe('Pass-Seite: Kontraste in hell und dunkel', () => {
  it('liest alle vier Token-Blöcke', () => {
    for (const tokens of Object.values(VARIANTS)) expect(tokens['color-ink']).toBeDefined();
  });

  for (const [name, tokens] of Object.entries(VARIANTS)) {
    for (const [fore, back] of TEXT_PAIRS) {
      it(`${name}: ${fore} auf ${back} erreicht 4,5:1`, () => {
        expect(contrast(tokens[fore]!, tokens[back]!)).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});

