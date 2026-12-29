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

// ---------------------------------------------------------------- Feines Gesicht (Klötzchen 2.0)

/** Kantenlänge des feinen Gesichts: doppelt so fein, Augen und Mund liegen an denselben Stellen wie beim groben. */
export const FINE_FACE_SIZE = 32;

/** Augenfarbe im feinen Gesicht: für alle dasselbe Braun, denn die Beschreibung kennt keine und niemand soll eine zugewiesen bekommen. */
const IRIS = '#5a3a1a';

type Put = (x: number, y: number, w: number, h: number, color: string) => void;

function painter(canvas: Canvas): Put {
  return (x, y, w, h, color) => {
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) canvas.set(x + dx, y + dy, color);
  };
}

/** Ein Auge im Feld 6 × 7 ab (x, 12); `side` −1 links, 1 rechts (vom Betrachter aus). */
function fineEye(put: Put, form: string, x: number, side: -1 | 1, iris: string, lid: string): void {
  const inner = side < 0 ? 2 : 0;
  const open = (top: number) => {
    put(x, top - 1, 6, 2, INK);
    put(x, top + 1, 6, 18 - top, WHITE);
    put(x + inner, top + 1, 4, 18 - top, iris);
    put(x + inner + 1, top + 2, 2, 16 - top, INK);
    put(x + inner + 2, top + 1, 1, 2, WHITE);
  };
  const arc = () => {
    put(x + 1, 13, 4, 2, INK);
    put(x, 15, 2, 2, INK);
    put(x + 4, 15, 2, 2, INK);
  };
  switch (form) {
    case 'froh':
      return arc();
    case 'zu':
      return put(x, 15, 6, 2, INK);
    case 'zwinker':
      return side < 0 ? open(12) : put(x, 15, 6, 2, INK);
    case 'punkt':
      put(x + 1, 13, 4, 5, INK);
      return put(x + 2, 13, 1, 2, WHITE);
    case 'sterne':
      put(x + 2, 11, 2, 8, GOLD);
      put(x, 14, 6, 2, GOLD);
      return put(x + 2, 13, 2, 4, GOLD);
    case 'laessig':
      open(14);
      return put(x, 12, 6, 2, lid);
    case 'entschlossen':
      open(13);
      return put(side < 0 ? x : x + 3, 11, 3, 2, INK);
    case 'seitenblick':
      put(x, 12, 6, 2, INK);
      put(x, 14, 6, 4, WHITE);
      put(x + 3, 14, 3, 4, iris);
      return put(x + 4, 15, 2, 2, INK);
    case 'weit':
      return open(11);
    case 'angestrengt':
      for (let i = 0; i < 3; i++) {
        const dx = side < 0 ? i * 2 : 4 - i * 2;
        put(x + dx, 12 + i * 2, 2, 2, INK);
        if (i < 2) put(x + dx, 18 - i * 2, 2, 2, INK);
      }
      return;
    default:
      return open(12);
  }
}

function fineMouth(put: Put, form: string): void {
  switch (form) {
    case 'lachen':
      put(10, 21, 12, 7, INK);
      put(11, 22, 10, 2, WHITE);
      return put(13, 25, 6, 2, TONGUE);
    case 'grinsen':
      put(11, 22, 10, 5, INK);
      return put(12, 23, 8, 2, WHITE);
    case 'staunen':
      put(13, 21, 6, 6, INK);
      return put(14, 22, 4, 4, RED);
    case 'zunge':
      put(11, 22, 10, 3, INK);
      return put(13, 25, 6, 3, TONGUE);
    case 'schief':
      put(12, 24, 6, 2, INK);
      return put(18, 22, 3, 2, INK);
    case 'gerade':
      return put(12, 23, 8, 2, INK);
    case 'zahnluecke':
      put(11, 22, 10, 5, INK);
      put(12, 23, 8, 2, WHITE);
      return put(15, 23, 2, 2, INK);
    case 'angestrengt':
      put(11, 22, 10, 5, INK);
      put(12, 23, 8, 3, WHITE);
      return put(12, 24, 8, 1, INK);
    case 'klein':
      return put(14, 23, 4, 2, INK);
    default:
      put(10, 22, 2, 2, INK);
      put(20, 22, 2, 2, INK);
      return put(12, 24, 8, 2, INK);
  }
}

const FINE_CLIP_FACES: Readonly<Record<FigureFace, { eyes: string; mouth: string }>> = {
  zu: { eyes: 'zu', mouth: 'klein' },
  weit: { eyes: 'weit', mouth: 'staunen' },
  froh: { eyes: 'froh', mouth: 'lachen' },
  angestrengt: { eyes: 'angestrengt', mouth: 'angestrengt' },
};

/** Wie `figureFacePixels`, aber mit 32 × 32 Bildpunkten: Augen mit Iris und Glanz, feinere Brauen und Münder, Nase. */
export function figureFacePixelsFine(spec: FigureSpec, options: FaceOptions = {}): FacePixels {
  const skin = options.background ?? FIGURE_SKIN[spec.skin] ?? FIGURE_SKIN[1];
  const hair = FIGURE_HAIR_COLORS[spec.hair.color] ?? INK;
  const canvas = new Canvas(FINE_FACE_SIZE, skin);
  const put = painter(canvas);
  const overlay = options.face ? FINE_CLIP_FACES[options.face] : null;
  for (const [x, side] of [[6, -1], [20, 1]] as const) {
    fineEye(put, overlay?.eyes ?? spec.eyes, x, side, IRIS, darker(skin, 0.25));
    const outer = side < 0 ? x : x + 3;
    const inner = side < 0 ? x + 3 : x;
    if (spec.brows === 'sanft') put(x, 8, 6, 2, hair);
    else if (spec.brows === 'wild') {
      put(outer, 7, 3, 3, hair);
      put(inner, 8, 3, 3, hair);
    } else if (spec.brows === 'skeptisch') put(x, side < 0 ? 8 : 6, 6, 2, hair);
  }
  put(15, 19, 3, 2, darker(skin, 0.18));
  fineMouth(put, overlay?.mouth ?? spec.mouth);
  if (spec.build !== 'gross') for (const x of [4, 24]) for (let dx = 0; dx < 4; dx++) for (let dy = 0; dy < 2; dy++) canvas.set(x + dx, 20 + dy, CHEEK, 0.3);
  return { size: FINE_FACE_SIZE, data: canvas.data };
}

/** Wie `petFacePixels`, aber mit 32 × 32 Bildpunkten. */
export function petFacePixelsFine(fur: string, options: { face?: FigureFace | null; mask?: 'panda' | 'maske'; patch?: string } = {}): FacePixels {
  const canvas = new Canvas(FINE_FACE_SIZE, fur);
  const put = painter(canvas);
  const patch = options.patch ?? INK;
  if (options.mask === 'panda') for (const x0 of [6, 18]) {
    put(x0 + 1, 10, 6, 10, patch);
    put(x0, 11, 8, 8, patch);
  }
  if (options.mask === 'maske') put(2, 10, 28, 8, patch);
  for (const x of [8, 20]) {
    if (options.face === 'zu') put(x, 14, 4, 2, INK);
    else if (options.face === 'froh') {
      put(x + 1, 13, 2, 2, INK);
      put(x, 15, 1, 1, INK);
      put(x + 3, 15, 1, 1, INK);
    } else {
      put(x, 12, 4, 5, INK);
      put(x + 2, 12, 2, 2, WHITE);
    }
  }
  return { size: FINE_FACE_SIZE, data: canvas.data };
}
