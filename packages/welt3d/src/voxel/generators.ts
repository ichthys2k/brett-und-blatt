/*
 * Deterministische, token-sparsame prozedurale Voxel-Generatoren (#1611, W5 #1617).
 * Frei von three.js, React, Rapier, DOM und `Math.random()`.
 *
 * Alle Boden-Props stehen mit ihrer Unterkante exakt auf `y = 0` (Ausnahme: Wolken /
 * optional mittige Plattformen) und vermeiden strikt koplanare XZ-Überlappungen
 * (kein Z-Fighting auf Treppen, Podesten oder Dächern).
 */
import type { Vec3, VoxelBlueprint, VoxelBox } from '../light/types';

export type VoxelSeed = number | string;

/** Deterministischer 32-Bit-Hash (FNV-1a) aus Zahl oder Text. */
export function hashVoxelSeed(seed: VoxelSeed = 1): number {
  if (typeof seed === 'number' && Number.isFinite(seed)) {
    const n = Math.trunc(seed) >>> 0;
    return n === 0 ? 0x9e3779b9 : n;
  }
  const text = String(seed);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) || 0x9e3779b9;
}

export interface VoxelRng {
  next(): number;
  range(min: number, max: number): number;
  int(minInclusive: number, maxInclusive: number): number;
  pick<T>(items: readonly T[]): T;
}

/** Deterministischer Mulberry32-Zufallsgenerator. */
export function createVoxelRng(seed: VoxelSeed = 1): VoxelRng {
  let state = hashVoxelSeed(seed);
  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (min, max) => min + (max - min) * next(),
    int: (minInclusive, maxInclusive) =>
      minInclusive + Math.floor(next() * (maxInclusive - minInclusive + 1)),
    pick: (items) => items[Math.floor(next() * items.length)]!,
  };
}

const r3 = (n: number): number => {
  const rounded = Math.round(n * 1000) / 1000;
  return rounded === 0 ? 0 : rounded;
};

/** Berechnet die umschließende Ausdehnung `[breite, hoehe, tiefe]` einer Boxliste. */
export function computeVoxelBounds(boxes: readonly VoxelBox[]): Vec3 {
  if (boxes.length === 0) return [0, 0, 0];
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const b of boxes) {
    const hx = b.size[0] * 0.5;
    const hy = b.size[1] * 0.5;
    const hz = b.size[2] * 0.5;
    minX = Math.min(minX, b.at[0] - hx);
    maxX = Math.max(maxX, b.at[0] + hx);
    minY = Math.min(minY, b.at[1] - hy);
    maxY = Math.max(maxY, b.at[1] + hy);
    minZ = Math.min(minZ, b.at[2] - hz);
    maxZ = Math.max(maxZ, b.at[2] + hz);
  }
  return [r3(maxX - minX), r3(maxY - minY), r3(maxZ - minZ)];
}

/**
 * Prüft einen `VoxelBlueprint` auf Gültigkeit, positive Ausdehnungen, gültige Hexfarben
 * und Freiheit von koplanaren XZ-überlappenden Oberseiten (Schutz gegen Z-Fighting).
 */
export function assertValidVoxelBlueprint(blueprint: VoxelBlueprint): void {
  if (!blueprint.id || typeof blueprint.id !== 'string') {
    throw new Error('VoxelBlueprint braucht eine gültige id.');
  }
  if (!Array.isArray(blueprint.boxes) || blueprint.boxes.length === 0) {
    throw new Error(`VoxelBlueprint "${blueprint.id}" enthält keine Boxen.`);
  }
  if (!blueprint.bounds.every((n) => Number.isFinite(n) && n > 0)) {
    throw new Error(`VoxelBlueprint "${blueprint.id}" hat ungültige bounds.`);
  }

  for (let i = 0; i < blueprint.boxes.length; i += 1) {
    const box = blueprint.boxes[i]!;
    if (!box.at.every(Number.isFinite) || !box.size.every((n: number) => Number.isFinite(n) && n > 0)) {
      throw new Error(`VoxelBlueprint "${blueprint.id}" Box #${i} hat ungültige Koordinaten/Größe.`);
    }
    if (!/^#[0-9a-fA-F]{6}$/.test(box.color)) {
      throw new Error(`VoxelBlueprint "${blueprint.id}" Box #${i} hat ungültige Farbe "${box.color}".`);
    }
  }

  const measured = computeVoxelBounds(blueprint.boxes);
  for (let axis = 0; axis < 3; axis += 1) {
    if (Math.abs(measured[axis]! - blueprint.bounds[axis]!) > 0.02) {
      throw new Error(
        `VoxelBlueprint "${blueprint.id}" bounds[${axis}]=${blueprint.bounds[axis]} weicht von Boxen (${measured[axis]}) ab.`,
      );
    }
  }

  for (let i = 0; i < blueprint.boxes.length; i += 1) {
    const a = blueprint.boxes[i]!;
    const topA = a.at[1] + a.size[1] * 0.5;
    for (let j = i + 1; j < blueprint.boxes.length; j += 1) {
      const b = blueprint.boxes[j]!;
      const topB = b.at[1] + b.size[1] * 0.5;
      if (Math.abs(topA - topB) >= 0.008) continue;
      const overlapX =
        Math.min(a.at[0] + a.size[0] * 0.5, b.at[0] + b.size[0] * 0.5) -
        Math.max(a.at[0] - a.size[0] * 0.5, b.at[0] - b.size[0] * 0.5);
      const overlapZ =
        Math.min(a.at[2] + a.size[2] * 0.5, b.at[2] + b.size[2] * 0.5) -
        Math.max(a.at[2] - a.size[2] * 0.5, b.at[2] - b.size[2] * 0.5);
      if (overlapX > 1e-4 && overlapZ > 1e-4) {
        throw new Error(
          `VoxelBlueprint "${blueprint.id}" hat koplanare XZ-Überlappung zwischen Box #${i} und #${j} auf y=${r3(topA)}.`,
        );
      }
    }
  }
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function finalizeBlueprint(id: string, boxes: VoxelBox[]): VoxelBlueprint {
  const cleanBoxes = boxes.map((b) => {
    const sx = r3(Math.max(0.02, b.size[0]));
    const sy = r3(Math.max(0.02, b.size[1]));
    const sz = r3(Math.max(0.02, b.size[2]));
    let y = r3(b.at[1]);
    if (b.at[1] - b.size[1] * 0.5 >= -1e-6 && y - sy * 0.5 < 0) {
      y = Math.ceil(sy * 500) / 1000;
    }
    return {
      at: [r3(b.at[0]), y, r3(b.at[2])] as const,
      size: [sx, sy, sz] as const,
      color: b.color,
      ...(b.outline !== undefined ? { outline: b.outline } : {}),
      ...(b.glow ? { glow: true } : {}),
    };
  });
  return {
    id,
    bounds: computeVoxelBounds(cleanBoxes),
    boxes: cleanBoxes,
  };
}

// ---------------------------------------------------------------------------
// 1. Baum (`voxelTree`)

export type VoxelTreeStyle = 'laube' | 'tanne' | 'obst';

export interface VoxelTreeOptions {
  seed?: VoxelSeed;
  id?: string;
  style?: VoxelTreeStyle;
  height?: number;
  trunkColor?: string;
  leafColor?: string;
  fruitColor?: string;
}

const TREE_LEAF_PALETTES = [
  ['#4a7a3b', '#5d9148', '#74a85a'],
  ['#517f3a', '#68994c', '#82b360'],
  ['#447342', '#578b53', '#6ca364'],
] as const;

const PINE_PALETTES = [
  ['#2f5b3a', '#3b6d46', '#4a8054'],
  ['#2a543c', '#356749', '#457a59'],
] as const;

export function voxelTree(options: VoxelTreeOptions = {}): VoxelBlueprint {
  const seed = options.seed ?? 1;
  const rng = createVoxelRng(seed);
  const style: VoxelTreeStyle = options.style ?? rng.pick(['laube', 'tanne', 'obst']);
  const totalH = clamp(options.height ?? rng.range(2.6, 3.6), 1.4, 8.0);
  const trunkColor = options.trunkColor ?? rng.pick(['#6d4525', '#784c29', '#5c391e']);
  const fruitColor = options.fruitColor ?? rng.pick(['#e14d3d', '#ef9c2d', '#f2cf4a']);

  const boxes: VoxelBox[] = [];

  if (style === 'tanne') {
    const pal = options.leafColor ? [options.leafColor, options.leafColor, options.leafColor] : rng.pick(PINE_PALETTES);
    const trunkH = totalH * 0.34;
    const trunkW = clamp(totalH * 0.13, 0.24, 0.55);
    boxes.push({ at: [0, trunkH * 0.5, 0], size: [trunkW, trunkH, trunkW], color: trunkColor });

    const layers = 4;
    let cursorY = trunkH * 0.85;
    const canopySpan = totalH - cursorY;
    const layerH = canopySpan / layers;
    const baseW = clamp(totalH * 0.62, 1.1, 3.2);
    for (let i = 0; i < layers; i += 1) {
      const shrink = 1 - i * 0.22;
      const w = baseW * shrink * rng.range(0.95, 1.05);
      const d = baseW * shrink * rng.range(0.95, 1.05);
      const h = layerH * (i === layers - 1 ? 1.0 : 1.06);
      const centerY = cursorY + h * 0.5;
      boxes.push({
        at: [rng.range(-0.04, 0.04), centerY, rng.range(-0.04, 0.04)],
        size: [w, h, d],
        color: pal[Math.min(i, pal.length - 1)]!,
      });
      cursorY += layerH;
    }
    return finalizeBlueprint(options.id ?? `voxel-baum-tanne-${hashVoxelSeed(seed)}`, boxes);
  }

  // Laube oder Obstbaum
  const pal = options.leafColor ? [options.leafColor, options.leafColor, options.leafColor] : rng.pick(TREE_LEAF_PALETTES);
  const trunkH = totalH * 0.46;
  const trunkW = clamp(totalH * 0.14, 0.26, 0.62);
  boxes.push({ at: [0, trunkH * 0.5, 0], size: [trunkW, trunkH, trunkW], color: trunkColor });

  // Leichte Wurzelverdickung am Fuß (weit unterhalb trunkH).
  const rootH = clamp(trunkH * 0.24, 0.18, 0.4);
  boxes.push({ at: [0, rootH * 0.5, 0], size: [trunkW * 1.45, rootH, trunkW * 1.45], color: trunkColor });

  const c1H = totalH * 0.28;
  const c2H = totalH * 0.22;
  const c3H = totalH * 0.14;
  const c1W = clamp(totalH * 0.6, 1.2, 3.4);
  const y1 = trunkH + c1H * 0.35;
  const top1 = y1 + c1H * 0.5;
  boxes.push({
    at: [0, y1, 0],
    size: [c1W, c1H, c1W * rng.range(0.94, 1.06)],
    color: pal[0]!,
  });

  const y2 = top1 + c2H * 0.36;
  const top2 = y2 + c2H * 0.5;
  const c2W = c1W * 0.74;
  boxes.push({
    at: [rng.range(-0.12, 0.12), y2, rng.range(-0.12, 0.12)],
    size: [c2W, c2H, c2W * rng.range(0.92, 1.08)],
    color: pal[1]!,
  });

  const y3 = top2 + c3H * 0.42;
  const c3W = c1W * 0.46;
  boxes.push({
    at: [rng.range(-0.08, 0.08), y3, rng.range(-0.08, 0.08)],
    size: [c3W, c3H, c3W],
    color: pal[2]!,
  });

  if (style === 'obst') {
    const fSize = clamp(totalH * 0.075, 0.16, 0.28);
    const half = c1W * 0.5;
    const fruitDirs: readonly [number, number][] = [
      [1, 0.2],
      [-1, -0.25],
      [0.25, 1],
      [-0.3, -1],
    ];
    for (let i = 0; i < fruitDirs.length; i += 1) {
      const [dx, dz] = fruitDirs[i]!;
      const fy = y1 - c1H * 0.15 + rng.range(-0.05, 0.06);
      boxes.push({
        at: [dx * (half + fSize * 0.25), fy, dz * (half + fSize * 0.25)],
        size: [fSize, fSize, fSize],
        color: fruitColor,
        outline: false,
      });
    }
  }

  return finalizeBlueprint(options.id ?? `voxel-baum-${style}-${hashVoxelSeed(seed)}`, boxes);
}

// ---------------------------------------------------------------------------
// 2. Blume / Blütenbüschel (`voxelFlower`)

export interface VoxelFlowerOptions {
  seed?: VoxelSeed;
  id?: string;
  color?: string;
  cluster?: number;
  height?: number;
}

const FLOWER_COLORS = ['#e95b5b', '#f2c144', '#639ee6', '#df7bb4', '#f3f1ea'] as const;

export function voxelFlower(options: VoxelFlowerOptions = {}): VoxelBlueprint {
  const seed = options.seed ?? 1;
  const rng = createVoxelRng(seed);
  const count = clamp(Math.round(options.cluster ?? rng.int(1, 3)), 1, 5);
  const baseH = clamp(options.height ?? rng.range(0.32, 0.48), 0.18, 1.0);
  const petalColor = options.color ?? rng.pick(FLOWER_COLORS);
  const stemColor = rng.pick(['#4c8338', '#589440']);
  const centerColor = petalColor === '#f2c144' ? '#d96b27' : '#f4cf4c';

  const boxes: VoxelBox[] = [];
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2 + rng.range(-0.2, 0.2);
    const radius = count === 1 ? 0 : 0.22 + (i % 2) * 0.06;
    const ox = Math.cos(angle) * radius;
    const oz = Math.sin(angle) * radius;
    const h = baseH * rng.range(0.84, 1.08);
    const stemW = 0.06;
    const headH = 0.08;
    const headW = 0.18;
    const stemTop = h - headH;

    // Stängel (endet sauber unter dem Blütenkopf).
    boxes.push({
      at: [ox, stemTop * 0.5, oz],
      size: [stemW, stemTop, stemW],
      color: stemColor,
      outline: false,
    });
    // Kleines Blatt seitlich (deutlich tiefer als Blütenkopf).
    const leafSign = i % 2 === 0 ? 1 : -1;
    boxes.push({
      at: [ox + leafSign * 0.07, stemTop * 0.45, oz],
      size: [0.1, 0.04, 0.07],
      color: stemColor,
      outline: false,
    });
    // Blütenkrone.
    boxes.push({
      at: [ox, stemTop + headH * 0.5, oz],
      size: [headW, headH, headW],
      color: petalColor,
      outline: false,
    });
    // Staubblatt-Punkt obenauf (höher als headH, keine Koplanarität).
    boxes.push({
      at: [ox, stemTop + headH + 0.02, oz],
      size: [0.07, 0.04, 0.07],
      color: centerColor,
      outline: false,
    });
  }

  return finalizeBlueprint(options.id ?? `voxel-blume-${hashVoxelSeed(seed)}`, boxes);
}

// ---------------------------------------------------------------------------
// 3. Felsen (`voxelRock`)

export type VoxelRockStyle = 'rund' | 'klippe' | 'stapel';

export interface VoxelRockOptions {
  seed?: VoxelSeed;
  id?: string;
  size?: number;
  style?: VoxelRockStyle;
  mossy?: boolean;
  color?: string;
  mossColor?: string;
}

export function voxelRock(options: VoxelRockOptions = {}): VoxelBlueprint {
  const seed = options.seed ?? 1;
  const rng = createVoxelRng(seed);
  const style: VoxelRockStyle = options.style ?? rng.pick(['rund', 'klippe', 'stapel']);
  const span = clamp(options.size ?? rng.range(0.95, 1.55), 0.4, 5.0);
  const rockMain = options.color ?? rng.pick(['#8a857e', '#7e7a74', '#948d83']);
  const rockDark = '#6e6a64';
  const rockLight = '#a29c92';
  const mossColor = options.mossColor ?? '#5b8f44';
  const mossy = options.mossy ?? rng.next() > 0.45;

  const boxes: VoxelBox[] = [];
  if (style === 'klippe') {
    const h1 = span * 0.85;
    const h2 = span * 0.56;
    const h3 = span * 1.12;
    boxes.push({ at: [-span * 0.14, h1 * 0.5, 0], size: [span * 0.62, h1, span * 0.68], color: rockDark });
    boxes.push({ at: [span * 0.24, h2 * 0.5, span * 0.1], size: [span * 0.54, h2, span * 0.56], color: rockMain });
    boxes.push({ at: [-span * 0.08, h3 * 0.5, -span * 0.1], size: [span * 0.42, h3, span * 0.42], color: rockLight });
    if (mossy) {
      boxes.push({ at: [-span * 0.08, h3 + 0.04, -span * 0.1], size: [span * 0.34, 0.08, span * 0.34], color: mossColor, outline: false });
    }
  } else if (style === 'stapel') {
    const h1 = span * 0.38;
    const h2 = span * 0.32;
    const h3 = span * 0.24;
    boxes.push({ at: [0, h1 * 0.5, 0], size: [span, h1, span * 0.9], color: rockDark });
    boxes.push({ at: [span * 0.06, h1 + h2 * 0.5, -span * 0.04], size: [span * 0.72, h2, span * 0.66], color: rockMain });
    boxes.push({ at: [-span * 0.04, h1 + h2 + h3 * 0.5, span * 0.04], size: [span * 0.42, h3, span * 0.4], color: rockLight });
    if (mossy) {
      boxes.push({ at: [-span * 0.04, h1 + h2 + h3 + 0.035, span * 0.04], size: [span * 0.32, 0.07, span * 0.3], color: mossColor, outline: false });
    }
  } else {
    const h1 = span * 0.44;
    const h2 = span * 0.32;
    boxes.push({ at: [0, h1 * 0.5, 0], size: [span, h1, span * rng.range(0.85, 1.0)], color: rockDark });
    boxes.push({ at: [rng.range(-0.08, 0.08), h1 + h2 * 0.5, rng.range(-0.08, 0.08)], size: [span * 0.72, h2, span * 0.68], color: rockMain });
    // Seitlicher Splitter deutlich unterhalb h1.
    const sh = h1 * 0.68;
    boxes.push({ at: [span * 0.44, sh * 0.5, span * 0.28], size: [span * 0.34, sh, span * 0.34], color: rockLight });
    if (mossy) {
      boxes.push({ at: [0, h1 + h2 + 0.04, 0], size: [span * 0.5, 0.08, span * 0.46], color: mossColor, outline: false });
    }
  }

  return finalizeBlueprint(options.id ?? `voxel-fels-${style}-${hashVoxelSeed(seed)}`, boxes);
}

// ---------------------------------------------------------------------------
// 4. Zaun / Mauer (`voxelFence`)

export type VoxelFenceStyle = 'holz' | 'stein';

export interface VoxelFenceOptions {
  seed?: VoxelSeed;
  id?: string;
  segments?: number;
  segmentLength?: number;
  height?: number;
  style?: VoxelFenceStyle;
  color?: string;
}

export function voxelFence(options: VoxelFenceOptions = {}): VoxelBlueprint {
  const seed = options.seed ?? 1;
  const rng = createVoxelRng(seed);
  const segments = clamp(Math.round(options.segments ?? 3), 1, 10);
  const segLen = clamp(options.segmentLength ?? 1.1, 0.6, 3.0);
  const height = clamp(options.height ?? 0.85, 0.45, 2.2);
  const style: VoxelFenceStyle = options.style ?? 'holz';

  const boxes: VoxelBox[] = [];
  const totalLen = segments * segLen;
  const startX = -totalLen * 0.5;

  if (style === 'stein') {
    const pillarW = 0.26;
    const pillarH = height * 1.12;
    const pillarColor = options.color ?? '#8b857d';
    const wallColor = '#9b948a';
    const capColor = '#6f6a63';

    for (let i = 0; i <= segments; i += 1) {
      const px = startX + i * segLen;
      boxes.push({ at: [px, pillarH * 0.5, 0], size: [pillarW, pillarH, pillarW], color: pillarColor });
      boxes.push({ at: [px, pillarH + 0.04, 0], size: [pillarW + 0.04, 0.08, pillarW + 0.04], color: capColor, outline: false });
    }
    const wallLen = Math.max(0.2, segLen - pillarW);
    for (let i = 0; i < segments; i += 1) {
      const mx = startX + (i + 0.5) * segLen;
      boxes.push({ at: [mx, height * 0.42, 0], size: [wallLen, height * 0.84, 0.18], color: wallColor });
    }
  } else {
    const postW = 0.16;
    const postColor = options.color ?? rng.pick(['#744a27', '#80532c']);
    const railColor = '#a67443';

    for (let i = 0; i <= segments; i += 1) {
      const px = startX + i * segLen;
      const ph = height * rng.range(0.96, 1.04);
      boxes.push({ at: [px, ph * 0.5, 0], size: [postW, ph, postW], color: postColor });
    }
    const railLen = Math.max(0.2, segLen - postW);
    for (let i = 0; i < segments; i += 1) {
      const rx = startX + (i + 0.5) * segLen;
      boxes.push({ at: [rx, height * 0.68, 0], size: [railLen, 0.1, 0.07], color: railColor, outline: false });
      boxes.push({ at: [rx, height * 0.34, 0], size: [railLen, 0.1, 0.07], color: railColor, outline: false });
    }
  }

  return finalizeBlueprint(options.id ?? `voxel-zaun-${style}-${hashVoxelSeed(seed)}`, boxes);
}

// ---------------------------------------------------------------------------
// 5. Wolke (`voxelCloud`)

export interface VoxelCloudOptions {
  seed?: VoxelSeed;
  id?: string;
  width?: number;
  fluffiness?: number;
  color?: string;
}

export function voxelCloud(options: VoxelCloudOptions = {}): VoxelBlueprint {
  const seed = options.seed ?? 1;
  const rng = createVoxelRng(seed);
  const w = clamp(options.width ?? rng.range(2.2, 3.6), 1.2, 8.0);
  const fluff = clamp(options.fluffiness ?? 1.0, 0.5, 1.8);
  const mainColor = options.color ?? '#f7f8fa';
  const bottomColor = '#e4ebf2';

  const baseH = 0.38 * fluff;
  const mainH = 0.42 * fluff;
  const puffLH = 0.28 * fluff;
  const puffRH = 0.32 * fluff;

  const boxes: VoxelBox[] = [
    { at: [0, baseH * 0.5, 0], size: [w, baseH, w * 0.56], color: bottomColor, outline: false },
    { at: [rng.range(-0.1, 0.1), baseH + mainH * 0.5, 0], size: [w * 0.62, mainH, w * 0.44], color: mainColor, outline: false },
    { at: [-w * 0.28, baseH + puffLH * 0.5, rng.range(-0.08, 0.08)], size: [w * 0.34, puffLH, w * 0.36], color: mainColor, outline: false },
    { at: [w * 0.26, baseH + puffRH * 0.5, rng.range(-0.08, 0.08)], size: [w * 0.32, puffRH, w * 0.34], color: mainColor, outline: false },
  ];

  return finalizeBlueprint(options.id ?? `voxel-wolke-${hashVoxelSeed(seed)}`, boxes);
}

// ---------------------------------------------------------------------------
// 6. Fachwerkhaus (`voxelHouse`)

export interface VoxelHouseOptions {
  seed?: VoxelSeed;
  id?: string;
  width?: number;
  depth?: number;
  floors?: 1 | 2;
  wallColor?: string;
  timberColor?: string;
  roofColor?: string;
  warmWindows?: boolean;
  chimney?: boolean;
}

export function voxelHouse(options: VoxelHouseOptions = {}): VoxelBlueprint {
  const seed = options.seed ?? 1;
  const rng = createVoxelRng(seed);
  const width = clamp(options.width ?? rng.range(3.0, 4.0), 2.2, 7.0);
  const depth = clamp(options.depth ?? rng.range(2.6, 3.4), 2.0, 6.0);
  const floors: 1 | 2 = options.floors ?? (rng.next() > 0.45 ? 2 : 1);

  const plinthColor = '#7d776f';
  const wallColor = options.wallColor ?? rng.pick(['#efe4cc', '#f3ead5', '#e9dec4']);
  const timberColor = options.timberColor ?? '#624127';
  const roofColor = options.roofColor ?? rng.pick(['#b64c34', '#9e442f', '#c2593b']);
  const doorColor = '#7c4c26';
  const warmWindows = options.warmWindows ?? true;
  const windowColor = warmWindows ? '#f6ca63' : '#7ea8c2';
  const hasChimney = options.chimney ?? true;

  const boxes: VoxelBox[] = [];
  const plinthH = 0.28;
  const floorH = floors === 2 ? 2.55 : 1.55;
  const wallTop = plinthH + floorH;

  // Steinsockel auf y = 0..plinthH
  boxes.push({ at: [0, plinthH * 0.5, 0], size: [width, plinthH, depth], color: plinthColor });

  // Verputzter Wandkern (leicht eingerückt, endet bündig unter dem Dach)
  const wallInset = 0.14;
  const wallW = width - wallInset;
  const wallD = depth - wallInset;
  boxes.push({ at: [0, plinthH + floorH * 0.5, 0], size: [wallW, floorH, wallD], color: wallColor });

  // Vier Eck-Fachwerkbalken (diagonal bündig außerhalb des Wandkerns, Oberkante 2 cm tiefer für null Z-Fighting)
  const beamW = 0.12;
  const beamH = floorH - 0.04;
  const cornerX = wallW * 0.5 + beamW * 0.5;
  const cornerZ = wallD * 0.5 + beamW * 0.5;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      boxes.push({
        at: [sx * cornerX, plinthH + beamH * 0.5, sz * cornerZ],
        size: [beamW, beamH, beamW],
        color: timberColor,
        outline: false,
      });
    }
  }

  // Bei 2 Stockwerken umlaufender Querbalken auf halber Höhe (außen vor der Wand)
  if (floors === 2) {
    const midY = plinthH + floorH * 0.48;
    boxes.push({
      at: [0, midY, wallD * 0.5 + 0.03],
      size: [wallW, 0.11, 0.06],
      color: timberColor,
      outline: false,
    });
    boxes.push({
      at: [0, midY, -wallD * 0.5 - 0.03],
      size: [wallW, 0.11, 0.06],
      color: timberColor,
      outline: false,
    });
  }

  // Haustür an der Vorderseite (+Z)
  const doorH = 0.98;
  boxes.push({
    at: [0, plinthH + doorH * 0.5, wallD * 0.5 + 0.04],
    size: [0.56, doorH, 0.08],
    color: doorColor,
    outline: false,
  });

  // Fenster (leuchtend wenn warmWindows) an Vorder- und Rückseite
  const winW = 0.42;
  const winH = 0.42;
  const winRowY = plinthH + (floors === 2 ? floorH * 0.72 : floorH * 0.58);
  for (const sx of [-1, 1]) {
    const wx = sx * (wallW * 0.28);
    boxes.push({
      at: [wx, winRowY, wallD * 0.5 + 0.035],
      size: [winW, winH, 0.07],
      color: windowColor,
      outline: false,
      ...(warmWindows ? { glow: true } : {}),
    });
    boxes.push({
      at: [wx, winRowY, -wallD * 0.5 - 0.035],
      size: [winW, winH, 0.07],
      color: windowColor,
      outline: false,
      ...(warmWindows ? { glow: true } : {}),
    });
  }

  // Gestuftes Satteldach (3 Stufen über width+Überstand, streng aufsteigend)
  const roofSteps = 3;
  const stepH = 0.34;
  const roofW = width + 0.36;
  const roofBaseD = depth + 0.34;
  let roofY = wallTop;
  for (let i = 0; i < roofSteps; i += 1) {
    const ratio = 1 - i * 0.3;
    const dStep = roofBaseD * ratio;
    const wStep = roofW - i * 0.06;
    boxes.push({
      at: [0, roofY + stepH * 0.5, 0],
      size: [wStep, stepH, dStep],
      color: roofColor,
    });
    roofY += stepH;
  }

  // Schornstein über dem First
  if (hasChimney) {
    const chimH = 0.72;
    const cx = width * 0.26;
    const cz = -depth * 0.14;
    boxes.push({
      at: [cx, roofY + chimH * 0.5 - 0.14, cz],
      size: [0.34, chimH, 0.34],
      color: '#6b655f',
    });
    boxes.push({
      at: [cx, roofY + chimH - 0.1, cz],
      size: [0.42, 0.08, 0.42],
      color: '#57524c',
      outline: false,
    });
  }

  return finalizeBlueprint(options.id ?? `voxel-haus-${floors}g-${hashVoxelSeed(seed)}`, boxes);
}

// ---------------------------------------------------------------------------
// 7. Plattform / Block (`voxelPlatform`)

export type VoxelPlatformTheme = 'wiese' | 'stein' | 'holz' | 'schnee';

export interface VoxelPlatformOptions {
  seed?: VoxelSeed;
  id?: string;
  width?: number;
  depth?: number;
  height?: number;
  theme?: VoxelPlatformTheme;
  origin?: 'bottom' | 'center';
}

const PLATFORM_THEMES: Readonly<Record<VoxelPlatformTheme, { top: string; base: string }>> = {
  wiese: { top: '#7ea65b', base: '#7a5430' },
  stein: { top: '#9c968d', base: '#65605a' },
  holz: { top: '#c98644', base: '#7a4d27' },
  schnee: { top: '#eef4f8', base: '#7d8fa0' },
};

export function voxelPlatform(options: VoxelPlatformOptions = {}): VoxelBlueprint {
  const seed = options.seed ?? 1;
  const rng = createVoxelRng(seed);
  const w = clamp(options.width ?? 3.2, 0.5, 24.0);
  const d = clamp(options.depth ?? 3.2, 0.5, 24.0);
  const h = clamp(options.height ?? 0.8, 0.24, 12.0);
  const theme: VoxelPlatformTheme = options.theme ?? rng.pick(['wiese', 'stein', 'holz', 'schnee']);
  const origin = options.origin ?? 'bottom';
  const colors = PLATFORM_THEMES[theme];

  const offsetY = origin === 'bottom' ? h * 0.5 : 0;
  const topY = offsetY + h * 0.5;
  const bottomY = offsetY - h * 0.5;
  const capH = Math.min(0.16, h * 0.28);
  const baseH = h - capH;
  const inset = Math.min(0.08, Math.min(w, d) * 0.12);

  // Wie in der Spielwiese: bündige Deckplatte + leicht eingezogener Sockel ohne Koplanarität.
  const boxes: VoxelBox[] = [
    {
      at: [0, topY - capH * 0.5, 0],
      size: [w, capH, d],
      color: colors.top,
      outline: false,
    },
    {
      at: [0, bottomY + baseH * 0.5, 0],
      size: [w - inset, baseH, d - inset],
      color: colors.base,
      outline: false,
    },
  ];

  return finalizeBlueprint(options.id ?? `voxel-plattform-${theme}-${hashVoxelSeed(seed)}`, boxes);
}
