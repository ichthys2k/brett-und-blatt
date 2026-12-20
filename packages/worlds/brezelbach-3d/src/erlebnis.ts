import { ICE_FRICTION, type SurfaceProps, type WallTags, type WorldPlatformSpec, type WorldSensorSpec, type WorldStaticColliderSpec } from '@brett-und-blatt/physik3d/character';
import { rotatingBarAngle } from '@brett-und-blatt/physik3d/time';
import type { Vec3 } from '@brett-und-blatt/welt3d/light';
import { ISLAND_HALF_SPAN } from './catalog';

/*
 * Erlebnisstreifen „Brezelwiese“ von Brezelbach 3D (Bewegungskern M0 bis M6): ein nicht bebaubarer Spielplatz
 * südlich der Dorfinsel, damit die Welt Eis, Förderband, Trampolin, Aufwind, Kante, Leiter, Wandsprung und die
 * gemeinsame Serverzeit zeigt. Der Streifen liegt **außerhalb** des 32 × 32 m großen Bauplatzes (z ab 17, das
 * Raster endet bei z = 16), verdrängt also kein Bauland, auch nicht bei Stadtstufe 4.
 *
 * Alles hier ist reine Leveldaten-Rechnung ohne three.js, React und Rapier (testbar ohne WebGL).
 * Es gibt keinen Schaden: Wer vom Rand fällt, springt zum letzten Rastplatz zurück.
 *
 * Aufbau (x von -14 bis 14, z von 17 bis 35, Boden bei y = 0):
 *   Eingangsplatz (z 17–20, Rastplatz) -> Eisteich (links), Bäckerei-Band mit Teigkissen (Mitte),
 *   Rückband (Mitte rechts), Windmühle mit Aufwind und Mehlkahn (rechts), Brezelturm mit Kantentreppe und Leiter
 *   (unten rechts), Wandsprung-Schacht (unten links).
 */

/** Rechteck des Erlebnisstreifens in Weltmetern. */
export const ERLEBNIS_ZONE = { x0: -14, x1: 14, z0: 17, z1: 35 } as const;
/** Das Bauraster der Dorfinsel reicht bis ±16 m; der Streifen beginnt dahinter. */
export const BUILD_GRID_HALF_SPAN = ISLAND_HALF_SPAN;

export const ERLEBNIS_CONVEYOR_SPEED = 3;
export const ERLEBNIS_BOUNCE_SPEED = 14;
/** Aufwind der Windmühle (m/s²) bei Schwerkraft 24: trägt sanft nach oben (netto +6). */
export const ERLEBNIS_UPDRAFT = 30;
export const ERLEBNIS_MILL_HEIGHT = 4.5;
export const ERLEBNIS_TOWER_HEIGHT = 6.6;
/** Höhe der drei Kantenstufen (jeweils knapp über der Sprunghöhe, wie die Messlatten im Bewegungslabor). */
export const ERLEBNIS_LEDGE_STEP = 2.2;
export const ERLEBNIS_WALL_GAP = 2.5;
export const ERLEBNIS_WALL_HEIGHT = 6;
/** Umlaufzeit der Mühlenflügel in ms (aus der Serverzeit, Phase gleich bei allen Spielern). */
export const ERLEBNIS_SAIL_PERIOD_MS = 12_000;

export interface ErlebnisBlock {
  id: string;
  /** Beschriftung (Schild); leer = ohne Schild. */
  label?: string;
  center: Vec3;
  size: Vec3;
  color: string;
  surface?: SurfaceProps;
  wall?: WallTags;
}

interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

const area = (r: Rect): number => (r.x1 - r.x0) * (r.z1 - r.z0);

/** Zieht ein Loch von einem Rechteck ab; übrig bleiben bis zu vier nicht überlappende Teilrechtecke. */
export function subtractRect(rect: Rect, hole: Rect): Rect[] {
  const ix0 = Math.max(rect.x0, hole.x0);
  const ix1 = Math.min(rect.x1, hole.x1);
  const iz0 = Math.max(rect.z0, hole.z0);
  const iz1 = Math.min(rect.z1, hole.z1);
  if (ix0 >= ix1 || iz0 >= iz1) return [rect];
  const parts: Rect[] = [
    { x0: rect.x0, x1: ix0, z0: rect.z0, z1: rect.z1 },
    { x0: ix1, x1: rect.x1, z0: rect.z0, z1: rect.z1 },
    { x0: ix0, x1: ix1, z0: rect.z0, z1: iz0 },
    { x0: ix0, x1: ix1, z0: iz1, z1: rect.z1 },
  ];
  return parts.filter((p) => area(p) > 1e-6);
}

const FLOOR_THICKNESS = 1;

function floorBlock(id: string, r: Rect, color: string, label?: string, surface?: SurfaceProps): ErlebnisBlock {
  return {
    id,
    ...(label ? { label } : {}),
    center: [(r.x0 + r.x1) / 2, -FLOOR_THICKNESS / 2, (r.z0 + r.z1) / 2],
    size: [r.x1 - r.x0, FLOOR_THICKNESS, r.z1 - r.z0],
    color,
    ...(surface ? { surface } : {}),
  };
}

function solid(id: string, x0: number, x1: number, z0: number, z1: number, height: number, color: string, label?: string, wall?: WallTags): ErlebnisBlock {
  return {
    id,
    ...(label ? { label } : {}),
    center: [(x0 + x1) / 2, height / 2, (z0 + z1) / 2],
    size: [x1 - x0, height, z1 - z0],
    color,
    ...(wall ? { wall } : {}),
  };
}

const GRASS = '#a9c98a';
const PLAZA = '#dccb9c';
const ICE = '#bfe6f2';
const BELT = '#7c8a99';
const CUSHION = '#e0558a';
const STONE = '#c4aa82';
const WOOD = '#b9a37a';

/** Sonderflächen auf Bodenhöhe: Eis, Förderbänder, Teigkissen (nicht überlappend mit dem übrigen Boden). */
export const ERLEBNIS_SURFACE_RECTS = {
  eis: { x0: -13, x1: -5, z0: 21, z1: 29 },
  bandVor: { x0: -3.5, x1: -1, z0: 21, z1: 29 },
  kissen: { x0: -3.5, x1: -1, z0: 29, z1: 32 },
  bandRueck: { x0: 0.5, x1: 3, z0: 21, z1: 32 },
} as const satisfies Record<string, Rect>;

const PLAZA_RECT: Rect = { x0: ERLEBNIS_ZONE.x0, x1: ERLEBNIS_ZONE.x1, z0: ERLEBNIS_ZONE.z0, z1: 20 };
const MEADOW_RECT: Rect = { x0: ERLEBNIS_ZONE.x0, x1: ERLEBNIS_ZONE.x1, z0: 20, z1: ERLEBNIS_ZONE.z1 };

function buildMeadowRects(): Rect[] {
  let rects: Rect[] = [MEADOW_RECT];
  for (const hole of Object.values(ERLEBNIS_SURFACE_RECTS)) {
    rects = rects.flatMap((r) => subtractRect(r, hole));
  }
  return rects;
}

/** Windmühle: Körper und Dachterrasse (Oberkante 4,5 m). Aufwind links, Mehlkahn Richtung Turm. */
export const ERLEBNIS_MILL = { x0: 7.5, x1: 11.5, z0: 21, z1: 25 } as const;
/** Brezelturm samt zwei Kantenstufen (Stufen von der Ostseite: 2,2 m, 4,4 m, oben 6,6 m). */
export const ERLEBNIS_TOWER = { x0: 4, x1: 8, z0: 29.5, z1: 33.5 } as const;
export const ERLEBNIS_STEP_TOP = { x0: 8, x1: 10, z0: 29.5, z1: 33.5 } as const;
export const ERLEBNIS_STEP_LOW = { x0: 10, x1: 12, z0: 29.5, z1: 33.5 } as const;
/** Wandsprung-Schacht: zwei Wände im Abstand 2,5 m, der Gang läuft in x-Richtung. */
export const ERLEBNIS_SHAFT = { x0: -13, x1: -7, zWall0: 30.5, zWall1: 34 } as const;

export const ERLEBNIS_BLOCKS: readonly ErlebnisBlock[] = [
  floorBlock('erl-plaza', PLAZA_RECT, PLAZA, 'Rastplatz'),
  ...buildMeadowRects().map((r, i) => floorBlock(`erl-wiese-${i + 1}`, r, GRASS)),
  floorBlock('erl-eis', ERLEBNIS_SURFACE_RECTS.eis, ICE, 'Eisteich', { friction: ICE_FRICTION }),
  floorBlock('erl-band-vor', ERLEBNIS_SURFACE_RECTS.bandVor, BELT, 'Bäckerei-Band', { conveyor: [0, ERLEBNIS_CONVEYOR_SPEED] }),
  floorBlock('erl-kissen', ERLEBNIS_SURFACE_RECTS.kissen, CUSHION, 'Teigkissen', { bounce: ERLEBNIS_BOUNCE_SPEED }),
  floorBlock('erl-band-rueck', ERLEBNIS_SURFACE_RECTS.bandRueck, '#8b7c99', 'Rückband', { conveyor: [0, -ERLEBNIS_CONVEYOR_SPEED] }),
  solid('erl-muehle', ERLEBNIS_MILL.x0, ERLEBNIS_MILL.x1, ERLEBNIS_MILL.z0, ERLEBNIS_MILL.z1, ERLEBNIS_MILL_HEIGHT, '#e2d3b0', 'Windmühle'),
  solid('erl-turm', ERLEBNIS_TOWER.x0, ERLEBNIS_TOWER.x1, ERLEBNIS_TOWER.z0, ERLEBNIS_TOWER.z1, ERLEBNIS_TOWER_HEIGHT, STONE, 'Mutschelturm'),
  solid('erl-stufe-2', ERLEBNIS_STEP_TOP.x0, ERLEBNIS_STEP_TOP.x1, ERLEBNIS_STEP_TOP.z0, ERLEBNIS_STEP_TOP.z1, ERLEBNIS_LEDGE_STEP * 2, '#d4ba90'),
  solid('erl-stufe-1', ERLEBNIS_STEP_LOW.x0, ERLEBNIS_STEP_LOW.x1, ERLEBNIS_STEP_LOW.z0, ERLEBNIS_STEP_LOW.z1, ERLEBNIS_LEDGE_STEP, '#dcc89f'),
  solid('erl-schacht-links', ERLEBNIS_SHAFT.x0, ERLEBNIS_SHAFT.x1, ERLEBNIS_SHAFT.zWall0, ERLEBNIS_SHAFT.zWall0 + 1, ERLEBNIS_WALL_HEIGHT, WOOD, 'Wandsprung'),
  solid('erl-schacht-rechts', ERLEBNIS_SHAFT.x0, ERLEBNIS_SHAFT.x1, ERLEBNIS_SHAFT.zWall1, ERLEBNIS_SHAFT.zWall1 + 1, ERLEBNIS_WALL_HEIGHT, WOOD),
];

/** Laufzeit des Mehlkahns (Sekunden) für eine Fahrt zwischen Mühlendach und Turmstufe sowie die Pause an jedem Ende. */
const KAHN_TRAVEL_Z = 2.5;
const KAHN_SPEED = 1.2;
const KAHN_PAUSE_SEC = 2.5;
/** Oberkante 2 cm über dem Dach, damit die Figur beim Hinübergehen sicher auf dem Kahn steht (und nicht auf der Dachkante). */
const KAHN_Y = ERLEBNIS_MILL_HEIGHT + 0.02 - 0.15;
const KAHN_HALF_CYCLE = KAHN_TRAVEL_Z / KAHN_SPEED + KAHN_PAUSE_SEC;

/**
 * Mehlkahn: eine Plattform in Dachhöhe, die zwischen der Mühlendach-Kante (z = 25) und der zweiten Kantenstufe des
 * Turms (z = 29,5) pendelt. Sie fährt nach der gemeinsamen Zeit (Serverzeit, kein Eigenlauf): alle Spieler sehen sie an
 * derselben Stelle. Bei Zeit 0 wartet sie am Dach (Phase = Beginn der Pause am Startende).
 */
export const ERLEBNIS_PLATFORMS: readonly WorldPlatformSpec[] = [
  {
    id: 'erl-kahn-muehle',
    size: [2, 0.3, 2],
    start: [9, KAHN_Y, 26],
    end: [9, KAHN_Y, 26 + KAHN_TRAVEL_Z],
    speed: KAHN_SPEED,
    pauseSec: KAHN_PAUSE_SEC,
    phase: (KAHN_HALF_CYCLE + KAHN_TRAVEL_Z / KAHN_SPEED) / (2 * KAHN_HALF_CYCLE),
  },
];

/** Aufwind neben der Windmühle (Volumen 0 bis 6,5 m Höhe). */
export const ERLEBNIS_WIND_ZONES: readonly WorldSensorSpec[] = [
  {
    id: 'erl-aufwind-muehle',
    kind: 'wind',
    position: [6.5, 3.25, 23],
    half: [1, 3.25, 2],
    wind: [0, ERLEBNIS_UPDRAFT, 0],
    tag: 'aufwind',
  },
];

/** Leiter an der Westwand des Brezelturms (Zone ragt 0,4 m über die Oberkante). */
export const ERLEBNIS_LADDER_ZONES: readonly WorldSensorSpec[] = [
  {
    id: 'erl-leiter-turm',
    kind: 'ladder',
    position: [ERLEBNIS_TOWER.x0 - 0.4, (ERLEBNIS_TOWER_HEIGHT + 0.4) / 2, 31.5],
    half: [0.4, (ERLEBNIS_TOWER_HEIGHT + 0.4) / 2, 1.2],
    normal: [-1, 0, 0],
    tag: 'leiter',
  },
];

/* ---- Brezel-Lieferlauf (M6): kleiner Parcours mit Checkpoints, nur Zeitnahme auf dem Gerät ---- */

/** Startpunkt: Rastplatz am Eingang. */
export const LIEFERLAUF_START: Vec3 = [0, 0.08, 18.6];

export interface LieferlaufStop {
  id: string;
  label: string;
  position: Vec3;
  half: Vec3;
  kind: 'checkpoint' | 'goal';
}

/** Haltepunkte in Streckenreihenfolge: Eisteich, Backstube, Mühlendach, Ziel oben auf dem Brezelturm. */
export const LIEFERLAUF_STOPS: readonly LieferlaufStop[] = [
  { id: 'cp-liefer-teich', label: 'Teichufer', position: [-9, 0.3, 29.75], half: [1.5, 1, 0.65], kind: 'checkpoint' },
  { id: 'cp-liefer-backstube', label: 'Backstube', position: [-2.25, 0.3, 33.6], half: [1.5, 1, 1], kind: 'checkpoint' },
  { id: 'cp-liefer-muehle', label: 'Mühlendach', position: [9.5, ERLEBNIS_MILL_HEIGHT + 0.3, 23], half: [1.5, 1, 1.5], kind: 'checkpoint' },
  { id: 'goal-liefer', label: 'Aussicht', position: [6, ERLEBNIS_TOWER_HEIGHT + 0.8, 31.5], half: [1.5, 0.9, 1.5], kind: 'goal' },
];

/** Kennungen der Checkpoints in Streckenreihenfolge (ohne Ziel) für `RunConfig`. */
export const LIEFERLAUF_CHECKPOINTS: readonly string[] = LIEFERLAUF_STOPS.filter((s) => s.kind === 'checkpoint').map((s) => s.id);

export const LIEFERLAUF_LEVEL_ID = 'brezelbach-3d-lieferlauf';

/** Alle Sensoren des Erlebnisstreifens (ohne den Wasser-Rücksprung, der steht in der Bühne). */
export const ERLEBNIS_SENSORS: readonly WorldSensorSpec[] = [
  { id: 'cp-rast', kind: 'checkpoint', position: [0, 0.3, 18.6], half: [2.5, 1, 1.2], tag: 'rast' },
  { id: 'cp-dorfplatz', kind: 'checkpoint', position: [1, 0.3, 7.2], half: [3, 1, 2], tag: 'dorfplatz' },
  ...ERLEBNIS_WIND_ZONES,
  ...ERLEBNIS_LADDER_ZONES,
  ...LIEFERLAUF_STOPS.map(
    (s): WorldSensorSpec => ({ id: s.id, kind: s.kind, position: [s.position[0], s.position[1], s.position[2]], half: [s.half[0], s.half[1], s.half[2]], tag: s.label }),
  ),
];

/** Statische Collider des Erlebnisstreifens für Rapier. */
export function buildErlebnisColliders(): WorldStaticColliderSpec[] {
  return ERLEBNIS_BLOCKS.map(
    (b): WorldStaticColliderSpec => ({
      kind: 'cuboid',
      id: b.id,
      position: [b.center[0], b.center[1], b.center[2]],
      half: [b.size[0] / 2, b.size[1] / 2, b.size[2] / 2],
      ...(b.surface ? { surface: b.surface } : {}),
      ...(b.wall ? { wall: b.wall } : {}),
    }),
  );
}

/** Schilder auf dem Streifen (Text, Weltposition). */
export const ERLEBNIS_LABELS: readonly { id: string; text: string; position: Vec3 }[] = [
  { id: 'rast', text: 'Rastplatz', position: [-6, 1.4, 17.8] },
  { id: 'eis', text: 'Eisteich', position: [-9, 1.4, 20.6] },
  { id: 'band', text: 'Band', position: [-2.25, 1.4, 20.6] },
  { id: 'kissen', text: 'Teigkissen', position: [-2.25, 1.6, 31] },
  { id: 'rueck', text: 'Rückband', position: [1.75, 1.4, 20.6] },
  { id: 'muehle', text: 'Windmühle', position: [9.5, 5.6, 21.2] },
  { id: 'kahn', text: 'Mehlkahn', position: [9, 5.7, 27.2] },
  { id: 'turm', text: 'Mutschelturm', position: [6, 7.8, 29.9] },
  { id: 'schacht', text: 'Wandsprung', position: [-10, 7.2, 32.75] },
];

/** Liegt ein Punkt (x, z) über dem Erlebnisstreifen? */
export function isOnErlebnisStrip(x: number, z: number): boolean {
  return x >= ERLEBNIS_ZONE.x0 && x <= ERLEBNIS_ZONE.x1 && z >= ERLEBNIS_ZONE.z0 && z <= ERLEBNIS_ZONE.z1;
}

/**
 * Liegt ein Punkt auf begehbarem Boden (Dorfinsel einschließlich Uferrand oder Erlebnisstreifen)?
 * Gilt für den Rücksprung und die einfache Simulation (`worldModule`).
 */
export function isPlayableGround(x: number, z: number, margin = 0): boolean {
  const onIsland = Math.abs(x) <= ISLAND_HALF_SPAN + 1 - margin && Math.abs(z) <= ISLAND_HALF_SPAN + 1 - margin;
  const onStrip = x >= ERLEBNIS_ZONE.x0 + margin && x <= ERLEBNIS_ZONE.x1 - margin && z >= ERLEBNIS_ZONE.z0 - 1 && z <= ERLEBNIS_ZONE.z1 - margin;
  return onIsland || onStrip;
}

/** Winkel der Mühlenflügel (rad) zur gemeinsamen Zeit `serverTimeMs`: alle Spieler sehen dieselbe Stellung. */
export function millSailAngle(serverTimeMs: number): number {
  return rotatingBarAngle(serverTimeMs, ERLEBNIS_SAIL_PERIOD_MS);
}

/** Liegt das Rechteck eines Blocks im Bauraster (±16 m)? Der Streifen darf das nie tun. */
export function blockTouchesBuildGrid(block: Pick<ErlebnisBlock, 'center' | 'size'>): boolean {
  const half = BUILD_GRID_HALF_SPAN;
  const x0 = block.center[0] - block.size[0] / 2;
  const x1 = block.center[0] + block.size[0] / 2;
  const z0 = block.center[2] - block.size[2] / 2;
  const z1 = block.center[2] + block.size[2] / 2;
  return x1 > -half && x0 < half && z1 > -half && z0 < half;
}
