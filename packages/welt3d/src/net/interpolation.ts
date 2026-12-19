/*
 * Jitter- und Interpolationspuffer (80–100 ms) für flüssige 60/72-Hz-Darstellung
 * von Mitspielern aus 15–20-Hz-WebRTC-Paketen bzw. 10-Hz-Fallback (#1611, W4 #1616).
 * Strikt frei von three.js, React, Rapier und DOM.
 */
import type { WorldPosePacket } from '../light/types';
import {
  WORLD_POSE_FLAG_CHEER,
  WORLD_POSE_FLAG_GROUNDED,
  WORLD_POSE_FLAG_PET,
  WORLD_POSE_FLAG_SIT,
  WORLD_POSE_FLAG_SPRINT,
  WORLD_POSE_FLAG_WAVE,
  isNewerSeq,
} from './protocol';

export const DEFAULT_INTERPOLATION_DELAY_MS = 90;
export const DEFAULT_MAX_EXTRAPOLATION_MS = 150;
export const DEFAULT_SNAP_DISTANCE = 6;
export const DEFAULT_STALE_TIMEOUT_MS = 5_000;
export const MAX_BUFFER_SAMPLES = 16;

export interface RemoteInterpolationConfig {
  delayMs?: number;
  maxExtrapolationMs?: number;
  snapDistance?: number;
  staleTimeoutMs?: number;
}

export interface RemotePoseSample {
  packet: WorldPosePacket;
  receivedAtMs: number;
}

export interface InterpolatedRemotePose {
  pos: [number, number, number];
  vel: [number, number, number];
  yaw: number;
  grounded: boolean;
  sprint: boolean;
  clip: string;
  action: string | null;
  hasPet: boolean;
  flags: number;
  seat: number;
  /** Wie weit (in ms) am Ende extrapoliert wurde (`0` innerhalb des Puffers). */
  extrapolatedMs: number;
  /** Seit über `staleTimeoutMs` kam kein neues Paket mehr. */
  stale: boolean;
}

/** Schritt der Nachführung (analog `followStep` in `apps/xr/src/toy-sync.ts`). */
export function followStep(dtSeconds: number, rate = 12): number {
  if (!Number.isFinite(dtSeconds) || dtSeconds <= 0) return 0;
  return Math.min(1, dtSeconds * rate);
}

/** Kürzester Winkel-Abstand über ±π. */
export function lerpAngle(from: number, to: number, t: number): number {
  const alpha = Math.min(1, Math.max(0, t));
  let diff = (to - from) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff <= -Math.PI) diff += Math.PI * 2;
  let res = from + diff * alpha;
  while (res > Math.PI) res -= Math.PI * 2;
  while (res <= -Math.PI) res += Math.PI * 2;
  return res === 0 ? 0 : res;
}

export function poseFlagsToAction(flags: number): 'winken' | 'jubeln' | 'sitzen' | null {
  if ((flags & WORLD_POSE_FLAG_SIT) !== 0) return 'sitzen';
  if ((flags & WORLD_POSE_FLAG_WAVE) !== 0) return 'winken';
  if ((flags & WORLD_POSE_FLAG_CHEER) !== 0) return 'jubeln';
  return null;
}

/** Einzelner Posenpuffer je Remote-Mitglied mit Jitter-Fenster & begrenzter Extrapolation. */
export class RemotePoseBuffer {
  private samples: RemotePoseSample[] = [];
  private lastSeq: number | null = null;

  get latest(): RemotePoseSample | null {
    return this.samples[this.samples.length - 1] ?? null;
  }

  get size(): number {
    return this.samples.length;
  }

  push(packet: WorldPosePacket, receivedAtMs: number): boolean {
    if (!Number.isFinite(receivedAtMs)) return false;
    if (!isNewerSeq(packet.seq, this.lastSeq)) return false;
    this.lastSeq = packet.seq;

    const prev = this.latest;
    // Monotonie der Empfangszeit erzwingen, falls zwei Pakete im selben ms-Tick landen.
    const stampedAt = prev && receivedAtMs < prev.receivedAtMs ? prev.receivedAtMs : receivedAtMs;
    this.samples.push({ packet, receivedAtMs: stampedAt });
    if (this.samples.length > MAX_BUFFER_SAMPLES) {
      this.samples.splice(0, this.samples.length - MAX_BUFFER_SAMPLES);
    }
    return true;
  }

  sample(nowMs: number, config: RemoteInterpolationConfig = {}): InterpolatedRemotePose | null {
    if (this.samples.length === 0) return null;
    const delayMs = config.delayMs ?? DEFAULT_INTERPOLATION_DELAY_MS;
    const maxExtrapMs = config.maxExtrapolationMs ?? DEFAULT_MAX_EXTRAPOLATION_MS;
    const snapDist = config.snapDistance ?? DEFAULT_SNAP_DISTANCE;
    const staleMs = config.staleTimeoutMs ?? DEFAULT_STALE_TIMEOUT_MS;

    const latest = this.samples[this.samples.length - 1]!;
    const stale = nowMs - latest.receivedAtMs > staleMs;
    const renderTime = nowMs - delayMs;
    const first = this.samples[0]!;

    if (renderTime <= first.receivedAtMs || this.samples.length === 1) {
      const target = this.samples.length === 1 ? latest : first;
      const elapsedAfterTarget = Math.max(0, renderTime - target.receivedAtMs);
      const extrapMs = Math.min(maxExtrapMs, elapsedAfterTarget);
      const dt = extrapMs / 1000;
      const p = target.packet;
      const stopped = elapsedAfterTarget > maxExtrapMs;
      return {
        pos: [p.pos[0] + p.vel[0] * dt, p.pos[1] + p.vel[1] * dt, p.pos[2] + p.vel[2] * dt],
        vel: stopped ? [0, 0, 0] : [p.vel[0], p.vel[1], p.vel[2]],
        yaw: p.yaw,
        grounded: (p.flags & WORLD_POSE_FLAG_GROUNDED) !== 0,
        sprint: (p.flags & WORLD_POSE_FLAG_SPRINT) !== 0,
        clip: stopped ? 'stehen' : p.clip,
        action: poseFlagsToAction(p.flags),
        hasPet: (p.flags & WORLD_POSE_FLAG_PET) !== 0,
        flags: p.flags,
        seat: p.seat,
        extrapolatedMs: extrapMs,
        stale,
      };
    }

    // Passendes Intervall [s0, s1] um `renderTime` finden.
    for (let i = 0; i < this.samples.length - 1; i += 1) {
      const s0 = this.samples[i]!;
      const s1 = this.samples[i + 1]!;
      if (renderTime >= s0.receivedAtMs && renderTime <= s1.receivedAtMs) {
        const span = s1.receivedAtMs - s0.receivedAtMs;
        const t = span > 0 ? Math.min(1, Math.max(0, (renderTime - s0.receivedAtMs) / span)) : 1;
        const p0 = s0.packet;
        const p1 = s1.packet;
        const dist = Math.hypot(p1.pos[0] - p0.pos[0], p1.pos[1] - p0.pos[1], p1.pos[2] - p0.pos[2]);

        if (dist > snapDist) {
          return {
            pos: [p1.pos[0], p1.pos[1], p1.pos[2]],
            vel: [p1.vel[0], p1.vel[1], p1.vel[2]],
            yaw: p1.yaw,
            grounded: (p1.flags & WORLD_POSE_FLAG_GROUNDED) !== 0,
            sprint: (p1.flags & WORLD_POSE_FLAG_SPRINT) !== 0,
            clip: p1.clip,
            action: poseFlagsToAction(p1.flags),
            hasPet: (p1.flags & WORLD_POSE_FLAG_PET) !== 0,
            flags: p1.flags,
            seat: p1.seat,
            extrapolatedMs: 0,
            stale,
          };
        }

        const dominant = t >= 0.5 ? p1 : p0;
        const mix = (a: number, b: number) => a + (b - a) * t;
        return {
          pos: [mix(p0.pos[0], p1.pos[0]), mix(p0.pos[1], p1.pos[1]), mix(p0.pos[2], p1.pos[2])],
          vel: [mix(p0.vel[0], p1.vel[0]), mix(p0.vel[1], p1.vel[1]), mix(p0.vel[2], p1.vel[2])],
          yaw: lerpAngle(p0.yaw, p1.yaw, t),
          grounded: (dominant.flags & WORLD_POSE_FLAG_GROUNDED) !== 0,
          sprint: (dominant.flags & WORLD_POSE_FLAG_SPRINT) !== 0,
          clip: dominant.clip,
          action: poseFlagsToAction(dominant.flags),
          hasPet: (dominant.flags & WORLD_POSE_FLAG_PET) !== 0,
          flags: dominant.flags,
          seat: dominant.seat,
          extrapolatedMs: 0,
          stale,
        };
      }
    }

    // Hinter dem neuesten Paket: Extrapolation streng auf `maxExtrapolationMs` begrenzen.
    const elapsed = Math.max(0, renderTime - latest.receivedAtMs);
    const extrapMs = Math.min(maxExtrapMs, elapsed);
    const dt = extrapMs / 1000;
    const p = latest.packet;
    const clampedOut = elapsed > maxExtrapMs;
    return {
      pos: [p.pos[0] + p.vel[0] * dt, p.pos[1] + p.vel[1] * dt, p.pos[2] + p.vel[2] * dt],
      vel: clampedOut ? [0, 0, 0] : [p.vel[0], p.vel[1], p.vel[2]],
      yaw: p.yaw,
      grounded: (p.flags & WORLD_POSE_FLAG_GROUNDED) !== 0,
      sprint: (p.flags & WORLD_POSE_FLAG_SPRINT) !== 0,
      clip: clampedOut ? 'stehen' : p.clip,
      action: poseFlagsToAction(p.flags),
      hasPet: (p.flags & WORLD_POSE_FLAG_PET) !== 0,
      flags: p.flags,
      seat: p.seat,
      extrapolatedMs: extrapMs,
      stale,
    };
  }

  clear(): void {
    this.samples.length = 0;
    this.lastSeq = null;
  }
}

/** Verwalter über alle entfernten Mitspieler einer Welt-Runde. */
export class RemotePoseRegistry {
  private buffers = new Map<string, RemotePoseBuffer>();

  constructor(private readonly config: RemoteInterpolationConfig = {}) {}

  push(memberId: string, packet: WorldPosePacket, receivedAtMs: number): boolean {
    let buffer = this.buffers.get(memberId);
    if (!buffer) {
      buffer = new RemotePoseBuffer();
      this.buffers.set(memberId, buffer);
    }
    return buffer.push(packet, receivedAtMs);
  }

  sample(memberId: string, nowMs: number): InterpolatedRemotePose | null {
    return this.buffers.get(memberId)?.sample(nowMs, this.config) ?? null;
  }

  sampleAll(nowMs: number): Map<string, InterpolatedRemotePose> {
    const out = new Map<string, InterpolatedRemotePose>();
    for (const [id, buf] of this.buffers) {
      const sampled = buf.sample(nowMs, this.config);
      if (sampled) out.set(id, sampled);
    }
    return out;
  }

  latest(memberId: string): RemotePoseSample | null {
    return this.buffers.get(memberId)?.latest ?? null;
  }

  remove(memberId: string): void {
    this.buffers.delete(memberId);
  }

  clear(): void {
    this.buffers.clear();
  }

  ids(): string[] {
    return [...this.buffers.keys()];
  }
}
