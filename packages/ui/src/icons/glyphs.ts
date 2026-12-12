import { ICONS, type IconName } from './catalog';

/** Variantenwähler und Zero-Width-Joiner werden beim Nachschlagen ignoriert. */
const strip = (glyph: string): string => glyph.replace(/️/g, '');

const byGlyph = new Map<string, IconName>();
for (const [name, entry] of Object.entries(ICONS)) {
  for (const glyph of entry.glyphs) byGlyph.set(strip(glyph), name as IconName);
}

/** Das Symbol für ein (gespeichertes) Emoji, oder `undefined`, wenn der Katalog es noch nicht kennt. */
export function iconForGlyph(glyph: string): IconName | undefined {
  return byGlyph.get(strip(glyph));
}

/**
 * Ein Emoji im Text: Bildzeichen (auch mit Variantenwähler und Verbindern) oder ein Raumcode-Emoji.
 * Textsymbole wie → ✓ ★ ▶ zählen nicht (sie stehen im Sprite des Blocks „Kleine Symbole“, #1514).
 */
export const EMOJI_PATTERN =
  /[\u{1F000}-\u{1FAFF}][️]?(?:‍[\u{1F000}-\u{1FAFF}♀♂⚕-✈][️]?)*|[☀-➿⭐⭕⬛⬜⌚⌛⏩-⏳⏸-⏺✅❌❎❓-❕❗➕-➗➰❤⤴⤵]️?/gu;

/** Textsymbole, die das Muster mitfängt, die aber keine Emoji sind; sie bleiben Text. */
export const TEXT_SYMBOLS: ReadonlySet<string> = new Set([...'✓✕✗✘✔✖★☆♥♦♣♠♪♫☰✦✧✚✂✎✏☐☑☒♟♞♝♜♛♚♙♘♗♖♕♔☀☁☂☃❄❤']);

export type RichPart = { text: string } | { glyph: string; icon: IconName | undefined };

/** Zerlegt einen Text in Text- und Emoji-Teile (Emoji mit dem Symbol, das der Katalog dafür kennt). */
export function splitEmoji(text: string): RichPart[] {
  const parts: RichPart[] = [];
  let last = 0;
  for (const match of text.matchAll(EMOJI_PATTERN)) {
    if (TEXT_SYMBOLS.has(match[0].replace(/\uFE0F/g, ''))) continue;
    const at = match.index ?? 0;
    if (at > last) parts.push({ text: text.slice(last, at) });
    parts.push({ glyph: match[0], icon: iconForGlyph(match[0]) });
    last = at + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

/** Text für Vorlesegeräte: Emoji durch den deutschen Namen des Symbols ersetzt, Unbekanntes weggelassen. */
export function iconPlainText(text: string): string {
  return splitEmoji(text)
    .map((part) => ('text' in part ? part.text : part.icon ? ICONS[part.icon].label : ''))
    .join('')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Gemalte Bilder für Emoji, die kein Symbol im Katalog haben (Tiere, Gegenstände). Die Web-App meldet hier ihre
 * Bilder an (Avatare, Fix-gefunden-Symbole); Rückgabe ist die Bild-Adresse oder `undefined`.
 */
let imageResolver: ((glyph: string) => string | undefined) | null = null;

export function setGlyphImageResolver(next: ((glyph: string) => string | undefined) | null): void {
  imageResolver = next;
}

export function glyphImageOf(glyph: string): string | undefined {
  return imageResolver ? imageResolver(strip(glyph)) : undefined;
}
