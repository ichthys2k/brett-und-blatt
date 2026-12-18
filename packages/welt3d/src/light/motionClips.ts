/*
 * Zustand des Bewegungskerns -> Clip der Spielfigur (#1819, Vorhaben #1758). Reine Funktion, frei von three.js, React
 * und Rapier: Die Typen sind strukturell, damit `welt3d/light` nicht von `physik3d` abhängt (`CharacterMotionState`
 * passt hinein). Nichts hier tut weh: Stolpern und Ausrutschen sind kleine Wackler, kein Hinfallen.
 */
import type { Vec3 } from './types';

/** Die Teile von `CharacterMotionState` (physik3d), die für die Wahl des Clips nötig sind. */
export interface MotionClipState {
  vel: Vec3;
  grounded: boolean;
  wall?: { mode: 'none' | 'slide' | 'run' };
  dive?: { active: boolean };
  ledge?: { mode: 'none' | 'hang' | 'mantle' };
  ladder?: { active: boolean };
  stagger?: { staggerMs: number };
  /** Schwimmen an der Oberfläche oder Tauchen (#1823). */
  swim?: { mode: 'none' | 'swim' | 'dive' };
  /** Gleiten mit gehaltener Sprungtaste oder Fliegen in einer Auftriebszone (#1823). */
  glide?: { mode: 'none' | 'glide' | 'fly' };
}

export interface MotionClipInput {
  /** Reibungsfaktor des Bodens unter der Figur (`SurfaceProps.friction`, Eis ≈ 0,15); fehlt = normal. */
  surfaceFriction?: number | null;
  /** Die Figur wird gerade gesteuert (Stick/Taste); auf Eis rutscht nur aus, wer nicht lenkt. */
  steering?: boolean;
  /** Restzeit (ms) des Landens (`FigureAnimState.landRemainingMs`). */
  landRemainingMs?: number;
  /** Zweiter Sprung in der Luft: Restzeit (ms) der Doppelsprung-Bewegung; > 0 zeigt den Clip. */
  doubleJumpMs?: number;
  /** Duck-Taste gehalten (am Boden). */
  crouch?: boolean;
  /** Kriechen: geduckt und in Bewegung. */
  crawl?: boolean;
  /** Rolle (z. B. nach Sprung mit Schwung): Restzeit (ms). */
  rollMs?: number;
  /** Waagerechtes Hangeln (Stange, Seil): Figur hängt und bewegt sich. */
  hangMove?: boolean;
  /** „Bewegung reduzieren“: nur die ruhigen, notwendigen Zustände. */
  reducedMotion?: boolean;
}

/** Ab dieser Geschwindigkeit (m/s) rutscht eine nicht gelenkte Figur auf Eis aus. */
export const MOTION_SLIP_MIN_SPEED = 0.6;
/** Reibung unterhalb dieses Werts gilt als Eis. */
export const MOTION_SLIP_MAX_FRICTION = 0.5;
/** Steiggeschwindigkeit (m/s) auf der Leiter, ab der „klettern“ statt „hängen“ läuft. */
export const MOTION_CLIMB_MIN_SPEED = 0.05;
/** Schwelle für `springen` statt `fallen` (wie `ANIM_JUMP_VEL_Y` in `anim.ts`). */
const JUMP_UP_VEL = 0.6;
const WALK_SPEED = 0.15;

/**
 * Wählt den Clip zum Zustand des Bewegungskerns oder `null` (normale Fortbewegung: stehen, gehen, laufen, Leerlauf).
 * Vorrang: Stolpern > Hecht > Hochziehen/Kante > Leiter > Schwimmen/Tauchen (Wasser geht vor Springen und Fallen) >
 * Wandlauf/Wandrutschen > Gleiten/Fliegen > Ausrutschen > Doppelsprung > Springen/Fallen > Landen > Rolle >
 * Kriechen/Ducken. Bei „Bewegung reduzieren“ fliegt die Figur nicht (flattern), sondern gleitet ruhig.
 */
export function clipForMotion(state: MotionClipState, input: MotionClipInput = {}): string | null {
  const reduced = Boolean(input.reducedMotion);
  const vy = Number.isFinite(state.vel[1]) ? state.vel[1] : 0;
  const hSpeed = Math.hypot(Number.isFinite(state.vel[0]) ? state.vel[0] : 0, Number.isFinite(state.vel[2]) ? state.vel[2] : 0);

  if (!reduced && (state.stagger?.staggerMs ?? 0) > 0) return 'stolpern';
  if (!reduced && state.dive?.active) return 'hecht';
  if (state.ledge?.mode === 'mantle') return 'hochziehen';
  if (state.ledge?.mode === 'hang') return 'kante_greifen';
  if (state.ladder?.active) {
    if (input.hangMove) return 'hangeln';
    return Math.abs(vy) > MOTION_CLIMB_MIN_SPEED ? 'klettern' : 'kante_greifen';
  }
  if (state.swim?.mode === 'dive') return 'tauchen';
  if (state.swim?.mode === 'swim') return 'schwimmen';
  if (!state.grounded) {
    if (state.wall?.mode === 'run' && !reduced) return 'wandlauf';
    if (state.wall?.mode === 'slide') return 'wandrutschen';
    if (state.glide?.mode === 'fly') return reduced ? 'gleiten' : 'fliegen';
    if (state.glide?.mode === 'glide') return 'gleiten';
  }
  const friction = input.surfaceFriction;
  if (!reduced && state.grounded && typeof friction === 'number' && friction < MOTION_SLIP_MAX_FRICTION && !input.steering && hSpeed >= MOTION_SLIP_MIN_SPEED) {
    return 'ausrutschen';
  }
  if (!state.grounded) {
    if ((input.doubleJumpMs ?? 0) > 0 && !reduced) return 'doppelsprung';
    return vy > JUMP_UP_VEL ? 'springen' : 'fallen';
  }
  if ((input.landRemainingMs ?? 0) > 0 && !reduced) return 'landen';
  if ((input.rollMs ?? 0) > 0 && !reduced) return 'rollen';
  if (input.crawl && hSpeed >= WALK_SPEED) return 'kriechen';
  if (input.crouch) return 'ducken';
  return null;
}
