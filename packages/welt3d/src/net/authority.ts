/*
 * Host-Autorität, deterministische Host-Übergabe, Ratenbremse (`WorldMessageBudget`)
 * und Plausibilitätsprüfungen für `WorldNet` (#1611, W4 #1616).
 * Frei von three.js, React, Rapier, DOM und WebRTC.
 */
import { WORLD_POSE_FLAG_DRAGON } from '@brett-und-blatt/online';
import type { WorldPosePacket } from '../light/types';
import {
  MAX_EVENT_MESSAGE_BYTES,
  MAX_PUSH_STRENGTH,
  WORLD_CLIP_IDS,
  WORLD_POSE_FLAG_TELEPORT,
  isNewerSeq,
  type WorldPushPayload,
} from './protocol';

/*
 * Plausibilität eigener Posen (#1764, M5): Höchsttempo, Teleportsprünge, Checkpoint-Reihenfolge. Die Rechenkerne liegen
 * im Paket `online`, weil der Raum (Server) dieselben Regeln anwendet wie die Empfänger.
 */
export {
  DEFAULT_WORLD_MOVEMENT_LIMITS,
  WorldMotionTracker,
  createCheckpointProgress,
  reachCheckpoint,
  worldPoseMotion,
  type CheckpointOutcome,
  type CheckpointProgress,
  type MotionCheckResult,
  type MotionRejection,
  type WorldMovementLimits,
} from '@brett-und-blatt/online';

export interface WorldNetMemberInfo {
  id: string;
  connected: boolean;
  world?: boolean;
  hiddenUntil?: number;
}

/**
 * Bestimmt den autoritativen Host der Welt:
 * 1. Raumleitung (`roomHostId`), sofern sie aktiv verbunden (und nicht ausgeblendet) ist.
 * 2. Fällt sie aus oder ist nicht in der Welt, übernimmt deterministisch das aktive Mitglied
 *    mit der lexikographisch kleinsten `memberId`.
 */
export function electWorldHost(
  members: readonly WorldNetMemberInfo[],
  roomHostId: string | null,
  nowMs = Date.now(),
): string | null {
  const active = members.filter(
    (m) => m.connected && !(typeof m.hiddenUntil === 'number' && m.hiddenUntil > nowMs),
  );
  if (active.length === 0) return null;

  const worldActive = active.filter((m) => m.world);
  const pool = worldActive.length > 0 ? worldActive : active;

  if (roomHostId && pool.some((m) => m.id === roomHostId)) {
    return roomHostId;
  }

  const sorted = [...pool].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return sorted[0]?.id ?? null;
}

export interface HostTransition {
  hostMemberId: string | null;
  isHost: boolean;
  changed: boolean;
  becameHost: boolean;
  lostHost: boolean;
}

export function resolveHostTransition(
  prevHostId: string | null,
  members: readonly WorldNetMemberInfo[],
  roomHostId: string | null,
  localMemberId: string,
  nowMs = Date.now(),
): HostTransition {
  const hostMemberId = electWorldHost(members, roomHostId, nowMs);
  const wasHost = prevHostId !== null && prevHostId === localMemberId;
  const isHost = hostMemberId !== null && hostMemberId === localMemberId;
  return {
    hostMemberId,
    isHost,
    changed: hostMemberId !== prevHostId,
    becameHost: !wasHost && isHost,
    lostHost: wasHost && !isHost,
  };
}

/** Gleichzeitigitäts-Entscheidung analog `remoteWins` in `apps/xr/src/toy-sync.ts`. */
export function remoteWins(localMemberId: string, remoteMemberId: string, localOwns: boolean): boolean {
  return !localOwns || remoteMemberId < localMemberId;
}

/** Token-Bucket-Ratenbremse je Absender (Standard: 30 Nachrichten/s, Burst 40). */
export class WorldMessageBudget {
  private buckets = new Map<string, { tokens: number; atMs: number }>();

  constructor(
    readonly perSecond = 30,
    readonly burst = 40,
  ) {}

  take(senderId: string, nowMs: number): boolean {
    if (!Number.isFinite(nowMs)) return false;
    const entry = this.buckets.get(senderId) ?? { tokens: this.burst, atMs: nowMs };
    const elapsedSec = Math.max(0, nowMs - entry.atMs) / 1000;
    entry.tokens = Math.min(this.burst, entry.tokens + elapsedSec * this.perSecond);
    entry.atMs = nowMs;
    this.buckets.set(senderId, entry);
    if (entry.tokens < 1) return false;
    entry.tokens -= 1;
    return true;
  }

  remaining(senderId: string, nowMs: number): number {
    const entry = this.buckets.get(senderId);
    if (!entry) return this.burst;
    const elapsedSec = Math.max(0, nowMs - entry.atMs) / 1000;
    return Math.min(this.burst, entry.tokens + elapsedSec * this.perSecond);
  }

  forget(senderId: string): void {
    this.buckets.delete(senderId);
  }

  clear(): void {
    this.buckets.clear();
  }
}

export interface WorldBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export const DEFAULT_WORLD_BOUNDS: WorldBounds = {
  minX: -256,
  maxX: 256,
  minY: -64,
  maxY: 256,
  minZ: -256,
  maxZ: 256,
};

export interface WorldPlausibilityConfig {
  bounds: WorldBounds;
  /** Maximal erlaubte Geschwindigkeit in m/s (inkl. Sprungfeder / Fall / Sprint). */
  maxSpeed: number;
  /** Maximal zulässige Ortsänderung zwischen zwei dicht aufeinanderfolgenden Posen in Metern. */
  maxStepDistance: number;
  /** Erlaubter Teleport-Sprung (z. B. Respawn zum Checkpoint nach Lücke >= `teleportMinGapMs`). */
  teleportMinGapMs: number;
  /** Höchsttempo (m/s) für Posen mit Drachen-Bits (`WORLD_POSE_FLAG_DRAGON`); ohne Wert gilt `maxSpeed`. */
  dragonSpeed?: number;
}

export const DEFAULT_WORLD_PLAUSIBILITY: WorldPlausibilityConfig = {
  bounds: DEFAULT_WORLD_BOUNDS,
  maxSpeed: 28,
  maxStepDistance: 12,
  teleportMinGapMs: 400,
};

export type PoseValidationResult =
  | { ok: true }
  | { ok: false; reason: 'nonFinite' | 'outOfBounds' | 'tooFast' | 'staleSeq' | 'unknownClip' };

const VALID_CLIPS = new Set(WORLD_CLIP_IDS);

/** Prüft eingehende fremde Posen auf gültige Zahlen, Koordinaten-Grenzen, Tempo-Limits und Sequenz. */
export function validateWorldPose(
  packet: WorldPosePacket,
  prev: { packet: WorldPosePacket; receivedAtMs: number } | null,
  nowMs: number,
  config: Partial<WorldPlausibilityConfig> = {},
): PoseValidationResult {
  const bounds = config.bounds ?? DEFAULT_WORLD_PLAUSIBILITY.bounds;
  const normalSpeed = config.maxSpeed ?? DEFAULT_WORLD_PLAUSIBILITY.maxSpeed;
  const drache = config.dragonSpeed !== undefined && (packet.flags & WORLD_POSE_FLAG_DRAGON) === WORLD_POSE_FLAG_DRAGON;
  const maxSpeed = drache ? Math.max(normalSpeed, config.dragonSpeed!) : normalSpeed;
  const maxStepDistance = config.maxStepDistance ?? DEFAULT_WORLD_PLAUSIBILITY.maxStepDistance;
  const teleportMinGapMs = config.teleportMinGapMs ?? DEFAULT_WORLD_PLAUSIBILITY.teleportMinGapMs;

  if (
    !packet.pos.every(Number.isFinite) ||
    !packet.vel.every(Number.isFinite) ||
    !Number.isFinite(packet.yaw)
  ) {
    return { ok: false, reason: 'nonFinite' };
  }

  if (!VALID_CLIPS.has(packet.clip)) {
    return { ok: false, reason: 'unknownClip' };
  }

  const [x, y, z] = packet.pos;
  if (
    x < bounds.minX ||
    x > bounds.maxX ||
    y < bounds.minY ||
    y > bounds.maxY ||
    z < bounds.minZ ||
    z > bounds.maxZ
  ) {
    return { ok: false, reason: 'outOfBounds' };
  }

  const speed = Math.hypot(packet.vel[0], packet.vel[1], packet.vel[2]);
  if (speed > maxSpeed * 1.25) {
    return { ok: false, reason: 'tooFast' };
  }

  if (prev) {
    if (!isNewerSeq(packet.seq, prev.packet.seq)) {
      return { ok: false, reason: 'staleSeq' };
    }
    const dtMs = Math.max(16, nowMs - prev.receivedAtMs);
    const dist = Math.hypot(
      x - prev.packet.pos[0],
      y - prev.packet.pos[1],
      z - prev.packet.pos[2],
    );
    const maxAllowed = maxStepDistance + (maxSpeed * dtMs) / 1000;
    if (dtMs < teleportMinGapMs && dist > maxAllowed && (packet.flags & WORLD_POSE_FLAG_TELEPORT) === 0) {
      return { ok: false, reason: 'tooFast' };
    }
  }

  return { ok: true };
}

export interface EventValidationOptions {
  hostMemberId: string | null;
  isHostOnly?: boolean;
  requiresBuildRight?: boolean;
  allowBuild?: boolean;
  maxBytes?: number;
}

const UNSAFE_EVENT_KEYS = new Set(['__proto__', 'constructor', 'prototype', 'scoreOverride', 'admin', 'hostToken']);

function containsUnsafeEventKeys(value: unknown, depth = 0): boolean {
  if (depth > 12 || value === null || typeof value !== 'object') return false;
  if (Array.isArray(value)) {
    return value.some((item) => containsUnsafeEventKeys(item, depth + 1));
  }
  for (const key of Object.keys(value)) {
    if (UNSAFE_EVENT_KEYS.has(key)) return true;
    if (containsUnsafeEventKeys((value as Record<string, unknown>)[key], depth + 1)) return true;
  }
  return false;
}

export function validateWorldEvent(
  senderId: string,
  event: unknown,
  options: EventValidationOptions,
): { ok: true } | { ok: false; reason: 'empty' | 'tooLarge' | 'forbiddenKeys' | 'notHost' | 'buildLocked' } {
  if (event === null || event === undefined) {
    return { ok: false, reason: 'empty' };
  }
  if (containsUnsafeEventKeys(event)) {
    return { ok: false, reason: 'forbiddenKeys' };
  }
  if (options.isHostOnly && senderId !== options.hostMemberId) {
    return { ok: false, reason: 'notHost' };
  }
  if (options.requiresBuildRight && !options.allowBuild && senderId !== options.hostMemberId) {
    return { ok: false, reason: 'buildLocked' };
  }
  try {
    const serialized = JSON.stringify(event);
    const maxBytes = options.maxBytes ?? MAX_EVENT_MESSAGE_BYTES;
    if (!serialized || serialized.length > maxBytes) {
      return { ok: false, reason: 'tooLarge' };
    }
  } catch {
    return { ok: false, reason: 'tooLarge' };
  }
  return { ok: true };
}

export interface WorldPushGuardConfig {
  /** Größte Stärke (m/s); mehr wird abgelehnt (nicht gekappt). */
  maxStrength: number;
  /** Größter waagerechter Abstand Absender–Opfer (m) und Höhenunterschied; großzügig wegen Latenz und Interpolation. */
  maxDistance: number;
  maxVertical: number;
  /** Mindestabstand (ms) zwischen zwei Stößen desselben Absenders bzw. auf dasselbe Opfer (etwas unter den Regelwerten, Netzjitter). */
  senderCooldownMs: number;
  victimCooldownMs: number;
}

export const DEFAULT_WORLD_PUSH_GUARD: WorldPushGuardConfig = {
  maxStrength: MAX_PUSH_STRENGTH,
  maxDistance: 2.5,
  maxVertical: 2.2,
  senderCooldownMs: 400,
  victimCooldownMs: 900,
};

export type PushValidationResult =
  | { ok: true }
  | { ok: false; reason: 'malformed' | 'wrongTarget' | 'staleSeq' | 'tooStrong' | 'unknownPosition' | 'tooFar' | 'senderRate' | 'victimRate' };

/**
 * Plausibilitätsprüfung für Stöße (#1763, M4). Hält je Absender die letzte Nummer und Zeit sowie je Opfer die letzte
 * Zeit; abgelehnte Stöße verändern nichts. Der Host oder jeder Empfänger prüft nur und leitet weiter, die Wirkung
 * rechnet das Opfer selbst (Client-Autorität).
 */
export class WorldPushGuard {
  private lastSeqBySender = new Map<string, number>();
  private lastAtBySender = new Map<string, number>();
  private lastAtByVictim = new Map<string, number>();

  constructor(readonly config: WorldPushGuardConfig = DEFAULT_WORLD_PUSH_GUARD) {}

  check(
    senderId: string,
    push: Pick<WorldPushPayload, 'to' | 's' | 'q'> & { d: readonly [number, number] },
    ctx: { localMemberId: string; senderPos: readonly [number, number, number] | null; victimPos: readonly [number, number, number] | null; nowMs: number },
  ): PushValidationResult {
    const cfg = this.config;
    const len = Math.hypot(push.d[0], push.d[1]);
    if (!Number.isFinite(len) || Math.abs(len - 1) > 0.1 || !Number.isFinite(push.s) || push.s <= 0) return { ok: false, reason: 'malformed' };
    if (push.to !== ctx.localMemberId || push.to === senderId) return { ok: false, reason: 'wrongTarget' };
    if (!isNewerSeq(push.q, this.lastSeqBySender.get(senderId))) return { ok: false, reason: 'staleSeq' };
    if (push.s > cfg.maxStrength) return { ok: false, reason: 'tooStrong' };
    if (!ctx.senderPos || !ctx.victimPos) return { ok: false, reason: 'unknownPosition' };
    const dist = Math.hypot(ctx.senderPos[0] - ctx.victimPos[0], ctx.senderPos[2] - ctx.victimPos[2]);
    if (!(dist <= cfg.maxDistance) || !(Math.abs(ctx.senderPos[1] - ctx.victimPos[1]) <= cfg.maxVertical)) return { ok: false, reason: 'tooFar' };
    const lastSender = this.lastAtBySender.get(senderId);
    if (lastSender !== undefined && ctx.nowMs - lastSender < cfg.senderCooldownMs) return { ok: false, reason: 'senderRate' };
    const lastVictim = this.lastAtByVictim.get(push.to);
    if (lastVictim !== undefined && ctx.nowMs - lastVictim < cfg.victimCooldownMs) return { ok: false, reason: 'victimRate' };
    this.lastSeqBySender.set(senderId, push.q);
    this.lastAtBySender.set(senderId, ctx.nowMs);
    this.lastAtByVictim.set(push.to, ctx.nowMs);
    return { ok: true };
  }

  forget(memberId: string): void {
    this.lastSeqBySender.delete(memberId);
    this.lastAtBySender.delete(memberId);
    this.lastAtByVictim.delete(memberId);
  }

  clear(): void {
    this.lastSeqBySender.clear();
    this.lastAtBySender.clear();
    this.lastAtByVictim.clear();
  }
}
