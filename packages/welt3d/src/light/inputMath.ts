/*
 * Reine Eingabe-Mathematik für Echtzeit-Welten (#1611, W1 #1613).
 * Frei von three.js, React, Rapier und DOM-APIs.
 */
import { clampWorldInput, type Vec2, type WorldInput } from './types';

export const DEFAULT_STICK_DEADZONE = 0.15;
export const DEFAULT_SNAP_TURN_ANGLE = Math.PI / 6;
export const MIN_LOOK_PITCH = -1.3;
export const MAX_LOOK_PITCH = 1.25;
export const DEFAULT_TURN_SPEED = Math.PI * 0.75;
export const DEFAULT_PITCH_SPEED = 1.4;
export const XR_TELEPORT_AIM_THRESHOLD = -0.55;

export type XrMoveMode = 'teleport' | 'smooth';
export type XrTurnMode = 'snap' | 'smooth';

const cleanZero = (n: number): number => (n === 0 ? 0 : n);
const finite = (n: number | undefined): number => (typeof n === 'number' && Number.isFinite(n) ? n : 0);

/** Stick- oder Achsenwert mit Totzone: kleine Ausschläge ergeben 0, darüber linear bis 1. */
export function applyDeadzone(value: number, dead = DEFAULT_STICK_DEADZONE): number {
  if (!Number.isFinite(value)) return 0;
  const clamped = Math.max(-1, Math.min(1, value));
  if (!Number.isFinite(dead) || dead <= 0) return cleanZero(clamped);
  if (dead >= 1) return 0;
  const abs = Math.abs(clamped);
  if (abs < dead) return 0;
  return cleanZero(Math.sign(clamped) * Math.min(1, (abs - dead) / (1 - dead)));
}

/** Begrenzt einen Pointer-/Stick-Versatz auf einen Kreis mit Radius `radius` und optionaler Totzone. */
export function clampStickVector(dx: number, dy: number, radius: number, deadzone = 0): { x: number; y: number } {
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || !Number.isFinite(radius) || radius <= 0) {
    return { x: 0, y: 0 };
  }
  const d = Math.hypot(dx, dy);
  if (d === 0) return { x: 0, y: 0 };
  if (deadzone <= 0) {
    const k = d > radius ? radius / d : 1;
    return { x: cleanZero((dx * k) / radius), y: cleanZero((dy * k) / radius) };
  }
  const norm = Math.min(1, d / radius);
  const scaled = applyDeadzone(norm, deadzone);
  if (scaled === 0) return { x: 0, y: 0 };
  return { x: cleanZero((dx / d) * scaled), y: cleanZero((dy / d) * scaled) };
}

/** Drehen in festen Schritten (z. B. 30° in VR): löst erst wieder nach Rückkehr unter `release` aus. */
export class SnapTurner {
  private armed = true;

  constructor(
    private readonly stepAngle = DEFAULT_SNAP_TURN_ANGLE,
    private readonly trigger = 0.6,
    private readonly release = 0.3,
  ) {}

  feed(x: number): number {
    const v = finite(x);
    if (this.armed && Math.abs(v) >= this.trigger) {
      this.armed = false;
      return cleanZero(v > 0 ? -this.stepAngle : this.stepAngle);
    }
    if (Math.abs(v) < this.release) this.armed = true;
    return 0;
  }

  reset(): void {
    this.armed = true;
  }
}

export interface InputSourcesSnapshot {
  keyboard?: {
    moveX?: number;
    moveZ?: number;
    turnYaw?: number;
    lookPitch?: number;
    jumpHeld?: boolean;
    jumpQueued?: boolean;
    primaryHeld?: boolean;
    primaryQueued?: boolean;
    secondaryHeld?: boolean;
    secondaryQueued?: boolean;
    sprintHeld?: boolean;
    actionHeld?: boolean;
    actionQueued?: boolean;
    /** Duck-Taste gehalten (#1831). */
    crouchHeld?: boolean;
    emote?: string | null;
  };
  pointer?: {
    lookDeltaYaw?: number;
    lookDeltaPitch?: number;
    primaryQueued?: boolean;
    secondaryQueued?: boolean;
  };
  touch?: {
    /** normiert [rechts, vor], vorwärts positiv */
    move?: Vec2;
    /** [rechtsblick, hochblick], nach rechts schauen positiv */
    look?: Vec2;
    jumpHeld?: boolean;
    jumpQueued?: boolean;
    primaryHeld?: boolean;
    primaryQueued?: boolean;
    secondaryHeld?: boolean;
    secondaryQueued?: boolean;
    sprintHeld?: boolean;
    actionHeld?: boolean;
    actionQueued?: boolean;
    crouchHeld?: boolean;
  };
  gamepad?: {
    moveX?: number;
    moveZ?: number;
    /** Stick rechts positiv, Stick hoch positiv */
    lookX?: number;
    lookY?: number;
    jumpHeld?: boolean;
    primaryHeld?: boolean;
    secondaryHeld?: boolean;
    sprintHeld?: boolean;
    actionHeld?: boolean;
    crouchHeld?: boolean;
  };
  xr?: {
    /** Rohe XR-Stickachsen: `move[0]` = rechts (+1), `move[1]` = vor (-1). */
    move?: Vec2;
    /** Rechte Stick-X-Achse: rechts (+1). */
    turnX?: number;
    jumpHeld?: boolean;
    primaryHeld?: boolean;
    secondaryHeld?: boolean;
    sprintHeld?: boolean;
    /** Hecht (Aktionsknopf der Bewegung), mit HUD auf dem Griff rechts (H3 #1806). */
    actionHeld?: boolean;
    xrMoveMode?: XrMoveMode;
    xrTurnMode?: XrTurnMode;
    snapTurner?: SnapTurner;
  };
}

export interface InputEdgeState {
  lookYaw: number;
  lookPitch: number;
  jumpHeld: boolean;
  primaryHeld: boolean;
  secondaryHeld: boolean;
  /** Aktionsknopf war im letzten Schritt gedrückt (Flankenerkennung, #1762). */
  actionHeld?: boolean;
}

export interface InputCombineConfig {
  turnSpeed?: number;
  lookPitchSpeed?: number;
  reducedMotion?: boolean;
}

export interface WorldInputSample {
  input: WorldInput;
  edge: InputEdgeState;
  lookPitch: number;
  comfortVignette: number;
  teleportAiming: boolean;
}

export function createInputEdgeState(lookYaw = 0, lookPitch = 0): InputEdgeState {
  return {
    lookYaw: finite(lookYaw),
    lookPitch: Math.max(MIN_LOOK_PITCH, Math.min(MAX_LOOK_PITCH, finite(lookPitch))),
    jumpHeld: false,
    primaryHeld: false,
    secondaryHeld: false,
  };
}

function wrapAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r <= -Math.PI) r += Math.PI * 2;
  return r;
}

/**
 * Führt Desktop-, Touch-, Gamepad- und WebXR-Quellen in ein einheitliches `WorldInput` zusammen
 * und liefert Flanken, gekappte Blickwinkel sowie VR-Komfortwerte.
 */
export function combineInputSources(
  sources: InputSourcesSnapshot,
  prevEdge: InputEdgeState,
  dt: number,
  config: InputCombineConfig = {},
): WorldInputSample {
  const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0;
  const turnSpeed = Number.isFinite(config.turnSpeed) && config.turnSpeed! > 0 ? config.turnSpeed! : DEFAULT_TURN_SPEED;
  const pitchSpeed = Number.isFinite(config.lookPitchSpeed) && config.lookPitchSpeed! > 0 ? config.lookPitchSpeed! : DEFAULT_PITCH_SPEED;
  const reducedMotion = Boolean(config.reducedMotion);

  const kb = sources.keyboard;
  const ptr = sources.pointer;
  const tch = sources.touch;
  const pad = sources.gamepad;
  const xr = sources.xr;

  let moveX = finite(kb?.moveX) + finite(tch?.move?.[0]) + finite(pad?.moveX);
  let moveZ = finite(kb?.moveZ) + finite(tch?.move?.[1]) + finite(pad?.moveZ);

  const xrMoveMode: XrMoveMode = xr?.xrMoveMode ?? 'teleport';
  const xrTurnMode: XrTurnMode = xr?.xrTurnMode ?? 'snap';
  const xrMoveX = finite(xr?.move?.[0]);
  const xrMoveY = finite(xr?.move?.[1]);
  const xrTurnX = finite(xr?.turnX);

  let comfortVignette = 0;
  const teleportAiming = Boolean(xr && xrMoveMode === 'teleport' && xrMoveY < XR_TELEPORT_AIM_THRESHOLD);

  if (xr && xrMoveMode === 'smooth') {
    moveX += xrMoveX;
    moveZ += -xrMoveY;
    comfortVignette = Math.max(comfortVignette, Math.min(1, Math.hypot(xrMoveX, xrMoveY)));
  }

  // Richtungstreu auf Einheitskreis kürzen, bevor clampWorldInput nachberechnet.
  const moveLen = Math.hypot(moveX, moveZ);
  if (moveLen > 1) {
    moveX /= moveLen;
    moveZ /= moveLen;
  }

  let yawDelta =
    finite(ptr?.lookDeltaYaw) +
    (finite(kb?.turnYaw) - finite(tch?.look?.[0]) - finite(pad?.lookX)) * turnSpeed * safeDt;
  let pitchDelta =
    finite(ptr?.lookDeltaPitch) +
    (finite(kb?.lookPitch) + finite(tch?.look?.[1]) + finite(pad?.lookY)) * pitchSpeed * safeDt;

  if (xr) {
    if (xrTurnMode === 'snap' && xr.snapTurner) {
      yawDelta += xr.snapTurner.feed(xrTurnX);
    } else if (xrTurnMode === 'smooth') {
      yawDelta += -xrTurnX * turnSpeed * safeDt;
      comfortVignette = Math.max(comfortVignette, Math.min(1, Math.abs(xrTurnX)));
    }
  }

  if (reducedMotion) {
    comfortVignette = 0;
  }

  const nextYaw = cleanZero(wrapAngle(finite(prevEdge.lookYaw) + yawDelta));
  const nextPitch = cleanZero(Math.max(MIN_LOOK_PITCH, Math.min(MAX_LOOK_PITCH, finite(prevEdge.lookPitch) + pitchDelta)));
  const clampedPitchDelta = cleanZero(nextPitch - finite(prevEdge.lookPitch));

  const jumpHeld = Boolean(kb?.jumpHeld || tch?.jumpHeld || pad?.jumpHeld || xr?.jumpHeld);
  const primaryHeld = Boolean(kb?.primaryHeld || tch?.primaryHeld || pad?.primaryHeld || xr?.primaryHeld);
  const secondaryHeld = Boolean(kb?.secondaryHeld || tch?.secondaryHeld || pad?.secondaryHeld || xr?.secondaryHeld);

  const jumpPressed = Boolean(kb?.jumpQueued || tch?.jumpQueued || (jumpHeld && !prevEdge.jumpHeld));
  const primaryPressed = Boolean(kb?.primaryQueued || ptr?.primaryQueued || tch?.primaryQueued || (primaryHeld && !prevEdge.primaryHeld));
  const secondaryPressed = Boolean(kb?.secondaryQueued || ptr?.secondaryQueued || tch?.secondaryQueued || (secondaryHeld && !prevEdge.secondaryHeld));
  const actionHeld = Boolean(kb?.actionHeld || tch?.actionHeld || pad?.actionHeld || xr?.actionHeld);
  const actionPressed = Boolean(kb?.actionQueued || tch?.actionQueued || (actionHeld && !prevEdge.actionHeld));
  const crouchHeld = Boolean(kb?.crouchHeld || tch?.crouchHeld || pad?.crouchHeld);
  const sprintHeld = Boolean(kb?.sprintHeld || tch?.sprintHeld || pad?.sprintHeld || xr?.sprintHeld);

  const input = clampWorldInput({
    move: [cleanZero(moveX), cleanZero(moveZ)],
    lookDelta: [cleanZero(yawDelta), clampedPitchDelta],
    lookYaw: nextYaw,
    jumpHeld,
    jumpPressed,
    primaryPressed,
    secondaryPressed,
    sprintHeld,
    actionPressed,
    crouchHeld,
    emote: kb?.emote ?? null,
  });

  return {
    input,
    edge: {
      lookYaw: nextYaw,
      lookPitch: nextPitch,
      jumpHeld,
      primaryHeld,
      secondaryHeld,
      actionHeld,
    },
    lookPitch: nextPitch,
    comfortVignette,
    teleportAiming,
  };
}
