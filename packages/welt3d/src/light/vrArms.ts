/*
 * Eigene Arme in VR: reine Rechnung für die Klötzchen-Arme der Ich-Ansicht (Controller-Posen aus der Sitzung).
 * Frei von three.js, React und DOM.
 * - Schulter aus der Kopflage (Kopf, Blickwinkel, Seite),
 * - Handgelenk aus der Griff-Lage des Controllers,
 * - Ellbogen per Zwei-Knochen-Rechnung (`solveArm`), der Ellbogen weicht nach unten und außen aus,
 * - Maße je Statur und Farben je Oberteil der Figur.
 */
import type { Vec3 } from './types';

export type VrHand = 'left' | 'right';

export interface VrArmDims {
  upper: number;
  lower: number;
  /** Kantenlänge des Klötzchen-Querschnitts von Ober- und Unterarm (m). */
  thick: number;
  /** Kantenlänge des Handklotzes (m). */
  handSize: number;
  /** Abstand vom Griffpunkt des Controllers zum Handgelenk (m), entgegen der Zeigerichtung. */
  wristBack: number;
}

export const VR_ARM_DIMS: Readonly<VrArmDims> = { upper: 0.27, lower: 0.25, thick: 0.075, handSize: 0.1, wristBack: 0.07 };

/** Maße je Statur der Figur (`kind` ist die Vorgabe, `gross` ein Teenager). */
export function vrArmDims(build: string | undefined): VrArmDims {
  const f = build === 'gross' ? 1.08 : build === 'klein' ? 0.85 : 1;
  const d = VR_ARM_DIMS;
  return { upper: d.upper * f, lower: d.lower * f, thick: d.thick * f, handSize: d.handSize * f, wristBack: d.wristBack };
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
function unit(a: Vec3, fallback: Vec3 = [0, 1, 0]): Vec3 {
  const l = len(a);
  return l > 1e-9 ? [a[0] / l, a[1] / l, a[2] / l] : fallback;
}

/** Dreht `v` mit dem Quaternion [x, y, z, w]. */
export function rotateByQuat(v: Vec3, q: readonly [number, number, number, number]): Vec3 {
  const [x, y, z, w] = q;
  const tx = 2 * (y * v[2] - z * v[1]);
  const ty = 2 * (z * v[0] - x * v[2]);
  const tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + (y * tz - z * ty), v[1] + w * ty + (z * tx - x * tz), v[2] + w * tz + (x * ty - y * tx)];
}

/**
 * Schulter einer Seite aus der Kopflage: etwas unter und hinter dem Kopf, 19 cm zur Seite. `headYaw` wie
 * `yawOfDirection` (Blick nach -z bei 0).
 */
export function shoulderOf(head: Vec3, headYaw: number, hand: VrHand): Vec3 {
  const fwd: Vec3 = [-Math.sin(headYaw), 0, -Math.cos(headYaw)];
  const right: Vec3 = [Math.cos(headYaw), 0, -Math.sin(headYaw)];
  const side = hand === 'right' ? 1 : -1;
  return [head[0] + right[0] * side * 0.19 - fwd[0] * 0.05, head[1] - 0.22, head[2] + right[2] * side * 0.19 - fwd[2] * 0.05];
}

export interface SolvedArm {
  elbow: Vec3;
  /** Tatsächliche Längen; sind größer als die Maße, wenn die Hand über die Reichweite hinaus liegt (Arm streckt sich mit). */
  upper: number;
  lower: number;
}

/**
 * Zwei-Knochen-Rechnung: Ellbogen so, dass Oberarm (Länge `upper`) und Unterarm (`lower`) von der Schulter zum
 * Handgelenk reichen. Der Ellbogen weicht in Richtung `hint` aus (senkrecht zur Linie Schulter–Handgelenk). Liegt das
 * Handgelenk außerhalb der Reichweite, werden beide Längen gleichmäßig gestreckt, nie ein Riss.
 */
export function solveArm(shoulder: Vec3, wrist: Vec3, upper: number, lower: number, hint: Vec3): SolvedArm {
  const to = sub(wrist, shoulder);
  const d = Math.max(len(to), 1e-6);
  const axis = mul(to, 1 / d);
  let u = upper;
  let l = lower;
  const reach = u + l;
  if (d > reach * 0.999) {
    const k = d / (reach * 0.999);
    u *= k;
    l *= k;
  }
  // Zu nah: nie ganz abknicken, sonst springt der Ellbogen.
  const dc = Math.max(d, Math.abs(u - l) + 0.02);
  const along = (u * u - l * l + dc * dc) / (2 * dc);
  const r = Math.sqrt(Math.max(0, u * u - along * along));
  const pole = unit(sub(hint, mul(axis, dot(hint, axis))), unit(sub([0, -1, 0], mul(axis, axis[1])), [1, 0, 0]));
  return { elbow: add(shoulder, add(mul(axis, along), mul(pole, r))), upper: u, lower: l };
}

export interface VrArmPose {
  shoulder: Vec3;
  elbow: Vec3;
  wrist: Vec3;
  /** Mitte des Handklotzes (Griffpunkt des Controllers). */
  hand: Vec3;
  /** Richtung der Hand (Zeigerichtung der Finger, -z des Controllers). */
  handDir: Vec3;
  upper: number;
  lower: number;
}

export interface VrGrip {
  pos: Vec3;
  /** [x, y, z, w] */
  quat: readonly [number, number, number, number];
}

/** Arm einer Seite aus Kopf und Griff-Lage des Controllers. */
export function armFromGrip(head: Vec3, headYaw: number, hand: VrHand, grip: VrGrip, dims: VrArmDims = VR_ARM_DIMS): VrArmPose {
  const handDir = unit(rotateByQuat([0, 0, -1], grip.quat), [0, 0, -1]);
  const wrist = sub(grip.pos, mul(handDir, dims.wristBack));
  const shoulder = shoulderOf(head, headYaw, hand);
  const side = hand === 'right' ? 1 : -1;
  const right: Vec3 = [Math.cos(headYaw), 0, -Math.sin(headYaw)];
  const back: Vec3 = [Math.sin(headYaw), 0, Math.cos(headYaw)];
  // Ellbogen: nach unten, etwas nach außen und hinten.
  const hint = unit(add(add([0, -1, 0], mul(right, 0.45 * side)), mul(back, 0.35)));
  const solved = solveArm(shoulder, wrist, dims.upper, dims.lower, hint);
  return { shoulder, elbow: solved.elbow, wrist, hand: grip.pos, handDir, upper: solved.upper, lower: solved.lower };
}

export interface SegmentPose {
  center: Vec3;
  /** Einheitsrichtung von a nach b. */
  dir: Vec3;
  length: number;
}

/** Lage eines gestreckten Klotzes zwischen zwei Punkten. */
export function segmentPose(a: Vec3, b: Vec3): SegmentPose {
  const d = sub(b, a);
  return { center: mul(add(a, b), 0.5), dir: unit(d, [0, -1, 0]), length: len(d) };
}

export interface VrArmLook {
  skin: string;
  /** Oberarm (Ärmel). */
  upper: string;
  /** Unterarm: Ärmel bei langen Ärmeln, sonst Haut. */
  lower: string;
}

const LONG_SLEEVES = new Set(['pulli', 'ringel', 'ruestung', 'lederwams', 'kapuzenmantel', 'wappenrock', 'narrenwams', 'magierrobe']);

/** Farben der Arme aus Hautton und Oberteil der Figur (`top` = Form des Oberteils, `topColor` = seine Farbe). */
export function vrArmLook(skin: string, top: string, topColor: string): VrArmLook {
  return { skin, upper: topColor, lower: LONG_SLEEVES.has(top) ? topColor : skin };
}
