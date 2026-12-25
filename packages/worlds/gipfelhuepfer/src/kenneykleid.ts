/*
 * Kenney-Kleid der Kurse: Die festen Blöcke eines Kurses (reine Quader, an denen Kollision und Bestzeiten hängen) werden genau
 * mit Kenney-Teilen ausgefüllt; darunter stehen Felssäulen bis ins Wasser, darauf Bäume, Zäune und Häuser. Die Quader selbst
 * ändern sich nicht. Rein, ohne three, React oder Rapier.
 */
import { kenneyModelBox, type KenneyPlacement } from '@brett-und-blatt/kenney3d/light';
import type { Vec3 } from '@brett-und-blatt/welt3d/light';
import type { GipfelCourseSpec, GipfelDecoItem, GipfelRampSpec, GipfelStaticBlock } from './courses';

type Rgb = readonly [number, number, number];

const rgb = (hex: string): Rgb => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

interface Tile {
  kit: string;
  model: string;
  /** Grundmaß des Modells ohne überstehende Grasnarbe (m). */
  core: Vec3;
  /** Gewünschte Kantenlänge einer Kachel (m). */
  cell: number;
}

const grassLike = (kind: 'grass' | 'snow') => (h: number): Tile =>
  h < 0.9
    ? { kit: 'platformer-kit', model: `block-${kind}-low-large`, core: [2, 0.5, 2], cell: 3 }
    : h < 2.6
      ? { kit: 'platformer-kit', model: `block-${kind}-large`, core: [2, 1, 2], cell: 3 }
      : { kit: 'platformer-kit', model: `block-${kind}-large-tall`, core: [2, 2, 2], cell: 3.4 };

const TILES: Readonly<Record<string, (h: number) => Tile>> = {
  wiese: grassLike('grass'),
  schnee: grassLike('snow'),
  stein: () => ({ kit: 'nature-kit', model: 'cliff_block_stone', core: [1, 1, 1], cell: 2.4 }),
  holz: () => ({ kit: 'fantasy-town-kit', model: 'wall-wood-block', core: [1, 1, 1], cell: 1.7 }),
};

/** Füllt eine Box mit Kacheln eines Modells, Kante an Kante; `rotY` nur für mittig sitzende Modelle (Laufrichtung der Bänder). */
function fill(out: KenneyPlacement[], tile: Tile, center: Vec3, size: Vec3, farbe?: Rgb, rotY = 0): void {
  const box = kenneyModelBox(tile);
  const nx = Math.max(1, Math.round(size[0] / tile.cell));
  const nz = Math.max(1, Math.round(size[2] / tile.cell));
  const ny = Math.max(1, Math.round(size[1] / (tile.cell * 1.6)));
  const scale: Vec3 = [size[0] / nx / tile.core[0], size[1] / ny / tile.core[1], size[2] / nz / tile.core[2]];
  // Grundmaß mittig im Modell; nach oben bündig mit der Oberkante der Box.
  const mx = (box.min[0] + box.max[0]) / 2;
  const mz = (box.min[2] + box.max[2]) / 2;
  for (let iy = 0; iy < ny; iy += 1) {
    const top = center[1] - size[1] / 2 + ((iy + 1) * size[1]) / ny;
    for (let ix = 0; ix < nx; ix += 1) {
      for (let iz = 0; iz < nz; iz += 1) {
        out.push({
          kit: tile.kit,
          model: tile.model,
          pos: [center[0] - size[0] / 2 + ((ix + 0.5) * size[0]) / nx - mx * scale[0], top - box.max[1] * scale[1], center[2] - size[2] / 2 + ((iz + 0.5) * size[2]) / nz - mz * scale[2]],
          scale,
          ...(rotY ? { rotY } : {}),
          ...(farbe ? { farbe } : {}),
        });
      }
    }
  }
}

/** Kacheln eines Blocks; Förderbänder bekommen echte Bänder, übrige Sonderflächen ihre Kennfarbe. */
export function blockTiles(b: GipfelStaticBlock): KenneyPlacement[] {
  const out: KenneyPlacement[] = [];
  if (b.surface?.conveyor) {
    const thick = Math.min(0.5, b.size[1] / 2);
    const top = b.center[1] + b.size[1] / 2;
    fill(out, { kit: 'platformer-kit', model: 'conveyor-belt', core: [1, 0.35, 1], cell: 2 }, [b.center[0], top - thick / 2, b.center[2]], [b.size[0], thick, b.size[2]], undefined, b.surface.conveyor[0] < 0 ? 180 : 0);
    fill(out, TILES.stein!(1), [b.center[0], b.center[1] - thick / 2, b.center[2]], [b.size[0], b.size[1] - thick, b.size[2]]);
    return out;
  }
  if (b.look) {
    fill(out, { kit: 'platformer-kit', model: 'block-snow-low-large', core: [2, 0.5, 2], cell: 3 }, [...b.center], [...b.size], rgb(b.look));
    return out;
  }
  fill(out, TILES[b.theme]!(b.size[1]), [...b.center], [...b.size]);
  return out;
}

/** Flache Schrägen (Holzdecks) als dicht gestufte Bohlen; steile Rutschen zeichnet die Bühne als glatte Fläche. */
export const isDeck = (r: GipfelRampSpec): boolean => Math.abs(r.y1 - r.y0) / Math.max(0.01, r.x1 - r.x0) < 0.12;

export function deckTiles(r: GipfelRampSpec): KenneyPlacement[] {
  const out: KenneyPlacement[] = [];
  const n = Math.max(1, Math.round((r.x1 - r.x0) / 1.05));
  const w = (r.x1 - r.x0) / n;
  const model = r.surface?.conveyor ? 'conveyor-belt' : 'platform';
  const thick = r.surface?.conveyor ? 0.4 : 0.32;
  const core: Vec3 = r.surface?.conveyor ? [1, 0.35, 1] : [1, 0.2, 1];
  for (let i = 0; i < n; i += 1) {
    const x = r.x0 + (i + 0.5) * w;
    const y = r.y0 + ((r.y1 - r.y0) * (x - r.x0)) / (r.x1 - r.x0);
    const tile: Tile = { kit: 'platformer-kit', model, core, cell: r.z1 - r.z0 };
    fill(out, tile, [x, y - thick / 2, (r.z0 + r.z1) / 2], [w, thick, r.z1 - r.z0], r.surface && !r.surface.conveyor ? rgb(r.color) : undefined, (r.surface?.conveyor?.[0] ?? 0) < 0 ? 180 : 0);
  }
  return out;
}

const LOOK: Readonly<Record<Exclude<GipfelDecoItem['kind'], 'haus'>, readonly { kit: string; model: string; at: Vec3; scale: number; rotY?: number }[]>> = {
  laubbaum: [{ kit: 'platformer-kit', model: 'tree', at: [0, 0, 0], scale: 1.5 }],
  tanne: [{ kit: 'platformer-kit', model: 'tree-pine', at: [0, 0, 0], scale: 1.4 }],
  blumen: [
    { kit: 'platformer-kit', model: 'flowers', at: [0, 0, 0], scale: 1.3 },
    { kit: 'platformer-kit', model: 'flowers-tall', at: [0.7, 0, -0.1], scale: 1 },
  ],
  zaun: [-1.1, 0, 1.1].map((x) => ({ kit: 'platformer-kit', model: 'fence-straight', at: [x, 0, 0] as Vec3, scale: 1.1 })),
  fels: [
    { kit: 'platformer-kit', model: 'rocks', at: [0, 0, 0], scale: 1.8 },
    { kit: 'platformer-kit', model: 'mushrooms', at: [0.9, 0, 0.2], scale: 1 },
  ],
};

/** Kleine Hütte aus dem Fantasy Town Kit (2,2 × 2,2 m) mit Spitzdach; Tür nach vorn (+z). */
function cabin(pos: Vec3): KenneyPlacement[] {
  const kit = 'fantasy-town-kit';
  const s = 2.2;
  const wall = (model: string, dx: number, dz: number, rotY: number): KenneyPlacement => ({ kit, model, pos: [pos[0] + dx, pos[1], pos[2] + dz], rotY, scale: s });
  return [
    wall('wall-wood-door', 0, 0, 270),
    wall('wall-wood', 0, 0, 90),
    wall('wall-wood-window-shutters', 0, 0, 0),
    wall('wall-wood-window-shutters', 0, 0, 180),
    { kit, model: 'roof-point', pos: [pos[0], pos[1] + s, pos[2]], scale: s * 1.15 },
  ];
}

export function decoTiles(d: GipfelDecoItem): KenneyPlacement[] {
  if (d.kind === 'haus') return cabin(d.pos);
  const turn = ((d.yaw ?? 0) * 180) / Math.PI;
  return LOOK[d.kind].map((l) => ({ kit: l.kit, model: l.model, pos: [d.pos[0] + l.at[0], d.pos[1] + l.at[1], d.pos[2] + l.at[2]], rotY: (((l.rotY ?? 0) + turn) % 360 + 360) % 360, scale: l.scale }));
}

/** Unterkante der Felssäulen (unter dem Wasserspiegel). */
const FOOT = 2.2;

/** Felssäulen unter freistehenden Blöcken; wo darunter Weg liegt, bleibt der Block schweben. */
export function pillarTiles(course: GipfelCourseSpec): KenneyPlacement[] {
  const out: KenneyPlacement[] = [];
  if (course.surround === 'keine' || course.surround === 'wiese') return out;
  const bottom = course.fallY - FOOT;
  for (const b of course.blocks) {
    if (b.hidden) continue;
    const under = b.center[1] - b.size[1] / 2;
    const w = b.size[0] * 0.66;
    const d = b.size[2] * 0.62;
    const free = (x: number, y: number, z: number, hx: number, hz: number): boolean => y >= under || Math.abs(x - b.center[0]) > hx + w / 2 + 0.4 || Math.abs(z - b.center[2]) > hz + d / 2 + 0.4;
    const clear =
      course.blocks.every((o) => o === b || free(o.center[0], o.center[1], o.center[2], o.size[0] / 2, o.size[2] / 2)) &&
      (course.ramps ?? []).every((r) => free((r.x0 + r.x1) / 2, Math.min(r.y0, r.y1), (r.z0 + r.z1) / 2, (r.x1 - r.x0) / 2, (r.z1 - r.z0) / 2)) &&
      course.platforms.every((p) => [p.start, p.end].every((e) => free(e[0], e[1], e[2], p.size[0] / 2, p.size[2] / 2)));
    if (!clear || under - bottom < 0.5) continue;
    const winter = b.theme === 'schnee';
    fill(out, { kit: 'nature-kit', model: winter || b.theme === 'stein' ? 'cliff_block_stone' : 'cliff_block_rock', core: [1, 1, 1], cell: 3.4 }, [b.center[0], (under + bottom) / 2, b.center[2]], [w, under - bottom, d]);
  }
  return out;
}

/** Alle festen Kenney-Teile eines Kurses. */
export function coursePlacements(course: GipfelCourseSpec): KenneyPlacement[] {
  return [
    ...course.blocks.filter((b) => !b.hidden).flatMap(blockTiles),
    ...pillarTiles(course),
    ...(course.ramps ?? []).filter(isDeck).flatMap(deckTiles),
    ...course.deco.flatMap(decoTiles),
    ...(course.kenney ?? []),
    ...(course.decor ?? []),
  ];
}

const BOX_LOOK: Readonly<Record<'plattform' | 'tuer' | 'aufzug' | 'bruecke', Tile>> = {
  plattform: { kit: 'platformer-kit', model: 'block-moving-large', core: [1, 0.5, 1], cell: 1.6 },
  aufzug: { kit: 'platformer-kit', model: 'block-moving-blue', core: [1, 0.5, 1], cell: 1.6 },
  bruecke: { kit: 'platformer-kit', model: 'platform', core: [1, 0.2, 1], cell: 1.3 },
  tuer: { kit: 'fantasy-town-kit', model: 'wall-wood-block', core: [1, 1, 1], cell: 1.5 },
};

/** Kacheln eines bewegten Quaders, Mitte im Ursprung. */
export function boxTiles(look: keyof typeof BOX_LOOK, size: Vec3): KenneyPlacement[] {
  const out: KenneyPlacement[] = [];
  fill(out, BOX_LOOK[look], [0, 0, 0], size);
  return out;
}
