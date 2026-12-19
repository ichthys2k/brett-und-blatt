/*
 * Kompaktes Drahtformat für `WorldNet` (#1611, W4 #1616).
 * Frei von three.js, React, Rapier, DOM und WebRTC.
 *
 * Posen auf Kanal `pose` (ungeordnet, 15–20 Hz): kompaktes 11er-Array (~45 Bytes)
 * `[seat, x, y, z, yaw, vx, vy, vz, clipIdx, flags, seq]`.
 * Verlässliche Nachrichten auf `ereignis` (und WS-Fallback `worldEvent`):
 * Events, Snapshot-Übertragungen und Nachzügler-Anfragen.
 */
import { FIGURE_CATALOG } from '@brett-und-blatt/engine';
import { WORLD_POSE_FLAG_TELEPORT } from '@brett-und-blatt/online';
import type { WorldPosePacket } from '../light/types';

/** Erlaubter Sprung (Checkpoint, Neustart, #1764): Empfänger und Raum prüfen dafür kein Höchsttempo. */
export { WORLD_POSE_FLAG_TELEPORT };

export const WORLD_POSE_FLAG_GROUNDED = 1 << 0;
export const WORLD_POSE_FLAG_SPRINT = 1 << 1;
export const WORLD_POSE_FLAG_WAVE = 1 << 2;
export const WORLD_POSE_FLAG_CHEER = 1 << 3;
export const WORLD_POSE_FLAG_PET = 1 << 4;
/** Sitzt gerade (L5 #1872): die Gegenseite zeigt die Aktion „sitzen“, solange das Bit steht. Bit 5 ist `WORLD_POSE_FLAG_TELEPORT`. */
export const WORLD_POSE_FLAG_SIT = 1 << 6;
/** Reitet gerade auf einem zahmen Tier (Klötzchenland, Reiten): Reiter setzt zugleich `WORLD_POSE_FLAG_SIT`, die Gegenseite zeigt also „sitzen“. */
export const WORLD_POSE_FLAG_RIDE = 1 << 7;
export const WORLD_POSE_FLAGS_MASK = 0xff;

export const MAX_POSE_PACKET_BYTES = 256;
export const MAX_EVENT_MESSAGE_BYTES = 8_000;
export const MAX_WORLD_SEAT = 63;
export const MAX_POSE_SEQ = 0xffff_ffff;

/** Feste, deterministische Indextabelle für alle Animationsclips (`'stehen'` = 0). */
export const WORLD_CLIP_IDS: readonly string[] = [
  'stehen',
  ...FIGURE_CATALOG.map((entry) => entry.id).filter((id) => id !== 'stehen'),
];

const CLIP_INDEX_BY_ID = new Map<string, number>(WORLD_CLIP_IDS.map((id, idx) => [id, idx]));

export function clipIdToIndex(clipId: string): number {
  return CLIP_INDEX_BY_ID.get(clipId) ?? 0;
}

export function indexToClipId(index: number): string {
  if (!Number.isInteger(index) || index < 0 || index >= WORLD_CLIP_IDS.length) return 'stehen';
  return WORLD_CLIP_IDS[index]!;
}

const cleanZero = (n: number): number => (n === 0 ? 0 : n);
const round3 = (n: number): number => cleanZero(Math.round((Number.isFinite(n) ? n : 0) * 1000) / 1000);
const round2 = (n: number): number => cleanZero(Math.round((Number.isFinite(n) ? n : 0) * 100) / 100);
const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Encodiert ein `WorldPosePacket` kompakt als ~45-Byte-JSON-Tupel. */
export function encodeWorldPose(packet: WorldPosePacket): string {
  const seat = Math.max(0, Math.min(MAX_WORLD_SEAT, Math.trunc(packet.seat)));
  const clipIdx = clipIdToIndex(packet.clip);
  const flags = Math.trunc(packet.flags) & WORLD_POSE_FLAGS_MASK;
  const seq = (Math.trunc(packet.seq) >>> 0);
  return JSON.stringify([
    seat,
    round3(packet.pos[0]),
    round3(packet.pos[1]),
    round3(packet.pos[2]),
    round3(packet.yaw),
    round2(packet.vel[0]),
    round2(packet.vel[1]),
    round2(packet.vel[2]),
    clipIdx,
    flags,
    seq,
  ]);
}

/** Parst und prüft ein fremdes Posenpaket strikt; Ungültiges ergibt `null`. */
export function decodeWorldPose(raw: string): WorldPosePacket | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > MAX_POSE_PACKET_BYTES) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(parsed) || parsed.length !== 11) return null;
  for (const item of parsed) {
    if (!isFiniteNumber(item)) return null;
  }
  const [seat, x, y, z, yaw, vx, vy, vz, clipIdx, flags, seq] = parsed as number[];
  if (!Number.isInteger(seat) || seat < 0 || seat > MAX_WORLD_SEAT) return null;
  if (!Number.isInteger(clipIdx) || clipIdx < 0 || clipIdx >= WORLD_CLIP_IDS.length) return null;
  if (!Number.isInteger(flags) || flags < 0 || flags > 0xff) return null;
  if (!Number.isInteger(seq) || seq < 0 || seq > MAX_POSE_SEQ) return null;
  return {
    seat,
    pos: [x, y, z],
    vel: [vx, vy, vz],
    yaw,
    clip: indexToClipId(clipIdx),
    flags: flags & WORLD_POSE_FLAGS_MASK,
    seq,
  };
}

/** Vergleicht Sequenznummern unter Berücksichtigung eines 32-Bit-Überlaufs. */
export function isNewerSeq(seq: number, lastSeq: number | null | undefined): boolean {
  if (lastSeq === null || lastSeq === undefined) return true;
  if (seq === lastSeq) return false;
  const diff = (seq - lastSeq) >>> 0;
  return diff > 0 && diff < 0x8000_0000;
}

export type WorldWireMessage<Event = unknown, Snapshot = unknown> =
  | { k: 'e'; s: number; p: Event }
  | { k: 's'; r: number; d: Snapshot }
  | { k: 'q' }
  | { k: 'h'; m: string; e: number }
  /** Zurücksetzen (#1764, M5): nur der Raum sendet es an den Absender einer unplausiblen Pose; Ziel ist die letzte gültige Lage. */
  | { k: 'c'; p: [number, number, number] };

/** Größte Stoßstärke (m/s) auf dem Draht (#1763, M4); spiegelt `DEFAULT_PUSH_CONFIG.maxStrength` der Physik. */
export const MAX_PUSH_STRENGTH = 9;

/**
 * Stoß als Welt-Ereignis (#1763, M4): `to` = Opfer, `d` = waagerechte Richtung (normiert), `s` = Stärke in m/s,
 * `q` = laufende Nummer des Absenders. Der Absender steht nie im Inhalt, sondern kommt vom Transport (nicht fälschbar).
 */
export interface WorldPushPayload {
  t: 'push';
  to: string;
  d: [number, number];
  s: number;
  q: number;
}

const round4 = (n: number): number => Math.round((Number.isFinite(n) ? n : 0) * 10_000) / 10_000;

export function encodePushPayload(push: { toId: string; dir: readonly [number, number]; strength: number; seq: number }): WorldPushPayload {
  return { t: 'push', to: push.toId, d: [round4(push.dir[0]), round4(push.dir[1])], s: round4(push.strength), q: Math.trunc(push.seq) >>> 0 };
}

/** `true`, wenn der Inhalt eines Ereignisses ein Stoß sein will (Form wird erst von `decodePushPayload` geprüft). */
export function isPushPayload(payload: unknown): boolean {
  return typeof payload === 'object' && payload !== null && !Array.isArray(payload) && (payload as { t?: unknown }).t === 'push';
}

/** Prüft die Form eines fremden Stoßes strikt; Ungültiges ergibt `null`. */
export function decodePushPayload(payload: unknown): { toId: string; dir: [number, number]; strength: number; seq: number } | null {
  if (!isPushPayload(payload)) return null;
  const p = payload as Record<string, unknown>;
  const d = p.d;
  if (typeof p.to !== 'string' || p.to.length === 0 || p.to.length > 40) return null;
  if (!Array.isArray(d) || d.length !== 2 || !d.every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
  if (typeof p.s !== 'number' || !Number.isFinite(p.s) || p.s <= 0) return null;
  if (!Number.isInteger(p.q) || (p.q as number) < 0 || (p.q as number) > MAX_POSE_SEQ) return null;
  return { toId: p.to, dir: [d[0] as number, d[1] as number], strength: p.s, seq: p.q as number };
}

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function hasUnsafeKeysOrValues(value: unknown, depth = 0): boolean {
  if (depth > 16) return true;
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return false;
  if (typeof value === 'number') return !Number.isFinite(value);
  if (Array.isArray(value)) {
    for (const item of value) {
      if (hasUnsafeKeysOrValues(item, depth + 1)) return true;
    }
    return false;
  }
  if (typeof value === 'object') {
    for (const key of Object.keys(value)) {
      if (FORBIDDEN_KEYS.has(key)) return true;
      if (hasUnsafeKeysOrValues((value as Record<string, unknown>)[key], depth + 1)) return true;
    }
    return false;
  }
  return true;
}

export function encodeWorldWireMessage<Event, Snapshot>(
  message: WorldWireMessage<Event, Snapshot>,
  maxBytes = MAX_EVENT_MESSAGE_BYTES,
): string | null {
  try {
    const encoded = JSON.stringify(message);
    if (!encoded || encoded.length > maxBytes) return null;
    return encoded;
  } catch {
    return null;
  }
}

export function decodeWorldWireMessage<Event = unknown, Snapshot = unknown>(
  raw: string,
  maxBytes = MAX_EVENT_MESSAGE_BYTES,
): WorldWireMessage<Event, Snapshot> | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > maxBytes) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  if (hasUnsafeKeysOrValues(parsed)) return null;
  const msg = parsed as Record<string, unknown>;
  if (msg.k === 'q') return { k: 'q' };
  if (msg.k === 'e') {
    if (!Number.isInteger(msg.s) || (msg.s as number) < 0 || !('p' in msg)) return null;
    return { k: 'e', s: msg.s as number, p: msg.p as Event };
  }
  if (msg.k === 's') {
    if (!Number.isInteger(msg.r) || (msg.r as number) < 0 || !('d' in msg)) return null;
    return { k: 's', r: msg.r as number, d: msg.d as Snapshot };
  }
  if (msg.k === 'c') {
    const p = msg.p;
    if (!Array.isArray(p) || p.length !== 3 || !p.every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
    return { k: 'c', p: [p[0] as number, p[1] as number, p[2] as number] };
  }
  if (msg.k === 'h') {
    if (typeof msg.m !== 'string' || msg.m.length === 0 || msg.m.length > 40) return null;
    if (!Number.isInteger(msg.e) || (msg.e as number) < 0) return null;
    return { k: 'h', m: msg.m, e: msg.e as number };
  }
  return null;
}
