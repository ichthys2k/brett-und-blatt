import { FIGURE_COLORS, FIGURE_FUR, FIGURE_HAIR_COLORS, FIGURE_SKIN, type FigurePart, type FigureSpec } from './player-figure';
import { PASS_PETS, passPet, petHas, type PassPet } from './player-figure-pets';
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
  /** Nur beim Tiergesicht: Zeichnung um die Augen in der Farbe `accent` (Panda, Waschbär). */
  mask?: 'panda' | 'maske';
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

/**
 * Alle Tier-Baupläne teilen ein Skelett, damit jeder Clip (Winken, Hüpfen, Laufen) jedes Passtier bewegt: Arme sind
 * Vorderpfoten, Flügel, Flossen oder Scheren, Beine die Hinterpfoten bzw. Füße.
 */
const PET_BONES = ['body', 'head', 'armL', 'armR', 'legL', 'legR', 'tail', 'tail2', 'wingL', 'wingR'] as const;

/** Grundformen der Figur: `mensch` für das Kind, die übrigen für die Passtiere (`player-figure-pets.ts`). */
export const FIGURE_BAUPLAENE = {
  mensch: { label: 'Mensch oder Fabeltier auf zwei Beinen', bones: ['body', 'head', 'armL', 'armR', 'foreArmL', 'foreArmR', 'legL', 'legR', 'shinL', 'shinR', 'wingL', 'wingR', 'schluessel'], built: true },
  vierbeiner: { label: 'Vierbeiner (Fuchs, Bär, Elefant, Frosch …)', bones: PET_BONES, built: true },
  vogel: { label: 'Vogel (Ente, Hahn, Pfau, Flamingo …): Flügel an den Armgelenken', bones: PET_BONES, built: true },
  kriecher: { label: 'Kriecher (Raupe): Glieder am Schwanz', bones: PET_BONES, built: true },
  schwimmer: { label: 'Schwimmer (Fisch, Delfin, Wal, Garnele): Flossen an den Armgelenken', bones: PET_BONES, built: true },
  krabbler: { label: 'Krabbler (Krabbe, Krake, Biene, Schmetterling): Scheren oder Arme an Arm- und Beingelenken', bones: PET_BONES, built: true },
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
  /**
   * „Klötzchen 2.0“: dieselbe Figur mittelalterlich gezeichnet. Hemd, Pulli und Ringelpulli werden zur Tunika mit
   * langen Ärmeln und Gürtel, der Turnschuh zum Bundschuh; dazu Daumen, Bündchen und Stiefelstulpen. Die gespeicherte
   * Beschreibung bleibt unverändert, Gelenke und Clips auch.
   */
  fine?: boolean;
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

/** Felle der Arten (aus den Bauanleitungen der Passtiere, `player-figure-pets.ts`). */
export const PET_FUR: Readonly<Record<string, string>> = Object.fromEntries(PASS_PETS.map((pet) => [pet.id, pet.fur]));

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

/** Im feinen Stil statt der Schirmmütze: Filzhut mit Krempe, Band und Feder. */
function feltHat(o: Builder, part: FigurePart<string>, b: HeadBox): void {
  const c = cloth(part);
  const T = top(b);
  o.add('hut.krempe', b.bone, [b.w + 2.4, 0.7, b.d + 2.4], [b.cx, T + 0.1, b.cz], { color: shade(c, -0.15) });
  o.add('hut.kopf', b.bone, [b.w - 0.4, 2.6, b.d - 0.4], [b.cx, T + 1.7, b.cz], { color: c });
  o.add('hut.band', b.bone, [b.w - 0.1, 0.7, b.d - 0.1], [b.cx, T + 0.8, b.cz], { color: shade(c, -0.4) });
  o.add('hut.feder', b.bone, [0.5, 3.4, 1.1], [b.cx + b.w / 2, T + 2.8, b.cz - 1.2], { color: CREAM }, [-28, 0, -10]);
}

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
  switch (options.fine && shoe.form === 'turnschuh' ? 'bundschuh' : shoe.form) {
    case 'bundschuh':
      o.pair('schuh', shin, [4.4, 2, 5.2], [2, 1, 0.6], { color: sc });
      o.pair('schuh.sohle', shin, [4.6, 0.6, 5.4], [2, 0.3, 0.6], { color: INK });
      o.pair('schuh.knoechel', shin, [4.6, 1.2, 4.6], [2, 2.5, 0], { color: shade(sc, -0.2) });
      o.pair('schuh.riemen', shin, [4.7, 0.5, 4.7], [2, 3.7, 0], { color: LEATHER });
      break;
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
  // Klötzchen 2.0: Alltagshemd wird zur Tunika mit Schoß, Gürtel und geschnürtem Halsausschnitt.
  const tunic = !!options.fine && (top_ === 'tshirt' || top_ === 'pulli' || top_ === 'ringel');
  if (tunic) {
    if (bottom.form !== 'rock' && bottom.form !== 'latz') o.add('tunika.schoss', 'body', [tw + 0.7, 3.4, td + 0.7], [0, hipY - 0.5, 0], chestPaint);
    if (bottom.form !== 'latz') {
      o.add('tunika.guertel', 'body', [tw + 1, 1, td + 1], [0, hipY + 1.6, 0], { color: LEATHER });
      o.add('tunika.schnalle', 'body', [1.5, 1.4, 0.4], [0, hipY + 1.6, td / 2 + 0.7], { color: GOLD });
      o.add('tunika.ausschnitt', 'body', [1.8, 2.6, 0.2], [0, neckY - 1.3, td / 2 + 0.1], { color: CREAM });
      for (const [n, y] of [[1, neckY - 0.9], [2, neckY - 1.9]] as const) o.add(`tunika.schnur${n}`, 'body', [2.2, 0.3, 0.2], [0, y, td / 2 + 0.25], { color: LEATHER });
      o.add('tunika.kragen', 'body', [tw - 1.6, 0.7, td + 0.3], [0, neckY - 0.25, 0], { color: shade(tc, -0.2) });
    }
  }
  if (options.fine && shoe.form === 'stiefel') o.pair('schuh.stulpe', shin, [4.9, 1.1, 5.3], [2, 4.5, 0.3], { color: shade(sc, 0.22) });
  if (bottom.form === 'rock' && !robe) o.add('rock', 'body', [tw + 1, 4, td + 1], [0, hipY - 1, 0], { color: bc });
  if (options.fine && bottom.form === 'latz') {
    // Statt der Latzhose: Lederschürze mit Latz und Nackenband über der Hose, in der gewählten Farbe als Band.
    const leder = '#9a6b42';
    o.add('schuerze.latz', 'body', [tw - 2.4, 4, 0.5], [0, hipY + 3.6, td / 2 + 0.45], { color: leder });
    o.add('schuerze', 'body', [tw - 0.6, 5.4, 0.5], [0, hipY - 1.2, td / 2 + 0.65], { color: leder });
    o.add('schuerze.band', 'body', [tw + 0.9, 0.9, td + 0.9], [0, hipY + 1.4, 0], { color: bc });
    o.pair('schuerze.traeger', () => 'body', [0.6, dims.torso - 5, 0.4], [1.9, chestY + 1.8, td / 2 + 0.45], { color: shade(leder, -0.3) });
  } else if (bottom.form === 'latz') {
    o.add('latz', 'body', [tw - 2.4, 4, 0.5], [0, hipY + 3.6, td / 2 + 0.25], { color: bc });
    o.pair('latz.traeger', () => 'body', [1, dims.torso - 4, 0.4], [2.6, chestY + 1.6, td / 2 + 0.2], { color: bc });
  }

  // Arme: Ärmel nach Oberteil, Hände in Haut
  const sleeve = (s: 'L' | 'R'): BlockPaint => (top_ === 'narrenwams' ? { color: s === 'L' ? tc : ts } : top_ === 'wappenrock' || top_ === 'ruestung' ? { color: STEEL } : top_ === 'lederwams' ? { color: CREAM } : chestPaint.pattern === 'ringel' ? chestPaint : { color: tc });
  o.pair('arm.ober', (s) => `arm${s}`, [3, dims.arm / 2, 3], [armX, neckY - dims.arm / 4, 0], sleeve);
  const longSleeve = LONG_SLEEVES.has(top_) || top_ === 'lederwams' || tunic;
  const wide = top_ === 'magierrobe' ? 0.8 : 0;
  o.pair('arm.unter', (s) => `foreArm${s}`, [3 + wide, fore, 3 + wide], [armX, elbowY - fore / 2, 0], (s) => (longSleeve ? sleeve(s) : { color: skin }));
  o.pair('hand', (s) => `foreArm${s}`, [2.8, 2, 2.8], [armX, handY, 0], { color: fable ? PET_FUR[fable] : skin });
  if (options.fine) {
    o.pair('hand.daumen', (s) => `foreArm${s}`, [0.9, 1.3, 1.1], [armX - 1.6, handY + 0.1, 0.8], { color: fable ? PET_FUR[fable] : skin });
    if (longSleeve) o.pair('arm.buendchen', (s) => `foreArm${s}`, [3.5 + wide, 0.8, 3.5 + wide], [armX, elbowY - fore + 0.4, 0], { color: shade(tc, -0.25) });
  }
  if (top_ === 'ruestung') o.pair('ruestung.schulter', (s) => `arm${s}`, [3.8, 1.6, 3.8], [armX, neckY - 0.4, 0], { color: GOLD });

  // Kopf
  if (fable) {
    const fur = PET_FUR[fable];
    o.add('kopf', 'head', [hw, hh, hd], [0, head.cy, 0], { color: fur, face: 'person' });
    snoutAndEars(o, passPet(fable), fur, head, 'kopf');
  } else {
    o.add('kopf', 'head', [hw, hh, hd], [0, head.cy, 0], { color: skin, face: 'person' });
    if (spec.ears === 'spitz') o.pair('ohr', () => 'head', [1, 3.4, 1.4], [hw / 2 + 0.9, eyeY + 0.8, 0], { color: skin }, [0, 0, -25]);
    else o.pair('ohr', () => 'head', [1, 2, 1.6], [hw / 2 + 0.5, eyeY - 0.2, 0], { color: skin });
    hairBlocks(o, spec.hair.form, hair, head, spec.hat.form !== 'keine');
  }
  glassesBlocks(o, spec.glasses, head, eyeX, eyeY, 'brille');
  if (options.fine && spec.hat.form === 'kappe') feltHat(o, spec.hat, head);
  else hatBlocks(o, spec.hat, head, 'hut');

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

/** Schnauze, Nase, Ohren und Kopfschmuck einer Tierart; für den Begleiter und den Fabelkopf des Kindes. */
function snoutAndEars(o: Builder, pet: PassPet, fur: string, b: HeadBox, prefix: string): void {
  const T = top(b);
  const F = front(b);
  const id = (name: string) => `${prefix}.${name}`;
  const ear = (name: string, size: BlockVec, x: number, y: number, rot: BlockVec, color = fur, z = b.cz) => o.pair(id(name), () => b.bone, size, [x, y, z], { color }, rot);
  const reptile = ['drache', 'krokodil', 'elefant', 'nashorn', 'nilpferd', 'schildkroete', 'delfin', 'hai', 'wal'].includes(pet.id);
  const beak = ['ente', 'schwan'].includes(pet.id) ? pet.accent : pet.id === 'flamingo' ? '#fbecd8' : pet.id === 'papagei' ? '#4a4440' : '#f2b84b';
  const snoutColor = reptile ? fur : pet.snout === 'schnabel' ? beak : pet.id === 'schaf' ? shade(fur, -0.05) : pet.belly;
  const snoutY = b.cy - b.h * 0.22;
  const snoutSize: Partial<Record<PassPet['snout'], BlockVec>> = {
    spitz: [b.w * 0.42, b.h * 0.3, 2.6],
    kurz: [b.w * 0.4, b.h * 0.26, 1],
    breit: [b.w * 0.55, b.h * 0.34, 1.8],
    lang: [b.w * 0.48, b.h * 0.34, 3.8],
    scheibe: [b.w * 0.44, b.h * 0.32, 1.4],
    schnabel: [b.w * 0.36, b.h * 0.18, 2.6],
    ruessel: [b.w * 0.3, b.h * 0.28, 1.6],
  };
  const sn = snoutSize[pet.snout];
  if (sn) {
    const noseless = pet.snout === 'schnabel' || pet.plan === 'schwimmer';
    o.add(id('schnauze'), b.bone, sn, [b.cx, snoutY, F + sn[2] / 2 - 0.2], noseless ? { color: snoutColor } : { color: snoutColor, accent: INK, pattern: 'nase' });
    if (pet.snout === 'ruessel') {
      o.add(id('ruessel'), b.bone, [b.w * 0.24, b.h * 0.7, b.w * 0.24], [b.cx, snoutY - b.h * 0.42, F + 1.2], { color: fur }, [12, 0, 0]);
      o.pair(id('stosszahn'), () => b.bone, [0.7, 0.7, 2], [b.w * 0.22, snoutY - b.h * 0.18, F + 1], { color: IVORY });
    }
    if (petHas(pet, 'zaehne')) o.add(id('zaehne'), b.bone, [sn[0] - 0.4, 0.5, sn[2] - 0.4], [b.cx, snoutY - sn[1] / 2 - 0.1, F + sn[2] / 2], { color: WHITE, accent: shade(fur, -0.2), pattern: 'streifen' });
    if (petHas(pet, 'nasenhorn')) o.add(id('nasenhorn'), b.bone, [1.2, 2.6, 1.2], [b.cx, snoutY + sn[1] / 2 + 1.1, F + sn[2] - 0.8], { color: pet.accent }, [20, 0, 0]);
  }
  if (petHas(pet, 'bart')) o.add(id('bart'), b.bone, [1.2, 2, 1], [b.cx, b.cy - b.h / 2 - 0.8, F], { color: shade(fur, -0.25) });
  if (petHas(pet, 'kehllappen')) o.add(id('kehllappen'), b.bone, [1, 2, 0.8], [b.cx + 0.6, snoutY - 1.6, F + 0.6], { color: '#d64a3a' });
  // Ohren
  const inner = pet.belly;
  switch (pet.ears) {
    case 'spitz':
      ear('ohr', [b.w * 0.26, b.h * 0.4, 1], b.w * 0.3, T + b.h * 0.16, [0, 0, -12]);
      o.pair(id('ohrspitze'), () => b.bone, [b.w * 0.14, b.h * 0.16, 1.1], [b.w * 0.34, T + b.h * 0.32, b.cz], { color: pet.id === 'fuchs' ? INK : shade(fur, -0.3) }, [0, 0, -12]);
      break;
    case 'rund':
      ear('ohr', [b.w * 0.24, b.h * 0.24, 1], b.w * 0.38, T + b.h * 0.06, [0, 0, 0], pet.mark === 'panda' ? pet.accent : fur);
      if (pet.id === 'maus' || pet.id === 'ratte' || pet.id === 'koala') ear('ohrinnen', [b.w * 0.14, b.h * 0.14, 0.3], b.w * 0.38, T + b.h * 0.06, [0, 0, 0], pet.id === 'koala' ? WHITE : pet.accent, b.cz + 0.55);
      break;
    case 'lang':
      ear('ohr', [b.w * 0.18, b.h * 0.8, 1], b.w * 0.18, T + b.h * 0.38, [0, 0, -8]);
      if (pet.id === 'hase') ear('ohrinnen', [b.w * 0.08, b.h * 0.6, 0.3], b.w * 0.18, T + b.h * 0.38, [0, 0, -8], pet.accent, b.cz + 0.55);
      break;
    case 'klein':
      ear('ohr', [b.w * 0.22, b.h * 0.16, 1], b.w / 2 + 0.6, T - b.h * 0.2, [0, 0, -25]);
      break;
    case 'haengend':
      ear('ohr', [b.w * 0.18, b.h * 0.56, 1.4], b.w / 2 + 0.4, b.cy - b.h * 0.02, [0, 0, 8], pet.id === 'pudel' ? WHITE : shade(fur, -0.2));
      break;
    case 'segel':
      ear('ohr', [0.8, b.h * 0.9, b.d * 0.75], b.w / 2 + 0.9, b.cy + b.h * 0.05, [0, 25, 0], shade(fur, -0.08));
      break;
    default:
      break;
  }
  if (pet.ears !== 'keine' && pet.ears !== 'lang' && pet.ears !== 'rund' && inner && pet.ears === 'spitz' && pet.id !== 'fuchs') {
    // Ohr-Innenseite heller, wirkt freundlicher
    ear('ohrinnen', [b.w * 0.12, b.h * 0.2, 0.3], b.w * 0.3, T + b.h * 0.14, [0, 0, -12], inner, b.cz + 0.55);
  }
  // Kopfschmuck
  if (petHas(pet, 'hoerner')) o.pair(id('horn'), () => b.bone, [b.w * 0.14, b.h * 0.38, b.w * 0.14], [b.w * 0.26, T + b.h * 0.14, b.cz - 0.6], { color: pet.id === 'drache' ? IVORY : pet.accent }, [-30, 0, -10]);
  if (petHas(pet, 'kringelhoerner')) {
    o.pair(id('kringel'), () => b.bone, [1.6, b.h * 0.5, b.d * 0.5], [b.w / 2 + 0.6, b.cy + b.h * 0.12, b.cz - 0.4], { color: pet.accent, accent: shade(pet.accent, -0.25), pattern: 'ringel' });
    o.pair(id('kringelspitze'), () => b.bone, [1.4, 1.4, 1.6], [b.w / 2 + 0.6, b.cy - b.h * 0.2, b.cz + b.d * 0.25], { color: pet.accent });
  }
  if (petHas(pet, 'geweih')) {
    o.pair(id('geweih'), () => b.bone, [0.8, b.h * 0.6, 0.8], [b.w * 0.26, T + b.h * 0.28, b.cz - 0.6], { color: pet.accent }, [0, 0, -18]);
    o.pair(id('geweihast'), () => b.bone, [b.w * 0.24, 0.7, 0.7], [b.w * 0.4, T + b.h * 0.42, b.cz - 0.6], { color: pet.accent }, [0, 0, 20]);
    o.pair(id('geweihspitze'), () => b.bone, [0.7, b.h * 0.22, 0.7], [b.w * 0.52, T + b.h * 0.56, b.cz - 0.6], { color: pet.accent });
  }
  if (petHas(pet, 'knubbel')) o.pair(id('knubbel'), () => b.bone, [1, b.h * 0.3, 1], [b.w * 0.2, T + b.h * 0.12, b.cz - 0.4], { color: pet.accent });
  if (petHas(pet, 'horn')) {
    o.add(id('einhorn'), b.bone, [1.4, b.h * 0.55, 1.4], [b.cx, T + b.h * 0.2, F - 1.2], { color: '#f2c84b', accent: '#e9c56b', pattern: 'ringel', glow: true }, [20, 0, 0]);
  }
  if (petHas(pet, 'maehne')) {
    o.add(id('maehne'), b.bone, [b.w + 3, b.h + 3, 1.6], [b.cx, b.cy + 0.2, b.cz - b.d / 2 + 0.4], { color: pet.accent, accent: shade(pet.accent, 0.2), pattern: 'rahmenRund' });
    o.add(id('maehneoben'), b.bone, [b.w + 1.4, 1.4, b.d * 0.7], [b.cx, T + 0.5, b.cz - 0.4], { color: pet.accent });
  }
  if (petHas(pet, 'kamm')) o.add(id('kamm'), b.bone, [1, 1.8, b.d * 0.9], [b.cx, T + 0.6, b.cz - 0.4], { color: pet.accent, accent: shade(pet.accent, 0.3), pattern: 'streifen' });
  if (petHas(pet, 'hahnenkamm')) o.add(id('hahnenkamm'), b.bone, [1, 2.4, b.d * 0.6], [b.cx, T + 1, b.cz + 0.4], { color: '#d64a3a', accent: '#b03a2e', pattern: 'rahmenRund' });
  if (petHas(pet, 'fuehler')) {
    o.pair(id('fuehler'), () => b.bone, [0.5, b.h * 0.6, 0.5], [b.w * 0.24, T + b.h * 0.28, b.cz + 0.4], { color: INK }, [0, 0, -18]);
    o.pair(id('fuehlerkopf'), () => b.bone, [1.1, 1.1, 1.1], [b.w * 0.36, T + b.h * 0.6, b.cz + 0.4], { color: pet.accent === INK ? INK : pet.accent });
  }
  if (petHas(pet, 'stielaugen')) {
    o.pair(id('stiel'), () => b.bone, [0.6, b.h * 0.5, 0.6], [b.w * 0.22, T + b.h * 0.22, b.cz + 0.6], { color: fur });
    o.pair(id('stielauge'), () => b.bone, [1.8, 1.8, 1.8], [b.w * 0.22, T + b.h * 0.56, b.cz + 0.6], { color: WHITE });
    o.pair(id('pupille'), () => b.bone, [0.8, 0.8, 0.3], [b.w * 0.22, T + b.h * 0.56, b.cz + 1.6], { color: INK });
  }
  if (petHas(pet, 'glupsch')) o.pair(id('glupsch'), () => b.bone, [b.w * 0.3, b.h * 0.3, b.d * 0.4], [b.w * 0.26, T + b.h * 0.06, b.cz + b.d * 0.2], { color: fur, accent: WHITE, pattern: 'rahmenRund' });
  if (petHas(pet, 'fontaene')) {
    for (let i = 0; i < 3; i++) o.add(id(`fontaene${i}`), b.bone, [1, 1.2 + i * 0.4, 1], [b.cx + (i - 1) * 1.3, T + 1.2 + (i === 1 ? 1 : 0), b.cz], { color: '#8ac4f0', alpha: 0.85 }, [0, 0, (1 - i) * 25]);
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

// ---------------------------------------------------------------- Tier (Passtier, #1587)

/** Fell eines Begleiters: gewählte Farbe oder die der Art. */
const petFur = (spec: FigureSpec, pet: PassPet): string => (spec.pet.fur >= 0 ? FIGURE_FUR[spec.pet.fur] ?? pet.fur : pet.fur);

/** Muster des Rumpfes: gewähltes Muster, sonst die Zeichnung der Art. */
function bodyPaint(spec: FigureSpec, pet: PassPet, fur: string): BlockPaint {
  const chosen = spec.pet.pattern;
  if (chosen === 'punkte' || chosen === 'streifen') return { color: fur, accent: shade(fur, -0.3), pattern: chosen };
  if (pet.mark === 'punkte' || pet.mark === 'streifen') return { color: fur, accent: pet.accent, pattern: pet.mark };
  return { color: fur };
}

/** Schwanz je Art am Gelenk `tail` (und `tail2`). */
function tailBlocks(o: Builder, pet: PassPet, fur: string, root: BlockVec, f: number, paint: BlockPaint): void {
  const [tx, ty, tz] = root;
  switch (pet.tail) {
    case 'busch':
      o.add('tier.schwanz', 'tail', [2.8 * f, 2.8 * f, 6 * f], [tx, ty + 1.4 * f, tz - 2.6 * f], { color: fur, ...(pet.id === 'waschbaer' ? { accent: INK, pattern: 'ringel' as const } : {}) }, [-30, 0, 0]);
      o.add('tier.schwanzspitze', 'tail', [2.4 * f, 2.4 * f, 1.6 * f], [tx, ty + 3 * f, tz - 5.4 * f], { color: pet.id === 'stinktier' ? '#ffffff' : pet.id === 'waschbaer' ? INK : pet.id === 'eichhoernchen' ? fur : WHITE }, [-30, 0, 0]);
      return;
    case 'duenn':
    case 'ringel':
      if (pet.tail === 'ringel') {
        o.add('tier.schwanz', 'tail', [1, 1, 2.2], [tx, ty + 0.4, tz - 0.8], { color: fur });
        o.add('tier.kringel', 'tail', [1, 1.8, 1.8], [tx, ty + 1.4, tz - 2], { color: fur, accent: shade(fur, -0.2), pattern: 'rahmenRund' });
        return;
      }
      o.add('tier.schwanz', 'tail', [1.2, 1.2, 7 * f], [tx, ty + 2.6 * f, tz - 2.2 * f], { color: ['maus', 'ratte'].includes(pet.id) ? pet.accent : fur, ...(paint.pattern === 'streifen' ? { accent: paint.accent, pattern: 'ringel' as const } : {}) }, [-55, 0, 0]);
      return;
    case 'stummel':
      o.add('tier.schwanz', 'tail', [2 * f, 2 * f, 1.4], [tx, ty, tz - 0.4], { color: pet.id === 'hirsch' ? WHITE : fur });
      return;
    case 'bommel':
      o.add('tier.schwanz', 'tail', [2.6 * f, 2.6 * f, 2.2], [tx, ty + 0.4, tz - 0.6], { color: pet.id === 'pudel' ? fur : WHITE });
      return;
    case 'quaste':
      o.add('tier.schwanz', 'tail', [1, 1, 5 * f], [tx, ty - 0.6, tz - 1.8 * f], { color: fur }, [30, 0, 0]);
      o.add('tier.quaste', 'tail', [1.8, 2.6, 1.8], [tx, ty - 2.4 * f, tz - 3.6 * f], { color: pet.accent === WHITE ? shade(fur, -0.3) : pet.accent });
      return;
    case 'dick':
      o.add('tier.schwanz', 'tail', [2.4 * f, 2.2 * f, 4.4 * f], [tx, ty, tz - 2 * f], paint, [10, 0, 0]);
      o.add('tier.schwanz2', 'tail2', [1.6 * f, 1.6 * f, 4 * f], [tx, ty - 0.6 * f, tz - 5.6 * f], { color: fur }, [15, 0, 0]);
      if (pet.id === 'drache') o.add('tier.schwanzzacke', 'tail2', [1.2, 1.6, 1.6], [tx, ty, tz - 7.6 * f], { color: pet.accent }, [45, 0, 0]);
      return;
    case 'feder':
      o.add('tier.schwanz', 'tail', [3.4 * f, 1, 3.2 * f], [tx, ty + 1, tz - 1.4 * f], { color: pet.id === 'hahn' || pet.id === 'papagei' ? pet.accent : shade(fur, -0.1), accent: shade(pet.accent, -0.2), pattern: 'streifen' }, [-35, 0, 0]);
      if (pet.id === 'papagei') o.add('tier.schwanzlang', 'tail2', [1.6, 0.8, 4 * f], [tx, ty - 0.4, tz - 4 * f], { color: '#f2c84b' }, [-10, 0, 0]);
      return;
    case 'rad': {
      // Pfau und Truthahn: Fächer aus Federn hinter dem Rücken
      for (let i = 0; i < 5; i++) {
        const a = (i - 2) * 28;
        o.add(`tier.rad${i}`, 'tail', [2.2 * f, 7 * f, 0.6], [tx + Math.sin((a * Math.PI) / 180) * 3.2 * f, ty + Math.cos((a * Math.PI) / 180) * 3.4 * f, tz - 0.6], { color: pet.accent, accent: pet.id === 'pfau' ? '#2f6fb0' : '#f2c84b', pattern: pet.id === 'pfau' ? 'punkte' : 'streifen' }, [0, 0, -a]);
      }
      return;
    }
    case 'flosse':
      o.add('tier.schwanz', 'tail', [1.8 * f, 1.8 * f, 2.4 * f], [tx, ty, tz - 1 * f], { color: fur });
      o.add('tier.flosse', 'tail2', [pet.id === 'delfin' || pet.id === 'wal' ? 6 * f : 0.8, pet.id === 'delfin' || pet.id === 'wal' ? 0.8 : 5 * f, 2 * f], [tx, ty, tz - 3 * f], { color: pet.id === 'tropenfisch' ? pet.accent : shade(fur, -0.1) });
      return;
    case 'stachel':
      o.add('tier.stachel', 'tail', [0.8, 0.8, 1.8], [tx, ty - 0.6, tz - 0.6], { color: INK });
      return;
    default:
      return;
  }
}

/** Gemeinsames für alle Grundformen: Zubehör, Anker, Rückgabe. */
function finishPet(o: Builder, spec: FigureSpec, pet: PassPet, rig: FigureRigBone[], head: HeadBox, neck: BlockVec, back: BlockVec, chest: BlockVec, neckSize: [number, number]): FigureBlockModel {
  glassesBlocks(o, spec.pet.glasses, head, head.w * 0.22, head.cy + head.h * 0.06, 'tier.brille', 2);
  hatBlocks(o, spec.pet.hat, head, 'tier.hut');
  neckBlocks(o, spec.pet.neck.form, cloth(spec.pet.neck), 'body', neck, neckSize[0], neckSize[1], 'tier.hals');
  const height = top(head);
  return {
    plan: pet.plan,
    rig,
    blocks: o.blocks,
    anchors: {
      kopf: { bone: 'head', at: [head.cx, height, head.cz] },
      ruecken: { bone: 'body', at: back },
      sitz: { bone: 'body', at: [back[0], back[1], back[2] - 0.6] },
      fuesse: { bone: 'body', at: [0, 0, 0] },
      brust: { bone: 'body', at: chest },
    },
    height,
    // 2D: jedes Tier von y = 252 (Pfoten) bis etwa y = 174 (Ohren); im 3D zeigt sich die echte Größe der Art.
    unitsPerPixel: height / 78,
  };
}

const petRig = (head: BlockVec, arm: BlockVec, leg: BlockVec, tail: BlockVec, tail2: BlockVec, wing: BlockVec): FigureRigBone[] => [
  { name: 'body', parent: null, pivot: [0, 0, 0] },
  { name: 'head', parent: 'body', pivot: head },
  { name: 'armL', parent: 'body', pivot: [-arm[0], arm[1], arm[2]] },
  { name: 'armR', parent: 'body', pivot: arm },
  { name: 'legL', parent: 'body', pivot: [-leg[0], leg[1], leg[2]] },
  { name: 'legR', parent: 'body', pivot: leg },
  { name: 'tail', parent: 'body', pivot: tail },
  { name: 'tail2', parent: 'tail', pivot: tail2 },
  { name: 'wingL', parent: 'body', pivot: [-wing[0], wing[1], wing[2]] },
  { name: 'wingR', parent: 'body', pivot: wing },
];

function headBlock(o: Builder, pet: PassPet, fur: string, head: HeadBox): void {
  const color = pet.head && pet.head !== pet.fur ? pet.head : fur;
  const mask = pet.mark === 'panda' ? 'panda' : pet.mark === 'maske' ? 'maske' : undefined;
  o.add('tier.kopf', 'head', [head.w, head.h, head.d], [head.cx, head.cy, head.cz], { color, face: 'pet', ...(mask ? { mask, accent: pet.accent } : {}) });
  snoutAndEars(o, pet, color, head, 'tier');
}

function quadruped(spec: FigureSpec, pet: PassPet): FigureBlockModel {
  const o = new Builder();
  const f = pet.size;
  const fur = petFur(spec, pet);
  const paint = bodyPaint(spec, pet, fur);
  const belly = spec.pet.pattern === 'bauch' ? WHITE : pet.belly;
  const wool = petHas(pet, 'wolle');
  const bodyH = 5 * f;
  const legH = (pet.id === 'frosch' || pet.id === 'schildkroete' || pet.id === 'krokodil' || pet.id === 'otter' ? 2.6 : pet.id === 'giraffe' || pet.id === 'flamingo' ? 6.5 : 4.5) * f;
  const bodyY = legH + bodyH / 2 - 0.5;
  const neckLift = petHas(pet, 'hals') ? 4.5 * f : 0;
  const head: HeadBox = { bone: 'head', cx: 0, cy: bodyY + bodyH / 2 + 2 * f + neckLift, cz: 4.6 * f, w: 6.4 * f, h: 5.6 * f, d: 5.4 * f };
  const neck: BlockVec = [0, bodyY + bodyH / 2 - 0.4, 3.4 * f];
  const tailRoot: BlockVec = [0, bodyY + bodyH * 0.2, -4.6 * f];
  const rig = petRig([0, bodyY + bodyH / 2 - 0.4, 3.4 * f], [1.9 * f, legH, 2.8 * f], [1.9 * f, legH, -2.8 * f], tailRoot, [0, tailRoot[1] + 2.4 * f, tailRoot[2] - 4 * f], [2.4 * f, bodyY + bodyH / 2, 0.6]);
  const bodySize: BlockVec = pet.id === 'krokodil' ? [6 * f, bodyH * 0.8, 11 * f] : [6 * f, bodyH, 9 * f];
  o.add('tier.rumpf', 'body', bodySize, [0, bodyY, 0], wool ? { color: fur, accent: shade(fur, -0.08), pattern: 'punkte' } : paint);
  if (wool) o.add('tier.wolle', 'body', [6.8 * f, bodyH * 0.6, 9.4 * f], [0, bodyY + bodyH * 0.3, 0], { color: fur, accent: shade(fur, -0.08), pattern: 'punkte' });
  o.add('tier.bauch', 'body', [4 * f, 0.6, 6.4 * f], [0, bodyY - bodySize[1] / 2 - 0.1, 0.2], { color: belly });
  o.add('tier.brust', 'body', [3.6 * f, bodyH * 0.6, 0.6], [0, bodyY - 0.4, bodySize[2] / 2 + 0.1], { color: belly });
  if (neckLift) o.add('tier.hals', 'head', [2.6 * f, neckLift + 2, 2.6 * f], [0, bodyY + bodyH / 2 + neckLift / 2 - 0.4, 3.8 * f], paint);
  const legPaint = { color: pet.mark === 'panda' ? pet.accent : fur };
  const legSize: BlockVec = [2.2 * f, legH + 0.5, 2.2 * f];
  o.pair('tier.vorderpfote', (s) => `arm${s}`, legSize, [1.9 * f, legH / 2 - 0.25, 2.8 * f], legPaint);
  o.pair('tier.hinterpfote', (s) => `leg${s}`, pet.id === 'kaenguru' ? [2.6 * f, legH + 0.5, 3.6 * f] : legSize, [1.9 * f, legH / 2 - 0.25, -2.8 * f], legPaint);
  const hoof = ['kuh', 'ochse', 'bueffel', 'pferd', 'einhorn', 'zebra', 'ziege', 'hirsch', 'schaf', 'widder', 'lama', 'kamel', 'trampeltier', 'giraffe', 'schwein'].includes(pet.id);
  o.pair('tier.zehen', (s) => `arm${s}`, [2.3 * f, 0.8, 0.6], [1.9 * f, 0.4, 2.8 * f + 1.1 * f], { color: hoof ? shade(fur === WHITE ? '#8a7a6a' : fur, -0.4) : belly });
  headBlock(o, pet, fur, head);
  tailBlocks(o, pet, fur, tailRoot, f, paint);
  // Besonderheiten am Rumpf
  const backY = bodyY + bodySize[1] / 2;
  if (petHas(pet, 'hoecker')) o.add('tier.hoecker', 'body', [4 * f, 2.6 * f, 4 * f], [0, backY + 1.1 * f, -0.4], { color: fur });
  if (petHas(pet, 'hoecker2')) for (const [n, z] of [[1, 2], [2, -2.4]] as const) o.add(`tier.hoecker${n}`, 'body', [3.6 * f, 2.4 * f, 3 * f], [0, backY + 1 * f, z * f], { color: fur });
  if (petHas(pet, 'panzer')) o.add('tier.panzer', 'body', [7.4 * f, 3.4 * f, 9.4 * f], [0, backY + 0.6 * f, 0], { color: pet.accent, accent: shade(pet.accent, 0.3), pattern: 'rauten' });
  if (petHas(pet, 'zacken')) o.add('tier.rueckenzacken', 'body', [0.8, 1.4, bodySize[2] * 0.7], [0, backY + 0.5, -0.4], { color: pet.id === 'drache' ? pet.accent : shade(fur, -0.2), accent: shade(fur, -0.25), pattern: 'streifen' });
  if (petHas(pet, 'kamm')) o.add('tier.rueckenmaehne', 'body', [1, 1.2, bodySize[2] * 0.5], [0, backY + 0.4, 2 * f], { color: pet.accent });
  if (petHas(pet, 'beutel')) o.add('tier.beutel', 'body', [3.4 * f, 2.4 * f, 0.8], [0, bodyY - 0.8 * f, bodySize[2] / 2 + 0.5], { color: belly, accent: shade(belly, -0.15), pattern: 'rahmen' });
  if (pet.mark === 'sattel') o.add('tier.geschirr', 'body', [6.4 * f, 1.6 * f, 4 * f], [0, backY - 0.4, 0.6], { color: pet.accent, accent: GOLD, pattern: 'kreuz' });
  if (pet.mark === 'ruecken') o.add('tier.rueckenstreif', 'body', [2 * f, 0.5, bodySize[2] - 0.6], [0, backY + 0.15, 0], { color: pet.accent });
  if (petHas(pet, 'fluegel')) o.pair('tier.fluegel', (s) => `wing${s}`, [0.5, 4 * f, 5.6 * f], [3 * f, backY + 1.8 * f, 0], { color: shade(fur, 0.2), accent: shade(fur, -0.2), pattern: 'streifen' }, [0, 0, -40]);
  return finishPet(o, spec, pet, rig, head, neck, [0, backY, 0], [0, bodyY, bodySize[2] / 2], [4.6 * f, 3.6 * f]);
}

function bird(spec: FigureSpec, pet: PassPet): FigureBlockModel {
  const o = new Builder();
  const f = pet.size;
  const fur = petFur(spec, pet);
  const paint = bodyPaint(spec, pet, fur);
  const belly = spec.pet.pattern === 'bauch' ? WHITE : pet.belly;
  const legH = (pet.id === 'flamingo' ? 7 : 2.6) * f;
  const bodyH = 6 * f;
  const bodyY = legH + bodyH / 2 - 0.3;
  const neckLift = petHas(pet, 'hals') ? 4 * f : 0;
  const head: HeadBox = { bone: 'head', cx: 0, cy: bodyY + bodyH / 2 + 2.4 * f + neckLift, cz: 1.6 * f, w: 5.4 * f, h: 5 * f, d: 5 * f };
  const neck: BlockVec = [0, bodyY + bodyH / 2 - 0.4, 1.2 * f];
  const tailRoot: BlockVec = [0, bodyY, -3 * f];
  const wing: BlockVec = [3 * f + 0.3, bodyY + bodyH * 0.3, 0];
  const rig = petRig([0, bodyY + bodyH / 2 - 0.4, 1 * f], wing, [1.3 * f, legH, 0.4], tailRoot, [0, tailRoot[1], tailRoot[2] - 2 * f], [2 * f, bodyY + bodyH / 2, -0.4]);
  o.add('tier.rumpf', 'body', [6 * f, bodyH, 6.4 * f], [0, bodyY, 0], paint);
  o.add('tier.brust', 'body', [4 * f, bodyH * 0.7, 0.6], [0, bodyY - 0.4, 3.2 * f + 0.1], { color: belly });
  if (neckLift) o.add('tier.hals', 'head', [2.4 * f, neckLift + 2, 2.4 * f], [0, bodyY + bodyH / 2 + neckLift / 2 - 0.4, 1.4 * f], { color: pet.head ?? fur });
  // Flügel an den Armgelenken: winken = Flügel heben
  o.pair('tier.fluegel', (s) => `arm${s}`, [1, bodyH * 0.8, 4.6 * f], [wing[0], wing[1] - bodyH * 0.35, -0.2], { color: pet.id === 'papagei' ? pet.accent : shade(fur, -0.08), accent: shade(pet.id === 'papagei' ? pet.accent : fur, -0.25), pattern: 'streifen' });
  const legColor = pet.id === 'flamingo' ? '#f29ab0' : pet.id === 'taube' ? '#d9788a' : '#f29c38';
  o.pair('tier.bein', (s) => `leg${s}`, [0.9, legH + 0.4, 0.9], [1.3 * f, legH / 2, 0.4], { color: legColor });
  o.pair('tier.fuss', (s) => `leg${s}`, [2 * f, 0.7, 2.4 * f], [1.3 * f, 0.35, 1.2], { color: legColor });
  headBlock(o, pet, fur, head);
  tailBlocks(o, pet, fur, tailRoot, f, paint);
  return finishPet(o, spec, pet, rig, head, neck, [0, bodyY + bodyH / 2, -0.6], [0, bodyY, 3.2 * f], [4 * f, 3.4 * f]);
}

function swimmer(spec: FigureSpec, pet: PassPet): FigureBlockModel {
  const o = new Builder();
  const f = pet.size;
  const fur = petFur(spec, pet);
  const paint = bodyPaint(spec, pet, fur);
  const belly = spec.pet.pattern === 'bauch' ? WHITE : pet.belly;
  // Schwimmer schweben ein wenig über dem Boden (wie im Wasser); der Kopf ist der vordere Teil des Körpers.
  const bodyH = 5.4 * f;
  const bodyY = 2.4 * f + bodyH / 2;
  const head: HeadBox = { bone: 'head', cx: 0, cy: bodyY + 0.3 * f, cz: 3.4 * f, w: 5.8 * f, h: bodyH + 0.4, d: 3.4 * f };
  const neck: BlockVec = [0, bodyY + bodyH / 2 - 0.6, 1.8 * f];
  const tailRoot: BlockVec = [0, bodyY, -3.4 * f];
  const fin: BlockVec = [2.9 * f, bodyY - 0.6 * f, 1 * f];
  const rig = petRig([0, bodyY, 1.8 * f], fin, [1.4 * f, 1.2 * f, -1 * f], tailRoot, [0, bodyY, tailRoot[2] - 2.2 * f], [0.4, bodyY + bodyH / 2, 0]);
  o.add('tier.rumpf', 'body', [5.4 * f, bodyH, 6 * f], [0, bodyY, -0.6 * f], paint);
  o.add('tier.bauch', 'body', [4 * f, 0.6, 5 * f], [0, bodyY - bodyH / 2 - 0.1, 0], { color: belly });
  o.pair('tier.flosse', (s) => `arm${s}`, [0.6, 2.4 * f, 3 * f], [fin[0] + 0.4, fin[1] - 0.8 * f, fin[2] - 0.6], { color: shade(fur, -0.12) }, [0, 0, -30]);
  if (petHas(pet, 'finne')) o.add('tier.finne', 'body', [0.7, 2.6 * f, 3 * f], [0, bodyY + bodyH / 2 + 1 * f, -1 * f], { color: pet.id === 'tropenfisch' ? pet.accent : shade(fur, -0.12) }, [-15, 0, 0]);
  if (petHas(pet, 'stacheln')) for (const [n, x, y] of [[0, -1, 1], [1, 1, 1], [2, -1, -1], [3, 1, -1], [4, 0, 1.3]] as const) o.add(`tier.stachel${n}`, 'body', [0.8, 0.8, 1.6], [x * 2.6 * f, bodyY + y * 2.4 * f, -0.4], { color: pet.accent }, [0, 45, 0]);
  if (petHas(pet, 'fuehler')) o.pair('tier.fuehler', () => 'head', [0.4, 0.4, 6 * f], [1 * f, bodyY + bodyH / 2, 3.4 * f + 3 * f], { color: pet.accent }, [-25, -15, 0]);
  // Unsichtbare Beingelenke bleiben, damit Lauf-Clips nicht ins Leere greifen; sichtbar ist nur der Schatten.
  headBlock(o, pet, fur, head);
  tailBlocks(o, pet, fur, tailRoot, f, paint);
  return finishPet(o, spec, pet, rig, head, neck, [0, bodyY + bodyH / 2, -0.6 * f], [0, bodyY, 2.4 * f], [5.6 * f, 3.4 * f]);
}

function crawler(spec: FigureSpec, pet: PassPet): FigureBlockModel {
  const o = new Builder();
  const f = pet.size;
  const fur = petFur(spec, pet);
  const paint = bodyPaint(spec, pet, fur);
  const belly = spec.pet.pattern === 'bauch' ? WHITE : pet.belly;
  const octo = petHas(pet, 'tentakel');
  const crab = petHas(pet, 'scheren');
  const flyer = petHas(pet, 'fluegel') || petHas(pet, 'falterfluegel');
  const legH = (octo ? 3.4 : crab ? 2.4 : 3) * f;
  const bodyH = (octo ? 6.8 : crab ? 3.4 : 4.4) * f;
  const bodyY = legH + bodyH / 2 - 0.4;
  // Krake: der Kopf ist der große Körper. Krabbe: Augen auf Stielen über dem flachen Panzer. Insekten: kleiner Kopf vorn.
  const head: HeadBox = octo
    ? { bone: 'head', cx: 0, cy: bodyY, cz: 0, w: 7 * f, h: bodyH, d: 6.4 * f }
    : crab
      ? { bone: 'head', cx: 0, cy: bodyY + 0.2, cz: 2.6 * f, w: 5.4 * f, h: bodyH * 0.9, d: 2 * f }
      : { bone: 'head', cx: 0, cy: bodyY + 1.2 * f, cz: 3.4 * f, w: 4.8 * f, h: 4.4 * f, d: 4 * f };
  const neck: BlockVec = [0, bodyY - bodyH / 2 + 0.6, octo ? 2.4 * f : 2.4 * f];
  const tailRoot: BlockVec = [0, bodyY, -3.2 * f];
  const arm: BlockVec = crab ? [4.4 * f, bodyY, 1.6 * f] : [2.2 * f, legH, 1.6 * f];
  const leg: BlockVec = [2.2 * f, legH, -1.6 * f];
  const rig = petRig([0, bodyY, octo ? 0 : 1.8 * f], arm, leg, tailRoot, [0, bodyY, tailRoot[2] - 2 * f], [1.4 * f, bodyY + bodyH / 2, -0.6 * f]);
  if (!octo) {
    const size: BlockVec = crab ? [8 * f, bodyH, 6 * f] : [4.4 * f, bodyH, 6 * f];
    o.add('tier.rumpf', 'body', size, [0, bodyY, crab ? 0 : -1 * f], pet.id === 'biene' ? { color: fur, accent: INK, pattern: 'ringel' } : paint);
    o.add('tier.bauch', 'body', [size[0] - 1.4, 0.6, size[2] - 1.4], [0, bodyY - bodyH / 2 - 0.1, crab ? 0 : -1 * f], { color: belly });
  }
  // Beine: Krake acht Arme (je zwei an jedem Gelenk), Krabbe Scheren und Laufbeine, Insekten sechs dünne Beine.
  if (octo) {
    for (const [bone, x, z] of [['arm', 1.6, 1.8], ['arm', 3, 0.6], ['leg', 1.6, -1.8], ['leg', 3, -0.6]] as const) {
      o.pair(`tier.arm${bone}${x}`, (s) => `${bone}${s}`, [1.4 * f, legH + 1, 1.4 * f], [x * f, legH / 2, z * f], { color: fur, accent: belly, pattern: 'punkte' }, [0, 0, -14]);
    }
    if (petHas(pet, 'finne')) o.pair('tier.mantelflosse', () => 'head', [2 * f, 2.4 * f, 0.6], [3.4 * f, bodyY + bodyH / 2 - 0.4, 0], { color: shade(fur, -0.1) }, [0, 0, -30]);
  } else if (crab) {
    o.pair('tier.schere', (s) => `arm${s}`, [2.8 * f, 2.4 * f, 2.6 * f], [arm[0] + 1, bodyY + 1, arm[2] + 1.4 * f], { color: fur, accent: shade(fur, -0.25), pattern: 'halb' });
    o.pair('tier.scherenarm', (s) => `arm${s}`, [1.8 * f, 1, 1], [arm[0] - 1, bodyY, arm[2]], { color: fur });
    for (const z of [0.8, -0.8, -2.4]) o.pair(`tier.bein${z}`, (s) => (z < 0 ? `leg${s}` : `leg${s}`), [3 * f, 0.8, 0.8], [4.4 * f, legH - 0.6, z * f], { color: fur }, [0, 0, -35]);
  } else {
    for (const [bone, z] of [['arm', 1], ['leg', -1], ['leg', -2.6]] as const) o.pair(`tier.bein${bone}${z}`, (s) => `${bone}${s}`, [0.6, legH + 0.6, 0.6], [2 * f, legH / 2, z * f], { color: INK }, [0, 0, -12]);
  }
  if (flyer) {
    const big = petHas(pet, 'falterfluegel');
    // Flügel als Flächen hinter dem Rücken, leicht schräg nach hinten (Falter groß und bunt, Biene klein und durchscheinend)
    o.pair('tier.fluegel', (s) => `wing${s}`, big ? [6 * f, 6.4 * f, 0.4] : [3.4 * f, 3 * f, 0.3], [big ? 3.6 * f : 2 * f, bodyY + bodyH / 2 + (big ? 1.8 : 1.2) * f, -1.6 * f], big ? { color: pet.accent, accent: '#f2c84b', pattern: 'punkte' } : { color: '#e8f4fb', alpha: 0.8 }, [0, -25, big ? -15 : -30]);
  }
  headBlock(o, pet, fur, head);
  tailBlocks(o, pet, fur, tailRoot, f, paint);
  return finishPet(o, spec, pet, rig, head, neck, [0, bodyY + bodyH / 2, 0], [0, bodyY, 2.4 * f], [octo ? 5 * f : 4 * f, 3 * f]);
}

function caterpillar(spec: FigureSpec, pet: PassPet): FigureBlockModel {
  const o = new Builder();
  const f = pet.size;
  const fur = petFur(spec, pet);
  const paint = bodyPaint(spec, pet, fur);
  const seg = 3.6 * f;
  const head: HeadBox = { bone: 'head', cx: 0, cy: 6.6 * f, cz: 3.2 * f, w: 5 * f, h: 5 * f, d: 4.4 * f };
  const neck: BlockVec = [0, 4.4 * f, 2 * f];
  const tailRoot: BlockVec = [0, seg / 2, -2.4 * f];
  const rig = petRig([0, 3 * f, 2.4 * f], [1.6 * f, 1, 1 * f], [1.6 * f, 1, -1.6 * f], tailRoot, [0, seg / 2, -5.6 * f], [1, 4 * f, 0]);
  // Aufgerichteter Vorderteil, dahinter Glieder am Schwanz (wackeln beim Laufen).
  o.add('tier.rumpf', 'body', [4.4 * f, 4.4 * f, 3.6 * f], [0, 3 * f, 1.2 * f], paint);
  o.add('tier.glied1', 'body', [4 * f, seg, seg], [0, seg / 2, -1.2 * f], paint);
  o.add('tier.glied2', 'tail', [3.8 * f, seg * 0.95, seg], [0, seg * 0.48, -4 * f], paint);
  o.add('tier.glied3', 'tail2', [3.4 * f, seg * 0.85, seg * 0.9], [0, seg * 0.43, -6.8 * f], paint);
  o.pair('tier.fuss', (s) => `arm${s}`, [1, 1, 1.2], [2 * f, 0.5, 1 * f], { color: pet.accent });
  o.pair('tier.fusshinten', (s) => `leg${s}`, [1, 1, 1.2], [2 * f, 0.5, -1.6 * f], { color: pet.accent });
  headBlock(o, pet, fur, head);
  return finishPet(o, spec, pet, rig, head, neck, [0, 5.2 * f, 1.2 * f], [0, 3 * f, 3 * f], [4 * f, 3 * f]);
}

function petModel(spec: FigureSpec): FigureBlockModel | null {
  if (spec.pet.kind === 'keins') return null;
  const pet = passPet(spec.pet.kind);
  switch (pet.plan) {
    case 'vogel':
      return bird(spec, pet);
    case 'schwimmer':
      return swimmer(spec, pet);
    case 'krabbler':
      return crawler(spec, pet);
    case 'kriecher':
      return caterpillar(spec, pet);
    default:
      return quadruped(spec, pet);
  }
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
