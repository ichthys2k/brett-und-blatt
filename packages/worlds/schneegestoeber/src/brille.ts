import { rotateY, type Vec3 } from '@brett-und-blatt/welt3d/light';

import * as T from './tuning';

/*
 * Spielen mit der Brille, reine Rechnung (kein three, kein React): Wurf aus der Hand, Zielstrahl und der Stand, über dem der Kopf
 * sitzt. Heraus kommt immer derselbe Wurf wie am Bildschirm (Richtung, Steigung, Stärke); die Regeln kennen die Brille nicht.
 */

/** Wurf in den Regeln: `yaw` 0 schaut nach -z und zählt nach rechts. */
export interface HandThrow {
  yaw: number;
  pitch: number;
  power: number;
}

/** Langsamer (m/s) ist es kein Schwung, sondern ein ruhiges Loslassen. */
export const SWING_MIN = 1.5;
/** Ab diesem Tempo der Hand (m/s) fliegt der Ball mit voller Kraft; ein lockerer Schwung liegt bei 4 bis 7. */
export const SWING_FULL = 6;
/** Schwächster Wurf aus dem Schwung. */
const POWER_MIN = 0.05;
/** Beim Ausholen über Kopf fällt die Hand am Ende leicht ab: Bis `FLAT` abwärts gilt der Schwung als waagerecht, ab `STEEP` genau wie geführt, dazwischen gleitend. */
const FLAT = 0.15;
const STEEP = 0.45;
/** Der Strahl zielt auf einen Punkt so weit (m) vor der Hand; dorthin fliegt der Ball, obwohl er vor dem Körper startet. */
const RAY_REACH = 14;
/** Kleiner Bogen für den geraden Wurf mit dem Strahl. */
const RAY_LIFT = 0.12;

/** So weit (s) vor dem Loslassen zählt der Schwung noch: Viele lassen einen Hauch zu spät los. */
const LOOK_BACK = 0.15;
/** Das Tempo wird über mindestens so lange (s) gemittelt, damit Zittern nicht zählt; über längere Lücken gar nicht. */
const SPAN_MIN = 0.04;
const SPAN_MAX = 0.35;
const KEEP = 0.6;

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

export interface HandSample {
  /** Sekunden. */
  t: number;
  /** Ort der Hand im unverschobenen Raum der Sitzung: Laufen, Gleiten und Drehen mit dem Stick zählen nicht als Schwung. */
  pos: Vec3;
}

/** Schnellste Bewegung (m/s) der Hand kurz vor `now`. */
export function swingOf(samples: readonly HandSample[], now: number): Vec3 {
  let best: Vec3 = [0, 0, 0];
  let top = 0;
  const last = samples.length - 1;
  for (let j = last; j > 0; j -= 1) {
    const b = samples[j]!;
    if (j < last && now - b.t > LOOK_BACK) break;
    let i = j - 1;
    while (i > 0 && b.t - samples[i]!.t < SPAN_MIN) i -= 1;
    const a = samples[i]!;
    const dt = b.t - a.t;
    if (dt < SPAN_MIN / 2 || dt > SPAN_MAX) continue;
    const v: Vec3 = [(b.pos[0] - a.pos[0]) / dt, (b.pos[1] - a.pos[1]) / dt, (b.pos[2] - a.pos[2]) / dt];
    const speed = Math.hypot(...v);
    if (speed > top) [best, top] = [v, speed];
  }
  return best;
}

const pitchOf = (v: number): number => clamp(v, T.THROW_PITCH_MIN, T.THROW_PITCH_MAX);

/** Steigung aus dem Schwung; ein leichtes Abfallen der Hand bleibt waagerecht. */
function swingPitch(v: number): number {
  if (v >= 0 || v <= -STEEP) return pitchOf(v);
  return Math.min(0, ((v + FLAT) * STEEP) / (STEEP - FLAT));
}

/** Wurf aus dem Schwung der Hand; `rigYaw` ist die Drehung des Raums (`vrRigOffset`). `null`, wenn die Hand ruhig war. */
export function throwFromSwing(v: Vec3, rigYaw: number): HandThrow | null {
  const speed = Math.hypot(...v);
  if (!Number.isFinite(speed) || speed < SWING_MIN) return null;
  const [x, z] = rotateY(v[0], v[2], rigYaw);
  return { yaw: Math.atan2(x, -z), pitch: swingPitch(Math.atan2(v[1], Math.hypot(x, z))), power: clamp((speed - SWING_MIN) / (SWING_FULL - SWING_MIN), POWER_MIN, 1) };
}

/** Wurf mit voller Kraft dorthin, wohin die Hand zeigt; alles in Weltkoordinaten. */
export function throwFromRay(origin: Vec3, dir: Vec3, feet: Vec3): HandThrow | null {
  const len = Math.hypot(...dir);
  if (!(len > 1e-6)) return null;
  const k = RAY_REACH / len;
  const [x, y, z] = [origin[0] + dir[0] * k - feet[0], origin[1] + dir[1] * k - feet[1] - T.HAND_HEIGHT, origin[2] + dir[2] * k - feet[2]];
  return { yaw: Math.atan2(x, -z), pitch: pitchOf(Math.atan2(y, Math.hypot(x, z)) + RAY_LIFT), power: 1 };
}

export interface HandInput {
  t: number;
  /** Abzug und Griff der Wurfhand. */
  trigger: boolean;
  grip: boolean;
  /** Der Strahl liegt auf einer Tafel: Der Abzug gehört ihr. */
  busy: boolean;
  /** `null`, solange der Controller nicht zu sehen ist. */
  pos: Vec3 | null;
}

export type HandEvent = { kind: 'grab' } | { kind: 'swing'; velocity: Vec3 } | { kind: 'ray' } | { kind: 'back' } | null;

/**
 * Die Wurfhand: Abzug oder Griff nimmt einen Ball, Loslassen im Schwung wirft ihn. Ruhig losgelassen wirft der Abzug entlang des
 * Strahls, der Griff steckt den Ball zurück.
 */
export class ThrowHand {
  holding: 'trigger' | 'grip' | null = null;
  private was = { trigger: false, grip: false };
  private samples: HandSample[] = [];

  reset(): void {
    this.holding = null;
    this.samples = [];
    // Was beim Neuanfang schon gedrückt ist, zählt erst nach dem Loslassen.
    this.was = { trigger: true, grip: true };
  }

  step(i: HandInput): HandEvent {
    const { was } = this;
    this.was = { trigger: i.trigger, grip: i.grip };
    if (i.pos) {
      this.samples.push({ t: i.t, pos: i.pos });
      while (this.samples.length > 2 && i.t - this.samples[0]!.t > KEEP) this.samples.shift();
    }
    if (!this.holding) {
      this.holding = i.trigger && !was.trigger && !i.busy ? 'trigger' : i.grip && !was.grip ? 'grip' : null;
      return this.holding ? { kind: 'grab' } : null;
    }
    if (i[this.holding]) return null;
    const by = this.holding;
    this.holding = null;
    const velocity = swingOf(this.samples, i.t);
    if (Math.hypot(...velocity) >= SWING_MIN) return { kind: 'swing', velocity };
    return { kind: by === 'trigger' ? 'ray' : 'back' };
  }
}

/** Worauf der Kopf gerade steht. */
export type StandKind = 'ship' | 'gliding' | 'ground' | 'sled' | 'owl';

/** Weiter (m) weg wird versetzt statt gefahren, mit kurzem Abdunkeln. */
const JUMP_CUT = 12;
/** Zeit (s), in der ein kleiner Sprung (vom Deckplatz in den Gleitflug, auf den Schlitten) ausläuft. */
const SETTLE = 0.35;
/** Die Eule schwebt träge hinterher. */
const OWL_LAG = 1.2;

/** Fußpunkt unter dem Kopf: folgt der Figur genau, gleicht Sprünge zwischen zwei Lagen weich aus und schwebt als Eule ruhig nach. */
export class Stand {
  at: Vec3 | null = null;
  private kind: StandKind | null = null;
  private off: Vec3 = [0, 0, 0];

  reset(): void {
    this.at = null;
    this.kind = null;
    this.off = [0, 0, 0];
  }

  /** Gibt zurück, ob in diesem Bild versetzt wurde. */
  step(to: Vec3, kind: StandKind, dt: number): boolean {
    const from = this.at;
    const cut = !from || Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) > JUMP_CUT * (kind === 'owl' ? 3 : 1);
    if (cut) {
      this.at = [...to];
      this.off = [0, 0, 0];
    } else if (kind === 'owl') {
      const k = Math.min(1, dt / OWL_LAG);
      this.at = [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k, from[2] + (to[2] - from[2]) * k];
    } else {
      if (kind !== this.kind) this.off = [from[0] - to[0], from[1] - to[1], from[2] - to[2]];
      const k = Math.exp(-dt / SETTLE);
      this.off = [this.off[0] * k, this.off[1] * k, this.off[2] * k];
      this.at = [to[0] + this.off[0], to[1] + this.off[1], to[2] + this.off[2]];
    }
    this.kind = kind;
    return cut;
  }
}

/** Wie stark die Ränder abdunkeln (0..1), solange die Figur getragen wird; an Bord steht das Deck still um einen herum. */
export function carriedShade(kind: StandKind, sledSpeed: number): number {
  if (kind === 'gliding') return 1;
  return kind === 'sled' ? clamp(sledSpeed / 6, 0, 1) : 0;
}
