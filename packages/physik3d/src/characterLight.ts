/**
 * Rapier-freie Jump'n'Run- & Plattform-Mathematik für Echtzeit-Welten (#1611, W2 #1614):
 * Coyote Time (120 ms), Jump Buffering (120 ms), variable Sprunghöhe, bewegte Plattformen
 * und kinderfreundliche Sensor-Regeln (Rücksprung zum Checkpoint statt Schaden/Tod).
 * Oberflächen (#1760, M1): Eis (`friction`), Förderband (`conveyor`), Trampolin (`bounce`), Rutsche (`slide`)
 * und Windzonen (Sensor `wind`) wirken über `CharacterEnvironment` rein rechnerisch, ohne Rapier.
 * Wand-Mechaniken (#1761, M2): Wandrutschen, Wandsprung (mit Steuersperre, Wand-Coyote, Sprungpuffer, Ketten) und
 * Wandlauf (Zeitbudget, Kontakt-Assist). Die Wand kommt als `CharacterEnvironment.wall` (Normale und Tags) aus der
 * Physik; die Logik hier bleibt rein und deterministisch.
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
  /** Rutschen (Oberfläche `slide`): Hangabtrieb wirkt ab dieser Neigung (rad). */
  slideMinAngle: (12 * Math.PI) / 180,
  /** Trampolin: Sprungtaste gedrückt gibt diesen Faktor auf die Absprunggeschwindigkeit. */
  bounceHeldFactor: 1.3,
  /** Trampolin: Mindest-Aufprallgeschwindigkeit (m/s), damit es federt (kein Dauerzittern im Stand). */
  bounceMinImpact: 1.5,
  /** Wandrutschen: Fallgeschwindigkeit an der Wand höchstens dieser Anteil von `maxFallSpeed`. */
  wallSlideFactor: 0.35,
  /** Wandsprung: waagerechter Abstoß entlang der Wandnormale (m/s) und Aufwärtsimpuls (m/s). */
  wallJumpSpeed: 6.5,
  wallJumpUpSpeed: 8.8,
  /** Steuersperre nach dem Wandsprung (ms): die Eingabe lenkt nicht, damit man abgestoßen wird. */
  wallJumpLockMs: 150,
  /** Wand-Coyote (ms): so lange nach dem Wandkontakt geht der Wandsprung noch. */
  wallCoyoteMs: 100,
  /** Wandlauf: Zeitbudget (ms) je Luftphase, Steiggeschwindigkeit zu Beginn (m/s, nimmt mit dem Budget ab). */
  wallRunBudgetMs: 1200,
  wallRunUpSpeed: 4.5,
  /** Wandlauf: leichter Druck gegen die Wand (m/s), damit der Kontakt hält (Kontakt-Assist). */
  wallRunStickSpeed: 1.2,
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

/** Reibungsfaktor für Eis (Faktor auf Boden-Beschleunigen und -Bremsen). */
export const ICE_FRICTION = 0.15;
/** Förderband und Rutsche: größte erlaubte Bandgeschwindigkeit (m/s) bzw. Hangabtrieb-Faktor. */
export const SURFACE_CONVEYOR_MAX = 12;
export const SURFACE_SLIDE_MAX = 4;

/**
 * Oberflächen-Eigenschaften eines Colliders (Materialtags, #1760). Alle Felder sind optional;
 * ohne Angabe verhält sich der Boden wie bisher.
 */
export interface SurfaceProps {
  /** Faktor auf Boden-Beschleunigung und -Bremsen (1 = normal, Eis ≈ 0,15). */
  friction?: number;
  /** Förderband: Zielgeschwindigkeit `[vx, vz]` (m/s), die zur Bewegung addiert wird, solange die Figur darauf steht. */
  conveyor?: readonly [number, number];
  /** Trampolin: Absprunggeschwindigkeit (m/s) beim Aufprall von oben. */
  bounce?: number;
  /** Rutsche: Faktor auf den Hangabtrieb (1 = Erdanziehung entlang der Neigung), ab `slideMinAngle`. */
  slide?: number;
}

/** Wandkontakt der Figur im letzten Schritt (aus Kontaktnormalen oder Shape-Cast, Normale mit |y| < 0,3). */
export interface WallContact {
  /** Waagerechte Normale der Wand, zeigt von der Wand weg zur Figur. */
  normal: Vec3;
  /** Tag `wallRun`: an dieser Wand ist Wandlauf erlaubt. */
  run?: boolean;
  /** Tag `noWallJump`: an dieser Wand gibt es weder Rutschen noch Wandsprung noch Wandlauf. */
  noJump?: boolean;
}

/** Wandkontakt zählt nur bei fast senkrechter Fläche (|ny| unter dieser Schwelle). */
export const WALL_MAX_NORMAL_Y = 0.3;

/** Macht aus einer Kontaktnormalen einen Wandkontakt; `null`, wenn die Fläche keine Wand ist. */
export function wallContactFromNormal(normal: Vec3, tags: { run?: boolean; noJump?: boolean } = {}): WallContact | null {
  const len = Math.hypot(normal[0], normal[1], normal[2]);
  if (!(len > 1e-6) || Math.abs(normal[1] / len) >= WALL_MAX_NORMAL_Y) return null;
  const h = Math.hypot(normal[0], normal[2]);
  if (h < 1e-6) return null;
  return {
    normal: [normal[0] / h, 0, normal[2] / h],
    ...(tags.run ? { run: true } : {}),
    ...(tags.noJump ? { noJump: true } : {}),
  };
}

/** Was der Boden unter der Figur und die Luft um sie herum im nächsten Schritt bewirken. */
export interface CharacterEnvironment {
  /** Oberfläche des Bodens, auf dem die Figur im letzten Schritt stand (`null` in der Luft). */
  surface?: SurfaceProps | null;
  /** Normale des Bodens (für Hangabtrieb). */
  groundNormal?: Vec3 | null;
  /** Summe der Windbeschleunigungen (m/s²) aller Zonen, in denen die Figur steht. */
  wind?: Vec3 | null;
  /** Wand, an der die Figur im letzten Schritt (in der Luft) anlag (`null`/fehlt = keine). */
  wall?: WallContact | null;
}

/** Begrenzt Oberflächenwerte auf sinnvolle Bereiche; Unbrauchbares entfällt. */
export function sanitizeSurface(surface: SurfaceProps | null | undefined): SurfaceProps | null {
  if (!surface) return null;
  const out: SurfaceProps = {};
  if (typeof surface.friction === 'number' && Number.isFinite(surface.friction)) {
    out.friction = Math.max(0, Math.min(2, surface.friction));
  }
  const c = surface.conveyor;
  if (c && Number.isFinite(c[0]) && Number.isFinite(c[1])) {
    out.conveyor = [
      Math.max(-SURFACE_CONVEYOR_MAX, Math.min(SURFACE_CONVEYOR_MAX, c[0])),
      Math.max(-SURFACE_CONVEYOR_MAX, Math.min(SURFACE_CONVEYOR_MAX, c[1])),
    ];
  }
  if (typeof surface.bounce === 'number' && Number.isFinite(surface.bounce) && surface.bounce > 0) {
    out.bounce = Math.min(30, surface.bounce);
  }
  if (typeof surface.slide === 'number' && Number.isFinite(surface.slide) && surface.slide > 0) {
    out.slide = Math.min(SURFACE_SLIDE_MAX, surface.slide);
  }
  return Object.keys(out).length > 0 ? out : null;
}

/**
 * Hangabtrieb (waagerechter Anteil der Erdanziehung entlang der Bodenneigung) in m/s².
 * `normal` ist die nach oben zeigende Bodennormale; unter `minAngle` (rad) ist er 0.
 */
export function slopeSlideAccel(normal: Vec3, gravity: number, factor: number, minAngle: number): [number, number] {
  const len = Math.hypot(normal[0], normal[1], normal[2]);
  if (len < 1e-6 || !(factor > 0)) return [0, 0];
  const nx = normal[0] / len;
  const ny = normal[1] / len;
  const nz = normal[2] / len;
  if (ny <= 0 || Math.acos(Math.min(1, ny)) < minAngle) return [0, 0];
  return [gravity * ny * nx * factor, gravity * ny * nz * factor];
}

export type WorldSensorKind = 'goal' | 'checkpoint' | 'spring' | 'hazard' | 'gate' | 'collectible' | 'trigger' | 'wind';

export interface WorldSensorSpec {
  id: string;
  kind: WorldSensorKind;
  position: Vec3;
  half: Vec3;
  yaw?: number;
  tag?: string;
  boost?: number;
  /** Nur `kind: 'wind'`: Beschleunigung (m/s²), die im Volumen auf die Figur wirkt (Sensor löst kein Ereignis aus). */
  wind?: Vec3;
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
  /** Oberfläche der Plattform (z. B. Förderband); wirkt nur, solange die Figur darauf steht. */
  surface?: SurfaceProps;
}

/** Wand-Tags eines Colliders (#1761): `run` = Wandlauf erlaubt, `noJump` = kein Rutschen, Wandsprung oder Wandlauf. */
export interface WallTags {
  run?: boolean;
  noJump?: boolean;
}

export type WorldStaticColliderSpec =
  | { kind: 'cuboid'; id: string; position: Vec3; half: Vec3; yaw?: number; surface?: SurfaceProps; wall?: WallTags }
  | { kind: 'trimesh'; id: string; vertices: Float32Array; indices: Uint32Array; position?: Vec3; surface?: SurfaceProps; wall?: WallTags };

export interface CharacterMoveInput {
  moveX: number;
  moveZ: number;
  jumpHeld: boolean;
  jumpPressed: boolean;
  sprintHeld?: boolean;
}

export type WallMode = 'none' | 'slide' | 'run';

/** Zustand der Wand-Mechaniken (#1761). */
export interface WallMotion {
  /** Normale der zuletzt berührten Wand (von der Wand weg). */
  normal: Vec3;
  run: boolean;
  noJump: boolean;
  /** Restzeit (ms), in der ein Wandsprung noch möglich ist. */
  coyoteMs: number;
  /** Restzeit (ms) der Steuersperre nach einem Wandsprung. */
  lockMs: number;
  /** Verbleibendes Wandlauf-Budget (ms). */
  runMs: number;
  mode: WallMode;
}

export function createWallMotion(runBudgetMs: number = PRECISE_CONFIG.wallRunBudgetMs): WallMotion {
  return { normal: [0, 0, 0], run: false, noJump: false, coyoteMs: 0, lockMs: 0, runMs: runBudgetMs, mode: 'none' };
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
  /** Wand-Mechaniken (Rutschen, Wandsprung, Wandlauf); fehlt bei älteren Zuständen. */
  wall?: WallMotion;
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
    wall: createWallMotion(),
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
  env: CharacterEnvironment = {},
): { state: CharacterMotionState; desiredDelta: Vec3; jumped: boolean; wallJumped: boolean; rideDelta: Vec3 } {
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
  const surface = prev.grounded ? sanitizeSurface(env.surface) : null;
  const friction = surface?.friction ?? 1;
  const accel = prev.grounded ? (hasMove ? cfg.groundAccel : cfg.groundDecel) * friction : hasMove ? cfg.airAccel : cfg.airDecel;

  // Wand-Mechaniken (#1761): Zustand fortschreiben und Wandkontakt aufnehmen.
  const wallPrev = prev.wall ?? createWallMotion(cfg.wallRunBudgetMs);
  const wall: WallMotion = { ...wallPrev, lockMs: Math.max(0, wallPrev.lockMs - dtMs), mode: 'none' };
  // Steuersperre nach dem Wandsprung: die Eingabe lenkt nicht, der Abstoß bleibt erhalten.
  const locked = wallPrev.lockMs > 0 && !prev.grounded;
  if (prev.grounded) {
    wall.runMs = cfg.wallRunBudgetMs;
    wall.coyoteMs = 0;
    wall.lockMs = 0;
  } else if (env.wall && Number.isFinite(env.wall.normal[0]) && Number.isFinite(env.wall.normal[2])) {
    const nlen = Math.hypot(env.wall.normal[0], env.wall.normal[2]);
    if (nlen > 1e-6) {
      wall.normal = [env.wall.normal[0] / nlen, 0, env.wall.normal[2] / nlen];
      wall.noJump = !!env.wall.noJump;
      wall.run = !!env.wall.run && !wall.noJump;
      wall.coyoteMs = wall.noJump ? 0 : cfg.wallCoyoteMs;
    }
  } else {
    wall.coyoteMs = Math.max(0, wall.coyoteMs - dtMs);
  }

  let vx = locked ? finite(prev.vel[0]) : approach(finite(prev.vel[0]), mx * maxSpeed, accel * safeDt);
  let vz = locked ? finite(prev.vel[2]) : approach(finite(prev.vel[2]), mz * maxSpeed, accel * safeDt);

  // Rutsche: Hangabtrieb entlang der Neigung.
  if (surface?.slide && env.groundNormal) {
    const [ax, az] = slopeSlideAccel(env.groundNormal, cfg.gravity, surface.slide, cfg.slideMinAngle);
    vx += ax * safeDt;
    vz += az * safeDt;
  }
  // Wind wirkt als Beschleunigung im Volumen. Am Boden hält die Bodenbremse (`groundDecel`, 32 m/s²) dagegen:
  // ein spürbarer Schub am Boden braucht deutlich mehr (Richtwert 40 m/s²), in der Luft genügen 5–15.
  const wind = env.wind;
  if (wind) {
    vx += finite(wind[0]) * safeDt;
    vz += finite(wind[2]) * safeDt;
  }

  let coyoteMs = prev.grounded ? cfg.coyoteTimeMs : Math.max(0, prev.coyoteMs - dtMs);
  let jumpBufferMs = input.jumpPressed ? cfg.jumpBufferMs : Math.max(0, prev.jumpBufferMs - dtMs);
  let vy = finite(prev.vel[1]);
  let grounded = prev.grounded;
  let jumpCutApplied = prev.jumpCutApplied;
  let standingPlatformId = prev.standingPlatformId;
  let jumped = false;
  let wallJumped = false;

  if (jumpBufferMs > 0 && (grounded || coyoteMs > 0)) {
    vy = cfg.jumpSpeed;
    grounded = false;
    coyoteMs = 0;
    jumpBufferMs = 0;
    jumpCutApplied = false;
    standingPlatformId = null;
    jumped = true;
    // Vom Förderband abgesprungen: Bandtempo bleibt als Schwung erhalten.
    if (surface?.conveyor) {
      vx += surface.conveyor[0];
      vz += surface.conveyor[1];
    }
  } else if (jumpBufferMs > 0 && !grounded && coyoteMs <= 0 && wall.coyoteMs > 0 && !wall.noJump) {
    // Wandsprung: Abstoß entlang der Wandnormale plus Aufwärtsimpuls, kurze Steuersperre.
    vx = wall.normal[0] * cfg.wallJumpSpeed;
    vz = wall.normal[2] * cfg.wallJumpSpeed;
    vy = cfg.wallJumpUpSpeed;
    wall.coyoteMs = 0;
    wall.lockMs = cfg.wallJumpLockMs;
    jumpBufferMs = 0;
    jumpCutApplied = false;
    wallJumped = true;
  } else if (!input.jumpHeld && vy > 0 && !jumpCutApplied) {
    vy *= cfg.jumpCutMultiplier;
    jumpCutApplied = true;
  }

  if (wind) vy += finite(wind[1]) * safeDt;
  vy = Math.max(-cfg.maxFallSpeed, vy - cfg.gravity * safeDt);

  // Wandrutschen und Wandlauf: nur in der Luft, nahe an der Wand und gegen sie gesteuert.
  if (!grounded && !wallJumped && !locked && wall.coyoteMs > 0 && !wall.noJump) {
    const towardWall = -(mx * wall.normal[0] + mz * wall.normal[2]);
    if (towardWall > 0.3) {
      if (wall.run && wall.runMs > 0) {
        wall.runMs = Math.max(0, wall.runMs - dtMs);
        vy = Math.max(vy, cfg.wallRunUpSpeed * (wall.runMs / cfg.wallRunBudgetMs));
        // Kontakt-Assist: leichter Druck gegen die Wand, damit der Kontakt hält.
        const vn = vx * wall.normal[0] + vz * wall.normal[2];
        if (vn > -cfg.wallRunStickSpeed) {
          vx -= (vn + cfg.wallRunStickSpeed) * wall.normal[0];
          vz -= (vn + cfg.wallRunStickSpeed) * wall.normal[2];
        }
        wall.mode = 'run';
      } else if (vy < 0) {
        vy = Math.max(vy, -cfg.maxFallSpeed * cfg.wallSlideFactor);
        wall.mode = 'slide';
      }
    }
  }

  // Förderband: Bandtempo wird zur Bewegung addiert, die Steuerung bleibt voll (nicht in `vel`).
  const rideDelta: Vec3 =
    surface?.conveyor && grounded && !jumped ? [surface.conveyor[0] * safeDt, 0, surface.conveyor[1] * safeDt] : [0, 0, 0];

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
      wall,
    },
    desiredDelta,
    jumped,
    wallJumped,
    rideDelta,
  };
}

/**
 * Trampolin: Beim Aufprall von oben (`impactSpeed` = Fallgeschwindigkeit vor der Landung, m/s) auf eine
 * Oberfläche mit `bounce` springt die Figur ab; mit gedrückter Sprungtaste höher. Sonst unverändert.
 */
export function applyBounce(
  state: CharacterMotionState,
  surface: SurfaceProps | null | undefined,
  impactSpeed: number,
  jumpHeld: boolean,
  config: Partial<CharacterPhysicsConfig> = {},
): { state: CharacterMotionState; bounced: boolean } {
  const cfg = { ...DEFAULT_CHARACTER_CONFIG, ...config };
  const s = sanitizeSurface(surface);
  if (!s?.bounce || !state.grounded || !(impactSpeed >= cfg.bounceMinImpact)) return { state, bounced: false };
  const vy = jumpHeld ? s.bounce * cfg.bounceHeldFactor : s.bounce;
  return {
    state: {
      ...state,
      vel: [state.vel[0], vy, state.vel[2]],
      grounded: false,
      coyoteMs: 0,
      jumpCutApplied: true,
      standingPlatformId: null,
    },
    bounced: true,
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
    ...(preState.wall ? { wall: preState.wall } : {}),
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
          wall: createWallMotion(cfg.wallRunBudgetMs),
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
