/**
 * Speedrun (#1765, M6), Rapier-frei: Zeitnahme im festen 60-Hz-Schritt, Eingabeaufzeichnung mit kompaktem
 * Format und Geisterspur. Die Zeit zählt Schritte, nie die Wanduhr: dieselbe Eingabefolge ergibt dieselbe Zeit.
 *
 * Genauigkeit: Die Rapier-Simulation ist nur annähernd deterministisch (Gleitkomma, Reihenfolge der Kontakte).
 * Ein Abspielen derselben Eingaben endet im Test innerhalb von `RUN_REPLAY_TOLERANCE` (Zeit: 3 Schritte = 50 ms,
 * Ort: 0,5 m) am selben Ziel; ein Beweis ist das nicht. Der Server prüft deshalb nur Plausibilität
 * (`packages/online/src/speedrun.ts`), kein Nachrechnen.
 *
 * Aufzeichnungsformat (Version 1, danach Base64 ohne Füllzeichen, URL-sicher):
 *   'B' 'R' | version | profil (0 precise, 1 soft) | Länge der Level-Kennung | Kennung (ASCII)
 *   | varint Schritte insgesamt | varint Vorlauf (Schritte vor dem Start der Uhr)
 *   | Läufe: varint Anzahl, dann 3 Bytes (little endian, 22 Bit: moveX, moveZ, climbAxis je 6 Bit als Stufe -16..16 in 1/16 plus 16,
 *     Flags 4 Bit: 1 jumpHeld, 2 jumpPressed, 4 sprint, 8 action)
 * Die Summe der Lauflängen ist die Zahl der Schritte. `packages/online/src/speedrun.ts` liest dasselbe Format (nur zur Prüfung);
 * `apps/web/test/lauf.test.ts` stellt sicher, dass beide Leser übereinstimmen.
 */
import { FIXED_STEP, type CharacterProfileId } from './characterLight';
import type { Vec3 } from './colliders';
import type { ReplayInput } from './replayLight';

export const RUN_REPLAY_VERSION = 1;
/** Mehr Schritte als zehn Minuten nimmt weder Aufzeichnung noch Server an. */
export const RUN_MAX_STEPS = 60 * 60 * 10;
export const RUN_LEVEL_MAX_CHARS = 40;
/** Abweichung zwischen Aufnahme und Abspielen, innerhalb derer ein Lauf als wiederholt gilt (siehe Kopf). */
export const RUN_REPLAY_TOLERANCE = { steps: 3, meters: 0.5 } as const;
/** Abstand der Geisterspur in Schritten (10 Hz bei 60 Hz Schritt). */
export const GHOST_INTERVAL_STEPS = 6;

const MOVE_SCALE = 16;
const PROFILE_IDS: readonly CharacterProfileId[] = ['precise', 'soft'];

/** Millisekunden zu einer Schrittzahl (60 Hz): 50/3 ms je Schritt, gerundet. */
export const runStepsToMs = (steps: number): number => Math.round((steps * 50) / 3);

/** Zeit als `m:ss.cc` (Hundertstel). */
export function formatRunTime(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '-:--.--';
  const total = Math.round(ms / 10);
  const cs = total % 100;
  const s = Math.floor(total / 100) % 60;
  const m = Math.floor(total / 6000);
  return `${m}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

/** Unterschied zum Geist als `+0,53` / `-1,20` Sekunden (Komma, deutsch). */
export function formatRunDelta(ms: number): string {
  const sign = ms < 0 ? '-' : '+';
  return `${sign}${(Math.abs(ms) / 1000).toFixed(2).replace('.', ',')}`;
}

// ---------------------------------------------------------------------------------------------------------------
// Zeitnahme

export interface RunConfig {
  /** Kennungen der Checkpoint-Sensoren in der Reihenfolge der Strecke (ohne den Startpunkt). */
  checkpoints: readonly string[];
  /** Verlässt die Figur den Startpunkt um mehr als so viele Meter, startet die Uhr auch ohne Eingabe (Stoß, Band). */
  startRadius?: number;
  /** Erlaubte ausgelassene Checkpoints, bevor einer abgelehnt wird (Standard 0). */
  maxSkip?: number;
}

export type RunPhase = 'ready' | 'running' | 'finished';

export interface RunState {
  phase: RunPhase;
  /** Gezählte Schritte seit dem Start der Uhr (inklusive des Zielschritts). */
  steps: number;
  /** Schritte vor dem Start der Uhr (für die Aufzeichnung). */
  lead: number;
  /** Zuletzt erreichter Checkpoint (Index in `checkpoints`), -1 vor dem ersten. */
  reached: number;
  /** Rücksprünge (Sturz): die Zeit läuft weiter. */
  respawns: number;
  /** Das Ziel wurde berührt, aber Checkpoints fehlten. */
  goalBlocked: boolean;
  startPos: Vec3;
}

export function createRun(startPos: Readonly<Vec3>): RunState {
  return { phase: 'ready', steps: 0, lead: 0, reached: -1, respawns: 0, goalBlocked: false, startPos: [startPos[0], startPos[1], startPos[2]] };
}

/** Zeit in ms; vor dem Start 0. */
export const runMs = (run: Pick<RunState, 'steps'>): number => runStepsToMs(run.steps);

/** Sensor-Ereignis wie `WorldSensorEvent`, nur die benötigten Felder. */
export interface RunEvent {
  sensorId: string;
  kind: string;
  action?: string;
}

export interface RunStepInfo {
  input: Pick<ReplayInput, 'moveX' | 'moveZ' | 'jumpPressed' | 'actionPressed'>;
  /** Fußpunkt der Figur nach dem Schritt. */
  pos: Readonly<Vec3>;
  events?: readonly RunEvent[];
}

const isActive = (i: RunStepInfo['input']): boolean => Math.hypot(i.moveX, i.moveZ) > 0.2 || i.jumpPressed === true || i.actionPressed === true;

/**
 * Wertet einen festen Schritt aus. Start: erste Eingabe oder Verlassen des Startpunkts (der Schritt zählt schon mit).
 * Checkpoints nur in der vorgegebenen Reihenfolge; das Ziel stoppt nur, wenn alle erreicht sind.
 */
export function stepRun(run: RunState, config: RunConfig, info: RunStepInfo): RunState {
  if (run.phase === 'finished') return run;
  let next = run;
  if (next.phase === 'ready') {
    const away = Math.hypot(info.pos[0] - run.startPos[0], info.pos[2] - run.startPos[2]) > (config.startRadius ?? 0.5);
    if (!isActive(info.input) && !away) return { ...run, lead: run.lead + 1 };
    next = { ...run, phase: 'running' };
  }
  next = { ...next, steps: next.steps + 1 };
  for (const ev of info.events ?? []) {
    if (ev.action === 'respawn') {
      next = { ...next, respawns: next.respawns + 1 };
    } else if (ev.kind === 'checkpoint') {
      const idx = config.checkpoints.indexOf(ev.sensorId);
      if (idx > next.reached && idx - next.reached - 1 <= (config.maxSkip ?? 0)) next = { ...next, reached: idx };
    } else if (ev.kind === 'goal') {
      if (next.reached >= config.checkpoints.length - 1) return { ...next, phase: 'finished', goalBlocked: false };
      next = { ...next, goalBlocked: true };
    }
  }
  return next;
}

// ---------------------------------------------------------------------------------------------------------------
// Eingabeaufzeichnung

/** Rundet eine Eingabe auf die Auflösung des Formats. Aufnahme und Abspielen benutzen dieselbe Eingabe, deshalb ist die Funktion idempotent. */
export function quantizeRunInput(input: ReplayInput): ReplayInput {
  const q = (v: number | undefined): number => Math.max(-MOVE_SCALE, Math.min(MOVE_SCALE, Math.round((Number.isFinite(v) ? (v as number) : 0) * MOVE_SCALE))) / MOVE_SCALE;
  return {
    moveX: q(input.moveX),
    moveZ: q(input.moveZ),
    jumpHeld: input.jumpHeld === true,
    jumpPressed: input.jumpPressed === true,
    sprintHeld: input.sprintHeld === true,
    actionPressed: input.actionPressed === true,
    climbAxis: q(input.climbAxis),
  };
}

/** Eine Eingabe als 22-Bit-Zahl (siehe Format im Kopf). */
function packFrame(i: ReplayInput): number {
  const q = (v: number | undefined): number => Math.max(-MOVE_SCALE, Math.min(MOVE_SCALE, Math.round((v ?? 0) * MOVE_SCALE))) + MOVE_SCALE;
  const flags = (i.jumpHeld ? 1 : 0) | (i.jumpPressed ? 2 : 0) | (i.sprintHeld ? 4 : 0) | (i.actionPressed ? 8 : 0);
  return q(i.moveX) | (q(i.moveZ) << 6) | (q(i.climbAxis) << 12) | (flags << 18);
}

export class RunRecorder {
  private readonly runs: Run[] = [];
  private total = 0;

  get steps(): number {
    return this.total;
  }

  /** Hängt die (bereits gerundete oder noch rohe) Eingabe eines festen Schritts an. */
  push(input: ReplayInput): void {
    const b = packFrame(input);
    const last = this.runs[this.runs.length - 1];
    if (last && last.b === b) last.n += 1;
    else this.runs.push({ n: 1, b });
    this.total += 1;
  }

  reset(): void {
    this.runs.length = 0;
    this.total = 0;
  }

  /** Die Läufe als Eingabefolge (zum Abspielen). */
  inputs(): ReplayInput[] {
    return decodeRuns(this.runs);
  }

  encode(meta: { level: string; profile: CharacterProfileId; lead: number }): string {
    return encodeRuns(this.runs, this.total, meta);
  }
}

type Run = { n: number; b: number };

function decodeRuns(runs: readonly Run[]): ReplayInput[] {
  const out: ReplayInput[] = [];
  for (const r of runs) {
    const s = (v: number): number => ((v & 63) - MOVE_SCALE) / MOVE_SCALE;
    const flags = r.b >> 18;
    const input: ReplayInput = {
      moveX: s(r.b),
      moveZ: s(r.b >> 6),
      climbAxis: s(r.b >> 12),
      jumpHeld: (flags & 1) !== 0,
      jumpPressed: (flags & 2) !== 0,
      sprintHeld: (flags & 4) !== 0,
      actionPressed: (flags & 8) !== 0,
    };
    for (let i = 0; i < r.n; i += 1) out.push(input);
  }
  return out;
}

function pushVarint(out: number[], value: number): void {
  let v = Math.max(0, Math.floor(value));
  while (v >= 0x80) {
    out.push((v & 0x7f) | 0x80);
    v = Math.floor(v / 128);
  }
  out.push(v);
}

function readVarint(bytes: Uint8Array, at: { i: number }): number | null {
  let value = 0;
  let mul = 1;
  for (let k = 0; k < 5; k += 1) {
    const b = bytes[at.i++];
    if (b === undefined) return null;
    value += (b & 0x7f) * mul;
    if ((b & 0x80) === 0) return value;
    mul *= 128;
  }
  return null;
}

export function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]!);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64Url(text: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(text) || text.length % 4 === 1) return null;
  try {
    const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

function encodeRuns(runs: readonly Run[], total: number, meta: { level: string; profile: CharacterProfileId; lead: number }): string {
  const level = meta.level.replace(/[^\x20-\x7e]/g, '').slice(0, RUN_LEVEL_MAX_CHARS);
  const out: number[] = [0x42, 0x52, RUN_REPLAY_VERSION, Math.max(0, PROFILE_IDS.indexOf(meta.profile)), level.length];
  for (let i = 0; i < level.length; i += 1) out.push(level.charCodeAt(i));
  pushVarint(out, total);
  pushVarint(out, meta.lead);
  for (const r of runs) {
    pushVarint(out, r.n);
    out.push(r.b & 255, (r.b >> 8) & 255, (r.b >> 16) & 255);
  }
  return toBase64Url(Uint8Array.from(out));
}

/** Kodiert eine fertige Eingabefolge (z. B. aus Tests); `RunRecorder.encode` ist derselbe Weg. */
export function encodeReplay(inputs: readonly ReplayInput[], meta: { level: string; profile: CharacterProfileId; lead?: number }): string {
  const rec = new RunRecorder();
  for (const i of inputs) rec.push(i);
  return rec.encode({ level: meta.level, profile: meta.profile, lead: meta.lead ?? 0 });
}

export interface DecodedReplay {
  version: number;
  profile: CharacterProfileId;
  level: string;
  steps: number;
  lead: number;
  inputs: ReplayInput[];
}

/** Liest eine Aufzeichnung; `null` bei jedem Formatfehler (falsche Version, Längen, Reste). */
export function decodeReplay(text: string): DecodedReplay | null {
  const bytes = fromBase64Url(text);
  if (!bytes || bytes.length < 7 || bytes[0] !== 0x42 || bytes[1] !== 0x52 || bytes[2] !== RUN_REPLAY_VERSION) return null;
  const profile = PROFILE_IDS[bytes[3]!];
  const levelLen = bytes[4]!;
  if (!profile || levelLen > RUN_LEVEL_MAX_CHARS || bytes.length < 5 + levelLen) return null;
  let level = '';
  for (let i = 0; i < levelLen; i += 1) level += String.fromCharCode(bytes[5 + i]!);
  const at = { i: 5 + levelLen };
  const steps = readVarint(bytes, at);
  const lead = readVarint(bytes, at);
  if (steps === null || lead === null || steps > RUN_MAX_STEPS || lead > steps) return null;
  const runs: Run[] = [];
  let sum = 0;
  while (at.i < bytes.length) {
    const n = readVarint(bytes, at);
    if (n === null || n < 1 || at.i + 3 > bytes.length) return null;
    const b = bytes[at.i]! | (bytes[at.i + 1]! << 8) | (bytes[at.i + 2]! << 16);
    // Gültige Stufen: 0..32 je Achse (Zahlen darüber kann kein Aufnehmer erzeugen).
    if ((b & 63) > 32 || ((b >> 6) & 63) > 32 || ((b >> 12) & 63) > 32 || b >> 22 !== 0) return null;
    runs.push({ n, b });
    at.i += 3;
    sum += n;
    if (sum > steps) return null;
  }
  if (sum !== steps) return null;
  return { version: RUN_REPLAY_VERSION, profile, level, steps, lead, inputs: decodeRuns(runs) };
}

// ---------------------------------------------------------------------------------------------------------------
// Geisterspur

export interface GhostTrack {
  /** Schritte zwischen zwei Punkten. */
  every: number;
  /** Fußpunkte in Metern (Punkt 0 = Schritt 0). */
  points: Vec3[];
}

/** Sammelt alle `GHOST_INTERVAL_STEPS` Schritte einen Fußpunkt (Schritt 0 ist der Start). */
export class GhostRecorder {
  private readonly points: Vec3[] = [];
  private n = 0;

  reset(): void {
    this.points.length = 0;
    this.n = 0;
  }

  /** Mit dem Fußpunkt nach jedem festen Schritt aufrufen; der Startpunkt kommt als `start()`. */
  start(pos: Readonly<Vec3>): void {
    this.reset();
    this.points.push([pos[0], pos[1], pos[2]]);
  }

  push(pos: Readonly<Vec3>): void {
    this.n += 1;
    if (this.n % GHOST_INTERVAL_STEPS === 0) this.points.push([pos[0], pos[1], pos[2]]);
  }

  track(): GhostTrack {
    return { every: GHOST_INTERVAL_STEPS, points: this.points.map((p) => [p[0], p[1], p[2]] as Vec3) };
  }
}

/** Spur als Base64: Anzahl, Schrittabstand, erster Punkt absolut, dann Unterschiede in Zentimetern (int16 LE). */
export function encodeGhost(track: GhostTrack): string {
  const out: number[] = [track.every];
  pushVarint(out, track.points.length);
  let prev: [number, number, number] = [0, 0, 0];
  for (const p of track.points) {
    for (let k = 0; k < 3; k += 1) {
      const cm = Math.round(p[k]! * 100);
      const d = Math.max(-32768, Math.min(32767, cm - prev[k]!));
      prev[k] = prev[k]! + d;
      out.push(d & 255, (d >> 8) & 255);
    }
  }
  return toBase64Url(Uint8Array.from(out));
}

export function decodeGhost(text: string): GhostTrack | null {
  const bytes = fromBase64Url(text);
  if (!bytes || bytes.length < 2) return null;
  const every = bytes[0]!;
  const at = { i: 1 };
  const count = readVarint(bytes, at);
  if (every < 1 || count === null || count > RUN_MAX_STEPS || at.i + count * 6 !== bytes.length) return null;
  const points: Vec3[] = [];
  const acc: [number, number, number] = [0, 0, 0];
  for (let n = 0; n < count; n += 1) {
    for (let k = 0; k < 3; k += 1) {
      const v = bytes[at.i]! | (bytes[at.i + 1]! << 8);
      acc[k] = acc[k]! + ((v << 16) >> 16);
      at.i += 2;
    }
    points.push([acc[0] / 100, acc[1] / 100, acc[2] / 100]);
  }
  return { every, points };
}

/** Ort des Geists nach `step` Schritten (linear zwischen den Punkten); nach dem Ende bleibt er am letzten Punkt stehen. */
export function ghostAt(track: GhostTrack, step: number): { pos: Vec3; yaw: number; done: boolean } | null {
  const n = track.points.length;
  if (n === 0) return null;
  const f = Math.max(0, step) / track.every;
  const i = Math.min(n - 1, Math.floor(f));
  const j = Math.min(n - 1, i + 1);
  const t = Math.min(1, f - i);
  const a = track.points[i]!;
  const b = track.points[j]!;
  const dx = b[0] - a[0];
  const dz = b[2] - a[2];
  // Sprünge (Rücksetzen) werden nicht überblendet.
  const jump = Math.hypot(dx, dz) > 6 * (FIXED_STEP * track.every * 12);
  const pos: Vec3 = jump ? [a[0], a[1], a[2]] : [a[0] + dx * t, a[1] + (b[1] - a[1]) * t, a[2] + dz * t];
  const yaw = Math.hypot(dx, dz) > 1e-4 && !jump ? Math.atan2(dx, dz) : Math.PI / 2;
  return { pos, yaw, done: f >= n - 1 };
}

/**
 * Zeitpunkt (Schritt der Spur), an dem der Geist erstmals `x` erreicht (linear zwischen den Punkten); `null`, wenn er es nie tut.
 * Grundlage für den Abstand zum Geist („wie viel früher oder später bin ich an dieser Stelle“); gilt für Strecken, die in +X führen.
 */
export function ghostStepAtX(track: GhostTrack, x: number): number | null {
  const pts = track.points;
  if (pts.length === 0 || pts[0]![0] >= x) return pts.length > 0 ? 0 : null;
  for (let i = 1; i < pts.length; i += 1) {
    if (pts[i]![0] >= x) {
      const a = pts[i - 1]![0];
      const b = pts[i]![0];
      return ((i - 1 + (b > a ? (x - a) / (b - a) : 1)) * track.every);
    }
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------------------
// Bestzeit (lokal)

export interface StoredRun {
  v: 1;
  ms: number;
  at: number;
  replay: string;
  ghost: string;
  respawns: number;
}

export const runStorageKey = (level: string): string => `brett-und-blatt:lauf:${level}`;

export function parseStoredRun(raw: string | null): StoredRun | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<StoredRun>;
    if (v && v.v === 1 && Number.isFinite(v.ms) && (v.ms as number) > 0 && typeof v.replay === 'string' && typeof v.ghost === 'string') {
      return { v: 1, ms: v.ms as number, at: Number(v.at) || 0, replay: v.replay, ghost: v.ghost, respawns: Number(v.respawns) || 0 };
    }
  } catch {
    // beschädigter Eintrag zählt wie keiner
  }
  return null;
}
