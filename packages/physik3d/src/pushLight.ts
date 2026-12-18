/**
 * Schubsen und Stolpern zwischen Spielern (#1763, M4), Rapier-frei und deterministisch.
 *
 * Ablauf: Der Absender erkennt einen Treffer lokal an den (interpolierten) Posen der Nahen (`detectPushHits`) und
 * schickt ein `PushEvent`. Das Opfer wendet den Impuls selbst an (`applyPush`, Client-Autorität): ein Stoß in
 * Wurfrichtung, dann kurzes Stolpern (`stagger`, ~0,6 s, Steuerung stark eingeschränkt) und eine Erholung (~0,4 s)
 * mit Unverwundbarkeit gegen weitere Stöße. Kinderregel: kein Schaden, kein Tod, kein Herausfallen aus Kante oder
 * Leiter; Stolpern ist nur eine kurze Einschränkung.
 *
 * Die weiche Spielerkollision (`separationOffset`) schiebt Figuren sanft auseinander, ohne Rapier-Körper.
 * Quellen eines Stoßes: aktiver Hecht (stark) oder Kontakt beim Laufen/Rennen mit Mindest-Relativtempo (schwach).
 * Greifen (Tragen, Festhalten) ist bewusst nicht Teil von M4.
 */
import {
  createStaggerMotion,
  isDiving,
  isOnLedge,
  isPushImmune,
  type CharacterMotionState,
  type DiveMotion,
} from './characterLight';
import type { Vec3 } from './colliders';

export interface PushConfig {
  /** Größte erlaubte Stoßstärke (m/s Horizontalimpuls); alles darüber wird gekappt (auch beim Empfang). */
  maxStrength: number;
  /** Stolperphase (ms) und anschließende Erholung (ms, immun). */
  staggerMs: number;
  recoverMs: number;
  /** Abklingzeit des Absenders (ms) nach einem Stoß. */
  senderCooldownMs: number;
  /** Hecht: Stärke und waagerechte Reichweite (Abstand der Achsen), Höhenunterschied höchstens `verticalReach`. */
  diveStrength: number;
  diveReach: number;
  verticalReach: number;
  /** Kontaktstoß beim Laufen: Reichweite, Mindest-Annäherungstempo (m/s), Stärke je m/s Annäherung und Obergrenze. */
  contactReach: number;
  contactMinRelSpeed: number;
  contactStrengthPerSpeed: number;
  contactMaxStrength: number;
  /** Weiche Kollision: Kapselradius je Figur (Abstand zweier Achsen = 2 × Radius), höchstes Auseinanderschieben je Sekunde (m/s). */
  bodyRadius: number;
  separationMaxSpeed: number;
  /** Höhenunterschied (m), ab dem sich zwei Figuren nicht mehr überlappen (Kapselhöhe). */
  bodyHeight: number;
}

export const DEFAULT_PUSH_CONFIG: Readonly<PushConfig> = {
  maxStrength: 9,
  staggerMs: 600,
  recoverMs: 400,
  senderCooldownMs: 500,
  diveStrength: 7,
  diveReach: 1.1,
  verticalReach: 1.2,
  contactReach: 0.7,
  contactMinRelSpeed: 3,
  contactStrengthPerSpeed: 0.5,
  contactMaxStrength: 3,
  bodyRadius: 0.28,
  separationMaxSpeed: 2,
  bodyHeight: 1.4,
};

/** Ein Stoß von `fromId` auf `toId`: waagerechte Richtung (normiert), Stärke in m/s, laufende Nummer des Absenders. */
export interface PushEvent {
  fromId: string;
  toId: string;
  dir: [number, number];
  strength: number;
  seq: number;
}

export type PushRejection = 'invalid' | 'immune' | 'anchored';

export interface PushApplyResult {
  state: CharacterMotionState;
  applied: boolean;
  reason?: PushRejection;
}

const isNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/** Begrenzt die Stärke auf `0 … maxStrength`; Ungültiges ergibt 0. */
export function clampPushStrength(strength: number, config: Pick<PushConfig, 'maxStrength'> = DEFAULT_PUSH_CONFIG): number {
  if (!isNum(strength) || strength <= 0) return 0;
  return Math.min(strength, config.maxStrength);
}

/**
 * Wendet einen Stoß auf die eigene Figur an (das Opfer rechnet selbst). Wirkt nicht, solange die Figur immun ist
 * (Stolpern oder Erholung) oder an Kante/Leiter hängt. Ein laufender Hecht endet, der Sprungpuffer wird geleert.
 */
export function applyPush(
  state: CharacterMotionState,
  push: Pick<PushEvent, 'dir' | 'strength'>,
  config: Partial<PushConfig> = {},
): PushApplyResult {
  const cfg = { ...DEFAULT_PUSH_CONFIG, ...config };
  const len = Array.isArray(push.dir) ? Math.hypot(push.dir[0], push.dir[1]) : NaN;
  const strength = clampPushStrength(push.strength, cfg);
  if (!isNum(len) || len < 1e-6 || strength <= 0) return { state, applied: false, reason: 'invalid' };
  if (isPushImmune(state)) return { state, applied: false, reason: 'immune' };
  if (isOnLedge(state) || state.ladder?.active) return { state, applied: false, reason: 'anchored' };
  const dx = push.dir[0] / len;
  const dz = push.dir[1] / len;
  let dive: DiveMotion | undefined = state.dive;
  if (dive && (dive.active || dive.activeMs > 0)) dive = { ...dive, active: false, activeMs: 0, recoverMs: 0 };
  return {
    applied: true,
    state: {
      ...state,
      vel: [state.vel[0] + dx * strength, state.vel[1], state.vel[2] + dz * strength],
      jumpBufferMs: 0,
      ...(dive ? { dive } : {}),
      stagger: { ...createStaggerMotion(), staggerMs: cfg.staggerMs, recoverMs: cfg.recoverMs },
    },
  };
}

/** Zustand des Absenders: Abklingzeit und laufende Nummer der gesendeten Stöße. */
export interface PushSenderState {
  cooldownMs: number;
  seq: number;
}

export function createPushSender(): PushSenderState {
  return { cooldownMs: 0, seq: 0 };
}

export function tickPushSender(sender: PushSenderState, dtMs: number): PushSenderState {
  return sender.cooldownMs > 0 ? { ...sender, cooldownMs: Math.max(0, sender.cooldownMs - dtMs) } : sender;
}

/** Eine nahe Figur (aus dem Weltstand, z. B. interpolierte Remote-Pose). */
export interface PushNeighbor {
  id: string;
  pos: Vec3;
  vel: Vec3;
}

/**
 * Prüft, ob die eigene Figur gerade jemanden trifft: aktiver Hecht (stark) oder Kontakt mit Mindest-Annäherungstempo
 * (schwach). Trifft sie, setzt das die Abklingzeit des Absenders; innerhalb der Abklingzeit gibt es nichts.
 * Opfer, die schon stolpern, kennt der Absender nicht; die Immunität prüft das Opfer selbst.
 */
export function detectPushHits(
  selfId: string,
  self: Pick<CharacterMotionState, 'pos' | 'vel' | 'dive'>,
  neighbors: readonly PushNeighbor[],
  sender: PushSenderState,
  config: Partial<PushConfig> = {},
): { events: PushEvent[]; sender: PushSenderState } {
  const cfg = { ...DEFAULT_PUSH_CONFIG, ...config };
  if (sender.cooldownMs > 0) return { events: [], sender };
  const diving = isDiving(self);
  const events: PushEvent[] = [];
  let seq = sender.seq;
  const sorted = [...neighbors].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const other of sorted) {
    if (other.id === selfId) continue;
    const dx = other.pos[0] - self.pos[0];
    const dz = other.pos[2] - self.pos[2];
    const dy = other.pos[1] - self.pos[1];
    const dist = Math.hypot(dx, dz);
    if (!isNum(dist) || !isNum(dy) || Math.abs(dy) > cfg.verticalReach) continue;
    let dir: [number, number];
    if (dist > 1e-4) dir = [dx / dist, dz / dist];
    else if (diving && self.dive) dir = [self.dive.dir[0], self.dive.dir[1]];
    else continue;
    let strength = 0;
    if (diving && dist <= cfg.diveReach) {
      strength = cfg.diveStrength;
    } else if (dist <= cfg.contactReach) {
      // Annäherungstempo: Relativgeschwindigkeit entlang der Verbindungslinie zum anderen.
      const rel = (self.vel[0] - other.vel[0]) * dir[0] + (self.vel[2] - other.vel[2]) * dir[1];
      if (rel >= cfg.contactMinRelSpeed) strength = Math.min(cfg.contactMaxStrength, rel * cfg.contactStrengthPerSpeed);
    }
    strength = clampPushStrength(strength, cfg);
    if (strength <= 0) continue;
    seq += 1;
    events.push({ fromId: selfId, toId: other.id, dir, strength, seq });
  }
  if (events.length === 0) return { events, sender };
  return { events, sender: { cooldownMs: cfg.senderCooldownMs, seq } };
}

/**
 * Weiche Spielerkollision: um wie viel (`[dx, dz]`, m) die eigene Figur in diesem Schritt wegrutscht, damit sich die
 * Kapseln nicht überlappen. Jede Figur schiebt sich selbst um den halben Überlapp, höchstens `separationMaxSpeed · dt`;
 * die andere Seite tut dasselbe. Bei genau gleicher Stelle entscheidet die Kennung über die Richtung.
 */
export function separationOffset(
  selfId: string,
  selfPos: Vec3,
  neighbors: readonly Pick<PushNeighbor, 'id' | 'pos'>[],
  dt: number,
  config: Partial<PushConfig> = {},
): [number, number] {
  const cfg = { ...DEFAULT_PUSH_CONFIG, ...config };
  if (!(dt > 0) || !Number.isFinite(dt)) return [0, 0];
  const minDist = cfg.bodyRadius * 2;
  let ox = 0;
  let oz = 0;
  for (const other of neighbors) {
    if (other.id === selfId) continue;
    if (Math.abs(other.pos[1] - selfPos[1]) >= cfg.bodyHeight) continue;
    const dx = selfPos[0] - other.pos[0];
    const dz = selfPos[2] - other.pos[2];
    const dist = Math.hypot(dx, dz);
    if (!isNum(dist) || dist >= minDist) continue;
    let nx: number;
    let nz: number;
    if (dist > 1e-4) {
      nx = dx / dist;
      nz = dz / dist;
    } else {
      nx = selfId < other.id ? 1 : -1;
      nz = 0;
    }
    ox += nx * (minDist - dist) * 0.5;
    oz += nz * (minDist - dist) * 0.5;
  }
  const len = Math.hypot(ox, oz);
  const cap = cfg.separationMaxSpeed * dt;
  if (len > cap && len > 0) {
    ox = (ox / len) * cap;
    oz = (oz / len) * cap;
  }
  return [ox, oz];
}
