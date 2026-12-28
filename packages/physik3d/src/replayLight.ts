/**
 * Replay-Werkzeug für den Bewegungskern (#1759 M0, Rapier-frei): spielt eine Eingabefolge im festen
 * 60-Hz-Schritt ab und liefert Endzustand und Verlauf. Dient Wiederholbarkeits- und Messlatten-Tests;
 * die Bodenkollision ist hier eine einfache Ebene (kein Rapier), Hindernisse prüft die Rapier-Simulation.
 */
import {
  FIXED_STEP,
  applyBounce,
  characterConfigFor,
  createCharacterMotionState,
  finishCharacterMotion,
  stepCharacterVelocity,
  type CharacterEnvironment,
  type CharacterMotionState,
  type CharacterMoveInput,
  type CharacterPhysicsConfig,
  type CharacterProfileId,
} from './characterLight';
import type { Vec3 } from './colliders';

/** Eingabe eines einzelnen festen Schritts. */
export type ReplayInput = Pick<CharacterMoveInput, 'moveX' | 'moveZ' | 'jumpHeld' | 'jumpPressed'> & {
  sprintHeld?: boolean;
  /** Tempofaktor auf festen Wegen. */
  speedScale?: number;
  /** Aktionsflanke (Hecht, Loslassen; #1762). */
  actionPressed?: boolean;
  /** Senkrechte Leitersteuerung (#1762). */
  climbAxis?: number;
  /** Duck-Taste gehalten (Ducken, Kriechen, Rolle; #1831). */
  crouchHeld?: boolean;
};

export interface ReplayOptions {
  profile?: CharacterProfileId;
  config?: Partial<CharacterPhysicsConfig>;
  spawn?: Vec3;
  /** Höhe der ebenen Bodenfläche (Standard 0, Fußpunkt der Figur im Stand). */
  groundY?: number;
  /**
   * Oberfläche und Wind (#1760 M1): fest oder je Zustand berechnet (z. B. Windzone nur in einem Bereich).
   * `surface` gilt für den ebenen Boden (Eis, Band, Trampolin).
   */
  env?: CharacterEnvironment | ((state: CharacterMotionState) => CharacterEnvironment);
}

export interface ReplayResult {
  final: CharacterMotionState;
  /** Zustand nach jedem Schritt (Länge = Eingabefolge). */
  trail: CharacterMotionState[];
  /** Höchster Fußpunkt über dem Boden. */
  maxHeight: number;
}

/** Rechnet einen Schritt auf ebenem Boden (reine Zustandsmaschine plus Bodenebene). */
export function stepOnFlatGround(
  state: CharacterMotionState,
  input: ReplayInput,
  config: CharacterPhysicsConfig,
  groundY = 0,
  env: CharacterEnvironment = {},
): CharacterMotionState {
  const vs = stepCharacterVelocity(state, input, FIXED_STEP, config, env);
  let [x, y, z] = [
    state.pos[0] + vs.desiredDelta[0] + vs.rideDelta[0],
    state.pos[1] + vs.desiredDelta[1],
    state.pos[2] + vs.desiredDelta[2] + vs.rideDelta[2],
  ];
  let grounded = false;
  if (y <= groundY && vs.state.vel[1] <= 0) {
    y = groundY;
    grounded = true;
  }
  const actual: Vec3 = [x - state.pos[0], y - state.pos[1], z - state.pos[2]];
  const impact = -vs.state.vel[1];
  const wasGrounded = state.grounded;
  const done = finishCharacterMotion(vs.state, [x, y, z], actual, grounded, vs.jumped || vs.dived, FIXED_STEP, null, config.coyoteTimeMs, vs.rideDelta);
  // Trampolin: nur bei einer Landung aus der Luft.
  if (!wasGrounded && done.grounded) {
    return applyBounce(done, env.surface, impact, input.jumpHeld, config).state;
  }
  return done;
}

/** Spielt `inputs` (ein Eintrag je fester Schritt) ab. Dieselbe Folge ergibt immer dieselben Zustände. */
export function replayInputs(inputs: readonly ReplayInput[], options: ReplayOptions = {}): ReplayResult {
  const config = { ...characterConfigFor(options.profile), ...options.config };
  const groundY = options.groundY ?? 0;
  const spawn: Vec3 = options.spawn ?? [0, groundY, 0];
  // Der Start steht auf dem Boden: ein Schritt mit neutraler Eingabe setzt `grounded`.
  let state = createCharacterMotionState(spawn);
  state = { ...state, grounded: true, coyoteMs: config.coyoteTimeMs };
  const trail: CharacterMotionState[] = [];
  let maxHeight = 0;
  for (const input of inputs) {
    const env = typeof options.env === 'function' ? options.env(state) : (options.env ?? {});
    state = stepOnFlatGround(state, input, config, groundY, env);
    trail.push(state);
    maxHeight = Math.max(maxHeight, state.pos[1] - groundY);
  }
  return { final: state, trail, maxHeight };
}

/** Baut eine Eingabefolge: `idle` Schritte Ruhe, dann Sprung mit `hold` Schritten gedrückt, insgesamt `total` Schritte. */
export function jumpScript(opts: {
  idle?: number;
  hold: number;
  total: number;
  moveX?: number;
  moveZ?: number;
  sprint?: boolean;
}): ReplayInput[] {
  const idle = opts.idle ?? 2;
  const out: ReplayInput[] = [];
  for (let i = 0; i < opts.total; i += 1) {
    const jumping = i >= idle && i < idle + opts.hold;
    out.push({
      moveX: opts.moveX ?? 0,
      moveZ: opts.moveZ ?? 0,
      jumpHeld: jumping,
      jumpPressed: i === idle,
      sprintHeld: opts.sprint ?? false,
    });
  }
  return out;
}

/** Misst Sprunghöhe und -weite (Strecke bis zur Landung) eines Sprungs auf ebenem Boden. */
export function measureJump(opts: { moveZ?: number; sprint?: boolean; holdSteps?: number; profile?: CharacterProfileId }): {
  height: number;
  distance: number;
  airSteps: number;
} {
  const inputs = jumpScript({
    idle: 30, // erst auf Lauftempo beschleunigen
    hold: opts.holdSteps ?? 120,
    total: 30 + 150,
    moveZ: opts.moveZ ?? 0,
    sprint: opts.sprint ?? false,
  });
  // Anlauf: Beschleunigen während der Ruheschritte, Sprung ab Schritt 30.
  for (let i = 0; i < 30; i += 1) inputs[i] = { ...inputs[i]!, moveZ: opts.moveZ ?? 0 };
  const { trail } = replayInputs(inputs, opts.profile ? { profile: opts.profile } : {});
  let takeoff = -1;
  let landing = -1;
  for (let i = 30; i < trail.length; i += 1) {
    if (takeoff < 0 && !trail[i]!.grounded) takeoff = i;
    if (takeoff >= 0 && landing < 0 && trail[i]!.grounded) landing = i;
  }
  const end = landing < 0 ? trail.length - 1 : landing;
  const start = trail[Math.max(0, takeoff - 1)]!;
  return {
    height: Math.max(...trail.map((s) => s.pos[1])),
    distance: Math.hypot(trail[end]!.pos[0] - start.pos[0], trail[end]!.pos[2] - start.pos[2]),
    airSteps: landing < 0 ? -1 : landing - takeoff,
  };
}

/** Baut eine Eingabefolge für den Hecht: `idle` Schritte Ruhe oder Lauf, dann Aktionsflanke, insgesamt `total` Schritte. */
export function diveScript(opts: { idle?: number; total: number; moveX?: number; moveZ?: number; sprint?: boolean; jumpAt?: number }): ReplayInput[] {
  const idle = opts.idle ?? 2;
  const out: ReplayInput[] = [];
  for (let i = 0; i < opts.total; i += 1) {
    const jumping = opts.jumpAt !== undefined && i >= opts.jumpAt && i < opts.jumpAt + 40;
    out.push({
      moveX: opts.moveX ?? 0,
      moveZ: opts.moveZ ?? 0,
      jumpHeld: jumping,
      jumpPressed: opts.jumpAt !== undefined && i === opts.jumpAt,
      sprintHeld: opts.sprint ?? false,
      actionPressed: i === idle,
    });
  }
  return out;
}
