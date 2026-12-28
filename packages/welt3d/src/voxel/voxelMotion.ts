import {
  FIXED_STEP,
  advanceFixedSteps,
  applyBounce,
  characterConfigFor,
  createCharacterMotionState,
  createLadderMotion,
  finishCharacterMotion,
  isOnLedge,
  stepCharacterVelocity,
  wallContactFromNormal,
  type CharacterEnvironment,
  type CharacterMotionState,
  type CharacterPhysicsConfig,
  type LadderContact,
  type LedgeContact,
  type SurfaceProps,
  type WallContact,
} from '@brett-und-blatt/physik3d/character';
import { applyPush, separationOffset, type PushEvent, type PushNeighbor } from '@brett-und-blatt/physik3d/push';
import type { WorldInput } from '../light/types';
import { getVoxelBlockDef } from './chunks';
import { shapeOf, voxelAabbCollides, voxelCollisionBoxesIn, voxelPointCollides } from './shapes';
import { stepVoxelCharacter, type VoxelBlockQuery, type VoxelCharacterState } from './voxelPhysics';
import { pointInFluid } from './wasser';

/*
 * Bewegung in der Blockwelt mit dem Kern der Charakterphysik (Welten M7, Klötzchenland):
 * fester 60-Hz-Schritt, Coyote-Zeit, Sprungpuffer, variable Sprunghöhe, Wandrutschen und Wandsprung, Hecht, Kante greifen,
 * Leiter, Stolpern und die Oberflächen der Blöcke (Eis, Sprungpilz, Förderband). Die Rechnung (`stepCharacterVelocity`,
 * `finishCharacterMotion`, `applyBounce`) ist dieselbe wie in `WorldPhysics`, nur die Kollision läuft gegen das Block-
 * raster (AABB-Sweep, kein Rapier). Frei von three, React und DOM (`./light`).
 */

type Vec3 = [number, number, number];
type RVec3 = readonly [number, number, number];

const EPS = 1e-4;

/** Bewegungswerte in der Blockwelt: Profil „präzise“ mit den Maßen der Blockfigur (0,6 m breit, 1,65 m hoch). */
export const VOXEL_MOTION_CONFIG: Readonly<CharacterPhysicsConfig> = {
  ...characterConfigFor('precise'),
  radius: 0.3,
  walkSpeed: 5.2,
  sprintSpeed: 7.6,
  // 1,6 m Sprunghöhe: über einen Block, aber nicht über zwei
  jumpSpeed: 8.8,
};

/** Eingabe eines festen Schritts: wie `WorldInput`, dazu die Aktionsflanke (Hecht). */
export type VoxelMotionInput = Pick<WorldInput, 'move' | 'sprintHeld' | 'jumpPressed' | 'jumpHeld'> & { actionPressed?: boolean };

export interface VoxelMotionOptions {
  config?: Partial<CharacterPhysicsConfig>;
  /** Eigene Kennung und Nahe für die weiche Kollision zwischen Spielern (`separationOffset`). */
  selfId?: string;
  neighbors?: readonly PushNeighbor[];
  /** Stufensteigen (Minecraft): Höhe in Metern, die man ohne Sprung hinaufläuft; 0 schaltet ab. Standard: `VOXEL_STEP_UP`. */
  stepUp?: number;
  /** Gleitschirm dabei (siehe `paragliderMinHeight`): Sprungtaste halten, wenn man hoch genug fällt. */
  paraglider?: boolean;
}

export interface VoxelMotionResult {
  state: VoxelCharacterState;
  jumped: boolean;
  dived: boolean;
  wallJumped: boolean;
  /** Vom Sprungpilz abgeprallt. */
  bounced: boolean;
}

export const BODY_HEIGHT = 1.65;

/** Stufenhöhe ohne Sprung: eine Blockhöhe (Klötzchenland, wie in Minecraft). */
export const VOXEL_STEP_UP = 1;

/** Wasser verlassen mit gehaltener Sprungtaste: jede Kante darf gegriffen werden (ans Ufer ziehen). */
const FROM_WATER = -1e9;

/**
 * Greift die Figur diese Kante? Nur nach einem Sprung (`jumpFromY` ist die Absprunghöhe), nur wenn zur Wand hin gesteuert
 * wird, und nicht an einem einzelnen Block (den läuft oder springt man hinauf). Auf Absprunghöhe greift sie auch: ein zu
 * kurzer Sprung über eine Lücke.
 */
function grabsLedge(ledge: LedgeContact, jumpFromY: number | null, dirX: number, dirZ: number): boolean {
  if (jumpFromY === null || -(dirX * ledge.normal[0] + dirZ * ledge.normal[2]) < 0.3) return false;
  const rise = ledge.top - jumpFromY;
  return rise > VOXEL_STEP_UP + 0.05 || Math.abs(rise) <= 0.05;
}

/**
 * Stufen weich hinauf: Die Physik setzt die Figur sofort auf die Stufe, Figur und Kamera holen die Höhe erst nach.
 * Liefert den neuen Höhenversatz (≤ 0), den die Darstellung zur Fußhöhe addiert. Sprünge, Kanten und Fallen bleiben unberührt.
 */
export function stepLiftOffset(lift: number, prev: VoxelCharacterState, next: VoxelCharacterState, dt: number): number {
  const rise = next.pos[1] - prev.pos[1];
  if (!next.grounded) return 0;
  const stepped = prev.grounded && rise > 0.05 && rise <= VOXEL_STEP_UP + 0.05;
  const start = Math.max(-(VOXEL_STEP_UP + 0.1), stepped ? lift - rise : lift);
  // mindestens so schnell wie die Figur läuft, damit sie auf langen Treppen nicht zurückfällt
  const speed = Math.max(4, Math.hypot(next.vel[0], next.vel[2]));
  return Math.min(0, start + speed * Math.max(0, dt));
}
const WALL_PROBE = 0.07;
const DIRS: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

const solidAt = (getBlock: VoxelBlockQuery, x: number, y: number, z: number): boolean => getVoxelBlockDef(getBlock(x, y, z)).solid;

function isBodyInWater(x: number, y: number, z: number, getBlock: VoxelBlockQuery): boolean {
  const bx = Math.floor(x);
  const bz = Math.floor(z);
  if (getVoxelBlockDef(getBlock(bx, Math.floor(y + 0.15), bz)).liquid || getVoxelBlockDef(getBlock(bx, Math.floor(y + 0.9), bz)).liquid) return true;
  // Fließwasser (#1848): nur unter seiner Oberfläche – knöcheltiefes Wasser lässt weiter laufen.
  return !!getBlock.fluid && (pointInFluid(getBlock, x, y + 0.15, z) || pointInFluid(getBlock, x, y + 0.9, z));
}

function collides(x: number, y: number, z: number, r: number, h: number, getBlock: VoxelBlockQuery, ignoreShapes = false): boolean {
  // Ganze Würfel über `def.solid`, Formblöcke (#1843) über ihre Teilquader (Halbstufe, Treppe, Zaun, Tür).
  return voxelAabbCollides([x - r, y, z - r, x + r, y + h, z + r], getBlock, ignoreShapes);
}

/** Bündige Lage beim Anstoßen: nächste Fläche der berührten Hüllen in Bewegungsrichtung (`null` = keine Hülle). */
function contactPlane(x: number, y: number, z: number, r: number, h: number, axis: 0 | 1 | 2, dir: number, getBlock: VoxelBlockQuery, ignoreShapes: boolean): number | null {
  const boxes = voxelCollisionBoxesIn([x - r, y, z - r, x + r, y + h, z + r], getBlock, ignoreShapes);
  if (boxes.length === 0) return null;
  let plane = dir > 0 ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY;
  for (const b of boxes) plane = dir > 0 ? Math.min(plane, b[axis]!) : Math.max(plane, b[axis + 3]!);
  return plane;
}

/** Höchste Stufe, die man ohne Springen hinaufgeht (Halbstufe, Treppenstufe; #1843). Ein ganzer Block braucht weiter einen Sprung. */
export const VOXEL_STEP_HEIGHT = 0.5;

export interface VoxelSweepResult {
  pos: Vec3;
  /** Beim Abwärtsbewegen auf Boden gestoßen. */
  grounded: boolean;
  hitCeiling: boolean;
  hitX: boolean;
  hitZ: boolean;
}

/**
 * AABB-Sweep in der Reihenfolge Y, X, Z (wie `stepVoxelCharacter`), der Körper bleibt bündig an den Hüllen. Am Boden steigt er
 * Stufen bis `VOXEL_STEP_HEIGHT` ohne Sprung hinauf (Halbstufen, Treppen; #1843). Steckt er schon in einer Formblock-Hülle
 * (eine Tür wurde auf ihm geschlossen), zählen Formblöcke in diesem Schritt nicht, damit er herauskommt.
 */
export function sweepVoxelBody(pos: RVec3, delta: RVec3, radius: number, height: number, getBlock: VoxelBlockQuery): VoxelSweepResult {
  let [px, py, pz] = pos;
  let grounded = false;
  let hitCeiling = false;
  let hitX = false;
  let hitZ = false;
  const ignoreShapes = !collides(px, py, pz, radius, height, getBlock, true) && collides(px, py, pz, radius, height, getBlock);
  const hit = (x: number, y: number, z: number) => collides(x, y, z, radius, height, getBlock, ignoreShapes);
  const plane = (x: number, y: number, z: number, axis: 0 | 1 | 2, dir: number) => contactPlane(x, y, z, radius, height, axis, dir, getBlock, ignoreShapes);

  const nextY = py + delta[1];
  if (!hit(px, nextY, pz)) {
    py = nextY;
  } else if (delta[1] < 0) {
    grounded = true;
    const snapped = plane(px, nextY, pz, 1, -1) ?? Math.floor(nextY + EPS) + 1;
    py = hit(px, snapped, pz) ? py : snapped;
  } else if (delta[1] > 0) {
    hitCeiling = true;
    const snapped = (plane(px, nextY, pz, 1, 1) ?? Math.floor(nextY + height - EPS)) - height;
    py = hit(px, snapped, pz) ? py : snapped;
  }

  /** Stufe hinauf: Oberkante der Hüllen am neuen Ort höchstens `VOXEL_STEP_HEIGHT` über den Füßen und oben Platz. */
  const stepUp = (x: number, z: number): number | null => {
    if (!grounded) return null;
    const top = plane(x, py, z, 1, -1);
    if (top === null || top <= py + EPS || top - py > VOXEL_STEP_HEIGHT + EPS) return null;
    if (hit(x, top, z) || hit(px, top, pz)) return null;
    return top;
  };

  const nextX = px + delta[0];
  if (!hit(nextX, py, pz)) {
    px = nextX;
  } else {
    const up = delta[0] !== 0 ? stepUp(nextX, pz) : null;
    if (up !== null) {
      px = nextX;
      py = up;
    } else {
      hitX = true;
      const p = plane(nextX, py, pz, 0, delta[0]);
      const snapped = delta[0] > 0 ? (p ?? Math.floor(nextX + radius - EPS)) - radius : (p ?? Math.floor(nextX - radius + EPS) + 1) + radius;
      if (!hit(snapped, py, pz)) px = snapped;
    }
  }

  const nextZ = pz + delta[2];
  if (!hit(px, py, nextZ)) {
    pz = nextZ;
  } else {
    const up = delta[2] !== 0 ? stepUp(px, nextZ) : null;
    if (up !== null) {
      pz = nextZ;
      py = up;
    } else {
      hitZ = true;
      const p = plane(px, py, nextZ, 2, delta[2]);
      const snapped = delta[2] > 0 ? (p ?? Math.floor(nextZ + radius - EPS)) - radius : (p ?? Math.floor(nextZ - radius + EPS) + 1) + radius;
      if (!hit(px, py, snapped)) pz = snapped;
    }
  }
  return { pos: [px, py, pz], grounded, hitCeiling, hitX, hitZ };
}

/**
 * Stufensteigen: Läuft die Figur am Boden gegen einen Block von höchstens `stepUp` Höhe und ist darüber Platz,
 * setzt sie ohne Sprung auf den Block (hoch, vor, herunter). `blocked` ist, wie weit der gewöhnliche Sweep horizontal kam.
 * Liefert die neue Lage oder `null`, wenn es nichts zu steigen gibt.
 */
export function stepUpVoxelBody(pos: RVec3, delta: RVec3, blocked: number, radius: number, height: number, stepUp: number, getBlock: VoxelBlockQuery): Vec3 | null {
  if (!(stepUp > 0) || Math.hypot(delta[0], delta[2]) < EPS) return null;
  const up = sweepVoxelBody(pos, [0, stepUp, 0], radius, height, getBlock);
  if (up.pos[1] - pos[1] < stepUp - EPS) return null;
  const fwd = sweepVoxelBody(up.pos, [delta[0], 0, delta[2]], radius, height, getBlock);
  const progress = Math.hypot(fwd.pos[0] - up.pos[0], fwd.pos[2] - up.pos[2]);
  if (progress < blocked + 0.02) return null;
  const down = sweepVoxelBody(fwd.pos, [0, -stepUp, 0], radius, height, getBlock);
  if (!down.grounded || down.pos[1] < pos[1] + 0.05) return null;
  return down.pos;
}

/** Oberfläche des Blocks, auf dem die Figur steht (Block unter der Mitte, sonst unter einer Ecke); `null` ohne besondere Eigenschaft. */
export function voxelSurfaceUnder(pos: RVec3, radius: number, getBlock: VoxelBlockQuery): SurfaceProps | null {
  const y = Math.floor(pos[1] - 0.05);
  const at = (x: number, z: number) => getVoxelBlockDef(getBlock(Math.floor(x), y, Math.floor(z)));
  const centre = at(pos[0], pos[2]);
  if (centre.solid) return (centre.surface as SurfaceProps | undefined) ?? null;
  const k = radius * 0.8;
  for (const [dx, dz] of [
    [k, k],
    [-k, k],
    [k, -k],
    [-k, -k],
  ] as const) {
    const def = at(pos[0] + dx, pos[2] + dz);
    if (def.solid) return (def.surface as SurfaceProps | undefined) ?? null;
  }
  return null;
}

/** Wand neben der Figur (nur in der Luft): bevorzugt die Wand, gegen die gesteuert wird; Leiterblöcke zählen nicht. */
export function voxelWallContact(pos: RVec3, radius: number, steer: readonly [number, number], getBlock: VoxelBlockQuery): WallContact | null {
  let best: WallContact | null = null;
  let bestScore = Number.NEGATIVE_INFINITY;
  for (const [dx, dz] of DIRS) {
    const bx = Math.floor(pos[0] + dx * (radius + WALL_PROBE));
    const bz = Math.floor(pos[2] + dz * (radius + WALL_PROBE));
    let touches = false;
    for (const off of [0.4, 1.0]) {
      const by = Math.floor(pos[1] + off);
      const id = getBlock(bx, by, bz);
      const def = getVoxelBlockDef(id);
      if (!def.solid || def.climbable) continue;
      // Formblöcke (#1843) nur, wenn ihre Hülle an der Stelle wirklich ist (offene Tür, Halbstufe darunter zählen nicht).
      if (shapeOf(id) === 'cube' || voxelPointCollides(pos[0] + dx * (radius + WALL_PROBE), pos[1] + off, pos[2] + dz * (radius + WALL_PROBE), getBlock)) touches = true;
    }
    if (!touches) continue;
    const contact = wallContactFromNormal([-dx, 0, -dz]);
    if (!contact) continue;
    const score = steer[0] * dx + steer[1] * dz;
    if (score > bestScore) {
      bestScore = score;
      best = contact;
    }
  }
  return best;
}

/** Greifbare Kante vor der Figur in Richtung der Wand: oben freier Platz für den Körper (zwei Blöcke). */
export function voxelLedgeContact(pos: RVec3, radius: number, wall: WallContact | null, getBlock: VoxelBlockQuery, minReach = 0.4, maxReach = 1.3): LedgeContact | null {
  if (!wall) return null;
  const dx = -wall.normal[0];
  const dz = -wall.normal[2];
  const px = pos[0] + dx * (radius + WALL_PROBE);
  const pz = pos[2] + dz * (radius + WALL_PROBE);
  const bx = Math.floor(px);
  const bz = Math.floor(pz);
  const top = Math.floor(pos[1] + maxReach);
  const low = Math.floor(pos[1] + minReach - 1);
  for (let cy = top; cy >= low; cy -= 1) {
    const hereId = getBlock(bx, cy, bz);
    const here = getVoxelBlockDef(hereId);
    if (!here.solid || here.climbable) continue;
    // An Formblöcken (Zaun, Tür, Halbstufe) gibt es keine greifbare Kante (#1843); ein Zaun bleibt so unüberwindbar.
    if (shapeOf(hereId) !== 'cube') return null;
    if (solidAt(getBlock, bx, cy + 1, bz) || solidAt(getBlock, bx, cy + 2, bz)) return null;
    const surface = cy + 1;
    if (surface - pos[1] < minReach || surface - pos[1] > maxReach) return null;
    const plane = dx > 0 ? bx : dx < 0 ? bx + 1 : 0;
    const planeZ = dz > 0 ? bz : dz < 0 ? bz + 1 : 0;
    const dist = dx !== 0 ? Math.abs(plane - pos[0]) : Math.abs(planeZ - pos[2]);
    return { normal: [wall.normal[0], 0, wall.normal[2]], top: surface, dist };
  }
  return null;
}

/** Leiter-Zone: ein kletterbarer Block seitlich neben dem Körper (Höhe Füße bis Kopf); `prefer` ist die bisherige Leiter-Richtung. */
export function voxelLadderContact(pos: RVec3, radius: number, getBlock: VoxelBlockQuery, prefer?: RVec3): LadderContact | null {
  const climbableAt = (dx: number, dz: number): boolean => {
    const bx = Math.floor(pos[0] + dx * (radius + 0.08));
    const bz = Math.floor(pos[2] + dz * (radius + 0.08));
    for (let y = Math.floor(pos[1] + 0.05); y <= Math.floor(pos[1] + 1.0); y += 1) {
      if (getVoxelBlockDef(getBlock(bx, y, bz)).climbable) return true;
    }
    return false;
  };
  if (prefer && (prefer[0] !== 0 || prefer[2] !== 0) && climbableAt(-prefer[0], -prefer[2])) return { normal: [prefer[0], 0, prefer[2]] };
  for (const [dx, dz] of DIRS) {
    if (climbableAt(dx, dz)) return { normal: [-dx, 0, -dz] };
  }
  return null;
}

/** Motion-Zustand aus dem sichtbaren Teil (Lage, Tempo) des Figurenzustands; fehlt `motion`, entsteht ein frischer. */
function motionOf(prev: VoxelCharacterState): CharacterMotionState {
  const base = prev.motion ?? createCharacterMotionState([prev.pos[0], prev.pos[1], prev.pos[2]]);
  return { ...base, pos: [prev.pos[0], prev.pos[1], prev.pos[2]], vel: [prev.vel[0], prev.vel[1], prev.vel[2]], grounded: prev.grounded };
}

function withMotion(motion: CharacterMotionState, inWater: boolean, jumpFromY: number | null = null): VoxelCharacterState {
  return {
    jumpFromY,
    pos: [motion.pos[0], motion.pos[1], motion.pos[2]],
    vel: [motion.vel[0], motion.vel[1], motion.vel[2]],
    grounded: motion.grounded,
    inWater,
    coyoteTimer: motion.coyoteMs / 1000,
    jumpBufferTimer: motion.jumpBufferMs / 1000,
    motion,
  };
}

/** Ein fester Schritt (`dt` ≈ 1/60) der Bewegung in der Blockwelt. Rein und deterministisch. */
/** Höhe der Füße über dem nächsten festen Block darunter (Mitte und vier Ränder des Körpers), höchstens bis `reach` gesucht. */
export function voxelHeightBelow(pos: RVec3, radius: number, reach: number, getBlock: VoxelBlockQuery): number {
  const spots = [[0, 0], [-radius, -radius], [radius, -radius], [-radius, radius], [radius, radius]] as const;
  for (let y = Math.floor(pos[1] - EPS); y >= Math.floor(pos[1] - reach - 1); y -= 1) {
    if (spots.some(([dx, dz]) => solidAt(getBlock, Math.floor(pos[0] + dx), y, Math.floor(pos[2] + dz)))) return Math.max(0, pos[1] - (y + 1));
  }
  return Infinity;
}

export function stepVoxelMotion(
  prev: VoxelCharacterState,
  input: VoxelMotionInput,
  cameraYaw: number,
  dt: number,
  getBlock: VoxelBlockQuery,
  options: VoxelMotionOptions = {},
): VoxelMotionResult {
  const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;
  const none = { jumped: false, dived: false, wallJumped: false, bounced: false } as const;
  if (safeDt === 0) return { state: prev, ...none };
  const cfg: CharacterPhysicsConfig = { ...VOXEL_MOTION_CONFIG, ...options.config };
  const motion = motionOf(prev);
  const climbing = !!motion.ladder?.active;

  // Im Wasser gilt das Schwimmen (wie bisher); Hecht, Kante und Leiter ruhen.
  if (!climbing && isBodyInWater(prev.pos[0], prev.pos[1], prev.pos[2], getBlock)) {
    const swim = stepVoxelCharacter({ ...prev, grounded: false }, input, cameraYaw, safeDt, getBlock, { radius: cfg.radius, height: BODY_HEIGHT });
    const next: CharacterMotionState = {
      ...motion,
      pos: [swim.pos[0], swim.pos[1], swim.pos[2]],
      vel: [swim.vel[0], swim.vel[1], swim.vel[2]],
      grounded: false,
      coyoteMs: 0,
      jumpBufferMs: 0,
      jumpCutApplied: true,
      standingPlatformId: null,
      ladder: createLadderMotion(),
      ledge: motion.ledge ? { ...motion.ledge, mode: 'none' } : motion.ledge,
    };
    return { state: withMotion(next, true, input.jumpHeld || input.jumpPressed ? FROM_WATER : null), ...none };
  }

  const rawX = Number.isFinite(input.move[0]) ? Math.max(-1, Math.min(1, input.move[0])) : 0;
  const rawZ = Number.isFinite(input.move[1]) ? Math.max(-1, Math.min(1, input.move[1])) : 0;
  const mag = Math.hypot(rawX, rawZ);
  const mx = mag > 1 ? rawX / mag : rawX;
  const mz = mag > 1 ? rawZ / mag : rawZ;
  const cosY = Math.cos(cameraYaw);
  const sinY = Math.sin(cameraYaw);
  // input.move[1] > 0 = vorwärts; in Weltrichtung (Kamera-vorwärts = (-sin, -cos))
  const dirX = cosY * mx - sinY * mz;
  const dirZ = -sinY * mx - cosY * mz;

  // Umgebung aus Lage und Block-Raster (statt Rapier-Kontakten)
  const radius = cfg.radius;
  const airborne = !motion.grounded;
  const wall = airborne ? voxelWallContact(motion.pos, radius, [dirX, dirZ], getBlock) : null;
  const ledgeFree = airborne && !isOnLedge(motion) && (motion.ledge?.cooldownMs ?? 0) <= 0 && !motion.ladder?.active && motion.vel[1] <= cfg.ledgeMaxRiseSpeed;
  const jumpFromY = prev.jumpFromY ?? null;
  const contact = ledgeFree ? voxelLedgeContact(motion.pos, radius, wall, getBlock, cfg.ledgeMinReach, cfg.ledgeMaxReach) : null;
  const env: CharacterEnvironment = {
    surface: motion.grounded ? voxelSurfaceUnder(motion.pos, radius, getBlock) : null,
    wall,
    ledge: contact && grabsLedge(contact, jumpFromY, dirX, dirZ) ? contact : null,
    paraglider: options.paraglider && input.jumpHeld && !motion.grounded ? voxelHeightBelow(motion.pos, radius, cfg.paragliderMinHeight, getBlock) : null,
    ladder: isOnLedge(motion) ? null : voxelLadderContact(motion.pos, radius, getBlock, motion.ladder?.active ? motion.ladder.normal : undefined),
  };

  // An der Kante zieht sich die Figur nur hoch, wenn weiter zur Wand gesteuert wird (oder mit Sprung), nie von selbst.
  const hangNormal = motion.ledge?.mode === 'hang' ? motion.ledge.normal : null;
  const climbOn = !hangNormal || -(dirX * hangNormal[0] + dirZ * hangNormal[2]) > 0.5;

  const velStep = stepCharacterVelocity(
    motion,
    {
      moveX: dirX,
      moveZ: dirZ,
      jumpHeld: input.jumpHeld,
      jumpPressed: input.jumpPressed,
      sprintHeld: input.sprintHeld,
      actionPressed: !!input.actionPressed,
      climbAxis: rawZ,
    },
    safeDt,
    climbOn ? cfg : { ...cfg, ledgeAutoSteps: Number.MAX_SAFE_INTEGER },
    env,
  );
  const launched = velStep.jumped || velStep.dived;

  const nudge = options.selfId && options.neighbors && options.neighbors.length > 0 ? separationOffset(options.selfId, motion.pos, options.neighbors, safeDt) : ([0, 0] as const);
  const rideDelta = velStep.rideDelta;
  const desired: Vec3 = [velStep.desiredDelta[0] + rideDelta[0] + nudge[0], velStep.desiredDelta[1] + rideDelta[1], velStep.desiredDelta[2] + rideDelta[2] + nudge[1]];

  let sweep = sweepVoxelBody(motion.pos, desired, radius, BODY_HEIGHT, getBlock);
  let stepped = false;
  if (motion.grounded && !launched && (sweep.hitX || sweep.hitZ) && desired[1] <= EPS) {
    const blocked = Math.hypot(sweep.pos[0] - motion.pos[0], sweep.pos[2] - motion.pos[2]);
    const up = stepUpVoxelBody(motion.pos, desired, blocked, radius, BODY_HEIGHT, options.stepUp ?? VOXEL_STEP_UP, getBlock);
    if (up) {
      sweep = { pos: up, grounded: true, hitCeiling: false, hitX: false, hitZ: false };
      stepped = true;
    }
  }
  const actual: Vec3 = [sweep.pos[0] - motion.pos[0], stepped ? 0 : sweep.pos[1] - motion.pos[1], sweep.pos[2] - motion.pos[2]];
  const hanging = isOnLedge(velStep.state);
  let next = finishCharacterMotion(velStep.state, sweep.pos, actual, sweep.grounded && !hanging, launched, safeDt, null, cfg.coyoteTimeMs, rideDelta);

  // Sprungpilz: nur bei einer Landung aus der Luft (Fallgeschwindigkeit vor dem Auftreffen).
  let bounced = false;
  if (next.grounded && !motion.grounded) {
    const surface = voxelSurfaceUnder(next.pos, radius, getBlock);
    if (surface?.bounce) {
      const result = applyBounce(next, surface, -velStep.state.vel[1], input.jumpHeld, cfg);
      next = result.state;
      bounced = result.bounced;
    }
  }
  // Absprunghöhe merken: nur wer gesprungen ist, darf eine Kante greifen.
  let from = jumpFromY;
  if (velStep.jumped && (motion.grounded || from === null)) from = motion.pos[1];
  if (bounced) from = next.pos[1];
  else if (next.grounded || next.ladder?.active) from = null;
  return { state: withMotion(next, false, from), jumped: velStep.jumped, dived: velStep.dived, wallJumped: velStep.wallJumped, bounced };
}

export interface VoxelFixedResult {
  state: VoxelCharacterState;
  /** Rest des Zeit-Akkumulators (Sekunden) für das nächste Bild. */
  accumulator: number;
  steps: number;
  jumped: boolean;
  dived: boolean;
  wallJumped: boolean;
  bounced: boolean;
}

/**
 * Ein Bild mit festem Schritt: `advanceFixedSteps` zerlegt die Bilddauer in 60-Hz-Schritte, Flanken (Sprung, Aktion) wirken nur im
 * ersten Schritt des Bildes.
 */
export function stepVoxelMotionFrame(
  prev: VoxelCharacterState,
  accumulator: number,
  input: VoxelMotionInput,
  cameraYaw: number,
  frameDt: number,
  getBlock: VoxelBlockQuery,
  options: VoxelMotionOptions = {},
): VoxelFixedResult {
  const adv = advanceFixedSteps(accumulator, frameDt);
  let state = prev;
  let jumped = false;
  let dived = false;
  let wallJumped = false;
  let bounced = false;
  for (let i = 0; i < adv.steps; i += 1) {
    const stepInput: VoxelMotionInput = i === 0 ? input : { ...input, jumpPressed: false, actionPressed: false };
    const r = stepVoxelMotion(state, stepInput, cameraYaw, FIXED_STEP, getBlock, options);
    state = r.state;
    jumped ||= r.jumped;
    dived ||= r.dived;
    wallJumped ||= r.wallJumped;
    bounced ||= r.bounced;
  }
  return { state, accumulator: adv.accumulator, steps: adv.steps, jumped, dived, wallJumped, bounced };
}



/** Wendet einen Stoß eines anderen Spielers auf die eigene Figur an (das Opfer rechnet selbst); wirkt nicht bei Immunität, Kante oder Leiter. */
export function applyVoxelPush(state: VoxelCharacterState, push: Pick<PushEvent, 'dir' | 'strength'>): { state: VoxelCharacterState; applied: boolean } {
  const result = applyPush(motionOf(state), push);
  return result.applied ? { state: withMotion(result.state, state.inWater), applied: true } : { state, applied: false };
}
