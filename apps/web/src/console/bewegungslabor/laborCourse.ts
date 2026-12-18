/*
 * Daten des Parcours „Bewegungslabor“ unter `#/bewegungslabor` (#1759 M0): Messlatten zum Abstimmen
 * des Spielgefühls. Frei von three.js, React und Rapier, damit alles ohne WebGL testbar ist.
 * Der Weg läuft entlang +X über einen Boden (Oberkante y = 0, Breite 8 m); jenseits davon ist Leere
 * (Sensor „tief“ setzt zum letzten Rastplatz zurück, ohne Schaden).
 * Abschnitte: Stufen (0,5 / 1 / 1,5 / 2 m), Treppe, Schrägen (30° und 50°), Lücken (1–5 m), bewegte Plattform,
 * Oberflächen (Eis, Förderband vorwärts und rückwärts, Trampolin mit Messlatte, Rückenwind, Aufwind; #1760 M1),
 * Wände (hohe Wand zum Rutschen, zwei parallele Wände im Abstand 2,5 m für Wandsprung-Ketten, Wandlauf-Wand,
 * Wand ohne Wandsprung; #1761 M2), Hecht-Lücke, Kantenblöcke (knapp über Sprunghöhe) mit einem Block ohne Kante
 * (Tag `noLedge`) und ein Leiterturm mit Leiter-Zone (#1762 M3). Zuletzt Wasser und Luft (#1823): ein Becken zum
 * Schwimmen, Tauchen und Herausspringen, eine 8 m breite Gleiter-Lücke (Sprung, Taste halten) und eine Auftriebssäule
 * (Sprungtaste steigt) mit einer hohen Plattform daneben – als Bonus hinter dem Ziel, außerhalb der Zeitnahme.
 * Dahinter der zweite Bonus (#1831): ein Kriech-Tunnel mit niedriger Decke (Ducken, Kriechen, Rolle), ein 3,3 m hoher
 * Block für den Doppelsprung (Schalter „Doppelsprung“ im Labor; ohne ihn bleibt er unerreichbar, der Weg führt daran
 * vorbei) und ein Kantenblock zum Hangeln (an der Kante hängend seitlich bewegen).
 */
import {
  ICE_FRICTION,
  type CharacterProfileId,
  type SurfaceProps,
  type WorldPlatformSpec,
  type WorldSensorSpec,
  type WallTags,
  type WorldStaticColliderSpec,
} from '@brett-und-blatt/physik3d/character';
import type { Vec3 } from '@brett-und-blatt/welt3d/light';

export const LABOR_WORLD_ID = 'bewegungslabor';
export const LABOR_SPAWN: Vec3 = [0, 0.08, 0];
/** Standardprofil des Parcours; im Labor umschaltbar. */
export const LABOR_DEFAULT_PROFILE: CharacterProfileId = 'precise';
/** Halbe Breite (Z) von Boden und Hindernissen. */
export const LABOR_HALF_WIDTH = 4;

export interface LaborBlock {
  id: string;
  /** Beschriftung auf der Messlatte (leer = ohne Schild). */
  label?: string;
  center: Vec3;
  size: Vec3;
  color: string;
  /** Oberfläche (Eis, Band, Trampolin); fehlt sie, ist der Block normaler Boden. */
  surface?: SurfaceProps;
  /** Wand-Tags (Wandlauf bzw. kein Wandsprung); fehlen sie, ist es eine gewöhnliche Wand oder Boden. */
  wall?: WallTags;
  /** Ort des Schilds, wenn es nicht über dem Block stehen soll (z. B. bei hohen Wänden). */
  labelAt?: Vec3;
}

export interface LaborRamp {
  id: string;
  label: string;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  color: string;
}

const FLOOR = '#d7c5a5';
const BAR = '#d9a441';
const STAIR = '#c4aa82';

/** Boden-Abschnitte (Oberkante y = 0). Lücken liegen zwischen den Teilstücken. */
function floor(id: string, x0: number, x1: number): LaborBlock {
  return { id, center: [(x0 + x1) / 2, -0.5, 0], size: [x1 - x0, 1, LABOR_HALF_WIDTH * 2], color: FLOOR };
}

/** Stufen-Messlatten: Höhe in Metern, jeweils 1,5 m tief. */
export const LABOR_STEP_HEIGHTS: readonly number[] = [0.5, 1, 1.5, 2];
export const LABOR_STEP_X: readonly number[] = [8, 12, 16, 20];

/** Lücken-Messlatten: Breite in Metern (Teilstück davor und danach je ≥ 3 m). */
export const LABOR_GAP_WIDTHS: readonly number[] = [1, 2, 3, 4, 5];
export const LABOR_GAP_START_X = 60;

function buildGapFloors(): { floors: LaborBlock[]; gaps: { width: number; x0: number; x1: number }[]; endX: number } {
  const floors: LaborBlock[] = [];
  const gaps: { width: number; x0: number; x1: number }[] = [];
  let x = LABOR_GAP_START_X;
  floors.push(floor('gap-pad-0', x - 4, x));
  for (const [i, width] of LABOR_GAP_WIDTHS.entries()) {
    gaps.push({ width, x0: x, x1: x + width });
    x += width;
    floors.push(floor(`gap-pad-${i + 1}`, x, x + 4));
    x += 4;
  }
  return { floors, gaps, endX: x };
}

const GAPS = buildGapFloors();
export const LABOR_GAPS = GAPS.gaps;
/** Ende der letzten Lücken-Insel; danach beginnt die bewegte Plattform. */
export const LABOR_GAP_END_X = GAPS.endX;

function buildStairs(): LaborBlock[] {
  const out: LaborBlock[] = [];
  const riser = 0.2;
  const tread = 0.5;
  const n = 8;
  const x0 = 24;
  for (let i = 0; i < n; i += 1) {
    const h = riser * (i + 1);
    out.push({ id: `stair-up-${i + 1}`, center: [x0 + tread * (i + 0.5), h / 2, 0], size: [tread, h, LABOR_HALF_WIDTH * 2], color: STAIR });
  }
  const top = riser * n;
  out.push({ id: 'stair-top', label: 'Treppe', center: [x0 + tread * n + 0.5, top / 2, 0], size: [1, top, LABOR_HALF_WIDTH * 2], color: STAIR });
  for (let i = 0; i < n; i += 1) {
    const h = riser * (n - i);
    out.push({ id: `stair-down-${i + 1}`, center: [x0 + tread * n + 1 + tread * (i + 0.5), h / 2, 0], size: [tread, h, LABOR_HALF_WIDTH * 2], color: STAIR });
  }
  return out;
}

/** Schrägen: 30° (steigbar) und 50° (zu steil, rutscht ab). Anstieg je 1,5 m. */
export const LABOR_RAMP_RISE = 1.5;
export const LABOR_RAMPS: readonly LaborRamp[] = [
  { id: 'ramp30-up', label: '30°', x0: 38, x1: 38 + LABOR_RAMP_RISE / Math.tan((30 * Math.PI) / 180), y0: 0, y1: LABOR_RAMP_RISE, color: '#b78b56' },
  { id: 'ramp30-down', label: '', x0: 43.6, x1: 43.6 + LABOR_RAMP_RISE / Math.tan((30 * Math.PI) / 180), y0: LABOR_RAMP_RISE, y1: 0, color: '#b78b56' },
  { id: 'ramp50-up', label: '50°', x0: 52, x1: 52 + LABOR_RAMP_RISE / Math.tan((50 * Math.PI) / 180), y0: 0, y1: LABOR_RAMP_RISE, color: '#a8744a' },
  { id: 'ramp50-down', label: '', x0: 55.2, x1: 55.2 + LABOR_RAMP_RISE / Math.tan((50 * Math.PI) / 180), y0: LABOR_RAMP_RISE, y1: 0, color: '#a8744a' },
];

/** Flache Oberseite zwischen Auf- und Abstieg zweier Rampen. */
function plateauBetween(id: string, up: LaborRamp, down: LaborRamp): LaborBlock {
  return {
    id,
    center: [(up.x1 + down.x0) / 2, LABOR_RAMP_RISE / 2, 0],
    size: [down.x0 - up.x1, LABOR_RAMP_RISE, LABOR_HALF_WIDTH * 2],
    color: '#c4aa82',
  };
}

/* ---- Oberflächen-Abschnitt (#1760 M1) hinter der bewegten Plattform ---- */

/** Bandgeschwindigkeit der Förderbänder (m/s). */
export const LABOR_CONVEYOR_SPEED = 3;
/** Trampolin: Absprunggeschwindigkeit (m/s); Messlatte steht 5 m hoch, nur mit gehaltener Sprungtaste erreichbar. */
export const LABOR_BOUNCE_SPEED = 14;
export const LABOR_LEDGE_HEIGHT = 5;
/** Rückenwind am Boden (m/s²) und Aufwind im Schacht (m/s², Schwerkraft 24). */
export const LABOR_TAILWIND = 40;
export const LABOR_UPDRAFT = 40;

function buildSurfaceSection(): { blocks: LaborBlock[]; sensors: WorldSensorSpec[]; endX: number } {
  const blocks: LaborBlock[] = [];
  const sensors: WorldSensorSpec[] = [];
  let x = LABOR_GAP_END_X + 10;
  const W = LABOR_HALF_WIDTH * 2;
  /** Fügt einen Bodenstreifen (Oberkante y = 0) ab `x` an; `surface` macht ihn zur besonderen Oberfläche. */
  const strip = (id: string, length: number, color: string, label?: string, surface?: SurfaceProps): number => {
    blocks.push({
      id,
      ...(label ? { label } : {}),
      center: [x + length / 2, -0.5, 0],
      size: [length, 1, W],
      color,
      ...(surface ? { surface } : {}),
    });
    const from = x;
    x += length;
    return from;
  };
  strip('surf-pad-start', 4, FLOOR);
  sensors.push({ id: 'cp-oberflaechen', kind: 'checkpoint', position: [x - 1.5, 0.9, 0], half: [0.8, 0.9, 4], tag: 'oberflaechen' });
  strip('surf-eis', 10, '#bfe6f2', 'Eis', { friction: ICE_FRICTION });
  strip('surf-pad-1', 4, FLOOR);
  strip('surf-band-vor', 8, '#7c8a99', 'Band →', { conveyor: [LABOR_CONVEYOR_SPEED, 0] });
  strip('surf-pad-2', 3, FLOOR);
  strip('surf-band-rueck', 8, '#8b7c99', 'Band ←', { conveyor: [-LABOR_CONVEYOR_SPEED, 0] });
  strip('surf-pad-3', 3, FLOOR);
  const trampX = strip('surf-trampolin', 3, '#e0558a', 'Trampolin', { bounce: LABOR_BOUNCE_SPEED });
  // Messlatte: ein 5 m hoher Absatz seitlich vom Weg (z 1,5 bis 4), gut erreichbar nur mit gehaltener Sprungtaste.
  blocks.push({
    id: 'surf-absatz',
    label: `${LABOR_LEDGE_HEIGHT} m`,
    center: [trampX + 6, LABOR_LEDGE_HEIGHT / 2, 2.75],
    size: [3, LABOR_LEDGE_HEIGHT, 2.5],
    color: BAR,
  });
  strip('surf-pad-4', 8, FLOOR);
  const windX = x;
  strip('surf-wind', 10, FLOOR, 'Rückenwind');
  sensors.push({
    id: 'wind-rueckenwind',
    kind: 'wind',
    position: [windX + 5, 1.5, 0],
    half: [5, 1.5, LABOR_HALF_WIDTH],
    wind: [LABOR_TAILWIND, 0, 0],
    tag: 'rueckenwind',
  });
  strip('surf-pad-5', 4, FLOOR);
  const shaftX = x;
  strip('surf-aufwind', 4, FLOOR, 'Aufwind');
  sensors.push({
    id: 'wind-aufwind',
    kind: 'wind',
    position: [shaftX + 2, 4, 0],
    half: [1.6, 4, 1.6],
    wind: [0, LABOR_UPDRAFT, 0],
    tag: 'aufwind',
  });
  strip('surf-pad-6', 6, FLOOR);
  return { blocks, sensors, endX: x };
}

const SURFACES = buildSurfaceSection();

/* ---- Wand-Abschnitt (#1761 M2) hinter den Oberflächen ---- */

/** Abstand der beiden parallelen Wände der Wandsprung-Kette (lichte Weite in m). */
export const LABOR_CHAIN_GAP = 2.5;
export const LABOR_WALL_HEIGHT = 8;
export const LABOR_CHAIN_HEIGHT = 14;
const WALL_COLOR = '#b9a37a';
const WALL_RUN_COLOR = '#79b58a';
const WALL_NOJUMP_COLOR = '#c4685f';

function buildWallSection(startX: number): { blocks: LaborBlock[]; sensors: WorldSensorSpec[]; endX: number } {
  const blocks: LaborBlock[] = [];
  const sensors: WorldSensorSpec[] = [];
  let x = startX;
  const W = LABOR_HALF_WIDTH * 2;
  const strip = (id: string, length: number): number => {
    blocks.push({ id, center: [x + length / 2, -0.5, 0], size: [length, 1, W], color: FLOOR });
    const from = x;
    x += length;
    return from;
  };
  /** Wand mit Fläche bei z = ±`face` (Außenkante am Rand des Bodens), Länge `len` ab `x0`. */
  const wall = (id: string, x0: number, len: number, height: number, side: 1 | -1, color: string, tags?: WallTags, label?: string): void => {
    blocks.push({
      id,
      ...(label ? { label, labelAt: [x0 + len / 2, 1.4, side * 2.6] as Vec3 } : {}),
      center: [x0 + len / 2, height / 2, side * (LABOR_HALF_WIDTH - 0.5)],
      size: [len, height, 1],
      color,
      ...(tags ? { wall: tags } : {}),
    });
  };
  strip('wand-pad-start', 4);
  sensors.push({ id: 'cp-waende', kind: 'checkpoint', position: [x - 1.5, 0.9, 0], half: [0.8, 0.9, 4], tag: 'waende' });
  // 1. Hohe Wand zum Rutschen (Wandrutschen und Wandsprung überall).
  const s1 = strip('wand-boden-rutschen', 8);
  wall('wand-rutschen', s1 + 1, 6, LABOR_WALL_HEIGHT, 1, WALL_COLOR, undefined, 'Rutschen');
  strip('wand-pad-1', 3);
  // 2. Kette: zwei parallele Wände im Abstand 2,5 m, der Weg führt durch den Gang dazwischen.
  const s2 = strip('wand-boden-kette', 10);
  const off = LABOR_CHAIN_GAP / 2 + 0.5;
  for (const side of [-1, 1] as const) {
    blocks.push({
      id: `wand-kette-${side > 0 ? 'rechts' : 'links'}`,
      ...(side > 0 ? { label: 'Kette', labelAt: [s2 + 5, 1.4, 0] as Vec3 } : {}),
      center: [s2 + 5, LABOR_CHAIN_HEIGHT / 2, side * off],
      size: [6, LABOR_CHAIN_HEIGHT, 1],
      color: WALL_COLOR,
    });
  }
  strip('wand-pad-2', 3);
  // 3. Wandlauf-Wand (Tag wallRun), 10 m lang.
  const s3 = strip('wand-boden-lauf', 14);
  wall('wand-lauf', s3 + 2, 10, LABOR_WALL_HEIGHT, 1, WALL_RUN_COLOR, { run: true }, 'Wandlauf');
  strip('wand-pad-3', 3);
  // 4. Wand ohne Wandsprung (Tag noWallJump): kein Rutschen, kein Wandsprung, kein Wandlauf.
  const s4 = strip('wand-boden-keinsprung', 8);
  wall('wand-keinsprung', s4 + 1, 6, LABOR_WALL_HEIGHT, 1, WALL_NOJUMP_COLOR, { noJump: true }, 'Kein Wandsprung');
  strip('wand-pad-end', 6);
  return { blocks, sensors, endX: x };
}

const WALLS = buildWallSection(SURFACES.endX);

/* ---- Hecht, Kanten und Leiter (#1762 M3) hinter den Wänden ---- */

/** Hecht-Lücke (m): nur mit Sprung und Hecht in der Luft zu überspringen (Sprint-Sprung allein reicht nicht ganz, mit Hecht ≈ 6,2 bis 6,5 m). */
export const LABOR_DIVE_GAP = 6;
/** Kantenblöcke: Höhen (m) knapp über der Sprunghöhe (≈ 1,7 m), nur mit Kante greifen und Hochziehen erreichbar. */
export const LABOR_LEDGE_BLOCK_HEIGHTS: readonly number[] = [2.2, 2.6];
/** Leiterturm: Höhe (m) und Höhe der Leiter-Zone (ragt etwas über die Kante). */
export const LABOR_TOWER_HEIGHT = 4;
export const LABOR_LADDER_ZONE_HEIGHT = 4.4;

function buildMoveSection(startX: number): {
  blocks: LaborBlock[];
  sensors: WorldSensorSpec[];
  endX: number;
  gap: { x0: number; x1: number };
} {
  const blocks: LaborBlock[] = [];
  const sensors: WorldSensorSpec[] = [];
  let x = startX;
  const W = LABOR_HALF_WIDTH * 2;
  const strip = (id: string, length: number, label?: string): number => {
    blocks.push({ id, ...(label ? { label } : {}), center: [x + length / 2, -0.5, 0], size: [length, 1, W], color: FLOOR });
    const from = x;
    x += length;
    return from;
  };
  strip('bew-pad-start', 8);
  sensors.push({ id: 'cp-bewegung', kind: 'checkpoint', position: [x - 1.5, 0.9, 0], half: [0.8, 0.9, 4], tag: 'bewegung' });
  // 1. Hecht-Lücke: Sprung, dann in der Luft den Aktionsknopf.
  strip('bew-dive-pad-0', 4, 'Hecht');
  const gapX0 = x;
  x += LABOR_DIVE_GAP;
  strip('bew-dive-pad-1', 6);
  // 2. Kantenblöcke über die ganze Breite: Sprung gegen die Wand, Kante wird gegriffen und hochgezogen.
  strip('bew-kante-pad-0', 4);
  LABOR_LEDGE_BLOCK_HEIGHTS.forEach((h, i) => {
    const from = strip(`bew-kante-boden-${i + 1}`, 3);
    blocks.push({
      id: `bew-kante-${h}`,
      label: `Kante ${h} m`.replace('.', ','),
      center: [from + 1.5, h / 2, 0],
      size: [3, h, W],
      color: BAR,
    });
    // Zwischen den Blöcken ist Platz: im ersten Zwischenraum steht seitlich ein Block mit Tag noLedge
    // (gleiche Höhe, aber hier greift die Figur keine Kante).
    const padFrom = strip(`bew-kante-pad-${i + 1}`, i === 0 ? 8 : 4);
    if (i === 0) {
      blocks.push({
        id: 'bew-kante-keine',
        label: 'Keine Kante',
        labelAt: [padFrom + 5.5, h + 0.7, 2.75],
        center: [padFrom + 5.5, h / 2, 2.75],
        size: [3, h, 2.5],
        color: WALL_NOJUMP_COLOR,
        wall: { noLedge: true },
      });
    }
  });
  // 3. Leiterturm: Leiter-Zone vor der linken Wand, nach oben steigen, oben auf den Turm hüpfen.
  const turmX = strip('bew-leiter-boden', 3);
  blocks.push({
    id: 'bew-leiter-turm',
    label: 'Leiter',
    labelAt: [turmX - 1.2, 2.2, 0],
    center: [turmX + 1.5, LABOR_TOWER_HEIGHT / 2, 0],
    size: [3, LABOR_TOWER_HEIGHT, W],
    color: STAIR,
  });
  sensors.push({
    id: 'ladder-turm',
    kind: 'ladder',
    position: [turmX - 0.4, LABOR_LADDER_ZONE_HEIGHT / 2, 0],
    half: [0.4, LABOR_LADDER_ZONE_HEIGHT / 2, 1.2],
    normal: [-1, 0, 0],
    tag: 'turm',
  });
  strip('bew-pad-end', 8);
  return { blocks, sensors, endX: x, gap: { x0: gapX0, x1: gapX0 + LABOR_DIVE_GAP } };
}

const MOVES = buildMoveSection(WALLS.endX);
/** Lücke des Hecht-Abschnitts (x von/bis). */
export const LABOR_DIVE_GAP_RANGE = MOVES.gap;

/* ---- Wasser und Luft (#1823) hinter dem Leiterturm ---- */

/** Becken: Länge (m) und Tiefe (m, Wasserspiegel auf Höhe 0, Beckenboden darunter). */
export const LABOR_POOL_LENGTH = 14;
export const LABOR_POOL_DEPTH = 2.4;
/** Gleiter-Lücke: Breite (m); mit Sprint-Sprung allein nicht zu überwinden, mit Gleiten (Taste im Sprung halten) schon. */
export const LABOR_GLIDE_GAP = 8;
/** Auftriebssäule: Grundfläche (m, x und z), Höhe der Zone (m) und Höhe der Plattform daneben (m). */
export const LABOR_FLY_SIZE: readonly [number, number] = [6, 8];
export const LABOR_FLY_ZONE_HEIGHT = 10;
export const LABOR_FLY_PERCH_HEIGHT = 6;

function buildWaterAirSection(startX: number): {
  blocks: LaborBlock[];
  sensors: WorldSensorSpec[];
  endX: number;
  pool: { x0: number; x1: number };
  glideGap: { x0: number; x1: number };
  flyX: { x0: number; x1: number };
} {
  const blocks: LaborBlock[] = [];
  const sensors: WorldSensorSpec[] = [];
  let x = startX;
  const W = LABOR_HALF_WIDTH * 2;
  const strip = (id: string, length: number, label?: string): number => {
    blocks.push({ id, ...(label ? { label } : {}), center: [x + length / 2, -0.5, 0], size: [length, 1, W], color: FLOOR });
    const from = x;
    x += length;
    return from;
  };
  strip('wl-pad-start', 8);
  sensors.push({ id: 'cp-wasser', kind: 'checkpoint', position: [x - 1.5, 0.9, 0], half: [0.8, 0.9, 4], tag: 'wasser' });
  // 1. Becken: zwei Ufer (Oberkante y = 0) und ein Beckenboden darunter. Der Spiegel liegt auf y = 0, die Kante des
  // Ufers ist greifbar (Hochziehen) oder mit einem Sprung an der Oberfläche zu erreichen.
  const bank = (id: string, x0: number, label?: string): void => {
    blocks.push({ id, ...(label ? { label } : {}), center: [x0 + 2, -1.5, 0], size: [4, 3, W], color: FLOOR });
  };
  bank('wl-ufer-links', x, 'Schwimmen und Tauchen');
  x += 4;
  const poolX0 = x;
  blocks.push({ id: 'wl-beckenboden', center: [x + LABOR_POOL_LENGTH / 2, -LABOR_POOL_DEPTH - 0.5, 0], size: [LABOR_POOL_LENGTH, 1, W], color: '#9fc7d6' });
  x += LABOR_POOL_LENGTH;
  bank('wl-ufer-rechts', x);
  x += 4;
  sensors.push({
    id: 'wasser-becken',
    kind: 'water',
    position: [poolX0 + LABOR_POOL_LENGTH / 2, -LABOR_POOL_DEPTH / 2, 0],
    half: [LABOR_POOL_LENGTH / 2, LABOR_POOL_DEPTH / 2, LABOR_HALF_WIDTH],
    tag: 'becken',
  });
  strip('wl-pad-1', 6);
  sensors.push({ id: 'cp-gleiter', kind: 'checkpoint', position: [x - 1.5, 0.9, 0], half: [0.8, 0.9, 4], tag: 'gleiter' });
  // 2. Gleiter-Lücke: die Gleit-Zone reicht über die Lücke und 2 m davor und dahinter, hoch genug für Sprung und Flug.
  strip('wl-gleit-pad-0', 4, 'Gleiter: Sprung, Taste halten');
  const gapX0 = x;
  x += LABOR_GLIDE_GAP;
  const gapX1 = x;
  strip('wl-gleit-pad-1', 6);
  sensors.push({
    id: 'gleiter-zone',
    kind: 'glide',
    position: [(gapX0 + gapX1) / 2, 4, 0],
    half: [LABOR_GLIDE_GAP / 2 + 2, 6, LABOR_HALF_WIDTH],
    tag: 'gleiter',
  });
  // 3. Auftriebssäule: Zone über dem Boden, daneben eine hohe Plattform; mit gehaltener Sprungtaste steigen, dann nach vorn.
  strip('wl-flug-pad-0', 4, 'Aufwind: Sprungtaste halten');
  const flyX0 = x;
  strip('wl-flug-boden', LABOR_FLY_SIZE[0]);
  const flyX1 = x;
  sensors.push({
    id: 'auftrieb-saeule',
    kind: 'fly',
    position: [(flyX0 + flyX1) / 2, LABOR_FLY_ZONE_HEIGHT / 2, 0],
    half: [LABOR_FLY_SIZE[0] / 2, LABOR_FLY_ZONE_HEIGHT / 2, LABOR_FLY_SIZE[1] / 2],
    tag: 'auftrieb',
  });
  // Die Plattform beginnt 1 m vor dem Ende der Zone: oben wird sie von der Säule aus erreicht, ohne hinaufzuspringen.
  blocks.push({
    id: 'wl-flug-plattform',
    label: `${LABOR_FLY_PERCH_HEIGHT} m`,
    center: [flyX1 + 2, LABOR_FLY_PERCH_HEIGHT / 2, 0],
    size: [6, LABOR_FLY_PERCH_HEIGHT, W],
    color: BAR,
  });
  strip('wl-flug-unter', 6);
  strip('wl-pad-end', 8);
  return { blocks, sensors, endX: x, pool: { x0: poolX0, x1: poolX0 + LABOR_POOL_LENGTH }, glideGap: { x0: gapX0, x1: gapX1 }, flyX: { x0: flyX0, x1: flyX1 } };
}

/* ---- Ducken, Doppelsprung und Hangeln (#1831) hinter Wasser und Luft ---- */

/** Kriech-Tunnel: Länge (m) und Höhe der Deckenunterseite über dem Boden (m); die stehende Figur ist 1,4 m, die geduckte 0,8 m hoch. */
export const LABOR_CRAWL_LENGTH = 7;
export const LABOR_CRAWL_CLEARANCE = 1;
/** Block für den Doppelsprung: Höhe (m); ein Sprung (≈ 1,8 m) samt Kante greifen (höchstens ≈ 3,1 m) reicht nicht, der Doppelsprung schon. Er steht auf der einen Hälfte, auf der anderen führt der Weg vorbei. */
export const LABOR_DOUBLEJUMP_HEIGHT = 3.3;
/** Kantenblock zum Hangeln: Höhe (m, greifbar wie die Kantenblöcke des Hecht-Abschnitts). */
export const LABOR_HANG_HEIGHT = 2.4;

function buildDuckSection(startX: number): {
  blocks: LaborBlock[];
  sensors: WorldSensorSpec[];
  endX: number;
  crawl: { x0: number; x1: number };
  doubleJumpBlockId: string;
  hangBlockId: string;
} {
  const blocks: LaborBlock[] = [];
  const sensors: WorldSensorSpec[] = [];
  let x = startX;
  const W = LABOR_HALF_WIDTH * 2;
  const strip = (id: string, length: number, label?: string): number => {
    blocks.push({ id, ...(label ? { label } : {}), center: [x + length / 2, -0.5, 0], size: [length, 1, W], color: FLOOR });
    const from = x;
    x += length;
    return from;
  };
  strip('dk-pad-start', 8);
  sensors.push({ id: 'cp-ducken', kind: 'checkpoint', position: [x - 1.5, 0.9, 0], half: [0.8, 0.9, 4], tag: 'ducken' });
  // 1. Kriech-Tunnel: niedrige Decke über dem ganzen Weg; geduckt (Taste halten) kommt man hindurch, im Sprint mit einer Rolle schneller.
  strip('dk-pad-0', 6, 'Ducken: Taste halten');
  const crawlX0 = x;
  strip('dk-tunnel-boden', LABOR_CRAWL_LENGTH);
  blocks.push({
    id: 'dk-tunnel-decke',
    label: 'Kriechen und Rolle',
    labelAt: [crawlX0 + LABOR_CRAWL_LENGTH / 2, LABOR_CRAWL_CLEARANCE + 1.2, 0],
    center: [crawlX0 + LABOR_CRAWL_LENGTH / 2, LABOR_CRAWL_CLEARANCE + 0.25, 0],
    size: [LABOR_CRAWL_LENGTH, 0.5, W],
    color: '#8d7a5c',
  });
  const crawlX1 = x;
  strip('dk-pad-1', 6);
  // 2. Doppelsprung-Block auf der einen Hälfte (z < 0); der Weg führt auf der anderen vorbei.
  strip('dk-pad-2', 4, 'Doppelsprung (Schalter oben)');
  const djX = x;
  strip('dk-dj-boden', 5);
  blocks.push({
    id: 'dk-doppelsprung-block',
    label: `${LABOR_DOUBLEJUMP_HEIGHT.toString().replace('.', ',')} m`,
    center: [djX + 2.5, LABOR_DOUBLEJUMP_HEIGHT / 2, -LABOR_HALF_WIDTH / 2],
    size: [2, LABOR_DOUBLEJUMP_HEIGHT, LABOR_HALF_WIDTH],
    color: BAR,
  });
  sensors.push({ id: 'cp-doppelsprung', kind: 'checkpoint', position: [djX + 2.5, LABOR_DOUBLEJUMP_HEIGHT + 0.9, -LABOR_HALF_WIDTH / 2], half: [0.8, 0.9, 1.5], tag: 'doppelsprung' });
  strip('dk-pad-3', 6);
  // 3. Kantenblock über die ganze Breite: greifen, an der Kante entlang hangeln, hochziehen.
  strip('dk-pad-4', 4, 'Hangeln: an der Kante seitlich');
  const hangX = x;
  blocks.push({
    id: 'dk-hang-block',
    label: `${LABOR_HANG_HEIGHT.toString().replace('.', ',')} m`,
    center: [hangX + 1.5, LABOR_HANG_HEIGHT / 2, 0],
    size: [3, LABOR_HANG_HEIGHT, W],
    color: BAR,
  });
  x += 3;
  sensors.push({ id: 'cp-hangeln', kind: 'checkpoint', position: [hangX + 1.5, LABOR_HANG_HEIGHT + 0.9, 0], half: [0.8, 0.9, 3], tag: 'hangeln' });
  strip('dk-pad-end', 8);
  return { blocks, sensors, endX: x, crawl: { x0: crawlX0, x1: crawlX1 }, doubleJumpBlockId: 'dk-doppelsprung-block', hangBlockId: 'dk-hang-block' };
}

/** Ende des gewerteten Laufs (Ziel); Wasser und Luft sowie Ducken, Doppelsprung und Hangeln liegen als Bonus dahinter und zählen nicht zur Zeitnahme. */
export const LABOR_RUN_END_X = MOVES.endX;
const WATERAIR = buildWaterAirSection(MOVES.endX);
const DUCK = buildDuckSection(WATERAIR.endX);
/** Becken (x von/bis), Gleiter-Lücke und Auftriebssäule des Abschnitts Wasser und Luft. */
export const LABOR_POOL_RANGE = WATERAIR.pool;
export const LABOR_GLIDE_GAP_RANGE = WATERAIR.glideGap;
export const LABOR_FLY_RANGE = WATERAIR.flyX;
/** Ende des Abschnitts Wasser und Luft (hinter dem Ziel); danach folgt der Abschnitt Ducken, Doppelsprung und Hangeln. */
export const LABOR_WATERAIR_END_X = WATERAIR.endX;
/** Kriech-Tunnel (x von/bis) sowie Kennungen des Doppelsprung-Blocks und des Hang-Blocks. */
export const LABOR_CRAWL_RANGE = DUCK.crawl;
export const LABOR_DOUBLEJUMP_BLOCK_ID = DUCK.doubleJumpBlockId;
export const LABOR_HANG_BLOCK_ID = DUCK.hangBlockId;
/** Ende des Parcours (hinter dem Ziel). */
export const LABOR_END_X = DUCK.endX;
/** Wasserbecken, Gleit- und Auftriebszonen (Sensoren) zum Einzeichnen. */
export const LABOR_WATER_ZONES: readonly WorldSensorSpec[] = WATERAIR.sensors.filter((s) => s.kind === 'water');
export const LABOR_AIR_ZONES: readonly WorldSensorSpec[] = WATERAIR.sensors.filter((s) => s.kind === 'glide' || s.kind === 'fly');
/** Leiter-Zonen (Sensoren der Art `ladder`) zum Einzeichnen. */
export const LABOR_LADDER_ZONES: readonly WorldSensorSpec[] = MOVES.sensors.filter((s) => s.kind === 'ladder');
/** Windzonen (Sensoren der Art `wind`) zum Einzeichnen. */
export const LABOR_WIND_ZONES: readonly WorldSensorSpec[] = SURFACES.sensors.filter((s) => s.kind === 'wind');

export const LABOR_BLOCKS: readonly LaborBlock[] = [
  floor('floor-main', -6, LABOR_GAP_START_X),
  ...LABOR_STEP_HEIGHTS.map(
    (h, i): LaborBlock => ({
      id: `step-${h}`,
      label: `${h} m`,
      center: [LABOR_STEP_X[i]!, h / 2, 0],
      size: [1.5, h, LABOR_HALF_WIDTH * 2],
      color: BAR,
    }),
  ),
  ...buildStairs(),
  plateauBetween('plateau-30', LABOR_RAMPS[0]!, LABOR_RAMPS[1]!),
  plateauBetween('plateau-50', LABOR_RAMPS[2]!, LABOR_RAMPS[3]!),
  ...GAPS.floors.slice(1),
  ...SURFACES.blocks,
  ...WALLS.blocks,
  ...MOVES.blocks,
  ...WATERAIR.blocks,
  ...DUCK.blocks,
];

/** Bewegte Plattform über der letzten Lücke (Hin- und Herfahrt, 10 m). */
export const LABOR_PLATFORMS: readonly WorldPlatformSpec[] = [
  {
    id: 'plat-labor',
    size: [3, 0.4, 3.2],
    start: [LABOR_GAP_END_X + 1.6, -0.2, 0],
    end: [LABOR_GAP_END_X + 8.4, -0.2, 0],
    speed: 1.6,
    pauseSec: 0.6,
    phase: 0,
  },
];

export const LABOR_SENSORS: readonly WorldSensorSpec[] = [
  { id: 'cp-start', kind: 'checkpoint', position: [0, 0.9, 0], half: [1, 0.9, 4], tag: 'start' },
  { id: 'cp-treppe', kind: 'checkpoint', position: [22.5, 0.9, 0], half: [0.8, 0.9, 4], tag: 'treppe' },
  { id: 'cp-schraegen', kind: 'checkpoint', position: [36, 0.9, 0], half: [0.8, 0.9, 4], tag: 'schraegen' },
  { id: 'cp-luecken', kind: 'checkpoint', position: [LABOR_GAP_START_X - 2, 0.9, 0], half: [0.8, 0.9, 4], tag: 'luecken' },
  ...SURFACES.sensors,
  ...WALLS.sensors,
  ...MOVES.sensors,
  ...WATERAIR.sensors,
  ...DUCK.sensors,
  { id: 'goal-labor', kind: 'goal', position: [LABOR_RUN_END_X - 2, 1.2, 0], half: [1.2, 1.2, 3], tag: 'ziel' },
  { id: 'hazard-void', kind: 'hazard', position: [LABOR_END_X / 2, -6, 0], half: [LABOR_END_X, 1.5, 40], tag: 'tief' },
];

/** Keilnetz einer Rampe (geschlossen, für Rapier-TriMesh und Darstellung). */
export function buildLaborRampTrimesh(ramp: LaborRamp): { vertices: Float32Array; indices: Uint32Array } {
  const { x0, x1, y0, y1 } = ramp;
  const yBase = -0.5;
  const zMin = -LABOR_HALF_WIDTH;
  const zMax = LABOR_HALF_WIDTH;
  const vertices = new Float32Array([
    x0, yBase, zMin, x1, yBase, zMin, x1, y1, zMin, x0, y0, zMin,
    x0, yBase, zMax, x1, yBase, zMax, x1, y1, zMax, x0, y0, zMax,
  ]);
  // Gegen den Uhrzeigersinn von außen gesehen (wie die Rampe der Spielwiese).
  const indices = new Uint32Array([
    3, 7, 6, 3, 6, 2, 0, 1, 2, 0, 2, 3, 5, 4, 7, 5, 7, 6, 4, 0, 3, 4, 3, 7, 1, 5, 6, 1, 6, 2, 4, 5, 1, 4, 1, 0,
  ]);
  return { vertices, indices };
}

/** Neigung einer Rampe in Grad (zur Anzeige und für Tests). */
export function laborRampAngleDeg(ramp: LaborRamp): number {
  return (Math.atan2(Math.abs(ramp.y1 - ramp.y0), ramp.x1 - ramp.x0) * 180) / Math.PI;
}

export function buildLaborStaticColliders(): WorldStaticColliderSpec[] {
  return [
    ...LABOR_BLOCKS.map(
      (b): WorldStaticColliderSpec => ({
        kind: 'cuboid',
        id: b.id,
        position: [b.center[0], b.center[1], b.center[2]],
        half: [b.size[0] / 2, b.size[1] / 2, b.size[2] / 2],
        ...(b.surface ? { surface: b.surface } : {}),
        ...(b.wall ? { wall: b.wall } : {}),
      }),
    ),
    ...LABOR_RAMPS.map((r): WorldStaticColliderSpec => ({ kind: 'trimesh', id: r.id, ...buildLaborRampTrimesh(r) })),
  ];
}

/** Messwerte des letzten Sprungs. */
export interface JumpReading {
  /** Höhe über dem Absprungpunkt in Metern. */
  height: number;
  /** Strecke zwischen Absprung und Landung (waagerecht) in Metern. */
  distance: number;
}

/**
 * Misst Sprünge aus dem Verlauf von Bodenkontakt und Position (reine Logik, ohne Rapier):
 * Absprung = Übergang Boden -> Luft, Landung = Übergang Luft -> Boden.
 */
export class JumpMeter {
  last: JumpReading | null = null;
  private airborne = false;
  /** Letzter Standpunkt am Boden = Absprungpunkt. */
  private from: Vec3 = [0, 0, 0];
  private peak = 0;

  update(grounded: boolean, pos: Vec3): JumpReading | null {
    if (grounded && !this.airborne) {
      this.from = [pos[0], pos[1], pos[2]];
    } else if (!grounded && !this.airborne) {
      this.airborne = true;
      this.peak = pos[1];
    } else if (!grounded) {
      this.peak = Math.max(this.peak, pos[1]);
    } else if (grounded && this.airborne) {
      this.airborne = false;
      const start = this.from;
      this.from = [pos[0], pos[1], pos[2]];
      const reading = {
        height: Math.max(0, this.peak - start[1]),
        distance: Math.hypot(pos[0] - start[0], pos[2] - start[2]),
      };
      // Kleine Hüpfer (Kante, Treppe) zählen nicht als Sprung.
      if (reading.height >= 0.15 || reading.distance >= 0.6) this.last = reading;
    }
    return this.last;
  }

  reset(): void {
    this.last = null;
    this.airborne = false;
    this.peak = 0;
    this.from = [0, 0, 0];
  }
}
