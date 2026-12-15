import { FIGURE_HAIR_COLORS, FIGURE_SKIN, type FigureSpec } from './player-figure';
import type { FigureFace } from './player-figure-clips';

/*
 * Gesicht der Klötzchen-Figur (#1587) als Pixelbild: 16 × 16 Bildpunkte für die Vorderseite des Kopfes, gebaut nur aus
 * der geprüften Beschreibung (Augen, Brauen, Mund aus Positivlisten). Rein und ohne Browser, damit der 3D-Zeichner, ein
 * späteres Sprite-Blatt und die Tests dasselbe Bild bekommen. Die Formen stehen als kleine Bildchen in Textform da:
 * `k` Tinte, `w` Weiß, `g` Gold, `r` Mundrot, `p` Zungenrosa, `h` Haarfarbe, `l` Lid (dunklere Haut), `.` frei.
 */

export const FACE_SIZE = 16;

/** Ein Pixelbild in RGBA, Zeile für Zeile von oben. */
export interface FacePixels {
  size: number;
  data: Uint8ClampedArray;
}

type Sprite = readonly string[];

// Linkes Auge (vom Betrachter aus) bei Spalte 3, rechtes bei Spalte 10, oben in Zeile 6; je 3 × 3.
const EYES: Readonly<Record<string, readonly [Sprite, Sprite]>> = {
  gross: [['wkk', 'kkk', '.k.'], ['wkk', 'kkk', '.k.']],
  punkt: [['...', '.kk', '.kk'], ['...', 'kk.', 'kk.']],
  froh: [['...', '.k.', 'k.k'], ['...', '.k.', 'k.k']],
  zwinker: [['wkk', 'kkk', '.k.'], ['...', 'kkk', '...']],
  sterne: [['.g.', 'ggg', '.g.'], ['.g.', 'ggg', '.g.']],
  laessig: [['lll', 'kkk', 'kwk'], ['lll', 'kkk', 'kwk']],
  entschlossen: [['k..', 'kkk', 'kwk'], ['..k', 'kkk', 'kwk']],
  seitenblick: [['www', 'wkk', 'www'], ['www', 'wkk', 'www']],
};

// Brauen in Haarfarbe, Zeile 4 (zweizeilig ab Zeile 3).
const BROWS: Readonly<Record<string, readonly [Sprite, Sprite] | null>> = {
  keine: null,
  sanft: [['...', 'hhh'], ['...', 'hhh']],
  wild: [['hh.', 'hhh'], ['.hh', 'hhh']],
  skeptisch: [['...', 'hhh'], ['hhh', '...']],
};

// Mund: 6 × 3 ab Spalte 5, Zeile 10.
const MOUTHS: Readonly<Record<string, Sprite>> = {
  lachen: ['kkkkkk', 'krrrrk', '.kkkk.'],
  laecheln: ['k....k', '.kkkk.', '......'],
  grinsen: ['kkkkkk', 'kwwwwk', '.kkkk.'],
  staunen: ['..kk..', '.krrk.', '..kk..'],
  zunge: ['kkkkkk', '.kppk.', '..pp..'],
  schief: ['.....k', 'k..kk.', '.kk...'],
  gerade: ['......', '.kkkk.', '......'],
  zahnluecke: ['kkkkkk', 'kwrwwk', '.kkkk.'],
};

// Gesichter, die ein Clip kurz zeigt (wie `FACE_OVERLAYS` im SVG-Zeichner).
const CLIP_FACES: Readonly<Record<FigureFace, { eyes: readonly [Sprite, Sprite]; mouth: Sprite }>> = {
  zu: { eyes: [['...', 'kkk', '...'], ['...', 'kkk', '...']], mouth: ['......', '..kk..', '......'] },
  weit: { eyes: [['www', 'wkw', 'www'], ['www', 'wkw', 'www']], mouth: ['..kk..', '.krrk.', '..kk..'] },
  froh: { eyes: [['...', '.k.', 'k.k'], ['...', '.k.', 'k.k']], mouth: MOUTHS.lachen! },
  angestrengt: { eyes: [['k..', '.kk', 'k..'], ['..k', 'kk.', '..k']], mouth: ['kkkkkk', 'kwwwwk', 'kkkkkk'] },
};

const INK = '#2b2622';
const WHITE = '#fbf7ee';
const GOLD = '#f2c84b';
const RED = '#b5462a';
const TONGUE = '#e46aa8';
const CHEEK = '#e46aa8';

function rgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function darker(hex: string, amount: number): string {
  const [r, g, b] = rgb(hex);
  const f = (v: number) => Math.round(v * (1 - amount)).toString(16).padStart(2, '0');
  return `#${f(r)}${f(g)}${f(b)}`;
}

class Canvas {
  readonly data: Uint8ClampedArray;
  constructor(
    readonly size: number,
    background: string,
  ) {
    this.data = new Uint8ClampedArray(size * size * 4);
    for (let i = 0; i < size * size; i++) this.set(i % size, Math.floor(i / size), background);
  }
  set(x: number, y: number, hex: string, alpha = 1) {
    if (x < 0 || y < 0 || x >= this.size || y >= this.size) return;
    const at = (y * this.size + x) * 4;
    const [r, g, b] = rgb(hex);
    this.data[at] = Math.round(this.data[at]! * (1 - alpha) + r * alpha);
    this.data[at + 1] = Math.round(this.data[at + 1]! * (1 - alpha) + g * alpha);
    this.data[at + 2] = Math.round(this.data[at + 2]! * (1 - alpha) + b * alpha);
    this.data[at + 3] = 255;
  }
  sprite(x: number, y: number, rows: Sprite, colors: Readonly<Record<string, string>>) {
    rows.forEach((row, dy) => [...row].forEach((char, dx) => colors[char] && this.set(x + dx, y + dy, colors[char]!)));
  }
}

/** Haut- bzw. Fellfarbe, auf die das Gesicht gemalt wird. */
export interface FaceOptions {
  /** Hintergrund statt der Hautfarbe (Fabelkopf, Tier). */
  background?: string;
  /** Gesicht eines Clips (`zu`, `weit` …) statt Augen und Mund der Figur. */
  face?: FigureFace | null;
}

/** Gesicht des Kindes: Augen, Brauen, Mund und bei kindlicher Statur rosige Wangen. */
export function figureFacePixels(spec: FigureSpec, options: FaceOptions = {}): FacePixels {
  const skin = options.background ?? FIGURE_SKIN[spec.skin] ?? FIGURE_SKIN[1];
  const canvas = new Canvas(FACE_SIZE, skin);
  const colors: Record<string, string> = { k: INK, w: WHITE, g: GOLD, r: RED, p: TONGUE, h: FIGURE_HAIR_COLORS[spec.hair.color] ?? INK, l: darker(skin, 0.25) };
  const overlay = options.face ? CLIP_FACES[options.face] : null;
  const eyes = overlay?.eyes ?? EYES[spec.eyes] ?? EYES.gross!;
  canvas.sprite(3, 6, eyes[0], colors);
  canvas.sprite(10, 6, eyes[1], colors);
  const brows = BROWS[spec.brows];
  if (brows) {
    canvas.sprite(3, 3, brows[0], colors);
    canvas.sprite(10, 3, brows[1], colors);
  }
  canvas.sprite(5, 10, overlay?.mouth ?? MOUTHS[spec.mouth] ?? MOUTHS.laecheln!, colors);
  if (spec.build !== 'gross') for (const x of [2, 3, 12, 13]) canvas.set(x, 9, CHEEK, 0.35);
  return { size: FACE_SIZE, data: canvas.data };
}

/**
 * Gesicht des Tierbegleiters: Knopfaugen mit Glanzpunkt (Schnauze und Nase sind eigene Klötzchen). `mask` malt die
 * Zeichnung um die Augen: `panda` zwei Flecken, `maske` ein Band (Waschbär, Dachs, Faultier) in der Farbe `patch`.
 */
export function petFacePixels(fur: string, options: { face?: FigureFace | null; mask?: 'panda' | 'maske'; patch?: string } = {}): FacePixels {
  const canvas = new Canvas(FACE_SIZE, fur);
  const colors = { k: INK, w: WHITE };
  const patch = options.patch ?? INK;
  if (options.mask === 'panda') for (const x0 of [3, 9]) for (let x = x0; x < x0 + 4; x++) for (let y = 5; y < 10; y++) if (!((x === x0 || x === x0 + 3) && (y === 5 || y === 9))) canvas.set(x, y, patch);
  if (options.mask === 'maske') for (let x = 1; x < 15; x++) for (let y = 5; y < 9; y++) canvas.set(x, y, patch);
  const eye: Sprite = options.face === 'zu' ? ['..', 'kk'] : ['kw', 'kk'];
  canvas.sprite(4, 6, eye, colors);
  canvas.sprite(10, 6, eye, colors);
  return { size: FACE_SIZE, data: canvas.data };
}
