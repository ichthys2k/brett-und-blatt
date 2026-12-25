/*
 * Aufgaben der Faltwerkstatt (`#/faltwerkstatt`): neue Figuren aus den elf Würfelnetzen, gedreht, gespiegelt und zum
 * Quader gestreckt. Rein bis auf den Lernstand, der nur auf diesem Gerät liegt.
 */
import { attachPositions, canonicalNet, cellsToRects, cubeNetCells, CUBE_NET_COUNT, cuboidNet, foldNet, normalizeNet, Rng, type NetRect } from '@brett-und-blatt/engine';

export type Cell = readonly [number, number];
export type Level = 'leicht' | 'schwer';

export const CUBE_NET_LIST: readonly (readonly Cell[])[] = Array.from({ length: CUBE_NET_COUNT }, (_, i) => cubeNetCells(i + 1)!);
/** Sechslinge, die sich nicht zum Würfel falten lassen (aus den Bildern der Lernpakete). */
export const NO_CUBE_NETS: readonly (readonly Cell[])[] = [12, 13, 14, 15, 16].map((nr) => cubeNetCells(nr)!);

/** Dreht und spiegelt eine Figur zufällig. */
export function turn(cells: readonly Cell[], rng: Rng): Cell[] {
  const s = rng.int(8);
  const turned = cells.map(([x, y]): [number, number] => {
    const [a, b] = s & 4 ? [y, x] : [x, y];
    return [s & 1 ? -a : a, s & 2 ? -b : b];
  });
  const mx = Math.min(...turned.map((c) => c[0]));
  const my = Math.min(...turned.map((c) => c[1]));
  return turned.map(([x, y]) => [x - mx, y - my]);
}

const isConnected = (faces: readonly NetRect[]) => foldNet(faces).connected;

/** Würfelnetz mit fehlenden Flächen; die übrigen hängen noch zusammen. */
export function missingCubeTask(rng: Rng, missing: number): NetRect[] {
  let faces = cellsToRects(turn(rng.pick(CUBE_NET_LIST), rng));
  for (let k = 0; k < missing; k++) {
    const removable = faces.map((_, i) => faces.filter((__, j) => j !== i)).filter(isConnected);
    faces = rng.pick(removable);
  }
  return faces;
}

/** Ein Sechsling zum Beurteilen, ungefähr zur Hälfte ein echtes Netz. */
export function judgeTask(rng: Rng): NetRect[] {
  return cellsToRects(turn(rng.pick(rng.chance(0.5) ? CUBE_NET_LIST : NO_CUBE_NETS), rng));
}

/** Drei Kantenlängen; leicht: genau zwei gleich (quadratische Seitenflächen), schwer: alle verschieden. */
export function cuboidDims(rng: Rng, level: Level): [number, number, number] {
  const [a, b, c] = rng.shuffle([1, 2, 3, 4]) as [number, number, number];
  return level === 'schwer' ? [a, b, c] : (rng.shuffle([a, a, b]) as [number, number, number]);
}

export const randomCuboidNet = (rng: Rng, dims: readonly [number, number, number]): NetRect[] => cuboidNet(turn(rng.pick(CUBE_NET_LIST), rng), dims);

/** Kantenlängen der sechs Quaderseiten. */
export const faceSizes = ([a, b, c]: readonly [number, number, number]): [number, number][] => [
  [a, b],
  [a, c],
  [b, c],
];
export const sizeKey = (w: number, h: number): string => `${Math.min(w, h)}×${Math.max(w, h)}`;

/** Quadernetz, dem eine Fläche fehlt. */
export function missingCuboidTask(rng: Rng, level: Level): { faces: NetRect[]; dims: [number, number]; box: [number, number, number] } {
  const box = cuboidDims(rng, level);
  const net = randomCuboidNet(rng, box);
  const options = net.map((face, i) => ({ face, rest: net.filter((_, j) => j !== i) })).filter((o) => isConnected(o.rest));
  const { face, rest } = rng.pick(options);
  return { faces: rest, dims: [face.w, face.h], box };
}

/** Quadernetz, in dem eine Fläche am falschen Platz sitzt. */
export function repairTask(rng: Rng, level: Level): NetRect[] {
  for (let attempt = 0; attempt < 50; attempt++) {
    const net = randomCuboidNet(rng, cuboidDims(rng, level));
    const i = rng.int(net.length);
    const rest = net.filter((_, j) => j !== i);
    if (!isConnected(rest)) continue;
    const wrong = attachPositions(rest, [net[i]!.w, net[i]!.h]).filter((spot) => !foldNet([...rest, spot]).closed);
    if (wrong.length) return rng.shuffle([...rest, rng.pick(wrong)]);
  }
  throw new Error('Keine Reparatur-Aufgabe gefunden');
}

/** Verschiebt eine Figur mit etwas Rand in die Ecke; dazu die Größe des Rasters. */
export function boardFor(faces: readonly NetRect[], targets: readonly NetRect[] = []): { faces: NetRect[]; targets: NetRect[]; cols: number; rows: number } {
  const all = normalizeNet([...faces, ...targets]);
  return {
    faces: all.slice(0, faces.length),
    targets: all.slice(faces.length),
    cols: Math.max(...all.map((f) => f.x + f.w)),
    rows: Math.max(...all.map((f) => f.y + f.h)),
  };
}

export interface FaltProgress {
  /** Gefundene Würfelnetze (Kennung aus `canonicalNet`). */
  nets: string[];
  /** Gefundene Netze der offenen Schachtel. */
  boxes: string[];
  /** Gelöste Aufgaben je Art. */
  solved: Record<string, number>;
}

const KEY = 'brett-und-blatt:faltwerkstatt';
export const EMPTY_PROGRESS: FaltProgress = { nets: [], boxes: [], solved: {} };

export function loadProgress(): FaltProgress {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<FaltProgress> | null;
    const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
    return { nets: list(raw?.nets), boxes: list(raw?.boxes), solved: raw?.solved && typeof raw.solved === 'object' ? raw.solved : {} };
  } catch {
    return EMPTY_PROGRESS;
  }
}

export function saveProgress(progress: FaltProgress): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(progress));
  } catch {
    // Ohne Speicher gilt der Stand nur bis zum Schließen.
  }
}

/** Zählt ein gefaltetes Netz aus Quadraten ins Sammelblatt; gibt den neuen Stand und ob es neu war. */
export function collect(progress: FaltProgress, faces: readonly NetRect[]): { progress: FaltProgress; fresh: boolean } {
  const result = foldNet(faces);
  if (faces.some((f) => f.w !== 1 || f.h !== 1) || !(result.closed || result.openBox)) return { progress, fresh: false };
  const id = canonicalNet(faces.map((f) => [f.x, f.y] as const));
  const list = result.closed ? progress.nets : progress.boxes;
  if (list.includes(id)) return { progress, fresh: false };
  const next = [...list, id];
  return { progress: result.closed ? { ...progress, nets: next } : { ...progress, boxes: next }, fresh: true };
}
