import {
  DEFAULT_CHARACTER_CONFIG,
  createCharacterMotionState,
  finishCharacterMotion,
  stepCharacterVelocity,
  type CharacterMotionState,
  type CharacterMoveInput,
} from '@brett-und-blatt/physik3d/character';
import {
  WORLD_CAMERA_MODES,
  createFigureAnimState,
  stepFigureAnim,
  type FigureAnimState,
  type Vec2,
  type Vec3,
  type WorldCameraMode,
  type WorldContext,
  type WorldContextMetrics,
  type WorldContextObject,
  type WorldInput,
  type WorldModule,
} from '@brett-und-blatt/welt3d/light';
import {
  buildingSpecById,
  effectiveFootprint,
  gridToWorldCenter,
} from './catalog';
import { ERLEBNIS_BLOCKS, isPlayableGround } from './erlebnis';
import { meta } from './meta';
import { applyBrezel3dEvent, type Brezel3dNetEvent } from './net';
import {
  DEFAULT_VILLAGE_SPAWN,
  cloneVillage,
  createStarterVillage,
  findSafePlayerSpot,
  type BuildMode,
  type VillageDocument,
} from './village';

/*
 * Reines `WorldModule` für „Brezelbach 3D“ (#1611, W7 #1619):
 * deterministische Dorfinsel-Simulation für Vertragstests (`worldContractChecks`)
 * sowie `buildBrezel3dContext` für `window.__worldContext`.
 * Strikt frei von `three`, Rapier, React und DOM.
 */

export interface Brezel3dPlayerState {
  id: string;
  seat: number;
  motion: CharacterMotionState;
  yaw: number;
  anim: FigureAnimState;
}

export interface Brezel3dState {
  tick: number;
  elapsedMs: number;
  camera: WorldCameraMode;
  doc: VillageDocument;
  players: Brezel3dPlayerState[];
}

export type Brezel3dSnapshot = Brezel3dState;

interface Aabb {
  cx: number;
  cy: number;
  cz: number;
  hx: number;
  hy: number;
  hz: number;
}

function parseCamera(raw: unknown): WorldCameraMode {
  return typeof raw === 'string' && (WORLD_CAMERA_MODES as readonly string[]).includes(raw)
    ? (raw as WorldCameraMode)
    : 'topdown';
}

function parseMode(raw: unknown): BuildMode {
  return raw === 'baukasse' ? 'baukasse' : 'kreativ';
}

function buildAabbs(doc: VillageDocument): Aabb[] {
  const list: Aabb[] = [{ cx: 0, cy: -0.6, cz: 0, hx: 17, hy: 0.6, hz: 17 }];
  // Erlebnisstreifen (Boden, Mühle, Turm, Schacht): feste Blöcke ohne Oberflächen-Wirkung.
  for (const b of ERLEBNIS_BLOCKS) {
    list.push({ cx: b.center[0], cy: b.center[1], cz: b.center[2], hx: b.size[0] / 2, hy: b.size[1] / 2, hz: b.size[2] / 2 });
  }
  for (const it of doc.items) {
    const spec = buildingSpecById(it.typeId);
    if (!spec || spec.walkable) continue;
    const [effW, effD] = effectiveFootprint(spec, it.rot);
    const [cx, cz] = gridToWorldCenter(it.gx, it.gz, spec, it.rot);
    const hx = Math.max(0.32, effW * 2 * 0.36);
    const hz = Math.max(0.32, effD * 2 * 0.36);
    const hy = Math.max(0.35, spec.heightMeters * 0.5);
    list.push({ cx, cy: hy, cz, hx, hy, hz });
  }
  return list;
}

function movePure(
  prev: CharacterMotionState,
  delta: Vec3,
  aabbs: readonly Aabb[],
): { pos: Vec3; actualDelta: Vec3; grounded: boolean } {
  const r = DEFAULT_CHARACTER_CONFIG.radius;
  const h = DEFAULT_CHARACTER_CONFIG.halfHeight * 2 + r * 2;
  let x = prev.pos[0];
  let y = prev.pos[1];
  let z = prev.pos[2];

  let resolvedY = y + delta[1];
  let grounded = false;
  for (const box of aabbs) {
    if (Math.abs(x - box.cx) > box.hx + r - 1e-4) continue;
    if (Math.abs(z - box.cz) > box.hz + r - 1e-4) continue;
    const top = box.cy + box.hy;
    if (delta[1] <= 0 && y >= top - 0.12 && resolvedY <= top + 1e-4) {
      resolvedY = top;
      grounded = true;
    }
  }
  y = resolvedY;

  let resolvedX = x + delta[0];
  for (const box of aabbs) {
    if (Math.abs(z - box.cz) > box.hz + r - 1e-4) continue;
    const top = box.cy + box.hy;
    const bottom = box.cy - box.hy;
    if (y >= top - 1e-4 || y + h <= bottom + 1e-4) continue;
    if (Math.abs(resolvedX - box.cx) < box.hx + r) {
      if (x <= box.cx - box.hx - r + 0.05) resolvedX = box.cx - box.hx - r - 1e-4;
      else if (x >= box.cx + box.hx + r - 0.05) resolvedX = box.cx + box.hx + r + 1e-4;
    }
  }
  x = resolvedX;

  let resolvedZ = z + delta[2];
  for (const box of aabbs) {
    if (Math.abs(x - box.cx) > box.hx + r - 1e-4) continue;
    const top = box.cy + box.hy;
    const bottom = box.cy - box.hy;
    if (y >= top - 1e-4 || y + h <= bottom + 1e-4) continue;
    if (Math.abs(resolvedZ - box.cz) < box.hz + r) {
      if (z <= box.cz - box.hz - r + 0.05) resolvedZ = box.cz - box.hz - r - 1e-4;
      else if (z >= box.cz + box.hz + r - 0.05) resolvedZ = box.cz + box.hz + r + 1e-4;
    }
  }
  z = resolvedZ;

  return {
    pos: [x, y, z],
    actualDelta: [x - prev.pos[0], y - prev.pos[1], z - prev.pos[2]],
    grounded,
  };
}

const cleanZero = (n: number): number => (Math.abs(n) < 1e-7 ? 0 : n);

export function projectBrezel3dMove(
  move: Vec2,
  cameraMode: WorldCameraMode,
  lookYaw: number,
  dioramaSpin = 0,
): { x: number; z: number } {
  const rightInput = Number.isFinite(move[0]) ? move[0] : 0;
  const forwardInput = Number.isFinite(move[1]) ? move[1] : 0;
  if (cameraMode === 'topdown') {
    return { x: cleanZero(rightInput), z: cleanZero(-forwardInput) };
  }
  if (cameraMode === 'vrDiorama') {
    // Das Tischmodell lässt sich in Vierteln drehen: die Eingabe zurückdrehen, damit „vor“ vom Spieler weg bleibt.
    const spin = (dioramaSpin * Math.PI) / 2;
    const c = Math.cos(spin);
    const s = Math.sin(spin);
    return { x: cleanZero(rightInput * c + forwardInput * s), z: cleanZero(rightInput * s - forwardInput * c) };
  }
  if (cameraMode === 'side25d') {
    return { x: cleanZero(rightInput), z: cleanZero(-forwardInput * 0.5) };
  }
  const yaw = Number.isFinite(lookYaw) ? lookYaw : 0;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  return {
    x: cleanZero(rightInput * cos - forwardInput * sin),
    z: cleanZero(-rightInput * sin - forwardInput * cos),
  };
}

const r3 = (n: number): number => Math.round((Number.isFinite(n) ? n : 0) * 1000) / 1000;
const roundVec3 = (v: Vec3): Vec3 => [r3(v[0]), r3(v[1]), r3(v[2])];

export interface Brezel3dContextInput {
  doc: VillageDocument;
  camera: WorldCameraMode;
  tick: number;
  playerPos: Vec3;
  playerVel: Vec3;
  grounded: boolean;
  clip: string;
  remotePlayers?: readonly { id: string; pos: Vec3 }[];
  metrics?: WorldContextMetrics;
}

/** Baut das maschinenlesbare `WorldContext`-Objekt für `worldModule.contextOf` und `window.__worldContext`. */
export function buildBrezel3dContext(input: Brezel3dContextInput): WorldContext {
  const objects: WorldContextObject[] = [];
  for (const item of input.doc.items) {
    const spec = buildingSpecById(item.typeId);
    if (!spec) continue;
    const [cx, cz] = gridToWorldCenter(item.gx, item.gz, spec, item.rot);
    const pos: Vec3 = [cx, 0, cz];
    const dist = Math.hypot(input.playerPos[0] - cx, input.playerPos[1], input.playerPos[2] - cz);
    objects.push({
      id: `${item.typeId}:${item.id}`,
      kind: 'building',
      pos: roundVec3(pos),
      dist: r3(dist),
    });
  }

  if (input.remotePlayers) {
    for (const remote of input.remotePlayers) {
      const dist = Math.hypot(
        input.playerPos[0] - remote.pos[0],
        input.playerPos[1] - remote.pos[1],
        input.playerPos[2] - remote.pos[2],
      );
      objects.push({
        id: `player:${remote.id}`,
        kind: 'player',
        pos: roundVec3(remote.pos),
        dist: r3(dist),
      });
    }
  }

  objects.sort((a, b) => a.dist - b.dist);

  return {
    worldId: meta.id,
    camera: input.camera,
    tick: input.tick,
    player: {
      pos: roundVec3(input.playerPos),
      vel: roundVec3(input.playerVel),
      grounded: input.grounded,
      clip: input.clip,
      score: input.doc.items.length,
    },
    nearbyObjects: objects.slice(0, 14),
    ...(input.metrics ? { metrics: input.metrics } : {}),
  };
}

function createPlayerState(id: string, seat: number, doc: VillageDocument): Brezel3dPlayerState {
  const offsetX = seat === 0 ? 0 : (seat % 2 === 1 ? -1 : 1) * Math.ceil(seat * 0.5) * 1.4;
  const preferred: Vec3 = [DEFAULT_VILLAGE_SPAWN[0] + offsetX, DEFAULT_VILLAGE_SPAWN[1], DEFAULT_VILLAGE_SPAWN[2]];
  const spawn = findSafePlayerSpot(doc.items, preferred);
  return {
    id,
    seat,
    motion: createCharacterMotionState([spawn[0], spawn[1], spawn[2]]),
    yaw: Math.PI,
    anim: createFigureAnimState('person', seat + 1),
  };
}

function createInitialState(playerCount: number, options: Record<string, unknown>): Brezel3dState {
  const count = Math.max(meta.players.min, Math.min(meta.players.max, Math.trunc(playerCount)));
  const doc = createStarterVillage(parseMode(options.mode));
  const players: Brezel3dPlayerState[] = [];
  for (let i = 0; i < count; i += 1) {
    players.push(createPlayerState(`p${i}`, i, doc));
  }
  return {
    tick: 0,
    elapsedMs: 0,
    camera: parseCamera(options.camera),
    doc,
    players,
  };
}

function cloneState(state: Brezel3dState): Brezel3dState {
  return {
    tick: state.tick,
    elapsedMs: state.elapsedMs,
    camera: state.camera,
    doc: cloneVillage(state.doc),
    players: state.players.map((p) => ({
      ...p,
      motion: {
        ...p.motion,
        pos: [p.motion.pos[0], p.motion.pos[1], p.motion.pos[2]],
        vel: [p.motion.vel[0], p.motion.vel[1], p.motion.vel[2]],
        checkpoint: [p.motion.checkpoint[0], p.motion.checkpoint[1], p.motion.checkpoint[2]],
      },
      anim: { ...p.anim },
    })),
  };
}

export const worldModule: WorldModule<Brezel3dState, Brezel3dNetEvent, Brezel3dSnapshot> = {
  info: meta,

  setup(playerCount, options) {
    return createInitialState(playerCount, options);
  },

  step(state, inputs: ReadonlyMap<string, WorldInput>, dtSeconds) {
    const safeDt = Number.isFinite(dtSeconds) && dtSeconds > 0 ? Math.min(dtSeconds, 0.1) : 1 / 60;
    const dtMs = safeDt * 1000;
    const next = cloneState(state);
    next.tick += 1;
    next.elapsedMs += dtMs;
    const aabbs = buildAabbs(next.doc);
    const events: Brezel3dNetEvent[] = [];

    for (const player of next.players) {
      const raw = inputs.get(player.id);
      const worldMove = raw ? projectBrezel3dMove(raw.move, next.camera, raw.lookYaw) : { x: 0, z: 0 };
      const moveInput: CharacterMoveInput = {
        moveX: worldMove.x,
        moveZ: worldMove.z,
        jumpHeld: Boolean(raw?.jumpHeld),
        jumpPressed: Boolean(raw?.jumpPressed),
        sprintHeld: Boolean(raw?.sprintHeld),
        actionPressed: Boolean(raw?.actionPressed),
        climbAxis: Number.isFinite(raw?.move[1]) ? (raw?.move[1] as number) : 0,
      };
      const velStep = stepCharacterVelocity(player.motion, moveInput, safeDt);
      const moved = movePure(player.motion, velStep.desiredDelta, aabbs);
      let nextMotion = finishCharacterMotion(
        velStep.state,
        [moved.pos[0], moved.pos[1], moved.pos[2]],
        [moved.actualDelta[0], moved.actualDelta[1], moved.actualDelta[2]],
        moved.grounded,
        velStep.jumped,
        safeDt,
        null,
        DEFAULT_CHARACTER_CONFIG.coyoteTimeMs,
        [0, 0, 0],
      );
      if (nextMotion.pos[1] < -4 || !isPlayableGround(nextMotion.pos[0], nextMotion.pos[2], -1)) {
        const safe = findSafePlayerSpot(next.doc.items, DEFAULT_VILLAGE_SPAWN);
        nextMotion = {
          ...nextMotion,
          pos: [safe[0], safe[1], safe[2]],
          vel: [0, 0, 0],
          grounded: true,
          coyoteMs: 0,
          jumpBufferMs: 0,
          jumpCutApplied: false,
          standingPlatformId: null,
        };
      }
      player.motion = nextMotion;

      const speedXZ = Math.hypot(nextMotion.vel[0], nextMotion.vel[2]);
      if (speedXZ > 0.2) {
        const targetYaw = Math.atan2(nextMotion.vel[0], nextMotion.vel[2]);
        let diff = targetYaw - player.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff <= -Math.PI) diff += Math.PI * 2;
        player.yaw += diff * Math.min(1, safeDt * 12);
      }
      player.anim = stepFigureAnim(
        player.anim,
        { vel: nextMotion.vel, grounded: nextMotion.grounded, action: raw?.emote ?? null },
        dtMs,
      );
    }

    return { state: next, events };
  },

  applyRemoteEvent(state, event): Brezel3dState {
    const nextDoc = applyBrezel3dEvent(state.doc, event, event.by, 'p0');
    if (!nextDoc) return state;
    const next = cloneState(state);
    next.doc = nextDoc;
    return next;
  },

  snapshot(state): Brezel3dSnapshot {
    return cloneState(state);
  },

  restore(snapshot): Brezel3dState {
    return cloneState(snapshot);
  },

  contextOf(state, localPlayerId): WorldContext {
    const local = state.players.find((p) => p.id === localPlayerId) ?? state.players[0];
    if (!local) {
      return { worldId: meta.id, camera: state.camera, tick: state.tick, player: null, nearbyObjects: [] };
    }
    return buildBrezel3dContext({
      doc: state.doc,
      camera: state.camera,
      tick: state.tick,
      playerPos: local.motion.pos,
      playerVel: local.motion.vel,
      grounded: local.motion.grounded,
      clip: local.anim.clip,
      remotePlayers: state.players
        .filter((p) => p.id !== local.id)
        .map((p) => ({ id: p.id, pos: p.motion.pos })),
    });
  },
};
