/*
 * Reines Daten- und Szenenkontext-Modell für die Spielwiese `#/spielwiese` (#1611, W3 #1615).
 * Frei von three.js, React und Rapier, damit Parcours, Kamera-Projektion, Rampe und
 * `WorldContext` ohne WebGL unit-testbar sind.
 */
import type {
  WorldPlatformSpec,
  WorldSensorSpec,
  WorldStaticColliderSpec,
} from '@brett-und-blatt/physik3d/character';
import type {
  Vec2,
  Vec3,
  VoxelBlueprint,
  VoxelBox,
  WorldCameraMode,
  WorldContext,
  WorldContextMetrics,
  WorldContextObject,
} from '@brett-und-blatt/welt3d/light';

export const PLAYGROUND_WORLD_ID = 'spielwiese';
export const PLAYGROUND_SPAWN: Vec3 = [0, 0.08, 0];

export const PLAYGROUND_CAMERA_MODES: readonly WorldCameraMode[] = [
  'third',
  'first',
  'side25d',
  'topdown',
  'vrDiorama',
];

export const PLAYGROUND_CAMERA_LABELS: Readonly<Record<WorldCameraMode, string>> = {
  third: 'Verfolger',
  first: 'Ich',
  side25d: '2,5D',
  topdown: 'Vogel',
  vrDiorama: 'VR-Diorama',
};

export const PLAYGROUND_BUDGET = {
  fps: 60,
  triangles: 150_000,
  calls: 100,
  lights: 4,
} as const;

export interface PlaygroundBlock {
  id: string;
  position: Vec3;
  size: Vec3;
  color: string;
  trimColor?: string;
}

export const PLAYGROUND_STATIC_BLOCKS: readonly PlaygroundBlock[] = [
  { id: 'terrace-start', position: [0, -0.5, 0], size: [8, 1, 8], color: '#d7c5a5', trimColor: '#8f6239' },
  { id: 'stair-1', position: [-4.325, -0.38, 0], size: [0.65, 1.24, 2.6], color: '#c4aa82', trimColor: '#8f6239' },
  { id: 'stair-2', position: [-4.975, -0.26, 0], size: [0.65, 1.48, 2.6], color: '#bfa378', trimColor: '#8f6239' },
  { id: 'stair-3', position: [-5.625, -0.14, 0], size: [0.65, 1.72, 2.6], color: '#b99c70', trimColor: '#8f6239' },
  { id: 'stair-4', position: [-6.275, -0.02, 0], size: [0.65, 1.96, 2.6], color: '#b29466', trimColor: '#8f6239' },
  { id: 'terrace-west', position: [-8.8, -0.02, 0], size: [4.4, 1.96, 5.2], color: '#7ea65b', trimColor: '#7a5430' },
  { id: 'terrace-east', position: [12.0, -0.15, 0], size: [3.6, 1.7, 3.6], color: '#d2bf9d', trimColor: '#8f6239' },
  { id: 'terrace-goal', position: [12.0, 1.5, -4.4], size: [4.4, 3.0, 4.4], color: '#8ab064', trimColor: '#8f6239' },
];

export interface PlaygroundRampSpec {
  id: string;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  yBase: number;
  zMin: number;
  zMax: number;
  color: string;
}

/** Sanfte Holzrampe (~16,7 Grad Neigung) vom West-Plateau zurück zur Start-Terrasse. */
export const PLAYGROUND_RAMP: PlaygroundRampSpec = {
  id: 'ramp-south',
  x0: -6.6,
  x1: -3.4,
  y0: 0.96,
  y1: 0.0,
  yBase: -0.5,
  zMin: 1.2,
  zMax: 3.0,
  color: '#b78b56',
};

/** Baut ein geschlossenes Keil-Dreiecksnetz für Visuelles und Rapier-TriMesh-Kollision. */
export function buildRampTrimesh(ramp: PlaygroundRampSpec = PLAYGROUND_RAMP): {
  vertices: Float32Array;
  indices: Uint32Array;
} {
  const { x0, x1, y0, y1, yBase, zMin, zMax } = ramp;
  // 8 Eckpunkte des Rampenkeils (vorne zMin, hinten zMax; links x0 hoch, rechts x1 flach).
  const vertices = new Float32Array([
    x0, yBase, zMin, // 0: unten links vorn
    x1, yBase, zMin, // 1: unten rechts vorn
    x1, y1, zMin,    // 2: oben rechts vorn
    x0, y0, zMin,    // 3: oben links vorn
    x0, yBase, zMax, // 4: unten links hinten
    x1, yBase, zMax, // 5: unten rechts hinten
    x1, y1, zMax,    // 6: oben rechts hinten
    x0, y0, zMax,    // 7: oben links hinten
  ]);
  // Gegen den Uhrzeigersinn von außen gesehen.
  const indices = new Uint32Array([
    3, 7, 6, 3, 6, 2, // Schräge oben
    0, 1, 2, 0, 2, 3, // Vorderseite (zMin)
    5, 4, 7, 5, 7, 6, // Rückseite (zMax)
    4, 0, 3, 4, 3, 7, // Linke Stirn (x0)
    1, 5, 6, 1, 6, 2, // Rechte Stirn (x1)
    4, 5, 1, 4, 1, 0, // Unterseite
  ]);
  return { vertices, indices };
}

export const PLAYGROUND_PLATFORMS: readonly WorldPlatformSpec[] = [
  {
    id: 'plat-shuttle',
    size: [2.6, 0.36, 2.6],
    start: [5.6, 0.25, 0],
    end: [9.0, 0.25, 0],
    speed: 0.9,
    pauseSec: 0.45,
    phase: 0,
  },
];

export const PLAYGROUND_SENSORS: readonly WorldSensorSpec[] = [
  { id: 'star-1', kind: 'collectible', position: [0, 0.9, -2.5], half: [0.55, 0.75, 0.55], tag: 'stern' },
  { id: 'star-2', kind: 'collectible', position: [-8.8, 1.85, 0], half: [0.55, 0.75, 0.55], tag: 'stern' },
  { id: 'star-3', kind: 'collectible', position: [7.3, 1.35, 0], half: [0.65, 0.85, 0.65], tag: 'stern' },
  { id: 'star-4', kind: 'collectible', position: [12.0, 3.95, -4.4], half: [0.55, 0.75, 0.55], tag: 'stern' },
  { id: 'star-5', kind: 'collectible', position: [-5.0, 1.45, 2.1], half: [0.6, 0.85, 0.6], tag: 'stern' },
  { id: 'spring-east', kind: 'spring', position: [12.0, 0.85, -0.3], half: [0.85, 0.35, 0.85], boost: 11.6, tag: 'feder' },
  { id: 'cp-plateau', kind: 'checkpoint', position: [-8.8, 1.04, 1.6], half: [0.95, 0.9, 0.95], tag: 'rast' },
  { id: 'goal-arch', kind: 'goal', position: [12.0, 3.8, -5.2], half: [1.3, 1.0, 0.9], tag: 'ziel' },
  { id: 'hazard-void', kind: 'hazard', position: [2, -5.5, -1], half: [35, 1.5, 35], tag: 'tief' },
];

export const PLAYGROUND_STARS = PLAYGROUND_SENSORS.filter((s) => s.kind === 'collectible');

export const PLAYGROUND_NPC = {
  id: 'npc-wirt',
  name: 'Wirt Bruno',
  specText: 'haut:3;haare:undercut.1;statur:gross;oben:lederwams.9;unten:reithose.11;schuhe:stulpenstiefel.11',
  pos: [2.6, 0, 2.4] as Vec3,
  yaw: -2.4,
  greetDistance: 3.4,
} as const;

export interface PlaygroundVoxelProp {
  blueprint: VoxelBlueprint;
  position: Vec3;
  yaw?: number;
}

export const PLAYGROUND_VOXEL_PROPS: readonly PlaygroundVoxelProp[] = [
  {
    position: [-2.8, 0, -2.8],
    yaw: 0.4,
    blueprint: {
      id: 'prop-wegweiser',
      bounds: [1.1, 1.9, 0.5],
      boxes: [
        { at: [0, 0.85, 0], size: [0.22, 1.7, 0.22], color: '#6e4726' },
        { at: [0.1, 1.45, 0], size: [0.95, 0.3, 0.14], color: '#d7a95f' },
        { at: [-0.08, 1.05, 0], size: [0.82, 0.26, 0.14], color: '#c48d44' },
      ],
    },
  },
  {
    position: [3.2, 0, 2.8],
    blueprint: {
      id: 'prop-laterne',
      bounds: [0.8, 2.3, 0.8],
      boxes: [
        { at: [0, 0.15, 0], size: [0.46, 0.3, 0.46], color: '#7a756f' },
        { at: [0, 1.15, 0], size: [0.18, 1.8, 0.18], color: '#4d3624' },
        { at: [0.24, 1.98, 0], size: [0.52, 0.12, 0.14], color: '#4d3624' },
        { at: [0.4, 1.72, 0], size: [0.26, 0.34, 0.26], color: '#f3c15b', glow: true },
      ],
    },
  },
  {
    position: [-10.1, 0.96, -1.7],
    blueprint: {
      id: 'prop-baum',
      bounds: [2.0, 3.2, 2.0],
      boxes: [
        { at: [0, 0.75, 0], size: [0.42, 1.5, 0.42], color: '#6d4525' },
        { at: [0, 1.85, 0], size: [1.75, 0.9, 1.75], color: '#4d7c3e' },
        { at: [0.12, 2.45, -0.1], size: [1.3, 0.75, 1.3], color: '#609349' },
        { at: [-0.05, 2.9, 0.05], size: [0.8, 0.45, 0.8], color: '#77aa58' },
      ],
    },
  },
  {
    position: [12.0, 3.0, -5.6],
    blueprint: {
      id: 'prop-tor',
      bounds: [2.8, 2.6, 0.6],
      boxes: [
        { at: [-1.1, 1.1, 0], size: [0.36, 2.2, 0.36], color: '#6e4726' },
        { at: [1.1, 1.1, 0], size: [0.36, 2.2, 0.36], color: '#6e4726' },
        { at: [0, 2.28, 0], size: [2.75, 0.42, 0.48], color: '#c48f3e' },
        { at: [0, 2.55, 0], size: [0.55, 0.35, 0.35], color: '#f0bf4d', glow: true },
      ],
    },
  },
];

export function buildPlaygroundStaticColliders(): WorldStaticColliderSpec[] {
  const ramp = buildRampTrimesh(PLAYGROUND_RAMP);
  return [
    ...PLAYGROUND_STATIC_BLOCKS.map(
      (b): WorldStaticColliderSpec => ({
        kind: 'cuboid',
        id: b.id,
        position: [b.position[0], b.position[1], b.position[2]],
        half: [b.size[0] / 2, b.size[1] / 2, b.size[2] / 2],
      }),
    ),
    {
      kind: 'trimesh',
      id: PLAYGROUND_RAMP.id,
      vertices: ramp.vertices,
      indices: ramp.indices,
    },
  ];
}

/**
 * Erzeugt die sichtbaren Block-Boxen ohne koplanare Oberseiten oder überlappende Zierleisten
 * (sonst entsteht Z-Fighting auf Podesten und Treppenstufen, #1615).
 */
export function buildPlaygroundTerrainBoxes(
  blocks: readonly PlaygroundBlock[] = PLAYGROUND_STATIC_BLOCKS,
): VoxelBox[] {
  const boxes: VoxelBox[] = [];
  for (const block of blocks) {
    const [x, y, z] = block.position;
    const [w, h, d] = block.size;
    const topY = y + h / 2;
    const bottomY = y - h / 2;
    if (block.trimColor && h > 0.2) {
      const capH = Math.min(0.14, h * 0.25);
      const baseH = h - capH;
      const inset = Math.min(0.08, Math.min(w, d) * 0.12);
      boxes.push({
        at: [x, topY - capH / 2, z],
        size: [w, capH, d],
        color: block.color,
        outline: false,
      });
      boxes.push({
        at: [x, bottomY + baseH / 2, z],
        size: [w - inset, baseH, d - inset],
        color: block.trimColor,
        outline: false,
      });
    } else {
      boxes.push({
        at: [x, y, z],
        size: [w, h, d],
        color: block.color,
        outline: false,
      });
    }
  }
  return boxes;
}

const cleanZero = (n: number): number => (n === 0 ? 0 : n);

/** Projiziert Stick-/WASD-Eingaben relativ zu Kamera-Modus und aktuellem `lookYaw` in Welt-XZ. */
export function projectMoveToWorld(move: Vec2, cameraMode: WorldCameraMode, lookYaw: number): { x: number; z: number } {
  const rightInput = Number.isFinite(move[0]) ? move[0] : 0;
  const forwardInput = Number.isFinite(move[1]) ? move[1] : 0;

  if (cameraMode === 'side25d') {
    return { x: cleanZero(rightInput), z: cleanZero(-forwardInput * 0.5) };
  }
  if (cameraMode === 'topdown' || cameraMode === 'vrDiorama') {
    return { x: cleanZero(rightInput), z: cleanZero(-forwardInput) };
  }

  // `third` und `first`: Blickrichtung (-sin(yaw), -cos(yaw)), Rechtsvektor (cos(yaw), -sin(yaw)).
  const yaw = Number.isFinite(lookYaw) ? lookYaw : 0;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  return {
    x: cleanZero(rightInput * cos - forwardInput * sin),
    z: cleanZero(-rightInput * sin - forwardInput * cos),
  };
}

function dist3(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function roundVec3(v: Vec3): Vec3 {
  const r = (n: number) => Math.round((Number.isFinite(n) ? n : 0) * 1000) / 1000;
  return [r(v[0]), r(v[1]), r(v[2])];
}

export interface PlaygroundContextInput {
  camera: WorldCameraMode;
  tick: number;
  playerPos: Vec3;
  playerVel: Vec3;
  grounded: boolean;
  clip: string;
  score: number;
  collectedIds: ReadonlySet<string>;
  platformPositions?: ReadonlyMap<string, Vec3>;
  remotePlayers?: readonly { id: string; pos: Vec3 }[];
  metrics?: WorldContextMetrics;
}

/** Baut den maschinenlesbaren Agenten-Kontext `WorldContext` für `#/spielwiese`. */
export function buildPlaygroundContext(input: PlaygroundContextInput): WorldContext {
  const objects: WorldContextObject[] = [];

  for (const plat of PLAYGROUND_PLATFORMS) {
    const pos = input.platformPositions?.get(plat.id) ?? plat.start;
    objects.push({
      id: plat.id,
      kind: 'platform',
      pos: roundVec3(pos),
      dist: Math.round(dist3(input.playerPos, pos) * 1000) / 1000,
    });
  }

  for (const sensor of PLAYGROUND_SENSORS) {
    if (sensor.kind === 'hazard') continue;
    if (sensor.kind === 'collectible' && input.collectedIds.has(sensor.id)) continue;
    const kind =
      sensor.kind === 'collectible'
        ? 'collectible'
        : sensor.kind === 'goal'
          ? 'goal'
          : 'trigger';
    objects.push({
      id: sensor.id,
      kind,
      pos: roundVec3(sensor.position),
      dist: Math.round(dist3(input.playerPos, sensor.position) * 1000) / 1000,
    });
  }

  objects.push({
    id: PLAYGROUND_NPC.id,
    kind: 'npc',
    pos: roundVec3(PLAYGROUND_NPC.pos),
    dist: Math.round(dist3(input.playerPos, PLAYGROUND_NPC.pos) * 1000) / 1000,
  });

  if (input.remotePlayers) {
    for (const remote of input.remotePlayers) {
      objects.push({
        id: `player:${remote.id}`,
        kind: 'player',
        pos: roundVec3(remote.pos),
        dist: Math.round(dist3(input.playerPos, remote.pos) * 1000) / 1000,
      });
    }
  }

  objects.sort((a, b) => a.dist - b.dist || a.id.localeCompare(b.id));

  return {
    worldId: PLAYGROUND_WORLD_ID,
    camera: input.camera,
    tick: Math.max(0, Math.floor(input.tick)),
    player: {
      pos: roundVec3(input.playerPos),
      vel: roundVec3(input.playerVel),
      grounded: Boolean(input.grounded),
      clip: input.clip || 'stehen',
      score: Math.max(0, Math.floor(input.score)),
    },
    nearbyObjects: objects,
    ...(input.metrics
      ? {
          metrics: {
            fps: Math.max(0, Math.round(input.metrics.fps)),
            drawCalls: Math.max(0, Math.round(input.metrics.drawCalls)),
            triangles: Math.max(0, Math.round(input.metrics.triangles)),
            lights: Math.max(0, Math.round(input.metrics.lights)),
          },
        }
      : {}),
  };
}

/** Prüft aktuelle Laufzeitwerte der Spielwiese gegen `PLAYGROUND_BUDGET` (`PERF_BUDGET`). */
export function playgroundBudgetWarnings(metrics: WorldContextMetrics): string[] {
  const warnings: string[] = [];
  if (metrics.lights > PLAYGROUND_BUDGET.lights) {
    warnings.push(`Lichter über Budget (${metrics.lights} > ${PLAYGROUND_BUDGET.lights})`);
  }
  if (metrics.drawCalls > PLAYGROUND_BUDGET.calls) {
    warnings.push(`Draw Calls über Budget (${metrics.drawCalls} > ${PLAYGROUND_BUDGET.calls})`);
  }
  if (metrics.triangles > PLAYGROUND_BUDGET.triangles) {
    warnings.push(`Dreiecke über Budget (${metrics.triangles} > ${PLAYGROUND_BUDGET.triangles})`);
  }
  return warnings;
}
