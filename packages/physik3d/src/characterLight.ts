/**
 * Rapier-freie Jump'n'Run- & Plattform-Mathematik für Echtzeit-Welten (#1611, W2 #1614):
 * Coyote Time (120 ms), Jump Buffering (120 ms), variable Sprunghöhe, bewegte Plattformen
 * und kinderfreundliche Sensor-Regeln (Rücksprung zum Checkpoint statt Schaden/Tod).
 */
import type { Vec3 } from './colliders';

export const COYOTE_TIME_MS = 120;
export const JUMP_BUFFER_MS = 120;

/** Fester Simulationsschritt (60 Hz, #1759 M0): Grundlage für wiederholbare Bewegung. */
export const FIXED_STEP = 1 / 60;
/** Höchstzahl fester Schritte je Bild; mehr Rückstand wird verworfen (kein Spiral-of-Death). */
export const MAX_STEPS_PER_FRAME = 5;

/**
 * Füllt den Zeit-Akkumulator mit der Bilddauer und liefert, wie viele feste Schritte nun zu rechnen sind.
 * Höchstens `MAX_STEPS_PER_FRAME`; bleibt dann noch Rückstand, wird er verworfen. Rein und deterministisch.
 */
export function advanceFixedSteps(accumulator: number, frameDt: number): { accumulator: number; steps: number } {
  const acc0 = Number.isFinite(accumulator) && accumulator > 0 ? accumulator : 0;
  const frame = Number.isFinite(frameDt) && frameDt > 0 ? Math.min(frameDt, 0.25) : 0;
  let acc = acc0 + frame;
  let steps = 0;
  while (acc + 1e-9 >= FIXED_STEP && steps < MAX_STEPS_PER_FRAME) {
    acc -= FIXED_STEP;
    steps += 1;
  }
  if (acc < 0) acc = 0;
  if (acc + 1e-9 >= FIXED_STEP) acc = 0; // Rückstand verwerfen
  return { accumulator: acc, steps };
}

/** Profil „präzise“ (Standard): hohe Schwerkraft, starke Luftkontrolle, wenig Trägheit. */
const PRECISE_CONFIG = {
  radius: 0.28,
  halfHeight: 0.42,
  walkSpeed: 4.2,
  sprintSpeed: 6.5,
  groundAccel: 36,
  groundDecel: 32,
  airAccel: 18,
  airDecel: 4,
  gravity: 24,
  maxFallSpeed: 28,
  jumpSpeed: 9.2,
  jumpCutMultiplier: 0.5,
  springBoostSpeed: 14.5,
  coyoteTimeMs: COYOTE_TIME_MS,
  jumpBufferMs: JUMP_BUFFER_MS,
  autostepMaxHeight: 0.35,
  autostepMinWidth: 0.22,
  maxSlopeClimbAngle: (48 * Math.PI) / 180,
  minSlopeSlideAngle: (52 * Math.PI) / 180,
  snapToGroundDistance: 0.25,
  controllerOffset: 0.01,
} as const;

export type CharacterPhysicsConfig = {
  -readonly [K in keyof typeof PRECISE_CONFIG]: number;
};

export type CharacterProfileId = 'precise' | 'soft';

/** Profil „weich“: weniger Luftkontrolle, mehr Trägheit und Nachrutschen am Boden. */
const SOFT_CONFIG: CharacterPhysicsConfig = {
  ...PRECISE_CONFIG,
  groundAccel: 14,
  groundDecel: 9,
  airAccel: 7,
  airDecel: 1.5,
};

/** Wählbare Bewegungsprofile; `precise` ist der Standard und entspricht `DEFAULT_CHARACTER_CONFIG`. */
export const CHARACTER_PROFILES: Readonly<Record<CharacterProfileId, CharacterPhysicsConfig>> = {
  precise: { ...PRECISE_CONFIG },
  soft: SOFT_CONFIG,
};

export const DEFAULT_CHARACTER_PROFILE: CharacterProfileId = 'precise';

/** Liest eine Profilkennung aus Leveldaten; Unbekanntes ergibt das Standardprofil. */
export function parseCharacterProfile(value: unknown): CharacterProfileId {
  return value === 'soft' || value === 'precise' ? value : DEFAULT_CHARACTER_PROFILE;
}

/** Vollständige Konfiguration eines Profils (Kopie, frei anpassbar). */
export function characterConfigFor(profile: CharacterProfileId | undefined): CharacterPhysicsConfig {
  return { ...CHARACTER_PROFILES[parseCharacterProfile(profile)] };
}

/** Standardkonfiguration = Profil `precise`. */
export const DEFAULT_CHARACTER_CONFIG = PRECISE_CONFIG;

export type WorldSensorKind = 'goal' | 'checkpoint' | 'spring' | 'hazard' | 'gate' | 'collectible' | 'trigger';

export interface WorldSensorSpec {
  id: string;
  kind: WorldSensorKind;
  position: Vec3;
  half: Vec3;
  yaw?: number;
  tag?: string;
  boost?: number;
}

export interface WorldSensorEvent {
  sensorId: string;
  kind: WorldSensorKind;
  tag?: string;
  action?: 'respawn' | 'boost' | 'checkpoint' | 'trigger';
}

export interface WorldPlatformSpec {
  id: string;
  size: Vec3;
  start: Vec3;
  end: Vec3;
  speed: number;
  pauseSec?: number;
  phase?: number;
}

export type WorldStaticColliderSpec =
  | { kind: 'cuboid'; id: string; position: Vec3; half: Vec3; yaw?: number }
  | { kind: 'trimesh'; id: string; vertices: Float32Array; indices: Uint32Array; position?: Vec3 };

export interface CharacterMoveInput {
  moveX: number;
  moveZ: number;
  jumpHeld: boolean;
  jumpPressed: boolean;
  sprintHeld?: boolean;
}

export interface CharacterMotionState {
  /** Fußpunkt der Figur im Weltkoordinatensystem. */
  pos: Vec3;
  vel: Vec3;
  grounded: boolean;
  coyoteMs: number;
  jumpBufferMs: number;
  jumpCutApplied: boolean;
  checkpoint: Vec3;
  standingPlatformId: string | null;
}

const finite = (n: number | undefined, fallback = 0): number => (typeof n === 'number' && Number.isFinite(n) ? n : fallback);

function approach(current: number, target: number, maxDelta: number): number {
  if (current < target) return Math.min(target, current + maxDelta);
  if (current > target) return Math.max(target, current - maxDelta);
  return target;
}

export function createCharacterMotionState(spawn: Vec3 = [0, 0, 0]): CharacterMotionState {
  const s: Vec3 = [finite(spawn[0]), finite(spawn[1]), finite(spawn[2])];
  return {
    pos: [...s],
    vel: [0, 0, 0],
    grounded: false,
    coyoteMs: 0,
    jumpBufferMs: 0,
    jumpCutApplied: false,
    checkpoint: [...s],
    standingPlatformId: null,
  };
}

/**
 * Berechnet die Zielgeschwindigkeit inkl. Coyote Time, Jump Buffering, variabler Sprunghöhe und Luftkontrolle.
 */
export function stepCharacterVelocity(
  prev: CharacterMotionState,
  input: CharacterMoveInput,
  dt: number,
  config: Partial<CharacterPhysicsConfig> = {},
): { state: CharacterMotionState; desiredDelta: Vec3; jumped: boolean } {
  const cfg = { ...DEFAULT_CHARACTER_CONFIG, ...config };
  const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;
  const dtMs = safeDt * 1000;

  let mx = Math.max(-1, Math.min(1, finite(input.moveX)));
  let mz = Math.max(-1, Math.min(1, finite(input.moveZ)));
  const moveLen = Math.hypot(mx, mz);
  if (moveLen > 1) {
    mx /= moveLen;
    mz /= moveLen;
  }

  const maxSpeed = input.sprintHeld ? cfg.sprintSpeed : cfg.walkSpeed;
  const hasMove = moveLen > 0.01;
  const accel = prev.grounded ? (hasMove ? cfg.groundAccel : cfg.groundDecel) : hasMove ? cfg.airAccel : cfg.airDecel;

  const vx = approach(finite(prev.vel[0]), mx * maxSpeed, accel * safeDt);
  const vz = approach(finite(prev.vel[2]), mz * maxSpeed, accel * safeDt);

  let coyoteMs = prev.grounded ? cfg.coyoteTimeMs : Math.max(0, prev.coyoteMs - dtMs);
  let jumpBufferMs = input.jumpPressed ? cfg.jumpBufferMs : Math.max(0, prev.jumpBufferMs - dtMs);
  let vy = finite(prev.vel[1]);
  let grounded = prev.grounded;
  let jumpCutApplied = prev.jumpCutApplied;
  let standingPlatformId = prev.standingPlatformId;
  let jumped = false;

  if (jumpBufferMs > 0 && (grounded || coyoteMs > 0)) {
    vy = cfg.jumpSpeed;
    grounded = false;
    coyoteMs = 0;
    jumpBufferMs = 0;
    jumpCutApplied = false;
    standingPlatformId = null;
    jumped = true;
  } else if (!input.jumpHeld && vy > 0 && !jumpCutApplied) {
    vy *= cfg.jumpCutMultiplier;
    jumpCutApplied = true;
  }

  vy = Math.max(-cfg.maxFallSpeed, vy - cfg.gravity * safeDt);

  const desiredDelta: Vec3 = [vx * safeDt, vy * safeDt, vz * safeDt];
  return {
    state: {
      pos: [...prev.pos],
      vel: [vx, vy, vz],
      grounded,
      coyoteMs,
      jumpBufferMs,
      jumpCutApplied,
      checkpoint: [...prev.checkpoint],
      standingPlatformId,
    },
    desiredDelta,
    jumped,
  };
}

/** Gleicht die berechnete Geschwindigkeit nach der Rapier-Kollisionsauflösung ab. */
export function finishCharacterMotion(
  preState: CharacterMotionState,
  actualPos: Vec3,
  actualDelta: Vec3,
  computedGrounded: boolean,
  jumped: boolean,
  dt: number,
  standingPlatformId: string | null = null,
  coyoteTimeMs = COYOTE_TIME_MS,
  platformDelta: Vec3 = [0, 0, 0],
): CharacterMotionState {
  const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;
  let [vx, vy, vz] = preState.vel;

  if (computedGrounded && !jumped && vy <= 0) {
    vy = 0;
  } else if (safeDt > 0 && vy > 0.5 && actualDelta[1] - platformDelta[1] < vy * safeDt * 0.25) {
    // Deckenkontakt: Aufwärtsbewegung beenden.
    vy = 0;
  }

  const climbingStepOrSlope = safeDt > 0 && actualDelta[1] - platformDelta[1] > 1e-3;
  if (safeDt > 0 && !climbingStepOrSlope) {
    const expX = vx * safeDt;
    const actX = actualDelta[0] - platformDelta[0];
    if (Math.abs(expX) > 1e-4 && Math.abs(actX) < Math.abs(expX) * 0.25 && Math.sign(actX || 0) !== Math.sign(expX) * -1) {
      vx = Math.abs(actX) < 1e-5 ? 0 : actX / safeDt;
    } else if (Math.abs(expX) > 1e-4 && Math.abs(actX) < 1e-5) {
      vx = 0;
    }

    const expZ = vz * safeDt;
    const actZ = actualDelta[2] - platformDelta[2];
    if (Math.abs(expZ) > 1e-4 && Math.abs(actZ) < Math.abs(expZ) * 0.25 && Math.sign(actZ || 0) !== Math.sign(expZ) * -1) {
      vz = Math.abs(actZ) < 1e-5 ? 0 : actZ / safeDt;
    } else if (Math.abs(expZ) > 1e-4 && Math.abs(actZ) < 1e-5) {
      vz = 0;
    }
  }

  const grounded = jumped ? false : computedGrounded;
  return {
    pos: [actualPos[0], actualPos[1], actualPos[2]],
    vel: [vx, vy, vz],
    grounded,
    coyoteMs: grounded ? coyoteTimeMs : preState.coyoteMs,
    jumpBufferMs: preState.jumpBufferMs,
    jumpCutApplied: grounded ? false : preState.jumpCutApplied,
    checkpoint: [...preState.checkpoint],
    standingPlatformId: grounded ? standingPlatformId : null,
  };
}

/** Deterministische Hin-und-her-Bewegung einer bewegten Plattform zwischen `start` und `end`. */
export function sampleMovingPlatform(spec: WorldPlatformSpec, elapsedSec: number): Vec3 {
  const dx = spec.end[0] - spec.start[0];
  const dy = spec.end[1] - spec.start[1];
  const dz = spec.end[2] - spec.start[2];
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 1e-6 || !Number.isFinite(spec.speed) || spec.speed <= 0) {
    return [spec.start[0], spec.start[1], spec.start[2]];
  }
  const travelTime = dist / spec.speed;
  const pause = Math.max(0, finite(spec.pauseSec, 0));
  const halfCycle = travelTime + pause;
  const fullCycle = 2 * halfCycle;
  const rawTime = finite(elapsedSec, 0) + finite(spec.phase, 0) * fullCycle;
  const t = ((rawTime % fullCycle) + fullCycle) % fullCycle;

  let u = 0;
  if (t < travelTime) {
    u = t / travelTime;
  } else if (t < halfCycle) {
    u = 1;
  } else if (t < halfCycle + travelTime) {
    u = 1 - (t - halfCycle) / travelTime;
  } else {
    u = 0;
  }

  return [spec.start[0] + dx * u, spec.start[1] + dy * u, spec.start[2] + dz * u];
}

/** Wertet einen Sensor-Treffer nach Kinderregeln aus (kein Schaden/Tod, Rücksprung zum Checkpoint). */
export function applySensorOutcome(
  state: CharacterMotionState,
  sensor: Pick<WorldSensorSpec, 'id' | 'kind' | 'position' | 'tag' | 'boost'>,
  config: Partial<CharacterPhysicsConfig> = {},
): { state: CharacterMotionState; event: WorldSensorEvent } {
  const cfg = { ...DEFAULT_CHARACTER_CONFIG, ...config };
  const baseEvent = {
    sensorId: sensor.id,
    kind: sensor.kind,
    ...(sensor.tag ? { tag: sensor.tag } : {}),
  };

  switch (sensor.kind) {
    case 'checkpoint':
      return {
        state: {
          ...state,
          checkpoint: [sensor.position[0], sensor.position[1], sensor.position[2]],
        },
        event: { ...baseEvent, action: 'checkpoint' },
      };

    case 'spring':
      return {
        state: {
          ...state,
          vel: [state.vel[0], finite(sensor.boost, cfg.springBoostSpeed), state.vel[2]],
          grounded: false,
          coyoteMs: 0,
          jumpCutApplied: true,
          standingPlatformId: null,
        },
        event: { ...baseEvent, action: 'boost' },
      };

    case 'hazard':
      return {
        state: {
          ...state,
          pos: [state.checkpoint[0], state.checkpoint[1], state.checkpoint[2]],
          vel: [0, 0, 0],
          grounded: false,
          coyoteMs: 0,
          jumpBufferMs: 0,
          jumpCutApplied: false,
          standingPlatformId: null,
        },
        event: { ...baseEvent, action: 'respawn' },
      };

    default:
      return {
        state,
        event: { ...baseEvent, action: 'trigger' },
      };
  }
}
