/*
 * Abbaubares Gelände der Handy-Probe `#/abbau-probe` (Teilprojekt A1, #2577): ein Hügel als Höhenfeld auf 2-m-Feldern.
 * Jedes Feld ist eine Säule aus Fels, darauf Lehm, darauf Sand, alles in ganzen Zentimetern. Ohne React, three und DOM.
 *
 * Rutschen: Steht ein Feld höher über einem Nachbarn, als sein oberstes Material erlaubt, wandert ein Teil davon hinüber.
 * Gerechnet wird nur, wo sich etwas bewegt (Warteschlange in fester Reihenfolge), mit festem Budget je Takt. Vereinfacht:
 * Lehm, der auf Sand rutscht, landet unter ihm, weil die Reihenfolge der Schichten fest ist.
 */

/** Felder je Seite; 128 × 2 m = 256 m. */
export const SIZE = 128;
export const CELL_M = 2;
/** Ein Zentimeter auf einem Feld in Kubikmetern. */
export const M3_PER_CM = (CELL_M * CELL_M) / 100;
export const TICKS_PER_SECOND = 20;
/** Höchstens so viele Felder prüft das Rutschen je Takt. */
export const SLIDE_BUDGET = 600;
/** So viel wandert höchstens auf einmal (cm), damit man das Rutschen sieht. */
const SLIDE_STEP = 40;
/** Tiefer als 10 m unter die Wiese gräbt niemand. */
export const FLOOR_CM = -1000;

export const ROCK = 0;
export const CLAY = 1;
export const SAND = 2;
export type Material = typeof ROCK | typeof CLAY | typeof SAND;
export const MATERIAL_NAMES = ['Fels', 'Lehm', 'Sand'] as const;

/** Größter Höhenunterschied zum Nachbarn in cm, gerade und schräg: Sand etwa 30°, Lehm etwa 40°. Fels steht. */
const LIMIT = [[Infinity, Infinity], [168, 238], [115, 163]] as const;
/** Kraft je Zentimeter: Lehm gräbt sich halb so schnell wie Sand, Fels ein Viertel so schnell. */
const HARDNESS = [4, 2, 1] as const;

/** Nachbarn in fester Reihenfolge: erst die vier geraden, dann die vier schrägen. */
const NEIGHBOURS = [-1, 1, -SIZE, SIZE, -SIZE - 1, -SIZE + 1, SIZE - 1, SIZE + 1] as const;

export interface Terrain {
  rock: Int32Array;
  clay: Int32Array;
  sand: Int32Array;
  /** 1, sobald hier gegraben wurde oder etwas gerutscht ist: Die Grasnarbe ist weg. */
  bare: Uint8Array;
  /** Ringpuffer der Felder, die das Rutschen noch prüft. */
  queue: Int32Array;
  head: number;
  waiting: number;
  queued: Uint8Array;
  /** Abgetragen je Material, in cm auf einem Feld. */
  dug: [number, number, number];
  /** Meldet jedes veränderte Feld, z. B. für das Netz. */
  onChange?: (cell: number) => void;
}

export const topOf = (t: Terrain, cell: number): number => t.rock[cell]! + t.clay[cell]! + t.sand[cell]!;
export const materialAt = (t: Terrain, cell: number): Material => (t.sand[cell]! > 0 ? SAND : t.clay[cell]! > 0 ? CLAY : ROCK);
/** Der Rand steht fest, dort schließt die Umgebung an. */
export const isEdge = (x: number, z: number): boolean => x < 1 || z < 1 || x >= SIZE - 1 || z >= SIZE - 1;
const edgeCell = (cell: number): boolean => isEdge(cell % SIZE, (cell / SIZE) | 0);

export function hash(x: number, z: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Weiches Rauschen von 0 bis 1, nur mit Grundrechenarten, damit jedes Gerät dieselben Höhen bekommt. */
function noise(x: number, z: number, step: number): number {
  const gx = Math.floor(x / step);
  const gz = Math.floor(z / step);
  const fx = x / step - gx;
  const fz = z / step - gz;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const a = hash(gx, gz) * (1 - sx) + hash(gx + 1, gz) * sx;
  const b = hash(gx, gz + 1) * (1 - sx) + hash(gx + 1, gz + 1) * sx;
  return a * (1 - sz) + b * sz;
}

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

/** Ein Hügel von rund 36 m: im Osten dicker Sand, im Westen Lehm, innen Fels. */
export function createTerrain(): Terrain {
  const n = SIZE * SIZE;
  const t: Terrain = {
    rock: new Int32Array(n), clay: new Int32Array(n), sand: new Int32Array(n), bare: new Uint8Array(n),
    queue: new Int32Array(n), head: 0, waiting: 0, queued: new Uint8Array(n), dug: [0, 0, 0],
  };
  const middle = SIZE / 2;
  for (let z = 0; z < SIZE; z++) {
    for (let x = 0; x < SIZE; x++) {
      const cell = z * SIZE + x;
      const dx = (x - middle) / 54;
      const dz = (z - middle) / 50;
      const dome = clamp01(1 - dx * dx - dz * dz);
      const surface = Math.round(3400 * dome * dome + dome * (500 * noise(x, z, 14) + 160 * noise(x, z, 5)));
      const east = clamp01((x - middle + 14) / 40);
      const sand = Math.round(east * (260 + 420 * dome) * (0.7 + 0.6 * noise(x + 50, z, 11)));
      const clay = Math.round((1 - east) * (120 + 330 * noise(x, z + 90, 12)) + 60);
      t.sand[cell] = sand;
      t.clay[cell] = clay;
      t.rock[cell] = surface - sand - clay;
    }
  }
  // Einmal ausrutschen lassen, danach wächst überall Gras.
  for (let cell = 0; cell < n; cell++) wake(t, cell);
  while (t.waiting > 0) slide(t);
  t.bare.fill(0);
  return t;
}

function wake(t: Terrain, cell: number): void {
  if (t.queued[cell] || edgeCell(cell)) return;
  t.queued[cell] = 1;
  t.queue[(t.head + t.waiting) % t.queue.length] = cell;
  t.waiting++;
}

function changed(t: Terrain, cell: number): void {
  t.bare[cell] = 1;
  wake(t, cell);
  for (const step of NEIGHBOURS) wake(t, cell + step);
  t.onChange?.(cell);
}

/** Ein Takt Rutschen. Gibt zurück, wie viele Felder geprüft wurden. */
export function slide(t: Terrain, budget = SLIDE_BUDGET): number {
  const count = Math.min(t.waiting, budget);
  for (let i = 0; i < count; i++) {
    const cell = t.queue[t.head]!;
    t.head = (t.head + 1) % t.queue.length;
    t.waiting--;
    t.queued[cell] = 0;
    const material = materialAt(t, cell);
    if (material === ROCK) continue;
    const layer = material === SAND ? t.sand : t.clay;
    const top = topOf(t, cell);
    let best = 0;
    let target = -1;
    for (let k = 0; k < 8; k++) {
      const other = cell + NEIGHBOURS[k]!;
      if (edgeCell(other)) continue;
      const over = top - topOf(t, other) - LIMIT[material][k < 4 ? 0 : 1]!;
      if (over > best) {
        best = over;
        target = other;
      }
    }
    if (target < 0) continue;
    // Höchstens der halbe Überschuss: So sinkt die Lage bei jedem Schritt, und das Rutschen hört sicher auf.
    const amount = Math.min(layer[cell]!, SLIDE_STEP, (best + 1) >> 1);
    layer[cell]! -= amount;
    layer[target]! += amount;
    changed(t, cell);
    changed(t, target);
  }
  return count;
}

/** Trägt auf einem Feld mit `power` Kraft von oben ab, nie tiefer als `floor`. Gibt die abgetragenen cm zurück. */
export function digCell(t: Terrain, cell: number, power: number, floor = FLOOR_CM): number {
  if (edgeCell(cell)) return 0;
  let left = power;
  let taken = 0;
  for (const material of [SAND, CLAY, ROCK] as const) {
    const layer = material === SAND ? t.sand : material === CLAY ? t.clay : t.rock;
    const have = material === ROCK ? Infinity : layer[cell]!;
    const cm = Math.min(have, Math.floor(left / HARDNESS[material]), Math.max(0, topOf(t, cell) - floor));
    if (cm > 0) {
      layer[cell]! -= cm;
      left -= cm * HARDNESS[material];
      t.dug[material] += cm;
      taken += cm;
    }
    // Liegt noch etwas darüber, ist hier Schluss.
    if (cm < have) break;
  }
  if (taken > 0) changed(t, cell);
  return taken;
}

/** Runder Pinsel, zum Rand hin schwächer. */
export function dig(t: Terrain, x: number, z: number, radius: number, power: number, floor = FLOOR_CM): number {
  let taken = 0;
  for (let dz = -radius; dz <= radius; dz++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const far = dx * dx + dz * dz;
      const reach = (radius + 1) * (radius + 1);
      if (far >= reach || isEdge(x + dx, z + dz)) continue;
      taken += digCell(t, (z + dz) * SIZE + x + dx, Math.floor((power * (reach - far)) / reach), floor);
    }
  }
  return taken;
}

/** Fingerabdruck aller Höhen, um zwei Läufe zu vergleichen. */
export function fingerprint(t: Terrain): number {
  let h = 2166136261;
  for (const layer of [t.rock, t.clay, t.sand]) for (const v of layer) h = Math.imul(h ^ v, 16777619);
  return h >>> 0;
}
