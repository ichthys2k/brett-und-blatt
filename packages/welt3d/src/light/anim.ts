/*
 * Deterministischer `figur3d`-Animations-Zustandsautomat und Passtier-Verfolger (#1611, W1 #1613).
 * Frei von three.js, React und DOM – läuft direkt in Tests und im 60/72-Hz-Loop.
 */
import { FIGURE_IDLE, figureClipFor } from '@brett-und-blatt/engine';
import { clipForMotion, type MotionClipInput, type MotionClipState } from './motionClips';
import type { Vec3 } from './types';

export const ANIM_BLEND_MS = 220;
export const ANIM_LAND_MS = 180;
export const ANIM_WALK_SPEED = 0.15;
export const ANIM_RUN_SPEED = 2.6;
export const ANIM_JUMP_VEL_Y = 0.6;
export const ANIM_IDLE_MIN_MS = 6000;
export const ANIM_IDLE_MAX_MS = 14000;

export const ACTION_CLIP_ALIASES: Readonly<Record<string, string>> = {
  bauen: 'haemmern',
  schlagen: 'schlag_1',
};

const CONTINUOUS_LOCOMOTION_CLIPS = new Set(['stehen', 'gehen', 'laufen', 'tragen']);

export type FigureAnimWho = 'person' | 'pet';

export interface FigureAnimInput {
  vel: Vec3;
  grounded: boolean;
  action?: string | null;
  reducedMotion?: boolean;
  /** Optionaler vorgegebener Haupt-Clip (z. B. für Remote-Avatare in WorldNet, #1616). */
  forcedClip?: string | null;
  /**
   * Zustand des Bewegungskerns (#1819): Ist er gesetzt, wählt `clipForMotion` Stolpern, Hecht, Kante, Leiter, Wand,
   * Eis, Fallen, Landen, Ducken u. a.; ohne ihn bleibt es bei der Geschwindigkeit allein.
   */
  motion?: MotionClipState | null;
  /** Zusatzangaben zu `motion` (Reibung, Lenken, Duck-Taste …); `landRemainingMs` und `reducedMotion` setzt der Automat selbst. */
  motionInput?: Omit<MotionClipInput, 'landRemainingMs' | 'reducedMotion'>;
}

export interface FigureAnimState {
  who: FigureAnimWho;
  clip: string;
  clipMs: number;
  fromClip: string | null;
  fromMs: number;
  blendElapsedMs: number;
  blendDurationMs: number;
  overClip: string | null;
  overMs: number;
  wasGrounded: boolean;
  landRemainingMs: number;
  idleActive: boolean;
  lastIdleClip: string;
  nextIdleInMs: number;
  rngSeed: number;
}

export interface FigureAnimMix {
  clipId: string;
  ms: number;
  from?: { clip: string; ms: number; t: number };
  over?: { clip: string; ms: number };
}

function nextSeed(seed: number): number {
  return (Math.imul(seed, 1664525) + 1013904223) >>> 0;
}

function nextIdleDelay(seed: number): { delayMs: number; seed: number } {
  const s = nextSeed(seed);
  const ratio = s / 0xffffffff;
  return {
    delayMs: Math.round(ANIM_IDLE_MIN_MS + ratio * (ANIM_IDLE_MAX_MS - ANIM_IDLE_MIN_MS)),
    seed: s,
  };
}

/** Löst semantische Weltaktionen (`bauen`, `schlagen`, `winken`, `tragen`) in gültige Katalog-Clips auf. */
export function resolveWorldActionClip(action: string | null | undefined, who: FigureAnimWho = 'person'): string | null {
  if (!action) return null;
  const mapped = ACTION_CLIP_ALIASES[action] ?? action;
  return figureClipFor(mapped, who) ? mapped : null;
}

export function createFigureAnimState(who: FigureAnimWho = 'person', seed = 0x57454c54): FigureAnimState {
  const initial = nextIdleDelay(seed >>> 0);
  return {
    who,
    clip: 'stehen',
    clipMs: 0,
    fromClip: null,
    fromMs: 0,
    blendElapsedMs: 0,
    blendDurationMs: 0,
    overClip: null,
    overMs: 0,
    wasGrounded: true,
    landRemainingMs: 0,
    idleActive: false,
    lastIdleClip: '',
    nextIdleInMs: initial.delayMs,
    rngSeed: initial.seed,
  };
}

function clipDurationMs(clipId: string, who: FigureAnimWho): number {
  const clip = figureClipFor(clipId, who);
  if (!clip) return 1000;
  return clip.ms * clip.loops;
}

function isInfiniteClip(clipId: string, who: FigureAnimWho): boolean {
  if (CONTINUOUS_LOCOMOTION_CLIPS.has(clipId)) return true;
  const clip = figureClipFor(clipId, who);
  return clip ? !Number.isFinite(clip.loops) : false;
}

/**
 * Schaltet den Animationszustand um `dtMs` Millisekunden weiter:
 * Bewegung (`stehen`/`gehen`/`laufen`/`springen`/`fallen`/`landen`), Leerlauf-Clips und `oben`-Schicht.
 */
export function stepFigureAnim(prev: FigureAnimState, input: FigureAnimInput, dtMs: number): FigureAnimState {
  const dt = Number.isFinite(dtMs) && dtMs > 0 ? dtMs : 0;
  const reduced = Boolean(input.reducedMotion);
  const vx = Number.isFinite(input.vel[0]) ? input.vel[0] : 0;
  const vy = Number.isFinite(input.vel[1]) ? input.vel[1] : 0;
  const vz = Number.isFinite(input.vel[2]) ? input.vel[2] : 0;
  const hSpeed = Math.hypot(vx, vz);

  const justLanded = input.grounded && !prev.wasGrounded && !reduced;
  let landRemainingMs = 0;
  if (input.grounded) {
    landRemainingMs = justLanded ? ANIM_LAND_MS : Math.max(0, prev.landRemainingMs - dt);
  }

  let nextClip = prev.clip;
  let idleActive = prev.idleActive;
  let lastIdleClip = prev.lastIdleClip;
  let nextIdleInMs = prev.nextIdleInMs;
  let rngSeed = prev.rngSeed;

  const forcedClip = input.forcedClip && figureClipFor(input.forcedClip, prev.who) ? input.forcedClip : null;

  const motionClip = !forcedClip && input.motion ? clipForMotion(input.motion, { ...input.motionInput, landRemainingMs, reducedMotion: reduced }) : null;
  const motionPlays = motionClip && figureClipFor(motionClip, prev.who) ? motionClip : null;

  if (forcedClip) {
    nextClip = forcedClip;
    idleActive = false;
  } else if (motionPlays) {
    nextClip = motionPlays;
    idleActive = false;
  } else if (!input.grounded) {
    nextClip = vy > ANIM_JUMP_VEL_Y ? 'springen' : 'fallen';
    idleActive = false;
  } else if (landRemainingMs > 0 && !reduced) {
    nextClip = 'landen';
    idleActive = false;
  } else if (hSpeed >= ANIM_RUN_SPEED) {
    nextClip = 'laufen';
    idleActive = false;
  } else if (hSpeed >= ANIM_WALK_SPEED) {
    nextClip = 'gehen';
    idleActive = false;
  } else if (reduced) {
    nextClip = 'stehen';
    idleActive = false;
  } else if (prev.idleActive) {
    const dur = clipDurationMs(prev.clip, prev.who);
    if (prev.clipMs + dt >= dur) {
      nextClip = 'stehen';
      idleActive = false;
      const pause = nextIdleDelay(rngSeed);
      nextIdleInMs = pause.delayMs;
      rngSeed = pause.seed;
    } else {
      nextClip = prev.clip;
    }
  } else {
    nextClip = 'stehen';
    if (prev.clip === 'stehen') {
      nextIdleInMs = prev.nextIdleInMs - dt;
      if (nextIdleInMs <= 0) {
        const pool = FIGURE_IDLE[prev.who].filter((id) => id !== prev.lastIdleClip);
        const choices = pool.length > 0 ? pool : FIGURE_IDLE[prev.who];
        const s = nextSeed(rngSeed);
        rngSeed = s;
        const picked = choices[s % choices.length] ?? 'umschauen';
        nextClip = picked;
        idleActive = true;
        lastIdleClip = picked;
      }
    }
  }

  let clipMs = prev.clipMs + dt;
  let fromClip = prev.fromClip;
  let fromMs = prev.fromMs;
  let blendElapsedMs = prev.blendElapsedMs;
  let blendDurationMs = prev.blendDurationMs;

  if (nextClip !== prev.clip) {
    clipMs = 0;
    if (reduced) {
      fromClip = null;
      fromMs = 0;
      blendElapsedMs = 0;
      blendDurationMs = 0;
    } else {
      fromClip = prev.clip;
      fromMs = prev.clipMs;
      blendElapsedMs = 0;
      blendDurationMs = ANIM_BLEND_MS;
    }
  } else {
    if (reduced && nextClip === 'stehen') {
      clipMs = 0;
    }
    if (fromClip !== null) {
      blendElapsedMs += dt;
      fromMs += dt;
      if (blendElapsedMs >= blendDurationMs || reduced) {
        fromClip = null;
        fromMs = 0;
        blendElapsedMs = 0;
        blendDurationMs = 0;
      }
    }
  }

  // Obere Schicht (`overClip`) für Handlungen wie winken, bauen, schlagen, tragen.
  const requestedOver = reduced ? null : resolveWorldActionClip(input.action, prev.who);
  let overClip = prev.overClip;
  let overMs = prev.overMs;

  if (reduced) {
    overClip = null;
    overMs = 0;
  } else if (requestedOver) {
    if (overClip !== requestedOver) {
      overClip = requestedOver;
      overMs = 0;
    } else {
      overMs += dt;
      const total = clipDurationMs(overClip, prev.who);
      if (Number.isFinite(total) && overMs >= total) {
        overClip = null;
        overMs = 0;
      }
    }
  } else if (overClip) {
    const total = clipDurationMs(overClip, prev.who);
    if (Number.isFinite(total)) {
      overMs += dt;
      if (overMs >= total) {
        overClip = null;
        overMs = 0;
      }
    } else {
      overClip = null;
      overMs = 0;
    }
  }

  return {
    who: prev.who,
    clip: nextClip,
    clipMs,
    fromClip,
    fromMs,
    blendElapsedMs,
    blendDurationMs,
    overClip,
    overMs,
    wasGrounded: input.grounded,
    landRemainingMs,
    idleActive,
    lastIdleClip,
    nextIdleInMs,
    rngSeed,
  };
}

function wrapSampleMs(clipId: string, ms: number, who: FigureAnimWho): number {
  const def = figureClipFor(clipId, who);
  if (!def) return ms;
  if (isInfiniteClip(clipId, who)) return ms % def.ms;
  return ms;
}

/** Wandelt den Automaten-Zustand in Argumente für `Figure3d.pose(clipId, ms, mix)` um. */
export function figureAnimToMix(state: FigureAnimState): FigureAnimMix {
  const ms = wrapSampleMs(state.clip, state.clipMs, state.who);
  const from =
    state.fromClip && state.blendDurationMs > 0 && state.blendElapsedMs < state.blendDurationMs
      ? {
          clip: state.fromClip,
          ms: wrapSampleMs(state.fromClip, state.fromMs, state.who),
          t: Math.min(1, Math.max(0, state.blendElapsedMs / state.blendDurationMs)),
        }
      : undefined;
  const over = state.overClip
    ? {
        clip: state.overClip,
        ms: wrapSampleMs(state.overClip, state.overMs, state.who),
      }
    : undefined;
  return {
    clipId: state.clip,
    ms,
    ...(from ? { from } : {}),
    ...(over ? { over } : {}),
  };
}

export interface PetFollowState {
  pos: Vec3;
  vel: Vec3;
  yaw: number;
  grounded: boolean;
}

export interface PetFollowConfig {
  followBack?: number;
  followSide?: number;
  maxDistance?: number;
  stiffness?: number;
}

function targetSpotForOwner(ownerPos: Vec3, ownerYaw: number, back: number, side: number): Vec3 {
  // Figur schaut in `rotation.y = yaw` entlang (+sin(yaw), +cos(yaw)); hinten ist (−sin, −cos), rechts (+cos, −sin)?
  // Rechts von +z ist −x bei Betrachter-Sicht, im lokalen Rahmen der Figur steht das Passtier bei +PET_OFFSET_X.
  const sin = Math.sin(ownerYaw);
  const cos = Math.cos(ownerYaw);
  return [ownerPos[0] - sin * back + cos * side, ownerPos[1], ownerPos[2] - cos * back - sin * side];
}

export function createPetFollowState(ownerPos: Vec3, ownerYaw: number, config: PetFollowConfig = {}): PetFollowState {
  const back = config.followBack ?? 0.95;
  const side = config.followSide ?? 0.45;
  return {
    pos: targetSpotForOwner(ownerPos, ownerYaw, back, side),
    vel: [0, 0, 0],
    yaw: ownerYaw,
    grounded: true,
  };
}

/** Führt das nachlaufende Passtier mit weicher Feder hinter-rechts der Figur mit. */
export function stepPetFollow(
  pet: PetFollowState,
  ownerPos: Vec3,
  ownerYaw: number,
  ownerGrounded: boolean,
  dt: number,
  config: PetFollowConfig = {},
): PetFollowState {
  const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0;
  const back = config.followBack ?? 0.95;
  const side = config.followSide ?? 0.45;
  const maxDist = config.maxDistance ?? 12;
  const stiffness = config.stiffness ?? 6;
  const spot = targetSpotForOwner(ownerPos, ownerYaw, back, side);

  const dx = spot[0] - pet.pos[0];
  const dy = spot[1] - pet.pos[1];
  const dz = spot[2] - pet.pos[2];
  const dist = Math.hypot(dx, dy, dz);

  if (dist > maxDist) {
    return {
      pos: spot,
      vel: [0, 0, 0],
      yaw: ownerYaw,
      grounded: ownerGrounded,
    };
  }

  if (safeDt === 0) return pet;

  const alpha = 1 - Math.exp(-stiffness * safeDt);
  const nx = pet.pos[0] + dx * alpha;
  const ny = pet.pos[1] + dy * Math.min(1, alpha * 1.4);
  const nz = pet.pos[2] + dz * alpha;
  const vx = (nx - pet.pos[0]) / safeDt;
  const vy = (ny - pet.pos[1]) / safeDt;
  const vz = (nz - pet.pos[2]) / safeDt;
  const hSpeed = Math.hypot(vx, vz);

  let yaw = pet.yaw;
  if (hSpeed > 0.12) {
    yaw = Math.atan2(vx, vz);
  } else {
    let diff = ownerYaw - yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff <= -Math.PI) diff += Math.PI * 2;
    yaw += diff * alpha;
  }

  return {
    pos: [nx, ny, nz],
    vel: [vx, vy, vz],
    yaw,
    grounded: ownerGrounded && Math.abs(dy) < 0.35,
  };
}
