/**
 * Rapier-freie Mathe- und Datentypen für die physikalische Würfel-Vorausrechnung (#1456).
 * Kann gefahrlos im leichten Einstieg (`@brett-und-blatt/physik3d/light`) geladen werden.
 */
import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Vec3 } from './colliders';

export type Quat4 = [number, number, number, number];

/** Richtung eines möglichen Würfel-Ergebnisses in lokalen Würfelkoordinaten. */
export interface DieFaceTarget {
  /** Zeigt im Ruhezustand nach oben (+Y). */
  dir: Vec3;
  /** Zeigt im Ruhezustand nach hinten (−Z), damit die Zahl aufrecht steht. */
  up: Vec3;
}

/** Beschreibung der Geometrie eines Würfels für die Kollisions- und Sollwertrechnung. */
export type DieColliderKind =
  | { kind: 'box'; half: Vec3 }
  | { kind: 'cylinder'; halfHeight: number; radius: number }
  | { kind: 'ball'; radius: number }
  | { kind: 'convexHull'; vertices: Float32Array };

/** Eingabe für einen einzelnen Würfel in einem Wurf. */
export interface DiceThrowDieSpec {
  /** Gewünschter Endwert (von Engine/Server festgelegt). */
  value: number;
  /** Größe (Kantenlänge bei W6, bzw. Durchmesser-Referenz). */
  size: number;
  /** Kollisionsform; ohne Angabe wird ein W6-Würfel mit Kantenlänge `size` verwendet. */
  collider?: DieColliderKind;
  /** Mögliche Lagen je Wert; ohne Angabe gilt `W6_TARGETS`. */
  targets?: Record<number, readonly DieFaceTarget[]>;
  /** True für gehaltene Würfel: sie bleiben als feste Hindernisse an `position`/`quaternion` liegen. */
  still?: boolean;
  /** Ausgangs- bzw. Ruheposition (Mittelpunkt). */
  position?: Vec3;
  /** Ausgangs- bzw. Ruhelage. */
  quaternion?: Quat4;
  /** Zielpunkt, in dessen Nähe der Würfel geworfen wird. */
  targetSpot?: Vec3;
  /** Verzögerung vor dem Start des Würfels beim Abspielen (ms). */
  delayMs?: number;
}

/** Aufgezeichnete Bahn eines einzelnen Würfels (Position + bereits umgefärbte Quaternion je Schritt). */
export interface DiceTrajectory {
  /** Schrittweite zwischen zwei Stützstellen (Sekunden). */
  dt: number;
  /** Verzögerung vor dem Start (Sekunden). */
  delay: number;
  /** Gesamtdauer ohne Verzögerung (Sekunden). */
  duration: number;
  /** Positionen je Stützstelle: `[x0, y0, z0, x1, y1, z1, ...]`. */
  positions: Float32Array;
  /** Visuelle Drehungen je Stützstelle (inkl. Sollwert-Remap): `[x0, y0, z0, w0, ...]`. */
  quaternions: Float32Array;
  /** Anzahl der Stützstellen. */
  count: number;
  /** Endposition (Mittelpunkt). */
  endPosition: Vec3;
  /** Endlage (visuell, Sollwert liegt oben). */
  endQuaternion: Quat4;
  /** True, wenn der Würfel nicht bewegt wurde (`still`). */
  still: boolean;
}

export interface DiceSimulationResult {
  trajectories: DiceTrajectory[];
  /** Reine Rechenzeit der Simulation (ms). */
  computeMs: number;
}

/**
 * Standard-Seitenbelegung für einen W6 (`BoxGeometry`-Materialreihenfolge:
 * +X = 2, −X = 5, +Y = 1, −Y = 6, +Z = 3, −Z = 4; gegenüberliegende Seiten ergeben 7).
 */
export const W6_FACE_VALUES: readonly [number, number, number, number, number, number] = [2, 5, 1, 6, 3, 4];

export const W6_TARGETS: Record<number, readonly DieFaceTarget[]> = {
  1: [{ dir: [0, 1, 0], up: [0, 0, -1] }],
  6: [{ dir: [0, -1, 0], up: [0, 0, -1] }],
  2: [{ dir: [1, 0, 0], up: [0, 1, 0] }],
  5: [{ dir: [-1, 0, 0], up: [0, 1, 0] }],
  3: [{ dir: [0, 0, 1], up: [0, 1, 0] }],
  4: [{ dir: [0, 0, -1], up: [0, 1, 0] }],
};

const UP_Y = new Vector3(0, 1, 0);
const TMP_V = new Vector3();
const TMP_V2 = new Vector3();
const TMP_R = new Vector3();
const TMP_U = new Vector3();
const TMP_D = new Vector3();
const TMP_M1 = new Matrix4();
const TMP_M2 = new Matrix4();
const TMP_Q1 = new Quaternion();
const TMP_Q2 = new Quaternion();

function orthonormalBasis(dir: Vec3, up: Vec3, out: Matrix4): Matrix4 {
  TMP_D.set(dir[0], dir[1], dir[2]).normalize();
  TMP_U.set(up[0], up[1], up[2]);
  // Auf die Ebene senkrecht zu `dir` projizieren.
  TMP_U.addScaledVector(TMP_D, -TMP_U.dot(TMP_D));
  if (TMP_U.lengthSq() < 1e-8) {
    TMP_U.set(Math.abs(TMP_D.y) < 0.9 ? 0 : 1, Math.abs(TMP_D.y) < 0.9 ? 1 : 0, 0);
    TMP_U.addScaledVector(TMP_D, -TMP_U.dot(TMP_D));
  }
  TMP_U.normalize();
  TMP_R.crossVectors(TMP_U, TMP_D).normalize();
  return out.makeBasis(TMP_R, TMP_U, TMP_D);
}

/**
 * Bestimmt, welcher Wert (und welche lokale Zielrichtung) bei Körper-Drehung `bodyQ` oben (+Y) liegt.
 */
export function findTopFace(
  bodyQ: Quaternion,
  targets: Record<number, readonly DieFaceTarget[]>,
): { value: number; target: DieFaceTarget; dot: number } {
  let bestValue = 1;
  let bestTarget: DieFaceTarget = { dir: [0, 1, 0], up: [0, 0, -1] };
  let bestDot = -Infinity;
  for (const [key, list] of Object.entries(targets)) {
    const value = Number(key);
    for (const target of list) {
      TMP_V.set(target.dir[0], target.dir[1], target.dir[2]).normalize().applyQuaternion(bodyQ);
      if (TMP_V.y > bestDot) {
        bestDot = TMP_V.y;
        bestValue = value;
        bestTarget = target;
      }
    }
  }
  return { value: bestValue, target: bestTarget, dot: bestDot };
}

/**
 * Berechnet eine feste lokale Drehung `Q_remap`, sodass `bodyQ * Q_remap` den gewünschten Wert `desiredValue`
 * exakt auf jene Fläche dreht, die in der Physik-Endlage `bodyQ` oben liegt.
 * Da `Q_remap` für alle regulären Würfel eine Deckabbildung (Symmetriedrehung) des Körpers ist, bleibt die
 * visuelle Geometrie entlang der gesamten Flugbahn deckungsgleich mit dem Kollisionskörper.
 */
export function remapDieQuaternion(
  bodyQ: Quaternion,
  targets: Record<number, readonly DieFaceTarget[]>,
  desiredValue: number,
  pick = 0,
): Quaternion {
  const desiredList = targets[desiredValue];
  if (!desiredList || desiredList.length === 0) return new Quaternion();
  const landed = findTopFace(bodyQ, targets);
  // Prüfen, ob alle Ziele dieselbe lokale Richtung haben (Kugel-Würfel für ungewöhnliche Seitenzahlen):
  // dort drehen wir einfach die einzige Markierung auf die nach oben zeigende Welt-Richtung.
  const allSameDir = Object.values(targets).every((list) =>
    list.every(
      (t) =>
        Math.abs(t.dir[0] - landed.target.dir[0]) < 1e-4 &&
        Math.abs(t.dir[1] - landed.target.dir[1]) < 1e-4 &&
        Math.abs(t.dir[2] - landed.target.dir[2]) < 1e-4,
    ),
  );
  if (allSameDir) {
    const desired = desiredList[0]!;
    TMP_V.set(desired.dir[0], desired.dir[1], desired.dir[2]).normalize();
    TMP_V2.copy(UP_Y).applyQuaternion(TMP_Q1.copy(bodyQ).invert()).normalize();
    return new Quaternion().setFromUnitVectors(TMP_V, TMP_V2);
  }
  if (landed.value === desiredValue) return new Quaternion();
  const desired = desiredList[Math.abs(Math.floor(pick)) % desiredList.length]!;
  // Basis-Wechsel: R_remap = B_landed * B_desired^T bildet `desired` auf `landed` ab.
  const bDesired = orthonormalBasis(desired.dir, desired.up, TMP_M1);
  const bLanded = orthonormalBasis(landed.target.dir, landed.target.up, TMP_M2);
  bDesired.transpose();
  bLanded.multiply(bDesired);
  return new Quaternion().setFromRotationMatrix(bLanded).normalize();
}

/** Ruhelage für einen W6 (Standard-Belegung `W6_FACE_VALUES`), optional leicht um Y gedreht. */
export function restingW6Quaternion(value: number, yaw = 0): Quaternion {
  const target = (W6_TARGETS[value] ?? W6_TARGETS[1]!)[0]!;
  const q1 = new Quaternion().setFromUnitVectors(
    new Vector3(target.dir[0], target.dir[1], target.dir[2]).normalize(),
    UP_Y,
  );
  const qYaw = new Quaternion().setFromAxisAngle(UP_Y, yaw);
  return qYaw.multiply(q1).normalize();
}

/**
 * Interpoliert Position und Drehung einer aufgezeichneten Würfelbahn zum Zeitpunkt `elapsedSec` (ab Wurfbeginn).
 */
export function sampleTrajectory(
  traj: DiceTrajectory,
  elapsedSec: number,
  outPos = new Vector3(),
  outQuat = new Quaternion(),
): { position: Vector3; quaternion: Quaternion; done: boolean } {
  const localT = elapsedSec - traj.delay;
  if (traj.count <= 1 || localT <= 0) {
    outPos.set(traj.positions[0]!, traj.positions[1]!, traj.positions[2]!);
    outQuat.set(traj.quaternions[0]!, traj.quaternions[1]!, traj.quaternions[2]!, traj.quaternions[3]!);
    return { position: outPos, quaternion: outQuat, done: traj.still || traj.count <= 1 };
  }
  const f = localT / traj.dt;
  const maxIdx = traj.count - 1;
  if (f >= maxIdx) {
    const pOff = maxIdx * 3;
    const qOff = maxIdx * 4;
    outPos.set(traj.positions[pOff]!, traj.positions[pOff + 1]!, traj.positions[pOff + 2]!);
    outQuat.set(traj.quaternions[qOff]!, traj.quaternions[qOff + 1]!, traj.quaternions[qOff + 2]!, traj.quaternions[qOff + 3]!);
    return { position: outPos, quaternion: outQuat, done: true };
  }
  const i0 = Math.floor(f);
  const i1 = i0 + 1;
  const alpha = f - i0;
  const p0 = i0 * 3;
  const p1 = i1 * 3;
  outPos.set(
    traj.positions[p0]! + (traj.positions[p1]! - traj.positions[p0]!) * alpha,
    traj.positions[p0 + 1]! + (traj.positions[p1 + 1]! - traj.positions[p0 + 1]!) * alpha,
    traj.positions[p0 + 2]! + (traj.positions[p1 + 2]! - traj.positions[p0 + 2]!) * alpha,
  );
  const q0 = i0 * 4;
  const q1 = i1 * 4;
  TMP_Q1.set(traj.quaternions[q0]!, traj.quaternions[q0 + 1]!, traj.quaternions[q0 + 2]!, traj.quaternions[q0 + 3]!);
  TMP_Q2.set(traj.quaternions[q1]!, traj.quaternions[q1 + 1]!, traj.quaternions[q1 + 2]!, traj.quaternions[q1 + 3]!);
  outQuat.copy(TMP_Q1).slerp(TMP_Q2, alpha);
  return { position: outPos, quaternion: outQuat, done: false };
}
