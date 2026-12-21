import { figureFromSeed, serializePlayerFigure } from '@brett-und-blatt/engine';
import {
  DEFAULT_CHARACTER_CONFIG,
  applySensorOutcome,
  createCharacterMotionState,
  finishCharacterMotion,
  sampleMovingPlatform,
  stepCharacterVelocity,
  type CharacterMotionState,
  type CharacterMoveInput,
  type WorldPlatformSpec,
  type WorldSensorSpec,
} from '@brett-und-blatt/physik3d/character';
import {
  createFigureAnimState,
  emptyWorldInput,
  stepFigureAnim,
  type FigureAnimState,
  type Vec3,
  type WorldCameraMode,
  type WorldContext,
  type WorldContextMetrics,
  type WorldContextObject,
  type WorldInput,
  type WorldModule,
  type WorldStepResult,
} from '@brett-und-blatt/welt3d/light';
import {
  getGipfelCourse,
  projectGipfelMove,
  type GipfelCourseId,
  type GipfelCourseSpec,
  type GipfelStaticBlock,
} from './courses';
import { appendGhostSample, type GhostSampleTuple } from './ghost';
import { meta } from './meta';

/*
 * Reine deterministische `WorldModule`-Simulation für „Gipfelhüpfer“ (#1611, W6 #1618).
 * Strikt frei von `three`, `@react-three/*`, Rapier und DOM-APIs.
 */

export interface GipfelPlayerState {
  id: string;
  seat: number;
  name: string;
  figure: string;
  motion: CharacterMotionState;
  anim: FigureAnimState;
  yaw: number;
  score: number;
  finishedAtMs: number | null;
  respawnCount: number;
}

export interface GipfelState {
  courseId: GipfelCourseId;
  riddlesEnabled: boolean;
  camera: WorldCameraMode;
  tick: number;
  elapsedMs: number;
  seed: string;
  players: GipfelPlayerState[];
  collectedStars: string[];
  unlockedGates: string[];
  activeSwitches: Record<string, number>;
  ghostSamples: GhostSampleTuple[];
  pendingGates: Record<string, string>;
}

export type GipfelEvent =
  | { type: 'star'; starId: string; courseId: GipfelCourseId; by: string }
  | { type: 'checkpoint'; checkpointId: string; by: string }
  | { type: 'spring'; springId: string; by: string }
  | { type: 'respawn'; by: string }
  | { type: 'gateOpen'; gateId: string; bridgeBlockId: string; courseId: GipfelCourseId; by: string }
  | { type: 'switch'; switchId: string; active: boolean; courseId: GipfelCourseId; by: string }
  | { type: 'finish'; courseId: GipfelCourseId; timeMs: number; stars: number; by: string }
  | { type: 'course'; courseId: GipfelCourseId; by: string };

export type GipfelSnapshot = GipfelState;

interface Aabb {
  id: string;
  cx: number;
  cy: number;
  cz: number;
  hx: number;
  hy: number;
  hz: number;
  platformId: string | null;
}

function blockToAabb(b: GipfelStaticBlock): Aabb {
  return {
    id: b.id,
    cx: b.center[0],
    cy: b.center[1],
    cz: b.center[2],
    hx: b.size[0] * 0.5,
    hy: b.size[1] * 0.5,
    hz: b.size[2] * 0.5,
    platformId: null,
  };
}

function platformToAabb(p: WorldPlatformSpec, elapsedSec: number): Aabb {
  const pos = sampleMovingPlatform(p, elapsedSec);
  return {
    id: p.id,
    cx: pos[0],
    cy: pos[1],
    cz: pos[2],
    hx: p.size[0] * 0.5,
    hy: p.size[1] * 0.5,
    hz: p.size[2] * 0.5,
    platformId: p.id,
  };
}

function activeCollidersForState(
  course: GipfelCourseSpec,
  unlockedGates: ReadonlySet<string>,
  activeSwitches: Readonly<Record<string, number>>,
  elapsedSec: number,
): Aabb[] {
  const list: Aabb[] = course.blocks.map(blockToAabb);

  for (const br of course.bridges) {
    const isGateUnlocked = unlockedGates.has(br.unlockKey);
    const isSwitchOpen = (activeSwitches[br.unlockKey] ?? 0) > 0;
    if (isGateUnlocked || isSwitchOpen) {
      list.push(blockToAabb(br));
    }
  }

  for (const p of course.platforms) {
    list.push(platformToAabb(p, elapsedSec));
  }

  return list;
}

function overlapsSensor(pos: Vec3, sensor: WorldSensorSpec): boolean {
  const r = DEFAULT_CHARACTER_CONFIG.radius;
  const h = DEFAULT_CHARACTER_CONFIG.halfHeight * 2 + r * 2;
  const cy = pos[1] + h * 0.5;
  return (
    Math.abs(pos[0] - sensor.position[0]) <= sensor.half[0] + r &&
    Math.abs(cy - sensor.position[1]) <= sensor.half[1] + h * 0.5 &&
    Math.abs(pos[2] - sensor.position[2]) <= sensor.half[2] + r
  );
}

/** Reine AABB-Swept-Box-Lösung passend zu `WorldPhysics` für schnelle Vitest-Contract-Prüfungen. */
function moveCharacterPure(
  prevMotion: CharacterMotionState,
  desiredDelta: Vec3,
  colliders: readonly Aabb[],
): { pos: Vec3; actualDelta: Vec3; grounded: boolean; standingPlatformId: string | null } {
  const radius = DEFAULT_CHARACTER_CONFIG.radius;
  const height = DEFAULT_CHARACTER_CONFIG.halfHeight * 2 + radius * 2;
  const autostep = DEFAULT_CHARACTER_CONFIG.autostepMaxHeight;

  let x = prevMotion.pos[0];
  let y = prevMotion.pos[1];
  let z = prevMotion.pos[2];

  // 1. Vertikale Achse auflösen
  const targetY = y + desiredDelta[1];
  let grounded = false;
  let standingPlatformId: string | null = null;
  let resolvedY = targetY;

  for (const box of colliders) {
    if (Math.abs(x - box.cx) > box.hx + radius - 1e-4) continue;
    if (Math.abs(z - box.cz) > box.hz + radius - 1e-4) continue;
    const top = box.cy + box.hy;
    const bottom = box.cy - box.hy;

    if (desiredDelta[1] <= 0 && y >= top - 0.12 && resolvedY <= top + 1e-4) {
      resolvedY = top;
      grounded = true;
      standingPlatformId = box.platformId;
    } else if (desiredDelta[1] > 0 && y + height <= bottom + 0.1 && resolvedY + height > bottom) {
      resolvedY = bottom - height;
    }
  }
  y = resolvedY;

  // 2. Horizontale X-Achse mit optionalem Autostep
  let resolvedX = x + desiredDelta[0];
  for (const box of colliders) {
    if (Math.abs(z - box.cz) > box.hz + radius - 1e-4) continue;
    const top = box.cy + box.hy;
    const bottom = box.cy - box.hy;
    if (y >= top - 1e-4 || y + height <= bottom + 1e-4) continue;
    if (Math.abs(resolvedX - box.cx) < box.hx + radius) {
      const stepDelta = top - y;
      if (grounded && stepDelta > 0 && stepDelta <= autostep) {
        y = top;
      } else if (x <= box.cx - box.hx - radius + 0.05) {
        resolvedX = box.cx - box.hx - radius - 1e-4;
      } else if (x >= box.cx + box.hx + radius - 0.05) {
        resolvedX = box.cx + box.hx + radius + 1e-4;
      }
    }
  }
  x = resolvedX;

  // 3. Horizontale Z-Achse mit optionalem Autostep
  let resolvedZ = z + desiredDelta[2];
  for (const box of colliders) {
    if (Math.abs(x - box.cx) > box.hx + radius - 1e-4) continue;
    const top = box.cy + box.hy;
    const bottom = box.cy - box.hy;
    if (y >= top - 1e-4 || y + height <= bottom + 1e-4) continue;
    if (Math.abs(resolvedZ - box.cz) < box.hz + radius) {
      const stepDelta = top - y;
      if (grounded && stepDelta > 0 && stepDelta <= autostep) {
        y = top;
      } else if (z <= box.cz - box.hz - radius + 0.05) {
        resolvedZ = box.cz - box.hz - radius - 1e-4;
      } else if (z >= box.cz + box.hz + radius - 0.05) {
        resolvedZ = box.cz + box.hz + radius + 1e-4;
      }
    }
  }
  z = resolvedZ;

  return {
    pos: [x, y, z],
    actualDelta: [x - prevMotion.pos[0], y - prevMotion.pos[1], z - prevMotion.pos[2]],
    grounded,
    standingPlatformId,
  };
}

function approachAngle(current: number, target: number, alpha: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff <= -Math.PI) diff += Math.PI * 2;
  let next = current + diff * Math.min(1, Math.max(0, alpha));
  while (next > Math.PI) next -= Math.PI * 2;
  while (next <= -Math.PI) next += Math.PI * 2;
  return next;
}

function hashIdSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  }
  return h >>> 0;
}

function cloneState(state: GipfelState): GipfelState {
  return JSON.parse(JSON.stringify(state)) as GipfelState;
}

function buildSensorsForCourse(course: GipfelCourseSpec, riddlesEnabled: boolean): WorldSensorSpec[] {
  const out: WorldSensorSpec[] = [];
  for (const cp of course.checkpoints) {
    out.push({ id: cp.id, kind: 'checkpoint', position: [cp.pos[0], cp.pos[1] + 0.75, cp.pos[2]], half: [1.0, 0.9, 1.0] });
  }
  for (const sp of course.springs) {
    out.push({ id: sp.id, kind: 'spring', position: [sp.pos[0], sp.pos[1] + 0.45, sp.pos[2]], half: [0.85, 0.5, 0.85], boost: sp.boost });
  }
  for (const st of course.stars) {
    out.push({ id: st.id, kind: 'collectible', position: [...st.pos], half: [0.65, 0.7, 0.65] });
  }
  if (riddlesEnabled) {
    for (const gate of course.riddleGates) {
      out.push({ id: gate.id, kind: 'gate', position: [...gate.gatePos], half: [...gate.gateHalf], tag: gate.bridgeBlockId });
    }
  }
  for (const sw of course.coopSwitches) {
    out.push({ id: sw.id, kind: 'trigger', position: [sw.pos[0], sw.pos[1] + 0.4, sw.pos[2]], half: [...sw.half], tag: sw.bridgeBlockId });
  }
  out.push({ id: `${course.id}-goal`, kind: 'goal', position: [course.goalPos[0], course.goalPos[1] + 1.0, course.goalPos[2]], half: [1.1, 1.2, 1.1] });
  return out;
}

function dist3(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

const r3 = (n: number): number => Math.round((Number.isFinite(n) ? n : 0) * 1000) / 1000;
const roundVec3 = (v: Vec3): Vec3 => [r3(v[0]), r3(v[1]), r3(v[2])];

export interface GipfelContextInput {
  course: GipfelCourseSpec;
  camera: WorldCameraMode;
  tick: number;
  playerPos: Vec3;
  playerVel: Vec3;
  grounded: boolean;
  clip: string;
  score: number;
  collectedIds: ReadonlySet<string>;
  unlockedGates?: ReadonlySet<string>;
  activeSwitches?: ReadonlySet<string>;
  platformPositions?: ReadonlyMap<string, Vec3>;
  ghostPos?: Vec3 | null;
  remotePlayers?: readonly { id: string; pos: Vec3 }[];
  metrics?: WorldContextMetrics;
}

/** Baut das maschinenlesbare `WorldContext`-Objekt für `worldModule.contextOf` und `window.__worldContext`. */
export function buildGipfelContext(input: GipfelContextInput): WorldContext {
  const objects: WorldContextObject[] = [];

  for (const b of input.course.blocks) {
    objects.push({
      id: b.id,
      kind: 'platform',
      pos: roundVec3(b.center),
      dist: r3(dist3(input.playerPos, b.center)),
    });
  }

  for (const p of input.course.platforms) {
    const pos = input.platformPositions?.get(p.id) ?? p.start;
    objects.push({
      id: p.id,
      kind: 'platform',
      pos: roundVec3(pos),
      dist: r3(dist3(input.playerPos, pos)),
    });
  }

  for (const s of input.course.stars) {
    if (input.collectedIds.has(s.id)) continue;
    objects.push({
      id: s.id,
      kind: 'collectible',
      pos: roundVec3(s.pos),
      dist: r3(dist3(input.playerPos, s.pos)),
    });
  }

  for (const cp of input.course.checkpoints) {
    objects.push({
      id: cp.id,
      kind: 'trigger',
      pos: roundVec3(cp.pos),
      dist: r3(dist3(input.playerPos, cp.pos)),
    });
  }

  for (const sp of input.course.springs) {
    objects.push({
      id: sp.id,
      kind: 'trigger',
      pos: roundVec3(sp.pos),
      dist: r3(dist3(input.playerPos, sp.pos)),
    });
  }

  for (const gate of input.course.riddleGates) {
    if (input.unlockedGates?.has(gate.id)) continue;
    objects.push({
      id: gate.id,
      kind: 'trigger',
      pos: roundVec3(gate.gatePos),
      dist: r3(dist3(input.playerPos, gate.gatePos)),
    });
  }

  for (const sw of input.course.coopSwitches) {
    objects.push({
      id: sw.id,
      kind: 'trigger',
      pos: roundVec3(sw.pos),
      dist: r3(dist3(input.playerPos, sw.pos)),
    });
  }

  for (const l of input.course.ladders ?? []) {
    objects.push({ id: l.id, kind: 'trigger', pos: roundVec3(l.pos), dist: r3(dist3(input.playerPos, l.pos)) });
  }
  for (const w of input.course.windZones ?? []) {
    objects.push({ id: w.id, kind: 'trigger', pos: roundVec3(w.pos), dist: r3(dist3(input.playerPos, w.pos)) });
  }
  for (const b of input.course.bars ?? []) {
    objects.push({ id: b.id, kind: 'trigger', pos: roundVec3(b.pos), dist: r3(dist3(input.playerPos, b.pos)) });
  }

  objects.push({
    id: `${input.course.id}-goal`,
    kind: 'goal',
    pos: roundVec3(input.course.goalPos),
    dist: r3(dist3(input.playerPos, input.course.goalPos)),
  });

  if (input.ghostPos) {
    objects.push({
      id: 'ghost-bestzeit',
      kind: 'npc',
      pos: roundVec3(input.ghostPos),
      dist: r3(dist3(input.playerPos, input.ghostPos)),
    });
  }

  if (input.remotePlayers) {
    for (const remote of input.remotePlayers) {
      objects.push({
        id: `player:${remote.id}`,
        kind: 'player',
        pos: roundVec3(remote.pos),
        dist: r3(dist3(input.playerPos, remote.pos)),
      });
    }
  }

  objects.sort((a, b) => a.dist - b.dist);
  const nearby = objects.slice(0, 14);
  const goalObj = objects.find((o) => o.kind === 'goal');
  if (goalObj && !nearby.some((o) => o.kind === 'goal')) {
    nearby[nearby.length - 1] = goalObj;
  }

  return {
    worldId: meta.id,
    camera: input.camera,
    tick: input.tick,
    player: {
      pos: roundVec3(input.playerPos),
      vel: roundVec3(input.playerVel),
      grounded: input.grounded,
      clip: input.clip,
      score: input.score,
    },
    nearbyObjects: nearby,
    ...(input.metrics ? { metrics: input.metrics } : {}),
  };
}

function createInitialState(seats: number, options: Record<string, string>, seed: string): GipfelState {
  const course = getGipfelCourse(options.course);
  const riddlesEnabled = options.riddles !== '0' || Boolean(course.riddlesRequired);
  const requestedCamera = options.camera as WorldCameraMode | undefined;
  const camera: WorldCameraMode =
    requestedCamera && (meta.cameras as readonly string[]).includes(requestedCamera)
      ? requestedCamera
      : course.defaultCamera;

  const count = Math.max(meta.players.min, Math.min(meta.players.max, Math.trunc(seats)));
  const players: GipfelPlayerState[] = [];
  for (let s = 0; s < count; s += 1) {
    const id = `p${s}`;
    const offsetX = count > 1 ? (s - (count - 1) * 0.5) * 0.65 : 0;
    const spawnPos: [number, number, number] = [course.spawn[0] + offsetX, course.spawn[1], course.spawn[2]];
    const figureSpec = figureFromSeed(`${seed}/${id}`);
    players.push({
      id,
      seat: s,
      name: `Hüpfer ${s + 1}`,
      figure: serializePlayerFigure(figureSpec),
      motion: createCharacterMotionState(spawnPos),
      anim: createFigureAnimState('person', hashIdSeed(`${seed}/${id}`)),
      yaw: Math.PI * 0.5,
      score: 0,
      finishedAtMs: null,
      respawnCount: 0,
    });
  }

  return {
    courseId: course.id,
    riddlesEnabled,
    camera,
    tick: 0,
    elapsedMs: 0,
    seed,
    players,
    collectedStars: [],
    unlockedGates: [],
    activeSwitches: {},
    ghostSamples: [[0, r3(course.spawn[0]), r3(course.spawn[1]), r3(course.spawn[2]), r3(Math.PI * 0.5), 0]],
    pendingGates: {},
  };
}

export const worldModule: WorldModule<GipfelState, GipfelEvent, GipfelSnapshot> = {
  info: meta,

  setup(seats, options, seed) {
    return createInitialState(seats, options, seed);
  },

  step(prevState, inputs, dt): WorldStepResult<GipfelState, GipfelEvent> {
    const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 1 / 60;
    const dtMs = safeDt * 1000;
    const next = cloneState(prevState);
    next.tick += 1;
    next.elapsedMs += dtMs;
    const elapsedSec = next.elapsedMs / 1000;

    const course = getGipfelCourse(next.courseId);
    const events: GipfelEvent[] = [];

    // Koop-Schalter-Timer herunterzählen
    for (const swId of Object.keys(next.activeSwitches)) {
      const rem = (next.activeSwitches[swId] ?? 0) - safeDt;
      if (rem <= 0) {
        delete next.activeSwitches[swId];
        events.push({ type: 'switch', switchId: swId, active: false, courseId: course.id, by: 'system' });
      } else {
        next.activeSwitches[swId] = r3(rem);
      }
    }

    const prevElapsedSec = (prevState.elapsedMs ?? 0) / 1000;
    const unlockedSet = new Set(next.unlockedGates);
    const colliders = activeCollidersForState(course, unlockedSet, next.activeSwitches, elapsedSec);
    const sensors = buildSensorsForCourse(course, next.riddlesEnabled);
    const collectedSet = new Set(next.collectedStars);

    for (const player of next.players) {
      const rawInput: WorldInput = inputs.get(player.id) ?? emptyWorldInput();
      const projected = projectGipfelMove(rawInput.move, next.camera, rawInput.lookYaw);
      const moveInput: CharacterMoveInput = {
        moveX: projected.x,
        moveZ: projected.z,
        jumpHeld: rawInput.jumpHeld,
        jumpPressed: rawInput.jumpPressed,
        sprintHeld: rawInput.sprintHeld,
      };

      // Bewegte Plattform unter den Füßen mitführen
      let platformDelta: [number, number, number] = [0, 0, 0];
      if (player.motion.grounded && player.motion.standingPlatformId) {
        const plat = course.platforms.find((p) => p.id === player.motion.standingPlatformId);
        if (plat) {
          const pPrev = sampleMovingPlatform(plat, prevElapsedSec);
          const pNow = sampleMovingPlatform(plat, elapsedSec);
          platformDelta = [pNow[0] - pPrev[0], pNow[1] - pPrev[1], pNow[2] - pPrev[2]];
        }
      }

      const velStep = stepCharacterVelocity(player.motion, moveInput, safeDt);
      const desiredDelta: Vec3 = [
        velStep.desiredDelta[0] + platformDelta[0],
        velStep.desiredDelta[1] + platformDelta[1],
        velStep.desiredDelta[2] + platformDelta[2],
      ];
      const moved = moveCharacterPure(player.motion, desiredDelta, colliders);

      let nextMotion = finishCharacterMotion(
        velStep.state,
        [moved.pos[0], moved.pos[1], moved.pos[2]],
        [moved.actualDelta[0], moved.actualDelta[1], moved.actualDelta[2]],
        moved.grounded,
        velStep.jumped,
        safeDt,
        moved.standingPlatformId,
        DEFAULT_CHARACTER_CONFIG.coyoteTimeMs,
        platformDelta,
      );

      // Fallzone unter den Plattformen (Kinderregel: sanfter Rücksprung)
      if (nextMotion.pos[1] < course.fallY) {
        nextMotion = {
          ...nextMotion,
          pos: [...nextMotion.checkpoint],
          vel: [0, 0, 0],
          grounded: false,
          coyoteMs: 0,
          jumpBufferMs: 0,
          jumpCutApplied: false,
          standingPlatformId: null,
        };
        player.respawnCount += 1;
        events.push({ type: 'respawn', by: player.id });
      } else {
        // Sensoren auswerten
        let gateTouch: string | null = null;
        for (const sensor of sensors) {
          if (!overlapsSensor(nextMotion.pos, sensor)) continue;
          if (sensor.kind === 'checkpoint') {
            const sameCp =
              Math.abs(nextMotion.checkpoint[0] - sensor.position[0]) < 0.25 &&
              Math.abs(nextMotion.checkpoint[2] - sensor.position[2]) < 0.25;
            if (!sameCp) {
              nextMotion = applySensorOutcome(nextMotion, sensor).state;
              events.push({ type: 'checkpoint', checkpointId: sensor.id, by: player.id });
            }
          } else if (sensor.kind === 'spring') {
            if (nextMotion.vel[1] <= 3.0) {
              nextMotion = applySensorOutcome(nextMotion, sensor).state;
              events.push({ type: 'spring', springId: sensor.id, by: player.id });
            }
          } else if (sensor.kind === 'collectible') {
            if (!collectedSet.has(sensor.id)) {
              collectedSet.add(sensor.id);
              next.collectedStars.push(sensor.id);
              player.score += 1;
              events.push({ type: 'star', starId: sensor.id, courseId: course.id, by: player.id });
            }
          } else if (sensor.kind === 'trigger') {
            const sw = course.coopSwitches.find((item) => item.id === sensor.id);
            if (sw) {
              const wasOpen = (next.activeSwitches[sw.id] ?? 0) > 0;
              next.activeSwitches[sw.id] =
                next.players.length > 1 ? sw.holdSecondsMulti : sw.holdSecondsSolo;
              if (!wasOpen) {
                events.push({ type: 'switch', switchId: sw.id, active: true, courseId: course.id, by: player.id });
              }
            }
          } else if (sensor.kind === 'gate') {
            if (!unlockedSet.has(sensor.id)) {
              gateTouch = sensor.id;
              if (rawInput.primaryPressed) {
                unlockedSet.add(sensor.id);
                next.unlockedGates.push(sensor.id);
                const bridgeId = sensor.tag ?? '';
                events.push({
                  type: 'gateOpen',
                  gateId: sensor.id,
                  bridgeBlockId: bridgeId,
                  courseId: course.id,
                  by: player.id,
                });
                gateTouch = null;
              }
            }
          } else if (sensor.kind === 'goal') {
            if (player.finishedAtMs === null) {
              player.finishedAtMs = Math.round(next.elapsedMs);
              events.push({
                type: 'finish',
                courseId: course.id,
                timeMs: player.finishedAtMs,
                stars: player.score,
                by: player.id,
              });
            }
          }
        }

        if (gateTouch) next.pendingGates[player.id] = gateTouch;
        else delete next.pendingGates[player.id];
      }

      player.motion = nextMotion;

      const speedXZ = Math.hypot(nextMotion.vel[0], nextMotion.vel[2]);
      if (speedXZ > 0.2) {
        player.yaw = approachAngle(player.yaw, Math.atan2(nextMotion.vel[0], nextMotion.vel[2]), safeDt * 12);
      }
      player.anim = stepFigureAnim(
        player.anim,
        {
          vel: nextMotion.vel,
          grounded: nextMotion.grounded,
          action: rawInput.emote ?? null,
        },
        dtMs,
      );
    }

    const leader = next.players[0];
    if (leader && leader.finishedAtMs === null) {
      appendGhostSample(next.ghostSamples, next.elapsedMs, leader.motion.pos, leader.yaw, leader.anim.clip);
    }

    return { state: next, events };
  },

  applyRemoteEvent(state, event): GipfelState {
    if (event.type === 'course') {
      return createInitialState(state.players.length, { course: event.courseId, riddles: state.riddlesEnabled ? '1' : '0', camera: state.camera }, state.seed);
    }
    const next = cloneState(state);
    if (event.type === 'star' && event.courseId === next.courseId) {
      if (!next.collectedStars.includes(event.starId)) next.collectedStars.push(event.starId);
    } else if (event.type === 'gateOpen' && event.courseId === next.courseId) {
      if (!next.unlockedGates.includes(event.gateId)) next.unlockedGates.push(event.gateId);
    } else if (event.type === 'switch' && event.courseId === next.courseId) {
      const course = getGipfelCourse(next.courseId);
      const sw = course.coopSwitches.find((s) => s.id === event.switchId);
      if (event.active && sw) next.activeSwitches[sw.id] = next.players.length > 1 ? sw.holdSecondsMulti : sw.holdSecondsSolo;
      else delete next.activeSwitches[event.switchId];
    }
    return next;
  },

  snapshot(state): GipfelSnapshot {
    return cloneState(state);
  },

  restore(snapshot): GipfelState {
    return cloneState(snapshot);
  },

  contextOf(state, localPlayerId): WorldContext {
    const course = getGipfelCourse(state.courseId);
    const local = state.players.find((p) => p.id === localPlayerId) ?? state.players[0];
    if (!local) {
      return {
        worldId: meta.id,
        camera: state.camera,
        tick: state.tick,
        player: null,
        nearbyObjects: [],
      };
    }

    const elapsedSec = state.elapsedMs / 1000;
    const platMap = new Map<string, Vec3>();
    for (const p of course.platforms) platMap.set(p.id, sampleMovingPlatform(p, elapsedSec));

    const remotes = state.players
      .filter((p) => p.id !== local.id)
      .map((p) => ({ id: p.id, pos: p.motion.pos }));

    return buildGipfelContext({
      course,
      camera: state.camera,
      tick: state.tick,
      playerPos: local.motion.pos,
      playerVel: local.motion.vel,
      grounded: local.motion.grounded,
      clip: local.anim.clip,
      score: local.score,
      collectedIds: new Set(state.collectedStars),
      unlockedGates: new Set(state.unlockedGates),
      activeSwitches: new Set(Object.keys(state.activeSwitches)),
      platformPositions: platMap,
      remotePlayers: remotes,
    });
  },
};
