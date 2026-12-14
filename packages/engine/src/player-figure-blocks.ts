import { FIGURE_COLORS, FIGURE_FUR, FIGURE_HAIR_COLORS, FIGURE_SKIN, type FigurePart, type FigurePetKind, type FigureSpec } from './player-figure';
import { FIGURE_ITEMS, type FigureFx, type FigureItem } from './player-figure-clips';

/*
 * Baupläne der Klötzchen-Figur (#1587, Phase 1): dieselbe Beschreibung wie die 2D-Figur (`player-figure.ts`), aber als
 * Liste von Quadern an einem 3D-Skelett. Rein und ohne three.js: Der 3D-Zeichner (`packages/figur3d`), ein späterer
 * glTF- oder Sprite-Export und andere Engines (Godot) lesen dieselben Daten.
 *
 * Maße in Bildpunkten einer Klötzchenseite (16 = ein Block), y nach oben, z zum Betrachter; die Figur steht auf y = 0
 * und schaut nach +z. Links heißt wie im 2D-Bild „vom Betrachter aus links“ (x negativ), damit die Clips beider Zeichner
 * dieselbe Seite bewegen. Jeder Quader hängt an einem Gelenk und hat seine Mitte in Modellkoordinaten; Drehungen in Grad.
 *
 * Stilbibel: warme Märchenfarben aus den festen Paletten, nichts Modernes, nichts Bedrohliches; Umriss holzbraun macht der
 * Zeichner. Neue Formen der 2D-Figur brauchen hier ihre Klötzchen, sonst schlägt `player-figure-blocks.test.ts` fehl.
 */

export type BlockVec = readonly [number, number, number];

/** Muster auf allen Seiten eines Quaders; der Zeichner malt sie als kleine Pixelbilder. */
export const BLOCK_PATTERNS = ['streifen', 'ringel', 'punkte', 'rauten', 'halb', 'kreuz', 'sohle', 'rahmen', 'rahmenRund', 'stern', 'herz', 'maske', 'nase'] as const;
export type BlockPattern = (typeof BLOCK_PATTERNS)[number];

export interface BlockPaint {
  color: string;
  /** Zweitfarbe für das Muster. */
  accent?: string;
  pattern?: BlockPattern;
  /** Vorderseite (+z) zeigt das Gesicht. */
  face?: 'person' | 'pet';
  /** Durchscheinend (Brillengläser), 0–1. */
  alpha?: number;
  /** Leuchtet ein wenig (Zauberstab, Edelsteine). */
  glow?: boolean;
}

export interface FigureBlock {
  /** Eindeutig je Modell, z. B. `hut.krempe`. */
  id: string;
  bone: string;
  size: BlockVec;
  /** Mitte in Modellkoordinaten (Grundhaltung). */
  at: BlockVec;
  /** Drehung um die eigene Mitte in Grad (x, y, z). */
  rot?: BlockVec;
  paint: BlockPaint;
  /** Nur sichtbar, solange ein Clip den Gegenstand bzw. Effekt zeigt. */
  shows?: { hold: FigureItem } | { fx: FigureFx };
}

export interface FigureRigBone {
  name: string;
  parent: string | null;
  /** Drehpunkt in Modellkoordinaten. */
  pivot: BlockVec;
}

/** Grundformen; gebaut sind `mensch` und `vierbeiner`, die übrigen stehen als Skelett für spätere Tiere bereit. */
export const FIGURE_BAUPLAENE = {
  mensch: { label: 'Mensch oder Fabeltier auf zwei Beinen', bones: ['body', 'head', 'armL', 'armR', 'foreArmL', 'foreArmR', 'legL', 'legR', 'shinL', 'shinR', 'wingL', 'wingR', 'schluessel'], built: true },
  vierbeiner: { label: 'Vierbeiner (Fuchs, Bär, Hase, Katze, Drache)', bones: ['body', 'head', 'armL', 'armR', 'legL', 'legR', 'tail', 'tail2', 'wingL', 'wingR'], built: true },
  vogel: { label: 'Vogel (Eule, Rabe, Gans)', bones: ['body', 'head', 'wingL', 'wingR', 'legL', 'legR', 'tail'], built: false },
  kriecher: { label: 'Kriecher (Schlange, Raupe, Wurm)', bones: ['body', 'head', 'seg1', 'seg2', 'seg3', 'tail'], built: false },
  schwimmer: { label: 'Schwimmer (Fisch, Wal, Seepferd)', bones: ['body', 'head', 'midL', 'midR', 'tail', 'tail2'], built: false },
  krabbler: { label: 'Krabbler (Käfer, Krebs, Spinne)', bones: ['body', 'head', 'armL', 'armR', 'midL', 'midR', 'legL', 'legR'], built: false },
} as const;
export type FigureBauplan = keyof typeof FIGURE_BAUPLAENE;

/** Fabelköpfe für das Kind (Stilbibel: Fabeltiere in Gewändern); `mensch` ist die Vorgabe. */
export const FIGURE_HEADS = ['mensch', 'fuchs', 'baer', 'hase', 'katze', 'drache'] as const;
export type FigureHead = (typeof FIGURE_HEADS)[number];

export interface FigureBlockModel {
  plan: FigureBauplan;
  rig: readonly FigureRigBone[];
  blocks: readonly FigureBlock[];
  /** Ankerpunkte für Gegenstände, Effekte und Fahrzeuge (Hand, Brust, Kopf, Füße, Rücken, Sitz). */
  anchors: Readonly<Record<string, { bone: string; at: BlockVec }>>;
  /** Höhe vom Boden bis zum Scheitel ohne Hut. */
  height: number;
  /** Umrechnung der 2D-Clips (Versatz in Bildpunkten der Zeichnung) in Klötzchenmaß. */
  unitsPerPixel: number;
}

export interface FigureBlockOptions {
  /** Fabelkopf statt Menschenkopf. */
  head?: FigureHead;
  /** Uhrwerk-Bot: Aufziehschlüssel auf dem Rücken (Stilbibel, #1586). */
  bot?: boolean;
}

// ---------------------------------------------------------------- Farben und Helfer

const GOLD = '#c9a227';
const BRASS = '#b5803a';
const CREAM = '#f4f1e6';
const INK = '#2b2622';
const STEEL = '#9aa3ad';
const LEATHER = '#6b4428';
const WHITE = '#fbf7ee';
const LEAF = '#2f5d3a';
const IVORY = '#efe3c2';

/** Felle der Arten (wie `PET_COLOR` im SVG-Zeichner). */
export const PET_FUR: Readonly<Record<Exclude<FigurePetKind, 'keins'>, string>> = { fuchs: '#e8823a', baer: '#8a5a3b', hase: '#d8cfc4', katze: '#8f969e', drache: '#4f9a5a' };

const cloth = (part: FigurePart<string>) => FIGURE_COLORS[part.color] ?? FIGURE_COLORS[0];
/** Zweitfarbe wie im SVG: Gold, bei gelben und goldenen Teilen Weinrot. */
const second = (part: FigurePart<string>) => ([2, 12].includes(part.color) ? '#7a1f2b' : GOLD);

function shade(hex: string, amount: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const f = (v: number) => {
    const out = amount < 0 ? v * (1 + amount) : v + (255 - v) * amount;
    return Math.round(Math.min(255, Math.max(0, out))).toString(16).padStart(2, '0');
  };
  return `#${f((n >> 16) & 255)}${f((n >> 8) & 255)}${f(n & 255)}`;
}

class Builder {
  readonly blocks: FigureBlock[] = [];
  add(id: string, bone: string, size: BlockVec, at: BlockVec, paint: BlockPaint, rot?: BlockVec, shows?: FigureBlock['shows']): void {
    const block: FigureBlock = { id, bone, size, at, paint };
    this.blocks.push(rot ? (shows ? { ...block, rot, shows } : { ...block, rot }) : shows ? { ...block, shows } : block);
  }
  /** Links und rechts gespiegelt (x und Drehungen um y und z). */
  pair(id: string, bone: (side: 'L' | 'R') => string, size: BlockVec, at: BlockVec, paint: BlockPaint | ((side: 'L' | 'R') => BlockPaint), rot?: BlockVec): void {
    for (const side of ['L', 'R'] as const) {
      const s = side === 'L' ? -1 : 1;
      const p = typeof paint === 'function' ? paint(side) : paint;
      this.add(`${id}${side}`, bone(side), size, [at[0] * s, at[1], at[2]], p, rot ? [rot[0], rot[1] * s, rot[2] * s] : undefined);
    }
  }
}

/** Kopf als Kasten: Mitte, Maße, Scheitel. Hüte und Brillen von Kind und Tier richten sich danach. */
interface HeadBox {
  bone: string;
  cx: number;
  cy: number;
  cz: number;
  w: number;
  h: number;
  d: number;
}
const top = (b: HeadBox) => b.cy + b.h / 2;
const front = (b: HeadBox) => b.cz + b.d / 2;

// ---------------------------------------------------------------- Hüte und Brillen (Kind und Tier)

function hatBlocks(o: Builder, part: FigurePart<string>, b: HeadBox, prefix: string): void {
  const c = cloth(part);
  const s = second(part);
  const T = top(b);
  const at = (x: number, y: number, z: number): BlockVec => [b.cx + x, y, b.cz + z];
  const id = (name: string) => `${prefix}.${name}`;
  switch (part.form) {
    case 'zauberhut':
      o.add(id('krempe'), b.bone, [b.w + 3, 0.8, b.d + 3], at(0, T + 0.3, 0), { color: c });
      o.add(id('kegel1'), b.bone, [b.w - 1, 3, b.d - 1], at(0, T + 2.2, 0), { color: c, accent: s, pattern: 'punkte' });
      o.add(id('kegel2'), b.bone, [b.w - 3.5, 3, b.d - 3.5], at(0.4, T + 4.9, -0.3), { color: c }, [0, 0, -6]);
      o.add(id('spitze'), b.bone, [1.8, 2.6, 1.8], at(1.2, T + 7.2, -0.6), { color: c }, [0, 0, -16]);
      return;
    case 'muetze':
      o.add(id('muetze'), b.bone, [b.w + 0.8, 3.4, b.d + 0.8], at(0, T + 0.9, 0), { color: c, accent: shade(c, 0.35), pattern: 'ringel' });
      o.add(id('bund'), b.bone, [b.w + 1.2, 1.2, b.d + 1.2], at(0, T - 0.6, 0), { color: shade(c, -0.15) });
      o.add(id('bommel'), b.bone, [2.4, 2.4, 2.4], at(0, T + 3.6, 0), { color: CREAM });
      return;
    case 'kappe':
      o.add(id('kappe'), b.bone, [b.w + 0.6, 2.4, b.d + 0.6], at(0, T + 0.6, 0), { color: c });
      o.add(id('schirm'), b.bone, [b.w - 1, 0.5, 3], at(0, T - 0.4, b.d / 2 + 1.4), { color: shade(c, -0.2) });
      return;
    case 'schleife':
      o.add(id('knoten'), b.bone, [1.2, 1.4, 1.2], at(-b.w / 4, T + 0.5, 0.6), { color: shade(c, -0.15) });
      o.add(id('linksL'), b.bone, [2.4, 2, 1], at(-b.w / 4 - 1.7, T + 0.6, 0.6), { color: c }, [0, 0, 12]);
      o.add(id('linksR'), b.bone, [2.4, 2, 1], at(-b.w / 4 + 1.7, T + 0.6, 0.6), { color: c }, [0, 0, -12]);
      return;
    case 'blumen': {
      o.add(id('ranke'), b.bone, [b.w + 0.6, 0.6, b.d + 0.6], at(0, T, 0), { color: LEAF });
      const colors = [c, GOLD, WHITE, c, GOLD];
      const spots: [number, number][] = [[-b.w / 2.4, b.d / 3], [0, b.d / 2.2], [b.w / 2.4, b.d / 3], [-b.w / 2.6, -b.d / 3], [b.w / 2.6, -b.d / 3]];
      spots.forEach(([x, z], i) => o.add(id(`bluete${i}`), b.bone, [1.6, 1.6, 1.6], at(x, T + 0.6, z), { color: colors[i]! }, [0, 45, 0]));
      return;
    }
    case 'pirat':
      o.add(id('hut'), b.bone, [b.w + 1, 2.6, b.d], at(0, T + 1, 0), { color: c });
      o.add(id('vorne'), b.bone, [b.w + 3, 2.6, 0.6], at(0, T + 1.6, b.d / 2), { color: c, accent: s, pattern: 'sohle' }, [-12, 0, 0]);
      o.add(id('hinten'), b.bone, [b.w + 3, 2.2, 0.6], at(0, T + 1.4, -b.d / 2), { color: c }, [10, 0, 0]);
      o.add(id('feder'), b.bone, [0.5, 3.6, 1.4], at(b.w / 3, T + 3, -0.4), { color: s }, [0, 0, -20]);
      return;
    case 'krone':
      o.add(id('reif'), b.bone, [b.w + 0.6, 1.6, b.d + 0.6], at(0, T + 0.2, 0), { color: GOLD });
      for (const [x, z, n] of [[-1, 1, 0], [1, 1, 1], [-1, -1, 2], [1, -1, 3]] as const) o.add(id(`zacke${n}`), b.bone, [1.2, 1.6, 1.2], at((x * b.w) / 2.6, T + 1.8, (z * b.d) / 2.6), { color: GOLD });
      o.add(id('stein'), b.bone, [1, 1, 0.4], at(0, T + 0.2, b.d / 2 + 0.5), { color: c, glow: true });
      return;
    case 'helm':
      o.add(id('kuppel'), b.bone, [b.w + 1.4, 3.6, b.d + 1.4], at(0, T + 0.3, 0), { color: STEEL });
      o.add(id('wangeL'), b.bone, [0.8, b.h * 0.55, b.d + 1.4], at(-b.w / 2 - 0.3, T - b.h * 0.35, 0), { color: STEEL });
      o.add(id('wangeR'), b.bone, [0.8, b.h * 0.55, b.d + 1.4], at(b.w / 2 + 0.3, T - b.h * 0.35, 0), { color: STEEL });
      o.add(id('nase'), b.bone, [0.8, 2.6, 0.6], at(0, T - 2.2, b.d / 2 + 0.6), { color: STEEL });
      o.add(id('busch'), b.bone, [1, 3, 4], at(0, T + 3.2, -0.5), { color: c });
      return;
    case 'barett':
      o.add(id('barett'), b.bone, [b.w + 2.4, 1.4, b.d + 1.4], at(-0.8, T + 0.4, 0), { color: c }, [0, 0, 8]);
      o.add(id('feder'), b.bone, [0.5, 5, 1.6], at(b.w / 3, T + 2.6, -0.8), { color: s }, [0, 0, -28]);
      return;
    case 'kapuze':
      o.add(id('oben'), b.bone, [b.w + 1.6, 1.2, b.d + 1.6], at(0, T + 0.5, 0), { color: c });
      o.add(id('seiteL'), b.bone, [0.8, b.h + 0.4, b.d + 1.6], at(-b.w / 2 - 0.4, b.cy, 0), { color: c });
      o.add(id('seiteR'), b.bone, [0.8, b.h + 0.4, b.d + 1.6], at(b.w / 2 + 0.4, b.cy, 0), { color: c });
      o.add(id('hinten'), b.bone, [b.w + 1.6, b.h + 0.8, 0.8], at(0, b.cy, -b.d / 2 - 0.4), { color: c });
      o.add(id('zipfel'), b.bone, [2, 2, 3], at(0, T - 0.6, -b.d / 2 - 1.6), { color: c }, [30, 0, 0]);
      return;
    case 'narrenkappe':
      o.add(id('kappe'), b.bone, [b.w + 0.8, 2.4, b.d + 0.8], at(0, T + 0.6, 0), { color: c, accent: s, pattern: 'halb' });
      o.add(id('zipfelL'), b.bone, [1.8, 4, 1.8], at(-b.w / 2, T + 2.4, 0), { color: c }, [0, 0, 38]);
      o.add(id('zipfelR'), b.bone, [1.8, 4, 1.8], at(b.w / 2, T + 2.4, 0), { color: s }, [0, 0, -38]);
      o.add(id('schelleL'), b.bone, [1.3, 1.3, 1.3], at(-b.w / 2 - 2.2, T + 4.2, 0), { color: GOLD });
      o.add(id('schelleR'), b.bone, [1.3, 1.3, 1.3], at(b.w / 2 + 2.2, T + 4.2, 0), { color: GOLD });
      return;
    case 'bandana':
      o.add(id('tuch'), b.bone, [b.w + 0.8, 2.4, b.d + 0.8], at(0, T - 0.6, 0), { color: c, accent: WHITE, pattern: 'punkte' });
      o.add(id('knoten'), b.bone, [1.4, 1.4, 1], at(0, T - 1.4, -b.d / 2 - 0.8), { color: c });
      o.add(id('ende'), b.bone, [1.2, 2.4, 0.5], at(0.6, T - 3, -b.d / 2 - 1), { color: c }, [0, 0, -15]);
      return;
    case 'hoerner':
      for (const side of [-1, 1]) {
        const n = side < 0 ? 'L' : 'R';
        o.add(id(`horn${n}`), b.bone, [1.6, 2.2, 1.6], at((side * b.w) / 3, T + 0.9, 0.4), { color: c }, [-15, 0, -side * 20]);
        o.add(id(`spitze${n}`), b.bone, [1, 1.8, 1], at((side * b.w) / 3 + side * 1.1, T + 2.6, 0), { color: shade(c, 0.35) }, [-25, 0, -side * 40]);
      }
      return;
    case 'stirnreif':
      o.add(id('reif'), b.bone, [b.w + 0.6, 0.8, b.d + 0.6], at(0, T - b.h * 0.2, 0), { color: GOLD });
      o.add(id('stein'), b.bone, [1, 1, 0.4], at(0, T - b.h * 0.2, b.d / 2 + 0.4), { color: c, glow: true }, [0, 0, 45]);
      return;
    default:
      return;
  }
}

/** Brille vor den Augen; `ex` = Abstand der Augenmitte von der Kopfmitte, `ey` = Augenhöhe. */
function glassesBlocks(o: Builder, part: FigurePart<string>, b: HeadBox, ex: number, ey: number, prefix: string, lens = 2.6): void {
  const c = cloth(part);
  const z = front(b) + 0.35;
  const id = (name: string) => `${prefix}.${name}`;
  const lenses = (paint: BlockPaint) => {
    o.add(id('glasL'), b.bone, [lens, lens * 0.9, 0.3], [b.cx - ex, ey, z], paint);
    o.add(id('glasR'), b.bone, [lens, lens * 0.9, 0.3], [b.cx + ex, ey, z], paint);
    o.add(id('steg'), b.bone, [Math.max(0.6, 2 * ex - lens), 0.4, 0.3], [b.cx, ey + 0.4, z], { color: c });
  };
  switch (part.form) {
    case 'rund':
      return lenses({ color: c, pattern: 'rahmenRund', alpha: 0.3 });
    case 'eckig':
      return lenses({ color: c, pattern: 'rahmen', alpha: 0.3 });
    case 'stern':
      return lenses({ color: c, pattern: 'stern', alpha: 0.25 });
    case 'herz':
      return lenses({ color: c, pattern: 'herz', alpha: 0.25 });
    case 'sonne':
      return lenses({ color: INK, accent: c, pattern: 'rahmen' });
    case 'maske':
      o.add(id('maske'), b.bone, [b.w + 0.6, lens * 1.1, 0.4], [b.cx, ey, z], { color: c, accent: second(part), pattern: 'maske' });
      return;
    case 'augenklappe':
      o.add(id('klappe'), b.bone, [lens, lens, 0.4], [b.cx + ex, ey, z], { color: INK });
      o.add(id('band'), b.bone, [b.w + 0.6, 0.4, 0.3], [b.cx, ey + 0.6, z - 0.05], { color: INK }, [0, 0, -18]);
      return;
    case 'monokel':
      o.add(id('glas'), b.bone, [lens, lens, 0.3], [b.cx + ex, ey, z], { color: GOLD, pattern: 'rahmenRund', alpha: 0.3 });
      o.add(id('kette'), b.bone, [0.3, 3, 0.3], [b.cx + ex + lens / 2, ey - 1.8, z], { color: GOLD });
      return;
    default:
      return;
  }
}

/** Halsteil des Tieres bzw. die Halsteile unter den Extras des Kindes. */
function neckBlocks(o: Builder, form: string, color: string, bone: string, centre: BlockVec, w: number, d: number, prefix: string): void {
  const [x, y, z] = centre;
  const id = (name: string) => `${prefix}.${name}`;
  switch (form) {
    case 'schal':
      o.add(id('schal'), bone, [w + 0.8, 1.6, d + 0.8], [x, y, z], { color, accent: CREAM, pattern: 'ringel' });
      o.add(id('ende'), bone, [1.8, 3.6, 0.6], [x + w / 4, y - 2.2, z + d / 2 + 0.5], { color, accent: CREAM, pattern: 'ringel' }, [0, 0, -6]);
      return;
    case 'halsband':
      o.add(id('band'), bone, [w + 0.4, 0.9, d + 0.4], [x, y, z], { color });
      o.add(id('marke'), bone, [1, 1, 0.4], [x, y - 1, z + d / 2 + 0.3], { color: GOLD }, [0, 0, 45]);
      return;
    case 'fliege':
      o.add(id('knoten'), bone, [1, 1, 0.8], [x, y, z + d / 2 + 0.4], { color: shade(color, -0.15) });
      o.add(id('fluegelL'), bone, [1.8, 1.6, 0.6], [x - 1.3, y, z + d / 2 + 0.4], { color });
      o.add(id('fluegelR'), bone, [1.8, 1.6, 0.6], [x + 1.3, y, z + d / 2 + 0.4], { color });
      return;
    case 'amulett':
      o.add(id('kette'), bone, [w * 0.7, 0.4, 0.3], [x, y, z + d / 2 + 0.2], { color: GOLD });
      o.add(id('anhaenger'), bone, [1.4, 1.6, 0.5], [x, y - 1.4, z + d / 2 + 0.3], { color: GOLD, accent: color, pattern: 'kreuz', glow: true });
      return;
    case 'halskrause':
      o.add(id('krause'), bone, [w + 3, 1.6, d + 3], [x, y, z], { color: WHITE, accent: color, pattern: 'streifen' });
      return;
    default:
      return;
  }
}

// ---------------------------------------------------------------- Kind

/** Maße je Statur: Beine, Rumpf, Kopf (Breite, Höhe, Tiefe), Armlänge. */
const BUILD = {
  klein: { leg: 9, torso: 9, head: [10, 10, 9], arm: 9 },
  kind: { leg: 12, torso: 10, head: [9, 9, 8], arm: 10 },
  gross: { leg: 14, torso: 11, head: [8, 8.5, 8], arm: 11 },
} as const;

const LONG_SLEEVES = new Set(['pulli', 'ringel', 'ruestung', 'kapuzenmantel', 'wappenrock', 'narrenwams', 'magierrobe']);

function personModel(spec: FigureSpec, options: FigureBlockOptions): FigureBlockModel {
  const o = new Builder();
  const dims = BUILD[spec.build] ?? BUILD.kind;
  const [hw, hh, hd] = dims.head;
  const tw = 8;
  const td = 4.5;
  const leg = dims.leg;
  const thigh = leg / 2;
  const hipY = leg;
  const neckY = leg + dims.torso;
  const chestY = (hipY + 2 + neckY) / 2;
  const armX = tw / 2 + 1.5;
  const shoulderY = neckY - 1.5;
  const elbowY = neckY - dims.arm / 2;
  const handY = neckY - dims.arm + 1;
  const fore = dims.arm / 2 - 2;
  const skin = FIGURE_SKIN[spec.skin] ?? FIGURE_SKIN[1];
  const hair = FIGURE_HAIR_COLORS[spec.hair.color] ?? FIGURE_HAIR_COLORS[0];
  const fable = options.head && options.head !== 'mensch' ? options.head : null;
  const head: HeadBox = { bone: 'head', cx: 0, cy: neckY + hh / 2, cz: 0, w: hw, h: hh, d: hd };
  const T = top(head);
  const eyeY = T - hh * 0.47;
  const eyeX = hw * 0.22;

  const rig: FigureRigBone[] = [
    { name: 'body', parent: null, pivot: [0, 0, 0] },
    { name: 'head', parent: 'body', pivot: [0, neckY, 0] },
    { name: 'armL', parent: 'body', pivot: [-armX, shoulderY, 0] },
    { name: 'armR', parent: 'body', pivot: [armX, shoulderY, 0] },
    { name: 'foreArmL', parent: 'armL', pivot: [-armX, elbowY, 0] },
    { name: 'foreArmR', parent: 'armR', pivot: [armX, elbowY, 0] },
    { name: 'legL', parent: 'body', pivot: [-2, hipY, 0] },
    { name: 'legR', parent: 'body', pivot: [2, hipY, 0] },
    { name: 'shinL', parent: 'legL', pivot: [-2, hipY - thigh, 0] },
    { name: 'shinR', parent: 'legR', pivot: [2, hipY - thigh, 0] },
    { name: 'wingL', parent: 'body', pivot: [-1.5, chestY + 2, -td / 2] },
    { name: 'wingR', parent: 'body', pivot: [1.5, chestY + 2, -td / 2] },
    { name: 'schluessel', parent: 'body', pivot: [0, chestY, -td / 2] },
  ];

  // Beine und Schuhe
  const top_ = spec.top.form;
  const bottom = spec.bottom;
  const bc = cloth(bottom);
  const legPaint = (side: 'L' | 'R', part: 'thigh' | 'shin'): BlockPaint => {
    if (bottom.form === 'narrenbeine') return { color: side === 'L' ? bc : second(bottom) };
    if (bottom.form === 'rock' || (bottom.form === 'kurz' && part === 'shin')) return { color: skin };
    return { color: part === 'shin' && bottom.form === 'reithose' ? shade(bc, -0.12) : bc };
  };
  const thighSize: BlockVec = bottom.form === 'pluderhose' ? [5, thigh, 5] : bottom.form === 'reithose' ? [4.5, thigh, 4.4] : [4, thigh, 4];
  o.pair('bein.ober', (s) => `leg${s}`, thighSize, [2, hipY - thigh / 2, 0], (s) => legPaint(s, 'thigh'));
  o.pair('bein.unter', (s) => `shin${s}`, [4, thigh, 4], [2, thigh / 2, 0], (s) => legPaint(s, 'shin'));
  const shoe = spec.shoes;
  const sc = cloth(shoe);
  const shin = (s: 'L' | 'R') => `shin${s}`;
  switch (shoe.form) {
    case 'turnschuh':
      o.pair('schuh', shin, [4.4, 2, 5.4], [2, 1, 0.7], { color: sc, accent: WHITE, pattern: 'sohle' });
      break;
    case 'stiefel':
      o.pair('schuh', shin, [4.4, 4.5, 4.8], [2, 2.25, 0.4], { color: sc });
      break;
    case 'stulpenstiefel':
      o.pair('schuh', shin, [4.4, 5, 4.8], [2, 2.5, 0.4], { color: sc });
      o.pair('schuh.stulpe', shin, [5.2, 1.8, 5.2], [2, 5.2, 0.2], { color: shade(sc, 0.15) });
      break;
    case 'schnabelschuhe':
      o.pair('schuh', shin, [4.2, 1.8, 5], [2, 0.9, 0.6], { color: sc });
      o.pair('schuh.spitze', shin, [2, 1.2, 2.6], [2, 1.4, 3.8], { color: sc }, [-28, 0, 0]);
      break;
    default:
      o.pair('fuss', shin, [4, 1.4, 5], [2, 0.7, 0.6], { color: skin });
  }

  // Rumpf: Brust im Oberteil, Hüfte in Hosenfarbe (beim Kleid und bei der Robe im Oberteil)
  const tc = cloth(spec.top);
  const ts = second(spec.top);
  const chestPaint: BlockPaint =
    top_ === 'ringel' ? { color: tc, accent: CREAM, pattern: 'ringel' }
    : top_ === 'narrenwams' ? { color: tc, accent: ts, pattern: 'halb' }
    : top_ === 'ruestung' ? { color: shade(tc, 0.1), accent: STEEL, pattern: 'streifen' }
    : top_ === 'wappenrock' ? { color: STEEL }
    : { color: tc };
  o.add('rumpf.brust', 'body', [tw, dims.torso - 2, td], [0, chestY, 0], chestPaint);
  const robe = top_ === 'kleid' || top_ === 'magierrobe';
  o.add('rumpf.huefte', 'body', [tw, 2, td], [0, hipY + 1, 0], { color: robe ? tc : bc });
  switch (top_) {
    case 'kleid':
      o.add('kleid.rock', 'body', [tw + 1.6, 5, td + 1.6], [0, hipY - 1.5, 0], { color: tc });
      break;
    case 'magierrobe':
      o.add('robe.rock', 'body', [tw + 1.4, leg * 0.72, td + 1.4], [0, hipY - leg * 0.3, 0], { color: tc, accent: GOLD, pattern: 'sohle' });
      o.add('robe.guertel', 'body', [tw + 0.4, 1, td + 0.4], [0, hipY + 2, 0], { color: GOLD });
      break;
    case 'ruestung':
      o.add('ruestung.guertel', 'body', [tw + 0.4, 1, td + 0.4], [0, hipY + 2, 0], { color: LEATHER });
      break;
    case 'lederwams':
      o.add('wams.guertel', 'body', [tw + 0.4, 1, td + 0.4], [0, hipY + 2, 0], { color: INK });
      o.add('wams.schnalle', 'body', [1.4, 1.2, 0.3], [0, hipY + 2, td / 2 + 0.35], { color: GOLD });
      o.add('wams.hemd', 'body', [2.4, dims.torso - 3, 0.3], [0, chestY + 0.5, td / 2 + 0.1], { color: CREAM });
      break;
    case 'kapuzenmantel':
      o.add('mantel.schoss', 'body', [tw + 0.8, 3.4, td + 0.8], [0, hipY - 0.7, 0], { color: tc });
      o.add('mantel.kapuze', 'body', [tw - 1, 2.4, 2], [0, neckY - 0.6, -td / 2 - 0.8], { color: shade(tc, -0.1) });
      break;
    case 'wappenrock':
      o.add('wappen.vorne', 'body', [tw * 0.72, dims.torso + 1, 0.5], [0, hipY + dims.torso / 2 - 0.5, td / 2 + 0.25], { color: tc, accent: ts, pattern: 'kreuz' });
      o.add('wappen.hinten', 'body', [tw * 0.72, dims.torso + 1, 0.5], [0, hipY + dims.torso / 2 - 0.5, -td / 2 - 0.25], { color: tc });
      break;
    case 'narrenwams':
      o.add('narr.kragen', 'body', [tw + 1, 1.2, td + 1], [0, neckY - 0.4, 0], { color: ts, accent: tc, pattern: 'rauten' });
      break;
    default:
      break;
  }
  if (bottom.form === 'rock' && !robe) o.add('rock', 'body', [tw + 1, 4, td + 1], [0, hipY - 1, 0], { color: bc });
  if (bottom.form === 'latz') {
    o.add('latz', 'body', [tw - 2.4, 4, 0.5], [0, hipY + 3.6, td / 2 + 0.25], { color: bc });
    o.pair('latz.traeger', () => 'body', [1, dims.torso - 4, 0.4], [2.6, chestY + 1.6, td / 2 + 0.2], { color: bc });
  }

  // Arme: Ärmel nach Oberteil, Hände in Haut
  const sleeve = (s: 'L' | 'R'): BlockPaint => (top_ === 'narrenwams' ? { color: s === 'L' ? tc : ts } : top_ === 'wappenrock' || top_ === 'ruestung' ? { color: STEEL } : top_ === 'lederwams' ? { color: CREAM } : chestPaint.pattern === 'ringel' ? chestPaint : { color: tc });
  o.pair('arm.ober', (s) => `arm${s}`, [3, dims.arm / 2, 3], [armX, neckY - dims.arm / 4, 0], sleeve);
  const longSleeve = LONG_SLEEVES.has(top_) || top_ === 'lederwams';
  const wide = top_ === 'magierrobe' ? 0.8 : 0;
  o.pair('arm.unter', (s) => `foreArm${s}`, [3 + wide, fore, 3 + wide], [armX, elbowY - fore / 2, 0], (s) => (longSleeve ? sleeve(s) : { color: skin }));
  o.pair('hand', (s) => `foreArm${s}`, [2.8, 2, 2.8], [armX, handY, 0], { color: fable ? PET_FUR[fable] : skin });
  if (top_ === 'ruestung') o.pair('ruestung.schulter', (s) => `arm${s}`, [3.8, 1.6, 3.8], [armX, neckY - 0.4, 0], { color: GOLD });

  // Kopf
  if (fable) {
    const fur = PET_FUR[fable];
    o.add('kopf', 'head', [hw, hh, hd], [0, head.cy, 0], { color: fur, face: 'person' });
    snoutAndEars(o, fable, fur, head, 'kopf');
  } else {
    o.add('kopf', 'head', [hw, hh, hd], [0, head.cy, 0], { color: skin, face: 'person' });
    if (spec.ears === 'spitz') o.pair('ohr', () => 'head', [1, 3.4, 1.4], [hw / 2 + 0.9, eyeY + 0.8, 0], { color: skin }, [0, 0, -25]);
    else o.pair('ohr', () => 'head', [1, 2, 1.6], [hw / 2 + 0.5, eyeY - 0.2, 0], { color: skin });
    hairBlocks(o, spec.hair.form, hair, head, spec.hat.form !== 'keine');
  }
  glassesBlocks(o, spec.glasses, head, eyeX, eyeY, 'brille');
  hatBlocks(o, spec.hat, head, 'hut');

  // Extras
  const ec = cloth(spec.extra);
  const es = second(spec.extra);
  const backZ = -td / 2;
  switch (spec.extra.form) {
    case 'schal':
    case 'amulett':
    case 'halskrause':
      neckBlocks(o, spec.extra.form, ec, 'body', [0, neckY - 0.6, 0], tw, td, 'extra');
      break;
    case 'rucksack':
      o.add('rucksack', 'body', [6, 7, 3], [0, chestY, backZ - 1.5], { color: ec });
      o.add('rucksack.klappe', 'body', [6.2, 2.4, 3.2], [0, chestY + 2.6, backZ - 1.5], { color: shade(ec, -0.18) });
      o.pair('rucksack.gurt', () => 'body', [1, dims.torso - 3, 0.4], [2.4, chestY + 0.6, td / 2 + 0.2], { color: shade(ec, -0.18) });
      break;
    case 'umhang':
      o.add('umhang', 'body', [tw + 2, dims.torso + leg * 0.6, 0.6], [0, neckY - (dims.torso + leg * 0.6) / 2, backZ - 0.8], { color: ec, accent: es, pattern: 'sohle' }, [6, 0, 0]);
      o.add('umhang.spange', 'body', [1.4, 1.4, 0.4], [0, neckY - 1, td / 2 + 0.3], { color: GOLD });
      break;
    case 'fluegel':
      o.pair('fluegel', (s) => `wing${s}`, [0.6, 7, 5.5], [3, chestY + 2.5, backZ - 2.8], { color: shade(ec, 0.55), accent: WHITE, pattern: 'streifen' }, [0, -30, -12]);
      break;
    case 'drachenfluegel':
      o.pair('fluegel', (s) => `wing${s}`, [0.6, 7.5, 7], [3.4, chestY + 2.8, backZ - 3.2], { color: ec, accent: shade(ec, -0.25), pattern: 'streifen' }, [0, -35, -18]);
      o.pair('fluegel.kralle', (s) => `wing${s}`, [1, 1, 1], [5.4, chestY + 6.8, backZ - 5.6], { color: IVORY }, [0, 0, 45]);
      break;
    case 'laute':
      o.add('laute.bauch', 'body', [4.4, 5, 1.6], [1.6, chestY - 1, backZ - 1.2], { color: ec }, [0, 0, 35]);
      o.add('laute.hals', 'body', [1, 6, 0.8], [-1.6, chestY + 3.6, backZ - 1.2], { color: LEATHER }, [0, 0, 35]);
      break;
    case 'zauberstab':
      o.add('stab', 'foreArmR', [0.8, 7, 0.8], [armX, handY + 0.6, 1.6], { color: LEATHER }, [70, 0, 0]);
      o.add('stab.stern', 'foreArmR', [1.6, 1.6, 1.6], [armX, handY + 1.8, 5], { color: ec === INK ? GOLD : ec, glow: true }, [0, 0, 45]);
      break;
    case 'marotte':
      o.add('marotte.stiel', 'foreArmR', [0.8, 6, 0.8], [armX, handY + 0.6, 1.4], { color: LEATHER }, [65, 0, 0]);
      o.add('marotte.kopf', 'foreArmR', [2.4, 2.4, 2.4], [armX, handY + 1.8, 4.6], { color: ec, accent: es, pattern: 'halb' });
      break;
    default:
      break;
  }

  if (options.bot) {
    o.add('schluessel.schaft', 'schluessel', [0.9, 0.9, 2.6], [0, chestY, backZ - 1.3], { color: BRASS });
    o.add('schluessel.griff', 'schluessel', [3.6, 2.6, 0.7], [0, chestY, backZ - 2.8], { color: BRASS, accent: shade(BRASS, -0.25), pattern: 'rahmen' });
  }

  // Gegenstände der Clips, an der rechten Hand bzw. vor der Brust
  const holdAt: Record<FigureItem, { size: BlockVec; color: string; accent?: string; pattern?: BlockPattern }> = {
    ball: { size: [2.6, 2.6, 2.6], color: '#e2574c', accent: WHITE, pattern: 'streifen' },
    wuerfel: { size: [2.4, 2.4, 2.4], color: WHITE, accent: INK, pattern: 'punkte' },
    karte: { size: [2.6, 3.6, 0.3], color: CREAM, accent: '#7a1f2b', pattern: 'rahmen' },
    stab: { size: [0.8, 6, 0.8], color: LEATHER },
    becher: { size: [2, 2.6, 2], color: GOLD },
    buch: { size: [3, 3.6, 1.2], color: '#7a1f2b', accent: GOLD, pattern: 'rahmen' },
    kiste: { size: [7, 5, 5], color: '#8a5a3b', accent: GOLD, pattern: 'kreuz' },
  };
  for (const item of Object.keys(holdAt) as FigureItem[]) {
    const it = holdAt[item];
    const chest = FIGURE_ITEMS[item] === 'brust';
    const at: BlockVec = chest ? [0, chestY - 1, td / 2 + 2.6] : [armX, handY - 0.4, 1.8];
    o.add(`halten.${item}`, chest ? 'body' : 'foreArmR', it.size, at, { color: it.color, ...(it.accent ? { accent: it.accent } : {}), ...(it.pattern ? { pattern: it.pattern } : {}) }, undefined, { hold: item });
  }
  fxBlocks(o, T + 3, [armX, handY, 2], 'head', 'foreArmR');

  return {
    plan: 'mensch',
    rig,
    blocks: o.blocks,
    anchors: {
      handL: { bone: 'foreArmL', at: [-armX, handY, 0] },
      handR: { bone: 'foreArmR', at: [armX, handY, 0] },
      brust: { bone: 'body', at: [0, chestY, td / 2] },
      kopf: { bone: 'head', at: [0, T, 0] },
      fuesse: { bone: 'body', at: [0, 0, 0] },
      ruecken: { bone: 'body', at: [0, chestY, backZ] },
      sitz: { bone: 'body', at: [0, hipY, 0] },
    },
    height: T,
    // 2D: Füße bei y = 252, Scheitel bei etwa y = 30.
    unitsPerPixel: T / 222,
  };
}

function hairBlocks(o: Builder, form: string, color: string, b: HeadBox, hat: boolean): void {
  const T = top(b);
  const W = b.w + 0.8;
  const D = b.d + 0.8;
  const p: BlockPaint = { color };
  const cap = (h: number, extra = 0) => o.add('haare.oben', 'head', [W + extra, h, D + extra], [0, T - h / 2 + 0.5, 0], p);
  const back = (h: number, thick = 0.8) => o.add('haare.hinten', 'head', [W, h, thick], [0, T - h / 2, -b.d / 2 - thick / 2 + 0.4], p);
  const sides = (h: number, thick = 0.8) => o.pair('haare.seite', () => 'head', [thick, h, D], [b.w / 2 + thick / 2 - 0.4, T - h / 2, 0], p);
  const fringe = (h: number) => o.add('haare.pony', 'head', [W, h, 0.8], [0, T - h / 2, b.d / 2], p);
  switch (form) {
    case 'kurz':
      cap(2.2); back(b.h * 0.6); sides(b.h * 0.35); fringe(1.4);
      return;
    case 'lang':
      cap(2.2); back(b.h + 4, 1.2); sides(b.h - 1); fringe(1.2);
      return;
    case 'zoepfe':
      cap(2.2); back(b.h * 0.6); sides(b.h * 0.4); fringe(1.4);
      o.pair('haare.zopf', () => 'head', [2, 6, 2], [b.w / 2 + 1, b.cy - b.h / 2 - 1, -0.6], p, [0, 0, 8]);
      o.pair('haare.zopfband', () => 'head', [2.3, 0.8, 2.3], [b.w / 2 + 1.1, b.cy - b.h / 2 + 1.6, -0.6], { color: '#e2574c' }, [0, 0, 8]);
      return;
    case 'locken':
      cap(3, 1.2); back(b.h * 0.75, 1.4); sides(b.h * 0.6, 1.4); fringe(1.8);
      if (!hat) for (const [x, z, n] of [[-1, 1, 0], [1, 1, 1], [-1, -1, 2], [1, -1, 3]] as const) o.add(`haare.locke${n}`, 'head', [2.6, 2.4, 2.6], [(x * b.w) / 3, T + 1.2, (z * b.d) / 3], p, [0, 30, 0]);
      return;
    case 'igel':
      cap(1.6); back(b.h * 0.45); fringe(0.9);
      if (!hat) for (const [x, z, n] of [[-2.4, 1.6, 0], [0, 2, 1], [2.4, 1.6, 2], [-1.4, -1.6, 3], [1.4, -1.6, 4]] as const) o.add(`haare.zacke${n}`, 'head', [1.6, 2.4, 1.6], [x, T + 1.4, z], p, [z > 0 ? 15 : -15, 0, -x * 6]);
      return;
    case 'dutt':
      cap(2.2); back(b.h * 0.6); sides(b.h * 0.35); fringe(1);
      if (!hat) o.add('haare.dutt', 'head', [3.6, 3, 3.6], [0, T + 1.6, -b.d / 4], p);
      return;
    case 'seitlich':
      cap(2.2); back(b.h * 0.55); sides(b.h * 0.35);
      o.add('haare.welle', 'head', [b.w * 0.65, 2.4, 1], [-b.w * 0.2, T - 1, b.d / 2 + 0.1], p, [0, 0, 10]);
      return;
    case 'undercut':
      o.add('haare.oben', 'head', [b.w - 1, 2.6, b.d], [0, T + 0.4, 0.2], p);
      o.add('haare.seiten', 'head', [W, b.h * 0.4, D], [0, T - b.h * 0.25, 0], { color: shade(color, 0.25), alpha: 0.55 });
      o.add('haare.tolle', 'head', [b.w * 0.7, 2.2, 2.4], [0, T + 1.2, b.d / 2], p, [-25, 0, 0]);
      return;
    case 'zopf':
      cap(2.2); back(b.h * 0.6); sides(b.h * 0.35); fringe(1.4);
      if (!hat) {
        o.add('haare.zopfband', 'head', [2.4, 2.4, 2.4], [0, T, -b.d / 2 - 0.6], { color: '#e2574c' });
        o.add('haare.zopf', 'head', [2.2, 7, 2.2], [0, T - 3.6, -b.d / 2 - 1.4], p, [-18, 0, 0]);
      }
      return;
    case 'wuschel':
      cap(3, 1); back(b.h * 0.6, 1.2); sides(b.h * 0.45, 1.2); fringe(2);
      if (!hat) for (const [x, z, n] of [[-2, 1, 0], [1.6, 0.6, 1], [-0.6, -1.8, 2], [2.4, -1.6, 3]] as const) o.add(`haare.wusch${n}`, 'head', [2.4, 1.8, 2.4], [x, T + 1, z], p, [x * 3, 20 + n * 25, z * 4]);
      return;
    case 'stoppel':
      o.add('haare.oben', 'head', [b.w + 0.3, 0.8, b.d + 0.3], [0, T + 0.2, 0], { color: shade(color, 0.2) });
      o.add('haare.hinten', 'head', [b.w + 0.3, b.h * 0.5, 0.4], [0, T - b.h * 0.25, -b.d / 2 - 0.05], { color: shade(color, 0.2) });
      return;
    default:
      return;
  }
}

/** Schnauze, Nase und Ohren einer Tierart; für den Begleiter und den Fabelkopf. */
function snoutAndEars(o: Builder, kind: Exclude<FigurePetKind, 'keins'>, fur: string, b: HeadBox, prefix: string): void {
  const T = top(b);
  const F = front(b);
  const light = shade(fur, 0.45);
  const snout: Record<typeof kind, BlockVec> = { fuchs: [b.w * 0.42, b.h * 0.3, 2.6], baer: [b.w * 0.5, b.h * 0.34, 1.6], hase: [b.w * 0.38, b.h * 0.26, 1], katze: [b.w * 0.4, b.h * 0.26, 1], drache: [b.w * 0.55, b.h * 0.34, 2.8] };
  const s = snout[kind];
  o.add(`${prefix}.schnauze`, b.bone, s, [b.cx, b.cy - b.h * 0.22, F + s[2] / 2 - 0.2], { color: kind === 'drache' ? fur : light, accent: INK, pattern: 'nase' });
  const ear = (size: BlockVec, x: number, y: number, rot: number, color = fur) => o.pair(`${prefix}.ohr`, () => b.bone, size, [x, y, b.cz], { color }, [0, 0, -rot]);
  switch (kind) {
    case 'fuchs':
      ear([b.w * 0.26, b.h * 0.4, 1], b.w * 0.3, T + b.h * 0.16, 12);
      o.pair(`${prefix}.ohrspitze`, () => b.bone, [b.w * 0.14, b.h * 0.16, 1.1], [b.w * 0.34, T + b.h * 0.32, b.cz], { color: INK }, [0, 0, -12]);
      return;
    case 'baer':
      ear([b.w * 0.24, b.h * 0.24, 1], b.w * 0.38, T + b.h * 0.06, 0);
      return;
    case 'hase':
      ear([b.w * 0.18, b.h * 0.8, 1], b.w * 0.18, T + b.h * 0.38, 8);
      o.pair(`${prefix}.ohrinnen`, () => b.bone, [b.w * 0.08, b.h * 0.6, 0.3], [b.w * 0.18, T + b.h * 0.38, b.cz + 0.55], { color: '#e9a7b4' }, [0, 0, -8]);
      return;
    case 'katze':
      ear([b.w * 0.24, b.h * 0.3, 1], b.w * 0.32, T + b.h * 0.12, 16);
      return;
    case 'drache':
      o.pair(`${prefix}.horn`, () => b.bone, [b.w * 0.14, b.h * 0.38, b.w * 0.14], [b.w * 0.26, T + b.h * 0.14, b.cz - 0.6], { color: IVORY }, [-30, 0, -10]);
      o.add(`${prefix}.kamm`, b.bone, [0.8, 1.6, b.d * 0.6], [b.cx, T + 0.6, b.cz - 0.4], { color: shade(fur, -0.2) });
      return;
  }
}

/** Effekte als kleine leuchtende Klötzchen; der Zeichner lässt sie kreisen bzw. steigen. */
function fxBlocks(o: Builder, aboveHead: number, hand: BlockVec, headBone: string, handBone: string): void {
  const ring = (fx: FigureFx, color: string, size = 1.4) => {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      o.add(`fx.${fx}${i}`, headBone, [size, size, size], [Math.cos(a) * 4, aboveHead + (i % 2) * 0.8, Math.sin(a) * 4], { color, glow: true }, [0, 0, 45], { fx });
    }
  };
  ring('sterne', '#f2c84b');
  ring('herzen', '#e46aa8');
  ring('noten', '#3b82d8', 1.2);
  ring('zzz', WHITE, 1.2);
  o.add('fx.idee', headBone, [2, 2.6, 2], [0, aboveHead + 1, 0], { color: '#f2c84b', glow: true }, undefined, { fx: 'idee' });
  for (const fx of ['funken', 'glanz'] as const) {
    for (let i = 0; i < 3; i++) o.add(`fx.${fx}${i}`, handBone, [0.9, 0.9, 0.9], [hand[0] + (i - 1) * 1.4, hand[1] + 1 + i * 0.6, hand[2] + 1], { color: fx === 'funken' ? '#f29c38' : WHITE, glow: true }, [0, 0, 45], { fx });
  }
  for (let i = 0; i < 3; i++) o.add(`fx.staub${i}`, 'body', [1.6, 1.2, 1.6], [(i - 1) * 3, 0.6, 2], { color: '#d8cfc4', alpha: 0.7 }, undefined, { fx: 'staub' });
}

// ---------------------------------------------------------------- Tier

const PET_SIZE: Readonly<Record<Exclude<FigurePetKind, 'keins'>, number>> = { fuchs: 1, baer: 1.15, hase: 0.9, katze: 0.9, drache: 1.1 };

function petModel(spec: FigureSpec): FigureBlockModel | null {
  const kind = spec.pet.kind;
  if (kind === 'keins') return null;
  const o = new Builder();
  const f = PET_SIZE[kind];
  const fur = spec.pet.fur >= 0 ? FIGURE_FUR[spec.pet.fur] ?? PET_FUR[kind] : PET_FUR[kind];
  const belly = spec.pet.pattern === 'bauch' ? WHITE : shade(fur, 0.4);
  const bodyH = 5 * f;
  const legH = 4.5 * f;
  const bodyY = legH + bodyH / 2 - 0.5;
  const head: HeadBox = { bone: 'head', cx: 0, cy: bodyY + bodyH / 2 + 2 * f, cz: 4.6 * f, w: 6.4 * f, h: 5.6 * f, d: 5.4 * f };
  const neck: BlockVec = [0, bodyY + bodyH / 2 - 0.4, 3.4 * f];
  const tailRoot: BlockVec = [0, bodyY + bodyH * 0.2, -4.6 * f];
  const rig: FigureRigBone[] = [
    { name: 'body', parent: null, pivot: [0, 0, 0] },
    { name: 'head', parent: 'body', pivot: [0, bodyY + bodyH / 2 - 0.4, 3.4 * f] },
    { name: 'armL', parent: 'body', pivot: [-1.9 * f, legH, 2.8 * f] },
    { name: 'armR', parent: 'body', pivot: [1.9 * f, legH, 2.8 * f] },
    { name: 'legL', parent: 'body', pivot: [-1.9 * f, legH, -2.8 * f] },
    { name: 'legR', parent: 'body', pivot: [1.9 * f, legH, -2.8 * f] },
    { name: 'tail', parent: 'body', pivot: tailRoot },
    { name: 'tail2', parent: 'tail', pivot: [0, tailRoot[1] + 2.4 * f, tailRoot[2] - 4 * f] },
    { name: 'wingL', parent: 'body', pivot: [-2.4 * f, bodyY + bodyH / 2, 0.6] },
    { name: 'wingR', parent: 'body', pivot: [2.4 * f, bodyY + bodyH / 2, 0.6] },
  ];
  const pattern: BlockPaint = spec.pet.pattern === 'punkte' ? { color: fur, accent: shade(fur, -0.3), pattern: 'punkte' } : spec.pet.pattern === 'streifen' ? { color: fur, accent: shade(fur, -0.3), pattern: 'streifen' } : { color: fur };
  o.add('tier.rumpf', 'body', [6 * f, bodyH, 9 * f], [0, bodyY, 0], pattern);
  o.add('tier.bauch', 'body', [4 * f, 0.6, 6.4 * f], [0, bodyY - bodyH / 2 - 0.1, 0.2], { color: belly });
  o.add('tier.brust', 'body', [3.6 * f, bodyH * 0.6, 0.6], [0, bodyY - 0.4, 4.5 * f + 0.1], { color: belly });
  const legSize: BlockVec = [2.2 * f, legH + 0.5, 2.2 * f];
  o.pair('tier.vorderpfote', (s) => `arm${s}`, legSize, [1.9 * f, legH / 2 - 0.25, 2.8 * f], { color: fur });
  o.pair('tier.hinterpfote', (s) => `leg${s}`, legSize, [1.9 * f, legH / 2 - 0.25, -2.8 * f], { color: fur });
  o.pair('tier.zehen', (s) => `arm${s}`, [2.3 * f, 0.8, 0.6], [1.9 * f, 0.4, 2.8 * f + 1.1 * f], { color: belly });
  o.add('tier.kopf', 'head', [head.w, head.h, head.d], [head.cx, head.cy, head.cz], { color: fur, face: 'pet' });
  snoutAndEars(o, kind, fur, head, 'tier');
  // Schwanz je Art
  const [tx, ty, tz] = tailRoot;
  switch (kind) {
    case 'fuchs':
      o.add('tier.schwanz', 'tail', [2.8 * f, 2.8 * f, 6 * f], [tx, ty + 1.4 * f, tz - 2.6 * f], { color: fur }, [-30, 0, 0]);
      o.add('tier.schwanzspitze', 'tail', [2.4 * f, 2.4 * f, 1.6 * f], [tx, ty + 3 * f, tz - 5.4 * f], { color: WHITE }, [-30, 0, 0]);
      break;
    case 'baer':
      o.add('tier.schwanz', 'tail', [2 * f, 2 * f, 1.4], [tx, ty, tz - 0.4], { color: fur });
      break;
    case 'hase':
      o.add('tier.schwanz', 'tail', [2.6, 2.6, 2.2], [tx, ty + 0.4, tz - 0.6], { color: WHITE });
      break;
    case 'katze':
      o.add('tier.schwanz', 'tail', [1.2, 1.2, 7], [tx, ty + 2.6, tz - 2.2], { color: fur, accent: shade(fur, -0.3), pattern: spec.pet.pattern === 'streifen' ? 'ringel' : undefined }, [-55, 0, 0]);
      break;
    case 'drache':
      o.add('tier.schwanz', 'tail', [2.4 * f, 2.2 * f, 4.4 * f], [tx, ty + 1, tz - 2 * f], { color: fur }, [-20, 0, 0]);
      o.add('tier.schwanz2', 'tail2', [1.6 * f, 1.6 * f, 4 * f], [tx, ty + 2.6 * f, tz - 5.6 * f], { color: fur }, [-5, 0, 0]);
      o.add('tier.schwanzzacke', 'tail2', [1.2, 1.6, 1.6], [tx, ty + 3.8 * f, tz - 7.6 * f], { color: '#f2c84b' }, [45, 0, 0]);
      o.add('tier.rueckenzacken', 'body', [0.8, 1.4, 6 * f], [0, bodyY + bodyH / 2 + 0.5, -0.4], { color: '#f2c84b', accent: shade(fur, -0.25), pattern: 'streifen' });
      o.pair('tier.fluegel', (s) => `wing${s}`, [0.5, 4 * f, 5.6 * f], [3 * f, bodyY + bodyH / 2 + 1.8 * f, 0], { color: shade(fur, 0.2), accent: shade(fur, -0.2), pattern: 'streifen' }, [0, 0, -40]);
      break;
  }
  // Zubehör des Tieres
  glassesBlocks(o, spec.pet.glasses, head, head.w * 0.22, head.cy + head.h * 0.06, 'tier.brille', 2);
  hatBlocks(o, spec.pet.hat, head, 'tier.hut');
  neckBlocks(o, spec.pet.neck.form, cloth(spec.pet.neck), 'body', neck, 4.6 * f, 3.6 * f, 'tier.hals');
  const height = top(head);
  return {
    plan: 'vierbeiner',
    rig,
    blocks: o.blocks,
    anchors: {
      kopf: { bone: 'head', at: [head.cx, height, head.cz] },
      ruecken: { bone: 'body', at: [0, bodyY + bodyH / 2, 0] },
      sitz: { bone: 'body', at: [0, bodyY + bodyH / 2, -0.6] },
      fuesse: { bone: 'body', at: [0, 0, 0] },
      brust: { bone: 'body', at: [0, bodyY, 4.5 * f] },
    },
    height,
    // 2D: Tier von y = 252 (Pfoten) bis etwa y = 174 (Ohren).
    unitsPerPixel: height / 78,
  };
}

// ---------------------------------------------------------------- Öffentlich

/** Klötzchen-Modell von Kind (`person`) oder Tierbegleiter (`pet`, `null` ohne Tier). */
export function figureBlocks(spec: FigureSpec, who: 'person', options?: FigureBlockOptions): FigureBlockModel;
export function figureBlocks(spec: FigureSpec, who: 'pet', options?: FigureBlockOptions): FigureBlockModel | null;
export function figureBlocks(spec: FigureSpec, who: 'person' | 'pet', options: FigureBlockOptions = {}): FigureBlockModel | null {
  return who === 'person' ? personModel(spec, options) : petModel(spec);
}

/** Abstand des Tieres neben dem Kind (wie im 2D-Bild rechts daneben). */
export const PET_OFFSET_X = 15;
