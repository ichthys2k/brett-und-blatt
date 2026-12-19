/*
 * Daten und Zeitfunktionen des Hindernisrennens „Rumpelpfad“ unter `#/rumpelpfad[/<code>]`:
 * ein Testlevel mit vielen verschiedenen Hindernissen für bis zu 64 Läufer gleichzeitig.
 * Frei von three.js, React und Rapier, damit alles ohne WebGL testbar ist.
 *
 * Der Weg läuft entlang +X über 16 m breiten Boden (Oberkante y = 0); jenseits ist Leere (Sensor „tief“ setzt zum
 * letzten Rastplatz zurück, ohne Schaden). Hindernisse sind Funktionen der gemeinsamen Serverzeit (Drehbalken,
 * Klopfer, Bröckelfelder, Plattformen); nur der Treffer wird lokal geprüft und wirkt als Stoß (kein Schaden).
 *
 * Abschnitte: Start mit Gatter und 64 Startplätzen, Wippelbalken (Drehbalken), Bröckelfeld (verschwindende Platten),
 * Klopfergasse (Klopfer zwischen Geländern), Eis-Slalom und Rückwärtsband mit Hürden, Trampolin und fahrende
 * Plattformen über der Leere, Rampe mit Gegenwind-Deck samt Drehbalken, Dreh-Finale und Zielbogen.
 */
import {
  ICE_FRICTION,
  type SurfaceProps,
  type WorldPlatformSpec,
  type WorldSensorSpec,
  type WorldStaticColliderSpec,
} from '@brett-und-blatt/physik3d/character';
import { phaseAt, rotatingBarAngle, squareWave } from '@brett-und-blatt/physik3d/time';
import type { Vec3 } from '@brett-und-blatt/welt3d/light';

export const RUMPEL_WORLD_ID = 'rumpelpfad';
/** So viele Läufer passen auf die Startfläche (Raumgrenze der Welt-Räume). */
export const RUMPEL_MAX_PLAYERS = 64;
/** Halbe Breite (Z) von Boden und Hindernissen. */
export const RUMPEL_HALF_WIDTH = 8;
const W = RUMPEL_HALF_WIDTH * 2;

export interface RumpelBlock {
  id: string;
  center: Vec3;
  size: Vec3;
  color: string;
  surface?: SurfaceProps;
  /** Beschriftung als Schild über dem Block (leer = ohne Schild). */
  label?: string;
  labelAt?: Vec3;
  /** Nicht in den festen Aufbau einmischen (eigene Zeichnung, z. B. Bröckelplatten, Gatter). */
  dynamic?: boolean;
}

export interface RumpelRamp {
  id: string;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  color: string;
}

/** Drehbalken um eine Säule; Oberkante `bottom + height`. */
export interface Sweeper {
  id: string;
  x: number;
  z: number;
  bottom: number;
  height: number;
  /** Gesamtlänge (m) und Dicke (m). */
  length: number;
  thickness: number;
  periodMs: number;
  offsetMs: number;
  dir: 1 | -1;
  color: string;
}

/** Klopfer: ein Block, der sinusförmig quer (Z) über die Gasse fährt. */
export interface Piston {
  id: string;
  x: number;
  y: number;
  z0: number;
  half: Vec3;
  amplitude: number;
  periodMs: number;
  offsetMs: number;
  color: string;
}

/** Bröckelplatte: im Takt fest, kurz vor dem Verschwinden warnend, dann weg. */
export interface Tile {
  id: string;
  center: Vec3;
  size: Vec3;
  row: number;
  periodMs: number;
  offsetMs: number;
  duty: number;
}

export type TileState = 'solid' | 'warn' | 'gone';

/** Takt der Rundenphasen (alles Funktionen der Serverzeit, kein Host nötig). */
export const COUNTDOWN_MS = 12_000;
export const RACE_MS = 150_000;
export const RESULTS_MS = 12_000;
export const ROUND_MS = COUNTDOWN_MS + RACE_MS + RESULTS_MS;

export type RoundPhase = 'countdown' | 'race' | 'results';

export interface RoundInfo {
  round: number;
  phase: RoundPhase;
  /** Zeit seit Beginn der Phase und bis zu ihrem Ende. */
  phaseMs: number;
  remainingMs: number;
  /** Rennzeit seit dem Öffnen des Gatters (0 in der Vorlaufphase). */
  raceMs: number;
}

/** Rundenphase zur (Server-)Zeit; `originMs` verschiebt den Rundenbeginn (Einzelspiel: Zeitpunkt des Betretens). */
export function roundAt(serverMs: number, originMs = 0): RoundInfo {
  const t = Number.isFinite(serverMs) ? serverMs - originMs : 0;
  const round = Math.floor(t / ROUND_MS);
  const inRound = t - round * ROUND_MS;
  if (inRound < COUNTDOWN_MS) {
    return { round, phase: 'countdown', phaseMs: inRound, remainingMs: COUNTDOWN_MS - inRound, raceMs: 0 };
  }
  if (inRound < COUNTDOWN_MS + RACE_MS) {
    const raceMs = inRound - COUNTDOWN_MS;
    return { round, phase: 'race', phaseMs: raceMs, remainingMs: RACE_MS - raceMs, raceMs };
  }
  const phaseMs = inRound - COUNTDOWN_MS - RACE_MS;
  return { round, phase: 'results', phaseMs, remainingMs: RESULTS_MS - phaseMs, raceMs: RACE_MS };
}

/* ---- Startfläche: 64 Plätze ---- */

export const RUMPEL_START_COLUMNS = 8;
export const RUMPEL_GATE_X = 3;
const SLOT_ROW_PITCH = 1.7;
const SLOT_COL_PITCH = 2;

/** Startplatz `index` (0 bis 63): Reihe 0 steht am Gatter. Mehr als 64 teilen sich die Plätze reihum. */
export function startSlot(index: number): Vec3 {
  const i = ((Math.trunc(index) % RUMPEL_MAX_PLAYERS) + RUMPEL_MAX_PLAYERS) % RUMPEL_MAX_PLAYERS;
  const row = Math.floor(i / RUMPEL_START_COLUMNS);
  const col = i % RUMPEL_START_COLUMNS;
  return [-1.8 - row * SLOT_ROW_PITCH, 0.08, -((RUMPEL_START_COLUMNS - 1) * SLOT_COL_PITCH) / 2 + col * SLOT_COL_PITCH];
}

/** Platz einer Figur: Rang ihrer Kennung unter allen (sortierten) Kennungen; Unbekannte bekommen einen Platz am Rand. */
export function slotIndexFor(memberIds: readonly string[], myId: string | null): number {
  if (!myId) return 3;
  const ids = [...new Set([...memberIds, myId])].sort();
  return ids.indexOf(myId) % RUMPEL_MAX_PLAYERS;
}

export const RUMPEL_SPAWN: Vec3 = startSlot(3);

/* ---- Aufbau ---- */

const FLOOR = '#d7c5a5';
const PAD = '#c9b48f';
const WOOD = '#b78b56';
const RAIL = '#8f6239';
const GATE = '#d9694a';

interface Builder {
  blocks: RumpelBlock[];
  sensors: WorldSensorSpec[];
  sweepers: Sweeper[];
  pistons: Piston[];
  tiles: Tile[];
  platforms: WorldPlatformSpec[];
  ramps: RumpelRamp[];
  windZones: WorldSensorSpec[];
}

const b: Builder = { blocks: [], sensors: [], sweepers: [], pistons: [], tiles: [], platforms: [], ramps: [], windZones: [] };

function floor(id: string, x0: number, x1: number, opts: { y?: number; color?: string; surface?: SurfaceProps; label?: string } = {}): void {
  const top = opts.y ?? 0;
  const thick = top + 0.5;
  b.blocks.push({
    id,
    center: [(x0 + x1) / 2, top - thick / 2, 0],
    size: [x1 - x0, thick, W],
    color: opts.color ?? FLOOR,
    ...(opts.surface ? { surface: opts.surface } : {}),
    ...(opts.label ? { label: opts.label } : {}),
  });
}

function rails(id: string, x0: number, x1: number, y = 0): void {
  for (const side of [-1, 1] as const) {
    b.blocks.push({
      id: `${id}-${side < 0 ? 'l' : 'r'}`,
      center: [(x0 + x1) / 2, y + 0.7, side * (RUMPEL_HALF_WIDTH + 0.25)],
      size: [x1 - x0, 1.4, 0.5],
      color: RAIL,
    });
  }
}

function checkpoint(id: string, x: number, y = 0): void {
  b.sensors.push({ id: `cp-${id}`, kind: 'checkpoint', position: [x, y + 0.9, 0], half: [0.8, 0.9, RUMPEL_HALF_WIDTH], tag: id });
}

function sweeper(id: string, x: number, bottom: number, periodMs: number, offsetMs: number, dir: 1 | -1, length = 13): void {
  b.sweepers.push({ id, x, z: 0, bottom, height: 0.7, length, thickness: 0.5, periodMs, offsetMs, dir, color: '#e0a23a' });
  // Säule als fester Block: nur sie, nicht der Balken, ist ein Hindernis der Physik.
  b.blocks.push({ id: `pillar-${id}`, center: [x, bottom + 0.65, 0], size: [0.9, 1.3, 0.9], color: '#8f6239' });
}

/* S0 Start */
floor('start-floor', -16, 6, { color: PAD, label: 'Start' });
b.blocks.push({ id: 'start-back', center: [-16.3, 1, 0], size: [0.6, 2, W + 1], color: RAIL });
rails('start-rail', -16, 6);
b.blocks.push({ id: 'gate-start', center: [RUMPEL_GATE_X, 1.6, 0], size: [0.6, 3.2, W], color: GATE, dynamic: true });
b.sensors.push({ id: 'cp-start', kind: 'checkpoint', position: [-4, 0.9, 0], half: [0.8, 0.9, RUMPEL_HALF_WIDTH], tag: 'start' });

/* S1 Wippelbalken: Drehbalken über niedrigem Boden, überspringen */
floor('wip-floor', 6, 42, { label: 'Wippelbalken' });
sweeper('wip-1', 16, 0, 4200, 0, 1);
sweeper('wip-2', 26, 0, 3600, 900, -1);
sweeper('wip-3', 35, 0, 3000, 400, 1);
checkpoint('wip', 40);

/* S2 Bröckelfeld: Platten über der Leere */
export const TILE_ROWS = 6;
export const TILE_COLS = 5;
export const TILE_PERIOD_MS = 5200;
export const TILE_DUTY = 0.62;
/** Vorwarnzeit (ms) vor dem Verschwinden. */
export const TILE_WARN_MS = 700;
const TILE_X0 = 46;
const TILE_PITCH = 3.3;
floor('brk-in', 42, 46, { label: 'Bröckelfeld' });
for (let r = 0; r < TILE_ROWS; r += 1) {
  for (let c = 0; c < TILE_COLS; c += 1) {
    // Die fünf Platten einer Reihe laufen gleichmäßig versetzt: immer mindestens drei von fünf stehen.
    const slot = (c * 2 + r * 3) % TILE_COLS;
    b.tiles.push({
      id: `tile-${r}-${c}`,
      center: [TILE_X0 + 0.25 + 1.4 + r * TILE_PITCH, -0.2, -6.4 + c * 3.2],
      size: [2.8, 0.4, 2.8],
      row: r,
      periodMs: TILE_PERIOD_MS,
      offsetMs: slot * (TILE_PERIOD_MS / TILE_COLS),
      duty: TILE_DUTY,
    });
  }
}
const TILE_END_X = TILE_X0 + TILE_ROWS * TILE_PITCH;
floor('brk-out', TILE_END_X, TILE_END_X + 5);
checkpoint('brk', TILE_END_X + 3);

/* S3 Klopfergasse: Klopfer fahren quer, Geländer halten Läufer auf dem Weg */
const GASSE_X0 = TILE_END_X + 5;
const GASSE_X1 = GASSE_X0 + 26;
floor('klo-floor', GASSE_X0, GASSE_X1, { label: 'Klopfergasse' });
rails('klo-rail', GASSE_X0, GASSE_X1);
[7, 14, 21].forEach((dx, i) => {
  b.pistons.push({
    id: `klopfer-${i + 1}`,
    x: GASSE_X0 + dx,
    y: 0.8,
    z0: 0,
    half: [1.2, 0.8, 1.2],
    amplitude: 5.4,
    periodMs: [3000, 3400, 3800][i]!,
    offsetMs: [0, 1000, 2000][i]!,
    color: '#d9694a',
  });
});
checkpoint('klo', GASSE_X1 - 2);

/* S4 Eis-Slalom und Rückwärtsband mit Hürden */
let x = GASSE_X1;
floor('eis-in', x, x + 4);
x += 4;
const iceX = x;
floor('eis', x, x + 12, { color: '#bfe6f2', surface: { friction: ICE_FRICTION }, label: 'Eis' });
x += 12;
[
  [3, -3],
  [6, 3],
  [9, -2],
].forEach(([dx, z], i) => {
  b.blocks.push({ id: `eis-pfeiler-${i + 1}`, center: [iceX + dx!, 0.9, z!], size: [1.1, 1.8, 1.1], color: '#8fb7c9' });
});
floor('band-in', x, x + 4);
x += 4;
const bandX = x;
floor('band', x, x + 14, { color: '#8b7c99', surface: { conveyor: [-3, 0] }, label: 'Band ←' });
x += 14;
[bandX + 4, bandX + 10].forEach((hx, i) => {
  b.blocks.push({ id: `huerde-${i + 1}`, center: [hx, 0.275, 0], size: [0.5, 0.55, W], color: '#e0a23a' });
});
floor('band-out', x, x + 4);
checkpoint('band', x + 2);
x += 4;

/* S5 Trampolin und fahrende Plattformen über der Leere */
floor('trampolin', x, x + 4, { color: '#e0558a', surface: { bounce: 14 }, label: 'Trampolin' });
x += 4;
export const PLATFORM_GAP_X0 = x;
export const PLATFORM_GAP = 16;
[-5, 0, 5].forEach((z, i) => {
  b.platforms.push({
    id: `plat-${i + 1}`,
    size: [3.4, 0.4, 3.4],
    start: [PLATFORM_GAP_X0 + 2.2, -0.2, z],
    end: [PLATFORM_GAP_X0 + PLATFORM_GAP - 2.2, -0.2, z],
    speed: 2.6,
    pauseSec: 0.5,
    phase: i * 0.33,
  });
});
x += PLATFORM_GAP;
floor('plat-out', x, x + 6);
checkpoint('plat', x + 3);
x += 6;

/* S6 Rampe, Deck mit Gegenwind und Drehbalken */
const RAMP_RISE = 4;
const RAMP_ANGLE_DEG = 25;
const RAMP_LEN = RAMP_RISE / Math.tan((RAMP_ANGLE_DEG * Math.PI) / 180);
floor('rampe-in', x, x + 6, { label: 'Rampe' });
x += 6;
b.ramps.push({ id: 'rampe', x0: x, x1: x + RAMP_LEN, y0: 0, y1: RAMP_RISE, color: WOOD });
x += RAMP_LEN;
export const DECK_X0 = x;
export const DECK_LENGTH = 30;
floor('deck', x, x + DECK_LENGTH, { y: RAMP_RISE, color: '#c4aa82', label: 'Gegenwind' });
b.sensors.push({
  id: 'wind-deck',
  kind: 'wind',
  position: [x + DECK_LENGTH / 2, RAMP_RISE + 1.5, 0],
  half: [DECK_LENGTH / 2, 1.5, RUMPEL_HALF_WIDTH],
  wind: [-14, 0, 0],
  tag: 'gegenwind',
});
b.windZones.push(b.sensors[b.sensors.length - 1]!);
checkpoint('deck', x + 2, RAMP_RISE);
sweeper('deck-1', x + 11, RAMP_RISE, 3300, 0, -1);
sweeper('deck-2', x + 21, RAMP_RISE, 2900, 1200, 1);
x += DECK_LENGTH;

/* S7 Dreh-Finale und Zielbogen */
export const FINALE_X0 = x;
floor('finale', x, x + 30, { label: 'Finale' });
sweeper('fin-1', x + 7, 0, 2200, 0, 1, 14);
sweeper('fin-2', x + 12, 0, 2600, 700, -1, 14);
sweeper('fin-3', x + 17, 0, 3000, 1500, 1, 14);
checkpoint('fin', x + 3);
export const RUMPEL_GOAL_X = x + 25;
b.sensors.push({ id: 'goal-rumpel', kind: 'goal', position: [RUMPEL_GOAL_X, 1.4, 0], half: [0.8, 1.4, RUMPEL_HALF_WIDTH], tag: 'ziel' });
export const RUMPEL_END_X = x + 30;
b.blocks.push({ id: 'end-wall', center: [RUMPEL_END_X + 0.3, 1.5, 0], size: [0.6, 3, W + 1], color: RAIL });
rails('fin-rail', x, RUMPEL_END_X);

b.sensors.push({
  id: 'hazard-void',
  kind: 'hazard',
  position: [(RUMPEL_END_X - 20) / 2, -6, 0],
  half: [(RUMPEL_END_X + 40) / 2, 1.5, 40],
  tag: 'tief',
});

export const RUMPEL_BLOCKS: readonly RumpelBlock[] = b.blocks;
export const RUMPEL_SENSORS: readonly WorldSensorSpec[] = b.sensors;
export const RUMPEL_SWEEPERS: readonly Sweeper[] = b.sweepers;
export const RUMPEL_PISTONS: readonly Piston[] = b.pistons;
export const RUMPEL_TILES: readonly Tile[] = b.tiles;
export const RUMPEL_PLATFORMS: readonly WorldPlatformSpec[] = b.platforms;
export const RUMPEL_RAMPS: readonly RumpelRamp[] = b.ramps;
export const RUMPEL_WIND_ZONES: readonly WorldSensorSpec[] = b.windZones;
export const RUMPEL_CHECKPOINTS: readonly WorldSensorSpec[] = b.sensors.filter((s) => s.kind === 'checkpoint');
/** Grenzen der Strecke (Bühne und Physik). */
export const RUMPEL_BOUNDS = { minX: -24, maxX: RUMPEL_END_X + 10, minY: -14, maxY: 40, minZ: -24, maxZ: 24 } as const;

/** Höhe des Bodens in Wegmitte bei `x` (für Geister und Kamera); Leere zählt als 0. */
export function courseHeightAt(px: number): number {
  const ramp = RUMPEL_RAMPS[0]!;
  if (px >= DECK_X0 && px <= DECK_X0 + DECK_LENGTH) return RAMP_RISE;
  if (px >= ramp.x0 && px < ramp.x1) return ramp.y0 + ((px - ramp.x0) / (ramp.x1 - ramp.x0)) * (ramp.y1 - ramp.y0);
  return 0;
}

/** Keilnetz einer Rampe (geschlossen, für Rapier-TriMesh und Darstellung). */
export function buildRumpelRampTrimesh(ramp: RumpelRamp): { vertices: Float32Array; indices: Uint32Array } {
  const { x0, x1, y0, y1 } = ramp;
  const yBase = -0.5;
  const zMin = -RUMPEL_HALF_WIDTH;
  const zMax = RUMPEL_HALF_WIDTH;
  const vertices = new Float32Array([
    x0, yBase, zMin, x1, yBase, zMin, x1, y1, zMin, x0, y0, zMin,
    x0, yBase, zMax, x1, yBase, zMax, x1, y1, zMax, x0, y0, zMax,
  ]);
  const indices = new Uint32Array([
    3, 7, 6, 3, 6, 2, 0, 1, 2, 0, 2, 3, 5, 4, 7, 5, 7, 6, 4, 0, 3, 4, 3, 7, 1, 5, 6, 1, 6, 2, 4, 5, 1, 4, 1, 0,
  ]);
  return { vertices, indices };
}

/** Feste Collider: alle Blöcke, die Platten (an-/ausschaltbar über `disabledColliderIds`) und die Rampe. */
export function buildRumpelStaticColliders(): WorldStaticColliderSpec[] {
  return [
    ...RUMPEL_BLOCKS.map(
      (blk): WorldStaticColliderSpec => ({
        kind: 'cuboid',
        id: blk.id,
        position: [blk.center[0], blk.center[1], blk.center[2]],
        half: [blk.size[0] / 2, blk.size[1] / 2, blk.size[2] / 2],
        ...(blk.surface ? { surface: blk.surface } : {}),
      }),
    ),
    ...RUMPEL_TILES.map(
      (t): WorldStaticColliderSpec => ({
        kind: 'cuboid',
        id: t.id,
        position: [t.center[0], t.center[1], t.center[2]],
        half: [t.size[0] / 2, t.size[1] / 2, t.size[2] / 2],
      }),
    ),
    ...RUMPEL_RAMPS.map((r): WorldStaticColliderSpec => ({ kind: 'trimesh', id: r.id, ...buildRumpelRampTrimesh(r) })),
  ];
}

/* ---- Zeitfunktionen der Hindernisse ---- */

/** Stoßrichtung (waagerecht, normiert) und -stärke eines Treffers. */
export interface ObstacleHit {
  dir: [number, number];
  strength: number;
  by: string;
}

export const SWEEPER_PUSH_STRENGTH = 7;
export const PISTON_PUSH_STRENGTH = 7;
/** Körperradius und -höhe einer Figur für die Trefferprüfung. */
const BODY_RADIUS = 0.3;
const BODY_HEIGHT = 1.4;

/** Winkel (rad) des Drehbalkens zur Serverzeit. */
export function sweeperAngle(sw: Pick<Sweeper, 'periodMs' | 'offsetMs' | 'dir'>, serverMs: number): number {
  return sw.dir * rotatingBarAngle(serverMs, sw.periodMs, sw.offsetMs);
}

/** Trifft der Drehbalken eine Figur bei `pos` (Fußpunkt)? Stoß in Laufrichtung des Balkens; Kinderregel: kein Schaden. */
export function sweeperHit(sw: Sweeper, serverMs: number, pos: Vec3): ObstacleHit | null {
  if (pos[1] >= sw.bottom + sw.height || pos[1] + BODY_HEIGHT <= sw.bottom) return null;
  const a = sweeperAngle(sw, serverMs);
  const ux = Math.cos(a);
  const uz = Math.sin(a);
  const rx = pos[0] - sw.x;
  const rz = pos[2] - sw.z;
  const along = rx * ux + rz * uz;
  const half = sw.length / 2;
  const clamped = Math.max(-half, Math.min(half, along));
  const dx = rx - ux * clamped;
  const dz = rz - uz * clamped;
  if (Math.hypot(dx, dz) > sw.thickness / 2 + BODY_RADIUS) return null;
  // Tangente der Drehung: senkrecht zum Balken, in Drehrichtung.
  const dirX = -Math.sin(a) * sw.dir;
  const dirZ = Math.cos(a) * sw.dir;
  const len = Math.hypot(dirX, dirZ) || 1;
  return { dir: [dirX / len, dirZ / len], strength: SWEEPER_PUSH_STRENGTH, by: sw.id };
}

/** Lage (Mitte, Z) des Klopfers zur Serverzeit. */
export function pistonZ(p: Pick<Piston, 'z0' | 'amplitude' | 'periodMs' | 'offsetMs'>, serverMs: number): number {
  return p.z0 + p.amplitude * Math.sin(phaseAt(serverMs, p.periodMs, p.offsetMs) * Math.PI * 2);
}

/** Bewegungsrichtung (+1 / -1) des Klopfers in Z. */
export function pistonDirection(p: Pick<Piston, 'periodMs' | 'offsetMs'>, serverMs: number): 1 | -1 {
  return Math.cos(phaseAt(serverMs, p.periodMs, p.offsetMs) * Math.PI * 2) >= 0 ? 1 : -1;
}

/** Trifft der Klopfer eine Figur? Stoß in Fahrtrichtung. */
export function pistonHit(p: Piston, serverMs: number, pos: Vec3): ObstacleHit | null {
  const z = pistonZ(p, serverMs);
  const inX = Math.abs(pos[0] - p.x) <= p.half[0] + BODY_RADIUS;
  const inZ = Math.abs(pos[2] - z) <= p.half[2] + BODY_RADIUS;
  const inY = pos[1] < p.y + p.half[1] && pos[1] + BODY_HEIGHT > p.y - p.half[1];
  if (!inX || !inZ || !inY) return null;
  return { dir: [0, pistonDirection(p, serverMs)], strength: PISTON_PUSH_STRENGTH, by: p.id };
}

/** Zustand einer Bröckelplatte: fest, kurz vor dem Verschwinden „warn“, dann „gone“. */
export function tileState(t: Pick<Tile, 'periodMs' | 'offsetMs' | 'duty'>, serverMs: number): TileState {
  if (!squareWave(serverMs, t.periodMs, t.offsetMs, t.duty)) return 'gone';
  const left = t.duty * t.periodMs - phaseAt(serverMs, t.periodMs, t.offsetMs) * t.periodMs;
  return left <= TILE_WARN_MS ? 'warn' : 'solid';
}

/** Kennungen aller Platten, die gerade fehlen. */
export function goneTileIds(serverMs: number): string[] {
  return RUMPEL_TILES.filter((t) => tileState(t, serverMs) === 'gone').map((t) => t.id);
}

/* ---- Zielzeiten der Runde (G3 #1968: nur für die Teamsumme, keine Rangliste in der Oberfläche) ---- */

export interface RumpelFinish {
  by: string;
  ms: number;
}

/** Zielzeiten einer Runde je Läufer (intern nach Zeit geordnet, die Oberfläche zeigt sie nie als Rangfolge); die erste gemeldete Zeit eines Läufers gilt. */
export interface RumpelBoard {
  round: number;
  finishes: RumpelFinish[];
}

export function createBoard(round: number): RumpelBoard {
  return { round, finishes: [] };
}

/** Trägt eine Zielzeit ein; `true`, wenn sich etwas änderte. Ungültiges oder Doppeltes wird verworfen. */
export function addFinish(board: RumpelBoard, finish: RumpelFinish): boolean {
  if (!finish.by || !Number.isFinite(finish.ms) || finish.ms < 0 || finish.ms > RACE_MS) return false;
  if (board.finishes.some((f) => f.by === finish.by)) return false;
  board.finishes.push({ by: finish.by, ms: Math.round(finish.ms) });
  board.finishes.sort((p, q) => p.ms - q.ms || p.by.localeCompare(q.by));
  return true;
}

/** Platz (1 = Sieger) oder `null`, wenn der Läufer noch nicht im Ziel ist. */
export function placeOf(board: RumpelBoard, id: string): number | null {
  const i = board.finishes.findIndex((f) => f.by === id);
  return i < 0 ? null : i + 1;
}

/* ---- Netz-Ereignisse und -Stand ---- */

export type RumpelEvent = { type: 'finish'; by: string; ms: number; round: number };

export interface RumpelSnapshot {
  round: number;
  finishes: RumpelFinish[];
  rev: number;
}

const isId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 40;

export function isValidRumpelEvent(event: unknown): event is RumpelEvent {
  if (!event || typeof event !== 'object' || Array.isArray(event)) return false;
  const ev = event as Record<string, unknown>;
  return (
    ev.type === 'finish' &&
    isId(ev.by) &&
    typeof ev.ms === 'number' &&
    Number.isFinite(ev.ms) &&
    ev.ms >= 0 &&
    ev.ms <= RACE_MS &&
    typeof ev.round === 'number' &&
    Number.isInteger(ev.round)
  );
}

export function isValidRumpelSnapshot(snapshot: unknown): snapshot is RumpelSnapshot {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) return false;
  const snap = snapshot as Record<string, unknown>;
  if (typeof snap.round !== 'number' || !Number.isInteger(snap.round)) return false;
  if (typeof snap.rev !== 'number' || !Number.isInteger(snap.rev) || snap.rev < 0) return false;
  if (!Array.isArray(snap.finishes) || snap.finishes.length > RUMPEL_MAX_PLAYERS * 2) return false;
  return snap.finishes.every(
    (f) =>
      f &&
      typeof f === 'object' &&
      isId((f as Record<string, unknown>).by) &&
      typeof (f as Record<string, unknown>).ms === 'number' &&
      Number.isFinite((f as Record<string, number>).ms) &&
      (f as Record<string, number>).ms >= 0 &&
      (f as Record<string, number>).ms <= RACE_MS,
  );
}

/** Übernimmt ein Ereignis in die Zielzeiten der laufenden Runde (Ereignisse anderer Runden werden ignoriert). */
export function applyRumpelEvent(board: RumpelBoard, event: RumpelEvent): boolean {
  if (event.round !== board.round) return false;
  return addFinish(board, { by: event.by, ms: event.ms });
}

/** Übernimmt den Stand eines Mitspielers (Beitritt mitten in der Runde); nur dieselbe Runde, nur Neues. */
export function mergeRumpelSnapshot(board: RumpelBoard, snapshot: RumpelSnapshot): boolean {
  if (snapshot.round !== board.round) return false;
  let changed = false;
  for (const f of snapshot.finishes) changed = addFinish(board, f) || changed;
  return changed;
}

/* ---- Testmenge: Geister, die den Weg ablaufen (nur zum Ausprobieren der 64 Läufer) ---- */

export interface CrowdPose {
  pos: Vec3;
  vel: Vec3;
  yaw: number;
  grounded: boolean;
}

/** Tempo (m/s) des Geists `i`: 4 bis 8,4, damit sich das Feld auseinanderzieht. */
function crowdSpeed(i: number): number {
  return 4 + (i % 12) * 0.4;
}

/**
 * Lage des Testgeists `i` in `raceMs` Millisekunden Rennzeit (0 vor dem Start): läuft die Wegmitte mit leichtem
 * Schlangenlinien-Versatz ab; ignoriert alle Hindernisse (Geist), bleibt im Ziel stehen.
 */
export function crowdPose(i: number, raceMs: number): CrowdPose {
  const slot = startSlot(i);
  const speed = crowdSpeed(i);
  const t = Math.max(0, raceMs) / 1000;
  const goalX = RUMPEL_GOAL_X - 2 - (i % 8) * 0.6;
  const px = Math.min(goalX, slot[0] + speed * t);
  const running = t > 0 && px < goalX;
  const sway = running ? Math.sin(t * 0.9 + i) * 2.2 : 0;
  const z = Math.max(-7, Math.min(7, slot[2] * (1 - Math.min(1, t / 6)) + sway));
  const y = running || t > 0 ? courseHeightAt(px) + 0.08 : slot[1];
  return {
    pos: [px, y, z],
    vel: running ? [speed, 0, Math.cos(t * 0.9 + i) * 2.2 * 0.9] : [0, 0, 0],
    yaw: Math.PI / 2,
    grounded: true,
  };
}
