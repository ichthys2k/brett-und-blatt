import type { KenneyPlacement } from '@brett-und-blatt/kenney3d/light';
import type { Building } from './orte';
import { turned, type Part, type Rise, type Skin } from './teile';

/*
 * Bauten aus dem Kenney-Baukasten (CC0): Jedes gesetzte Teil liefert zugleich seine Lage für die Darstellung und seine festen
 * Kästen für die Regeln. So passt das, woran man stößt, immer zu dem, was man sieht. Rein, ohne three.
 */

/** Fester Körper eines Modells in dessen Einheiten: x0, x1, y0, y1, z0, z1; bei Keilen dazu Anstieg und Oberkante am tiefen Ende. */
type Solid = readonly [number, number, number, number, number, number, Rise?, number?];
interface Shape {
  skin: Skin;
  solids: readonly Solid[];
}

/** Wand mit Öffnung: `z` von/bis, unten bis `sill`, oben ab `head`. */
const pierced = (x0: number, x1: number, z0: number, z1: number, sill: number, head: number): Solid[] => [
  [x0, x1, 0, 1, -0.5, z0],
  ...(z1 < 0.5 ? [[x0, x1, 0, 1, z1, 0.5] as Solid] : []),
  ...(sill > 0 ? [[x0, x1, 0, sill, z0, z1] as Solid] : []),
  [x0, x1, head, 1, z0, z1],
];
/** Dasselbe für Wände, die entlang x stehen (Blockhaus). */
const across = (list: readonly Solid[]): Solid[] => list.map(([a, b, c, d, e, f]) => [e, f, c, d, a, b]);
const block = (skin: Skin, x: number, y: number, z: number): Shape => ({ skin, solids: [[-x, x, 0, y, -z, z]] });

const LOG = [0.38, 0.62] as const;
const HALF_TIMBER = [0.4, 0.5] as const;

/** Körper aller verwendeten Modelle. Was hier fehlt, muss als Zierde in `SOFT` stehen. */
export const SHAPES: Readonly<Record<string, Shape>> = {
  'holiday-kit/cabin-wall': { skin: 'holz', solids: [[-0.5, 0.5, 0, 1, ...LOG]] },
  'holiday-kit/cabin-wall-wreath': { skin: 'holz', solids: [[-0.5, 0.5, 0, 1, ...LOG]] },
  'holiday-kit/cabin-window-large': { skin: 'holz', solids: [[-0.5, 0.5, 0, 1, ...LOG]] },
  'holiday-kit/cabin-window-a': { skin: 'holz', solids: across(pierced(...LOG, -0.2, 0.2, 0.4, 0.8)) },
  'holiday-kit/cabin-doorway': { skin: 'holz', solids: across(pierced(...LOG, -0.25, 0.25, 0, 0.8)) },
  'holiday-kit/cabin-overhang-doorway': { skin: 'holz', solids: across(pierced(...LOG, -0.25, 0.25, 0, 0.8)) },
  'holiday-kit/cabin-corner-logs': { skin: 'holz', solids: [[-0.65, -0.38, 0, 1, 0.38, 0.65]] },
  'holiday-kit/cabin-wall-roof': { skin: 'dach', solids: [[-0.5, 0.5, 0, 1, ...LOG, 2, 0]] },
  'holiday-kit/cabin-roof-snow': { skin: 'dach', solids: [[-0.5, 0.76, 0, 1.32, -0.7, 0.7, 2, 0.24]] },
  'holiday-kit/bench': { skin: 'holz', solids: [[-0.5, 0.5, 0, 0.35, -0.3, 0.3]] },
  'holiday-kit/lantern': { skin: 'dunkel', solids: [[-0.09, 0.09, 0, 1.7, -0.09, 0.09]] },
  'holiday-kit/nutcracker': block('rot', 0.2, 1.05, 0.15),
  'holiday-kit/reindeer': { skin: 'holz', solids: [[-0.13, 0.13, 0, 0.75, -0.42, 0.36]] },
  'holiday-kit/candy-cane-red': block('rot', 0.05, 0.45, 0.05),
  'holiday-kit/present-a-cube': block('kiste', 0.22, 0.45, 0.22),
  'holiday-kit/present-a-rectangle': block('kiste', 0.32, 0.32, 0.22),
  'holiday-kit/present-a-round': block('kiste', 0.23, 0.45, 0.23),
  'holiday-kit/present-b-cube': block('kiste', 0.22, 0.45, 0.22),
  'holiday-kit/present-b-round': block('kiste', 0.23, 0.45, 0.23),
  'holiday-kit/rocks-large': { skin: 'fels', solids: [[-1.05, 1.15, 0, 0.75, -0.95, 0.95], [-0.45, 0.65, 0.75, 1.5, -0.5, 0.5]] },
  'holiday-kit/rocks-medium': { skin: 'fels', solids: [[-0.65, 0.7, 0, 0.62, -0.6, 0.6]] },
  'holiday-kit/sled-long': block('holz', 0.28, 0.2, 0.45),
  'holiday-kit/snow-bunker': { skin: 'weiss', solids: [[-0.8, 0.5, 0, 0.34, -0.22, 0.34]] },
  'holiday-kit/snowman': block('weiss', 0.24, 1, 0.24),
  'holiday-kit/snowman-hat': block('weiss', 0.24, 1.2, 0.24),
  'castle-kit/wall-half': { skin: 'stein', solids: [[-0.5, 0.5, 0, 1.18, -0.5, 0.5], [-0.5, -0.3, 1.18, 1.3, -0.5, 0.5]] },
  'castle-kit/tower-square': { skin: 'stein', solids: [[-0.5, 0.5, 0, 1.2, -0.5, 0.5]] },
  'castle-kit/tower-square-base': block('stein', 0.5, 1.01, 0.5),
  'castle-kit/tower-square-mid-windows': block('stein', 0.46, 1.01, 0.46),
  'castle-kit/tower-square-top-roof-high': { skin: 'stein', solids: [[-0.5, 0.5, 0, 0.4, -0.5, 0.5], [-0.25, 0.25, 0.4, 0.9, -0.25, 0.25]] },
  'castle-kit/stairs-stone-square': { skin: 'stein', solids: [[-0.12, 0.12, 0, 0.67, -0.41, 0.41, 1, 0]] },
  'castle-kit/flag': block('dunkel', 0.05, 0.85, 0.05),
  'fantasy-town-kit/wall': { skin: 'putz', solids: [[...HALF_TIMBER, 0, 1, -0.5, 0.5]] },
  'fantasy-town-kit/wall-window-shutters': { skin: 'putz', solids: pierced(...HALF_TIMBER, -0.15, 0.15, 0.3, 0.7) },
  'fantasy-town-kit/wall-doorway-square-wide': { skin: 'putz', solids: pierced(...HALF_TIMBER, -0.2, 0.5, 0, 0.75) },
  'fantasy-town-kit/wall-wood': { skin: 'holz', solids: [[...HALF_TIMBER, 0, 1, -0.5, 0.5]] },
  'fantasy-town-kit/wall-wood-window-shutters': { skin: 'holz', solids: pierced(...HALF_TIMBER, -0.15, 0.15, 0.3, 0.7) },
  'fantasy-town-kit/wall-wood-doorway-square-wide': { skin: 'holz', solids: pierced(...HALF_TIMBER, -0.2, 0.5, 0, 0.75) },
  'fantasy-town-kit/planks': { skin: 'boden', solids: [[-0.5, 0.5, 0, 0.06, -0.5, 0.5]] },
  'fantasy-town-kit/stairs-wide-wood': { skin: 'boden', solids: [[-0.5, 0.5, 0, 1, -0.5, 0.5, 0, 0.05]] },
  'fantasy-town-kit/pillar-wood': block('holz', 0.08, 1, 0.08),
  'fantasy-town-kit/fence': { skin: 'dunkel', solids: [[0.42, 0.5, 0, 0.36, -0.5, 0.5]] },
  'fantasy-town-kit/hedge': { skin: 'heu', solids: [[0.25, 0.5, 0, 0.25, -0.5, 0.5]] },
  'fantasy-town-kit/stall-red': { skin: 'holz', solids: [[-0.32, 0.32, 0, 0.37, -0.5, 0.5], [-0.5, 0.5, 0.95, 1.1, -0.5, 0.5]] },
  'fantasy-town-kit/stall-green': { skin: 'holz', solids: [[-0.32, 0.32, 0, 0.37, -0.5, 0.5], [-0.5, 0.5, 0.95, 1.1, -0.5, 0.5]] },
  'fantasy-town-kit/cart': { skin: 'holz', solids: [[-0.42, 0.42, 0, 0.45, -0.6, 0.4]] },
  'fantasy-town-kit/cart-high': { skin: 'holz', solids: [[-0.42, 0.42, 0, 0.75, -0.6, 0.4]] },
  'platformer-kit/crate': block('kiste', 0.25, 0.5, 0.25),
  'platformer-kit/crate-strong': block('kiste', 0.3, 0.6, 0.3),
  'platformer-kit/barrel': block('kiste', 0.24, 0.47, 0.24),
  'platformer-kit/block-snow': block('weiss', 0.52, 1, 0.52),
  'platformer-kit/block-snow-long': block('weiss', 1.02, 1, 0.52),
};

/** Zierde ohne Wirkung in den Regeln: hängt hoch oder ist so flach, dass man darübersteigt. */
export const SOFT: ReadonlySet<string> = new Set([
  'holiday-kit/lights-colored', 'holiday-kit/wreath-decorated', 'holiday-kit/snow-pile', 'holiday-kit/gingerbread-man', 'holiday-kit/rocks-small',
  'fantasy-town-kit/banner-red', 'fantasy-town-kit/chimney', 'castle-kit/flag-wide',
]);

type Vec3 = readonly [number, number, number];
/** Bauteile, die auf dem Boden stehen, reichen so tief hinein: am Hang bleibt kein Spalt. */
const SKIRT = 0.8;

/** Sammelt die Teile eines Bauwerks; Koordinaten zählen von seiner Mitte und seinem Boden, `turn` dreht das Ganze (+x nach +z). */
export class KenneyBau {
  readonly placements: KenneyPlacement[] = [];
  readonly parts: Part[] = [];

  constructor(
    readonly x: number,
    readonly z: number,
    readonly y: number,
    readonly turn = 0,
  ) {}

  /** Punkt des Bauwerks in Kartenkoordinaten. */
  at(x: number, z: number): { x: number; z: number } {
    const [dx, dz] = turned(x, z, this.turn);
    return { x: this.x + dx, z: this.z + dz };
  }

  put(kit: string, model: string, [x, y, z]: Vec3, turn = 0, scale: number | Vec3 = 3, extra: Partial<KenneyPlacement> = {}): this {
    const name = `${kit}/${model}`;
    const shape = SHAPES[name];
    if (!shape && !SOFT.has(name)) throw new Error(`Kein Körper für ${name}`);
    const p = this.at(x, z);
    const t = (this.turn + turn) % 4;
    const pos: Vec3 = [p.x, this.y + y, p.z];
    this.placements.push({ kit, model, pos, rotY: (360 - 90 * t) % 360, scale, ...extra });
    const [sx, sy, sz] = typeof scale === 'number' ? [scale, scale, scale] : scale;
    for (const [x0, x1, y0, y1, z0, z1, up, lo] of shape?.solids ?? []) {
      const [ax, az] = turned(x0 * sx, z0 * sz, t);
      const [bx, bz] = turned(x1 * sx, z1 * sz, t);
      // Gespiegelte Keile steigen in die andere Richtung.
      const rise = up === undefined ? undefined : up % 2 === 0 ? (sx < 0 ? (up + 2) % 4 : up) : sz < 0 ? (up + 2) % 4 : up;
      const foot = y <= 0.2 && y0 === 0 ? SKIRT : 0;
      this.parts.push({
        x0: p.x + Math.min(ax, bx), x1: p.x + Math.max(ax, bx), z0: p.z + Math.min(az, bz), z1: p.z + Math.max(az, bz),
        y0: pos[1] + y0 * sy - foot, y1: pos[1] + y1 * sy, skin: shape!.skin,
        ...(rise === undefined ? {} : { up: ((rise + t) % 4) as Rise, lo: pos[1] + lo! * sy }),
      });
    }
    return this;
  }

  building(place: string): Building {
    const hull = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity, y1: -Infinity };
    for (const p of this.parts) {
      hull.x0 = Math.min(hull.x0, p.x0);
      hull.x1 = Math.max(hull.x1, p.x1);
      hull.z0 = Math.min(hull.z0, p.z0);
      hull.z1 = Math.max(hull.z1, p.z1);
      hull.y1 = Math.max(hull.y1, p.y1);
    }
    return { kit: 'kenney', place, x: this.x, z: this.z, turn: this.turn, parts: this.parts, trims: [], ...hull, loot: [], fine: false };
  }
}

/* ---------- Häuser ---------- */

/** Kantenlänge eines Hausfelds und Höhe eines Stockwerks (m). */
export const CELL = 3;
/** So hoch liegt der Dielenboden über dem Baugrund. */
export const FLOOR = 0.12;

/** `log` = Blockhaus, `stone` = verputztes Fachwerk, `wood` = Bretterbau. */
export type HouseStyle = 'log' | 'stone' | 'wood';
/**
 * Wände einer Etage im Umlauf, je Feld ein Zeichen, von West nach Ost bzw. Nord nach Süd: `#` Wand, `D` Tür, `<` und `>` breite Öffnung zum
 * vorigen bzw. nächsten Feld hin, `W` Fenster, `K` Wand mit Kranz, `.` offen.
 */
export interface Storey {
  north: string;
  south: string;
  west: string;
  east: string;
}
const WALLS: Readonly<Record<HouseStyle, Readonly<Record<string, readonly [kit: string, model: string]>>>> = {
  log: { '#': ['holiday-kit', 'cabin-wall'], D: ['holiday-kit', 'cabin-doorway'], W: ['holiday-kit', 'cabin-window-a'], K: ['holiday-kit', 'cabin-wall-wreath'], V: ['holiday-kit', 'cabin-overhang-doorway'] },
  stone: { '#': ['fantasy-town-kit', 'wall'], '<': ['fantasy-town-kit', 'wall-doorway-square-wide'], '>': ['fantasy-town-kit', 'wall-doorway-square-wide'], W: ['fantasy-town-kit', 'wall-window-shutters'] },
  wood: { '#': ['fantasy-town-kit', 'wall-wood'], '<': ['fantasy-town-kit', 'wall-wood-doorway-square-wide'], '>': ['fantasy-town-kit', 'wall-wood-doorway-square-wide'], W: ['fantasy-town-kit', 'wall-wood-window-shutters'] },
};

/** Eine Wand auf der Seite `side` (0 = +x, 1 = +z, 2 = -x, 3 = -z) des Felds mit der Mitte `(x, z)`. */
export function wall(b: KenneyBau, style: HouseStyle, kind: string, x: number, y: number, z: number, side: number): void {
  const part = WALLS[style][kind];
  if (!part) return;
  if (style === 'log') {
    b.put(...part, [x, y, z], (side + 3) % 4);
    return;
  }
  // Die breite Öffnung liegt am Ende +z des Modells; gedreht zeigt das nach +z, -x, -z oder +x.
  const ahead = side === 0 || side === 3;
  const mirror = (kind === '>' && !ahead) || (kind === '<' && ahead);
  b.put(...part, [x, y, z], side, mirror ? [CELL, CELL, -CELL] : CELL);
}

/** Haus mit Längsachse x, zwei Felder tief, `nx` Felder lang, mit Schneedach; Innenleben und Decken setzt der Aufrufer. */
export function house(b: KenneyBau, style: HouseStyle, nx: number, storeys: readonly Storey[], chimney = -1): void {
  const cx = (i: number): number => (i - (nx - 1) / 2) * CELL;
  const cz = (j: number): number => (j - 0.5) * CELL;
  storeys.forEach((s, n) => {
    const y = n * CELL;
    for (let i = 0; i < nx; i += 1) {
      wall(b, style, s.north[i]!, cx(i), y, cz(0), 3);
      wall(b, style, s.south[i]!, cx(i), y, cz(1), 1);
    }
    for (let j = 0; j < 2; j += 1) {
      wall(b, style, s.west[j]!, cx(0), y, cz(j), 2);
      wall(b, style, s.east[j]!, cx(nx - 1), y, cz(j), 0);
    }
    if (style === 'log') {
      b.put('holiday-kit', 'cabin-corner-logs', [cx(0), y, cz(1)], 0).put('holiday-kit', 'cabin-corner-logs', [cx(0), y, cz(0)], 1);
      b.put('holiday-kit', 'cabin-corner-logs', [cx(nx - 1), y, cz(0)], 2).put('holiday-kit', 'cabin-corner-logs', [cx(nx - 1), y, cz(1)], 3);
    }
  });
  const top = storeys.length * CELL;
  const long = ((nx + 0.4) / 1.4) * CELL;
  b.put('holiday-kit', 'cabin-roof-snow', [0, top, cz(1)], 1, [CELL, CELL, long]).put('holiday-kit', 'cabin-roof-snow', [0, top, cz(0)], 3, [CELL, CELL, long]);
  // Giebel: je zwei Hälften, eine davon gespiegelt.
  b.put('holiday-kit', 'cabin-wall-roof', [cx(nx - 1), top, cz(0)], 3).put('holiday-kit', 'cabin-wall-roof', [cx(nx - 1), top, cz(1)], 3, [-CELL, CELL, CELL]);
  b.put('holiday-kit', 'cabin-wall-roof', [cx(0), top, cz(1)], 1).put('holiday-kit', 'cabin-wall-roof', [cx(0), top, cz(0)], 1, [-CELL, CELL, CELL]);
  if (chimney >= 0) b.put('fantasy-town-kit', 'chimney', [cx(chimney), top + 1.6, cz(0) - 0.4], 0, [2.6, 3, 2.6]);
  for (let i = 0; i < nx; i += 1) for (let j = 0; j < 2; j += 1) b.put('fantasy-town-kit', 'planks', [cx(i), FLOOR - 0.18, cz(j)]);
}

/** Dielen einer Decke bzw. des Bodens darüber über dem Rechteck; Oberkante `y`. */
export function deck(b: KenneyBau, x0: number, x1: number, z0: number, z1: number, y: number): void {
  b.put('fantasy-town-kit', 'planks', [(x0 + x1) / 2, y - 0.18, (z0 + z1) / 2], 0, [x1 - x0, 3, z1 - z0]);
}
