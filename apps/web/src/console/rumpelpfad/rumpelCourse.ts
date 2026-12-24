/*
 * Daten und Zeitfunktionen des Hindernisrennens „Rumpelpfad“ unter `#/rumpelpfad[/<code>]`:
 * ein Testlevel mit vielen verschiedenen Hindernissen für bis zu 64 Läufer gleichzeitig.
 * Frei von three.js, React und Rapier, damit alles ohne WebGL testbar ist.
 *
 * Der Weg läuft entlang +X über 16 m breiten Boden mit wechselnder Höhe (0 bis 9 m); jenseits ist Wasser (Sensor „tief“ setzt zum
 * letzten Rastplatz zurück, ohne Schaden). Hindernisse sind Funktionen der gemeinsamen Serverzeit (Drehbalken,
 * Klopfer, Bröckelfelder, Plattformen); nur der Treffer wird lokal geprüft und wirkt als Stoß (kein Schaden).
 *
 * Abschnitte: Start mit Gatter und 64 Startplätzen, Wippelbalken (Drehbalken), Bröckelfeld (verschwindende Platten),
 * Kugelberg (große Kugeln rollen entgegen, `kugelbahn.ts`), Klopfergasse auf der Hochebene, Eisrutsche bergab,
 * Rückwärtsband mit Hürden, Trampolin und fahrende Plattformen, Kugelrinne (Mulde mit pendelnden Kugeln und Randrinnen),
 * Gegenwind-Deck mit Drehbalken, Hang hinab, Dreh-Finale und Zielbogen.
 */
import { roadHeight, roadHit, roadTrimesh, type BallRoad, type RumpelHit } from './kugelbahn';
import { isValidRoundEvent, roundAt as kitRoundAt, type RoundEvent, type RoundPlan } from '@brett-und-blatt/welt3d/light';
import {
  ICE_FRICTION,
  type SurfaceProps,
  type WorldPlatformSpec,
  type WorldSensorSpec,
  type WorldStaticColliderSpec,
} from '@brett-und-blatt/physik3d/character';
import {
  PISTON_PUSH_STRENGTH,
  SWEEPER_PUSH_STRENGTH,
  TILE_WARN_MS,
  pistonDirection,
  pistonHit,
  pistonZ,
  sweeperAngle,
  sweeperHit,
  tileState,
  type ObstacleHit,
  type Piston,
  type Sweeper,
  type Tile,
  type TileState,
  type Vec3,
} from '@brett-und-blatt/welt3d/light';

/*
 * Die Hindernis-Logik (Drehbalken, Klopfer, Bröckelplatten als Funktion der Serverzeit samt Trefferprüfung) liegt seit #2047
 * in `packages/welt3d/src/light/hindernisse.ts`, damit auch Klötzchenland sie nutzen kann; hier bleibt sie unter den alten
 * Namen erreichbar.
 */
export { PISTON_PUSH_STRENGTH, SWEEPER_PUSH_STRENGTH, TILE_WARN_MS, pistonDirection, pistonHit, pistonZ, sweeperAngle, sweeperHit, tileState };
export type { ObstacleHit, Piston, Sweeper, Tile, TileState };

export const RUMPEL_WORLD_ID = 'rumpelpfad';
/** So viele Läufer passen auf die Startfläche (Raumgrenze der Welt-Räume). */
export const RUMPEL_MAX_PLAYERS = 64;
/** Halbe Breite (Z) von Boden und Hindernissen. */
export const RUMPEL_HALF_WIDTH = 8;
const W = RUMPEL_HALF_WIDTH * 2;
/** Oberkante der Sperren an Geländern und Gatter: höher als Sprung (rund 1,8 m) samt Hecht. */
export const RUMPEL_BARRIER_TOP = 4.5;

export interface RumpelBlock {
  id: string;
  center: Vec3;
  size: Vec3;
  color: string;
  surface?: SurfaceProps;
  /** Beschriftung als Schild über dem Block (leer = ohne Schild). */
  label?: string;
  labelAt?: Vec3;
  /**
   * Sperre: Der Kollider reicht vom Fuß des Blocks bis in diese Höhe (unsichtbar über dem gezeichneten Block) und erlaubt
   * weder Wandsprung noch Kantengriff, damit niemand über Geländer oder Gatter am Hindernis vorbeikommt.
   */
  barrierTop?: number;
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
  surface?: SurfaceProps;
}

/** Takt der Rundenphasen (alles Funktionen der Serverzeit, kein Host nötig). */
export const COUNTDOWN_MS = 12_000;
export const RACE_MS = 180_000;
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

/** Rundenplan im Runden-Rahmen (A1 #2108): eine Etappe; weitere Etappen kommen als weitere Einträge dazu. */
export const RUMPEL_ROUND_PLAN: RoundPlan = {
  stages: [{ id: 'lauf', label: 'Rumpelpfad', countdownMs: COUNTDOWN_MS, runMs: RACE_MS, resultsMs: RESULTS_MS }],
};

/** Rundenphase zur (Server-)Zeit; `originMs` verschiebt den Rundenbeginn (Einzelspiel: Zeitpunkt des Betretens). */
export function roundAt(serverMs: number, originMs = 0): RoundInfo {
  const k = kitRoundAt(RUMPEL_ROUND_PLAN, serverMs, originMs);
  const phase: RoundPhase = k.phase === 'run' ? 'race' : k.phase === 'results' ? 'results' : 'countdown';
  return { round: k.round, phase, phaseMs: k.phaseMs, remainingMs: k.remainingMs, raceMs: k.runMs };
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

export interface RumpelFloor {
  x0: number;
  x1: number;
  y: number;
}

/** Hang einer Kugelbahn als Gelände (Zeichnung, Kollision und Höhe aus derselben Rechnung). */
export interface RumpelHill {
  x0: number;
  x1: number;
  at: (x: number, z: number) => number;
  color: string;
  road: BallRoad;
}

/** Ein Abschnitt der Strecke mit eigener Hauptidee (Ansage und Schild). */
export interface RumpelSection {
  id: string;
  name: string;
  x0: number;
}

interface Builder {
  roads: BallRoad[];
  sections: RumpelSection[];
  surfaces: RumpelHill[];
  floors: RumpelFloor[];
  blocks: RumpelBlock[];
  sensors: WorldSensorSpec[];
  sweepers: Sweeper[];
  pistons: Piston[];
  tiles: Tile[];
  platforms: WorldPlatformSpec[];
  ramps: RumpelRamp[];
  windZones: WorldSensorSpec[];
}

const b: Builder = { roads: [], sections: [], surfaces: [], floors: [], blocks: [], sensors: [], sweepers: [], pistons: [], tiles: [], platforms: [], ramps: [], windZones: [] };

function floor(id: string, x0: number, x1: number, opts: { y?: number; color?: string; surface?: SurfaceProps; label?: string } = {}): void {
  const top = opts.y ?? 0;
  const thick = top + 0.5;
  b.floors.push({ x0, x1, y: top });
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
      barrierTop: y + RUMPEL_BARRIER_TOP,
    });
  }
}

function checkpoint(id: string, x: number, y = 0): void {
  b.sensors.push({ id: `cp-${id}`, kind: 'checkpoint', position: [x, y + 0.9, 0], half: [0.8, 0.9, RUMPEL_HALF_WIDTH], tag: id });
}

function section(id: string, name: string, x0: number): void {
  b.sections.push({ id, name, x0 });
}

/** Geländer an einer Schräge: kurze Stücke, die mit ihr steigen; `edge` ist die Höhe des Bodens am Rand. */
function railSteps(id: string, x0: number, x1: number, edge: (x: number) => number): void {
  const n = Math.ceil((x1 - x0) / 3);
  for (let i = 0; i < n; i += 1) {
    const from = x0 + ((x1 - x0) * i) / n;
    const to = x0 + ((x1 - x0) * (i + 1)) / n;
    const low = Math.min(edge(from), edge(to), edge((from + to) / 2));
    const high = Math.max(edge(from), edge(to), edge((from + to) / 2));
    for (const side of [-1, 1] as const) {
      b.blocks.push({
        id: `${id}-${i}-${side < 0 ? 'l' : 'r'}`,
        center: [(from + to) / 2, (low - 1 + high + 1) / 2, side * (RUMPEL_HALF_WIDTH + 0.25)],
        size: [to - from, high - low + 2, 0.5],
        color: i % 2 === 0 ? RAIL : '#a57a4c',
        barrierTop: high + RUMPEL_BARRIER_TOP,
      });
    }
  }
}

function slopeRails(id: string, x0: number, x1: number, y0: number, y1: number): void {
  railSteps(id, x0, x1, (px) => y0 + ((px - x0) / (x1 - x0)) * (y1 - y0));
}

/** Pfosten der Palisade: Läufer passen hindurch (1,4 m), Kugeln nicht. */
const PALISADE_POST = 0.6;
const PALISADE_PITCH = 2;
/** Tiefe der Torwand, aus der die Kugeln kommen, und Höhe ihrer Unterkante über dem Weg. */
export const GATE_DEPTH = 3.6;
export const GATE_CLEARANCE = 2.3;

/**
 * Kugelbahn ab `at`: ebener Vorplatz mit Palisade, Hang von `y0` auf `y1`, oben die Torwand auf Pfeilern. Liefert das Ende.
 */
function ballRoad(
  spec: Pick<BallRoad, 'id' | 'shape' | 'radius' | 'gates' | 'intervalMs' | 'pattern' | 'colors'>,
  at: number,
  length: number,
  y0: number,
  y1: number,
  color: string,
  label: string,
): number {
  const id = spec.id;
  floor(`${id}-vor`, at, at + 6, { y: y0, color: '#f2dfb0', label });
  const x0 = at + 6;
  const x1 = x0 + length;
  const palisadeX = at + 3.6;
  for (let z = -RUMPEL_HALF_WIDTH + 1; z <= RUMPEL_HALF_WIDTH - 1; z += PALISADE_PITCH) {
    b.blocks.push({ id: `${id}-pfosten-${z}`, center: [palisadeX - PALISADE_POST / 2, y0 + 1.5, z], size: [PALISADE_POST, 3, PALISADE_POST], color: WOOD, barrierTop: y0 + RUMPEL_BARRIER_TOP });
  }
  const road: BallRoad = {
    ...spec,
    palisadeX,
    x0,
    x1,
    y0,
    y1,
    gateX: x1 + 1.8,
  };
  b.roads.push(road);
  railSteps(`${id}-rail-vor`, palisadeX, x0, () => y0);
  railSteps(`${id}-rail`, x0, x1, (px) => roadHeight(road, px, RUMPEL_HALF_WIDTH));
  // Torwand: oben die Tore, darunter laufen alle hindurch.
  const top = GATE_CLEARANCE + spec.radius * 2 + 0.6;
  b.blocks.push({ id: `${id}-torwand`, center: [x1 + 0.4 + GATE_DEPTH / 2, y1 + (GATE_CLEARANCE + top) / 2, 0], size: [GATE_DEPTH, top - GATE_CLEARANCE, W + 1.6], color: '#9a8fb0', barrierTop: y1 + top + 6 });
  for (const side of [-1, 1] as const) {
    b.blocks.push({ id: `${id}-torpfeiler-${side < 0 ? 'l' : 'r'}`, center: [x1 + 0.4 + GATE_DEPTH / 2, y1 + top / 2, side * (RUMPEL_HALF_WIDTH + 0.4)], size: [GATE_DEPTH, top, 0.8], color: '#857a9c', barrierTop: y1 + top + 6 });
  }
  floor(`${id}-tor`, x1, x1 + 5, { y: y1, color: '#d8d2e2' });
  b.surfaces.push({ x0, x1, at: (px, pz) => roadHeight(road, px, pz), color, road });
  return x1 + 5;
}

/** Drehbalken reichen immer bis an beide Ränder (ganze Wegbreite): Sonst läuft man außen ungestört vorbei. */
function sweeper(id: string, x: number, bottom: number, periodMs: number, offsetMs: number, dir: 1 | -1): void {
  b.sweepers.push({ id, x, z: 0, bottom, height: 0.7, length: W, thickness: 0.5, periodMs, offsetMs, dir, color: '#e0a23a' });
  // Säule als fester Block: nur sie, nicht der Balken, ist ein Hindernis der Physik.
  b.blocks.push({ id: `pillar-${id}`, center: [x, bottom + 0.65, 0], size: [0.9, 1.3, 0.9], color: '#8f6239' });
}

/** Laufende Wegstrecke (X) beim Aufbau; jeder Abschnitt schiebt sie weiter. */
let x = -16;

/* S0 Start */
section('start', 'Start', x);
floor('start-floor', x, 6, { color: PAD, label: 'Start' });
b.blocks.push({ id: 'start-back', center: [-16.3, 1, 0], size: [0.6, 2, W + 1], color: RAIL });
rails('start-rail', x, 6);
b.blocks.push({ id: 'gate-start', center: [RUMPEL_GATE_X, 1.6, 0], size: [0.6, 3.2, W], color: GATE, dynamic: true, barrierTop: RUMPEL_BARRIER_TOP });
b.sensors.push({ id: 'cp-start', kind: 'checkpoint', position: [-4, 0.9, 0], half: [0.8, 0.9, RUMPEL_HALF_WIDTH], tag: 'start' });
x = 6;

/* S1 Wippelbalken: Drehbalken über niedrigem Boden, überspringen */
section('wip', 'Wippelbalken', x);
floor('wip-floor', x, x + 36, { color: '#f0c27a', label: 'Wippelbalken' });
sweeper('wip-1', x + 8, 0, 4200, 0, 1);
sweeper('wip-2', x + 17, 0, 3600, 900, -1);
sweeper('wip-3', x + 26, 0, 3000, 400, 1);
x += 36;
checkpoint('wip', x - 1);

/* S2 Bröckelfeld: Platten über der Leere */
export const TILE_ROWS = 6;
export const TILE_COLS = 5;
export const TILE_PERIOD_MS = 5200;
export const TILE_DUTY = 0.62;
const TILE_PITCH = 3.3;
section('brk', 'Bröckelfeld', x);
floor('brk-in', x, x + 4, { color: '#e8b8a0', label: 'Bröckelfeld' });
x += 4;
const TILE_X0 = x;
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
x += TILE_ROWS * TILE_PITCH;
floor('brk-out', x, x + 5, { color: '#e8b8a0' });
checkpoint('brk', x + 3);
x += 5;

/* S3 Kugelberg: bergauf, große Kugeln rollen entgegen (Ballphysik, siehe `kugelbahn.ts`) */
const HILL_TOP = 8.5;
section('kugel', 'Kugelberg', x);
x = ballRoad(
  {
    id: 'kugelberg',
    shape: 'hang',
    radius: 1.25,
    gates: [-6, -3, 0, 3, 6],
    intervalMs: 1900,
    pattern: [
      [{ gate: 0, speed: 4, side: 0.6 }, { gate: 3, speed: 4, side: 0 }],
      [{ gate: 2, speed: 5, side: -4.5 }],
      [{ gate: 1, speed: 4, side: 0 }, { gate: 4, speed: 4, side: -0.6 }],
      [{ gate: 3, speed: 5, side: 1.4 }, { gate: 0, speed: 3, side: 0 }],
      [{ gate: 2, speed: 4, side: 4 }],
      [{ gate: 4, speed: 5, side: 0 }, { gate: 1, speed: 4, side: -1.2 }],
      [{ gate: 0, speed: 5, side: 0 }, { gate: 2, speed: 3, side: 0 }, { gate: 4, speed: 5, side: 0 }],
    ],
    colors: ['#e2503c', '#fff4dc'],
  },
  x,
  44,
  0,
  HILL_TOP,
  '#8ecb62',
  'Kugelberg',
);
floor('berg-oben', x, x + 7, { y: HILL_TOP, color: '#f2dfb0' });
checkpoint('kugel', x + 4.5, HILL_TOP);
x += 7;

/* S4 Klopfergasse: Klopfer fahren quer, Geländer halten Läufer auf dem Weg */
section('klo', 'Klopfergasse', x);
const GASSE_X0 = x;
x += 24;
floor('klo-floor', GASSE_X0, x, { y: HILL_TOP, color: '#e9a27f', label: 'Klopfergasse' });
rails('klo-rail', GASSE_X0, x, HILL_TOP);
/** Halbe Größe eines Klopfers; sein Ausschlag reicht bis ans Geländer, damit keine sichere Spur bleibt. */
const PISTON_HALF = 1.2;
[6, 12.5, 19].forEach((dx, i) => {
  b.pistons.push({
    id: `klopfer-${i + 1}`,
    x: GASSE_X0 + dx,
    y: HILL_TOP + 0.8,
    z0: 0,
    half: [PISTON_HALF, 0.8, PISTON_HALF],
    amplitude: RUMPEL_HALF_WIDTH - PISTON_HALF,
    periodMs: [3000, 3400, 3800][i]!,
    offsetMs: [0, 1000, 2000][i]!,
    color: '#d9694a',
  });
});
checkpoint('klo', x - 2, HILL_TOP);

/* S5 Eisrutsche bergab mit Pfeilern, dann Rückwärtsband mit Hürden */
const MID_Y = 4;
section('eis', 'Eisrutsche', x);
floor('eis-in', x, x + 3, { y: HILL_TOP, color: '#dff2f7', label: 'Eisrutsche' });
x += 3;
const ICE_LEN = 20;
b.ramps.push({ id: 'eis', x0: x, x1: x + ICE_LEN, y0: HILL_TOP, y1: MID_Y, color: '#bfe6f2', surface: { friction: ICE_FRICTION, slide: 0.7 } });
slopeRails('eis-rail', x, x + ICE_LEN, HILL_TOP, MID_Y);
[
  [4, -3.4],
  [4, 3.4],
  [9, 0],
  [14, -4.4],
  [14, 4.4],
].forEach(([dx, z], i) => {
  const y = HILL_TOP + ((MID_Y - HILL_TOP) * dx!) / ICE_LEN;
  b.blocks.push({ id: `eis-pfeiler-${i + 1}`, center: [x + dx!, y + 0.8, z!], size: [1.3, 2.4, 1.3], color: '#6fa9c4' });
});
x += ICE_LEN;
section('band', 'Rückwärtsband', x);
floor('band-in', x, x + 4, { y: MID_Y, color: '#dff2f7' });
checkpoint('eis', x + 2, MID_Y);
x += 4;
export const BAND_X0 = x;
export const BAND_LENGTH = 14;
export const BAND_SPEED = -3;
floor('band', x, x + BAND_LENGTH, { y: MID_Y, color: '#8b7c99', surface: { conveyor: [BAND_SPEED, 0] }, label: 'Band ←' });
[x + 4, x + 10].forEach((hx, i) => {
  b.blocks.push({ id: `huerde-${i + 1}`, center: [hx, MID_Y + 0.275, 0], size: [0.5, 0.55, W], color: '#e0a23a' });
});
x += BAND_LENGTH;
floor('band-out', x, x + 4, { y: MID_Y, color: '#f2dfb0' });
checkpoint('band', x + 2, MID_Y);
x += 4;

/* S6 Trampolin und fahrende Plattformen über der Leere */
section('plat', 'Trampolin', x);
floor('trampolin', x, x + 4, { y: MID_Y, color: '#e0558a', surface: { bounce: 14 }, label: 'Trampolin' });
x += 4;
export const PLATFORM_GAP_X0 = x;
export const PLATFORM_GAP = 16;
[-5, 0, 5].forEach((z, i) => {
  b.platforms.push({
    id: `plat-${i + 1}`,
    size: [3.4, 0.4, 3.4],
    start: [PLATFORM_GAP_X0 + 2.2, MID_Y - 0.2, z],
    end: [PLATFORM_GAP_X0 + PLATFORM_GAP - 2.2, MID_Y - 0.2, z],
    speed: 2.6,
    pauseSec: 0.5,
    phase: i * 0.33,
  });
});
x += PLATFORM_GAP;
floor('plat-out', x, x + 5, { y: MID_Y, color: '#f2dfb0' });
checkpoint('plat', x + 3, MID_Y);
x += 5;

/* S7 Kugelrinne: Mulde mit Randrinnen bergauf, noch größere Kugeln pendeln quer entgegen */
const DECK_Y = 9;
section('rinne', 'Kugelrinne', x);
x = ballRoad(
  {
    id: 'kugelrinne',
    shape: 'rinne',
    radius: 1.6,
    gates: [-3.7, 0, 3.7],
    intervalMs: 2300,
    pattern: [
      [{ gate: 0, speed: 4, side: 0 }],
      [{ gate: 2, speed: 4, side: 0 }, { gate: 0, speed: 4, side: -5 }],
      [{ gate: 1, speed: 5, side: 0 }],
      [{ gate: 2, speed: 4, side: 5 }, { gate: 0, speed: 5, side: 0 }],
      [{ gate: 1, speed: 4, side: 2.5 }],
      [{ gate: 0, speed: 5, side: -4 }, { gate: 2, speed: 3, side: 0 }],
      [{ gate: 1, speed: 4, side: -2.5 }, { gate: 2, speed: 5, side: 4 }],
    ],
    colors: ['#3f78c9', '#ffd964'],
  },
  x,
  38,
  MID_Y,
  DECK_Y,
  '#6cc3b4',
  'Kugelrinne',
);
floor('rinne-oben', x, x + 6, { y: DECK_Y, color: '#f2dfb0' });
checkpoint('rinne', x + 4, DECK_Y);
x += 6;

/* S8 Deck mit Gegenwind und Drehbalken */
export const DECK_X0 = x;
export const DECK_LENGTH = 26;
export const DECK_HEIGHT = DECK_Y;
section('deck', 'Gegenwind', x);
floor('deck', x, x + DECK_LENGTH, { y: DECK_Y, color: '#b9c98a', label: 'Gegenwind' });
b.sensors.push({
  id: 'wind-deck',
  kind: 'wind',
  position: [x + DECK_LENGTH / 2, DECK_Y + 1.5, 0],
  half: [DECK_LENGTH / 2, 1.5, RUMPEL_HALF_WIDTH],
  wind: [-14, 0, 0],
  tag: 'gegenwind',
});
b.windZones.push(b.sensors[b.sensors.length - 1]!);
sweeper('deck-1', x + 9, DECK_Y, 3300, 0, -1);
sweeper('deck-2', x + 18, DECK_Y, 2900, 1200, 1);
x += DECK_LENGTH;

/* S9 Hang hinab, Dreh-Finale und Zielbogen */
const END_Y = 4;
floor('hinab', x, x + 3, { y: DECK_Y, color: '#f2dfb0' });
checkpoint('deck', x + 1.5, DECK_Y);
x += 3;
b.ramps.push({ id: 'abhang', x0: x, x1: x + 16, y0: DECK_Y, y1: END_Y, color: '#a9d36c' });
slopeRails('abhang-rail', x, x + 16, DECK_Y, END_Y);
x += 16;
export const FINALE_X0 = x;
section('fin', 'Finale', x);
floor('finale', x, x + 32, { y: END_Y, color: '#f4b8c6', label: 'Finale' });
checkpoint('fin', x + 1.5, END_Y);
sweeper('fin-1', x + 9, END_Y, 2200, 0, 1);
sweeper('fin-2', x + 14, END_Y, 2600, 700, -1);
sweeper('fin-3', x + 19, END_Y, 3000, 1500, 1);
export const RUMPEL_GOAL_X = x + 28;
export const RUMPEL_GOAL_Y = END_Y;
b.sensors.push({ id: 'goal-rumpel', kind: 'goal', position: [RUMPEL_GOAL_X, END_Y + 1.4, 0], half: [0.8, 1.4, RUMPEL_HALF_WIDTH], tag: 'ziel' });
export const RUMPEL_END_X = x + 32;
b.blocks.push({ id: 'end-wall', center: [RUMPEL_END_X + 0.3, END_Y + 1.5, 0], size: [0.6, 3, W + 1], color: RAIL });
rails('fin-rail', x, RUMPEL_END_X, END_Y);

/** Wasserspiegel unter der Strecke: Wer hineinfällt, springt zum letzten Rastplatz. */
export const RUMPEL_WATER_Y = -4.6;
b.sensors.push({
  id: 'hazard-void',
  kind: 'hazard',
  position: [(RUMPEL_END_X - 20) / 2, RUMPEL_WATER_Y - 1.5, 0],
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
/** Kugelbahnen, ihre Hänge, alle ebenen Böden und die Abschnitte in Laufrichtung. */
export const RUMPEL_BALL_ROADS: readonly BallRoad[] = b.roads;
export const RUMPEL_HILLS: readonly RumpelHill[] = b.surfaces;
export const RUMPEL_FLOORS: readonly RumpelFloor[] = b.floors;
export const RUMPEL_SECTIONS: readonly RumpelSection[] = b.sections;
export const RUMPEL_WIND_ZONES: readonly WorldSensorSpec[] = b.windZones;
export const RUMPEL_CHECKPOINTS: readonly WorldSensorSpec[] = b.sensors.filter((s) => s.kind === 'checkpoint');
/** Grenzen der Strecke (Bühne und Physik). */
export const RUMPEL_BOUNDS = { minX: -24, maxX: RUMPEL_END_X + 10, minY: -14, maxY: 48, minZ: -24, maxZ: 24 } as const;

/**
 * Höhe des Bodens bei `(x, z)`: Hang, Rampe, Boden oder Bröckelplatte; `null` über der Leere (auch neben dem Weg).
 */
export function surfaceAt(px: number, pz = 0): number | null {
  if (Math.abs(pz) > RUMPEL_HALF_WIDTH) return null;
  for (const hill of RUMPEL_HILLS) if (px >= hill.x0 && px <= hill.x1) return hill.at(px, pz);
  for (const ramp of RUMPEL_RAMPS) if (px >= ramp.x0 && px <= ramp.x1) return ramp.y0 + ((px - ramp.x0) / (ramp.x1 - ramp.x0)) * (ramp.y1 - ramp.y0);
  for (const f of RUMPEL_FLOORS) if (px >= f.x0 && px <= f.x1) return f.y;
  if (px >= TILE_X0 && px <= TILE_X0 + TILE_ROWS * TILE_PITCH) return 0;
  return null;
}

/** Wie `surfaceAt`, aber über der Leere gilt die Höhe des Wegs (für Testgeister, die darüber hinweglaufen). */
export function courseHeightAt(px: number, pz = 0): number {
  return surfaceAt(px, Math.max(-RUMPEL_HALF_WIDTH, Math.min(RUMPEL_HALF_WIDTH, pz))) ?? (px >= PLATFORM_GAP_X0 && px <= PLATFORM_GAP_X0 + PLATFORM_GAP ? MID_Y : 0);
}

/** Abschnitt, in dem die Figur gerade ist (für die Ansage). */
export function sectionAt(px: number): RumpelSection {
  let found = RUMPEL_SECTIONS[0]!;
  for (const s of RUMPEL_SECTIONS) if (px >= s.x0) found = s;
  return found;
}

/** Keilnetz einer Rampe (geschlossen, für Rapier-TriMesh und Darstellung). */
export function buildRumpelRampTrimesh(ramp: RumpelRamp): { vertices: Float32Array; indices: Uint32Array } {
  const { x0, x1, y0, y1 } = ramp;
  const yBase = Math.min(0, y0, y1) - 0.5;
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
    ...RUMPEL_BLOCKS.map((blk): WorldStaticColliderSpec => {
      const bottom = blk.center[1] - blk.size[1] / 2;
      const top = blk.barrierTop ?? blk.center[1] + blk.size[1] / 2;
      return {
        kind: 'cuboid',
        id: blk.id,
        position: [blk.center[0], (bottom + top) / 2, blk.center[2]],
        half: [blk.size[0] / 2, (top - bottom) / 2, blk.size[2] / 2],
        ...(blk.surface ? { surface: blk.surface } : {}),
        ...(blk.barrierTop !== undefined ? { wall: { noJump: true, noLedge: true } } : {}),
      };
    }),
    ...RUMPEL_TILES.map(
      (t): WorldStaticColliderSpec => ({
        kind: 'cuboid',
        id: t.id,
        position: [t.center[0], t.center[1], t.center[2]],
        half: [t.size[0] / 2, t.size[1] / 2, t.size[2] / 2],
      }),
    ),
    ...RUMPEL_RAMPS.map((r): WorldStaticColliderSpec => ({ kind: 'trimesh', id: r.id, ...buildRumpelRampTrimesh(r), ...(r.surface ? { surface: r.surface } : {}) })),
    ...RUMPEL_BALL_ROADS.map((road): WorldStaticColliderSpec => {
      const { vertices, indices } = roadTrimesh(road);
      return { kind: 'trimesh', id: road.id, vertices, indices };
    }),
  ];
}

/** Kennungen aller Platten, die gerade fehlen. */
export function goneTileIds(serverMs: number): string[] {
  return RUMPEL_TILES.filter((t) => tileState(t, serverMs) === 'gone').map((t) => t.id);
}

/** Trifft irgendein Hindernis (Drehbalken, Klopfer, Kugel) die Figur bei `pos`? Jeder prüft das nur bei sich selbst. */
export function obstacleHitAt(serverMs: number, pos: Vec3): RumpelHit | null {
  for (const sw of RUMPEL_SWEEPERS) {
    if (Math.abs(pos[0] - sw.x) > sw.length / 2 + 1) continue;
    const hit = sweeperHit(sw, serverMs, pos);
    if (hit) return hit;
  }
  for (const p of RUMPEL_PISTONS) {
    if (Math.abs(pos[0] - p.x) > p.half[0] + 1) continue;
    const hit = pistonHit(p, serverMs, pos);
    if (hit) return hit;
  }
  for (const road of RUMPEL_BALL_ROADS) {
    const hit = roadHit(road, serverMs, pos);
    if (hit) return hit;
  }
  return null;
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

/** `finish` ist die alte Form (bleibt gültig, damit offene Fenster sich verstehen); neu ist `round-report` aus dem Runden-Rahmen. */
export type RumpelEvent = { type: 'finish'; by: string; ms: number; round: number } | RoundEvent;

export interface RumpelSnapshot {
  round: number;
  finishes: RumpelFinish[];
  rev: number;
}

const isId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 40;

export function isValidRumpelEvent(event: unknown): event is RumpelEvent {
  if (!event || typeof event !== 'object' || Array.isArray(event)) return false;
  const ev = event as Record<string, unknown>;
  if (ev.type === 'round-report') return isValidRoundEvent(RUMPEL_ROUND_PLAN, event) && isId((ev.report as { by: unknown }).by);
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
  if (event.type === 'round-report') {
    const r = event.report;
    if (r.stage !== 'lauf' || r.round !== board.round || r.ms === null) return false;
    return addFinish(board, { by: r.by, ms: r.ms });
  }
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
  const y = running || t > 0 ? courseHeightAt(px, z) + 0.02 : slot[1];
  return {
    pos: [px, y, z],
    vel: running ? [speed, 0, Math.cos(t * 0.9 + i) * 2.2 * 0.9] : [0, 0, 0],
    yaw: Math.PI / 2,
    grounded: true,
  };
}
