/**
 * Bewegung der Avatare (VR-Taverne T4, #911) als reine Rechnung: Größe, Drehung des Rumpfs (folgt
 * dem Blick erst, wenn der Kopf weit genug gedreht ist), Gangart aus der Geschwindigkeit, Kopfneigung.
 * Die Figur (Kenney Mini Characters) steht immer auf dem Boden; der echte Kopf sitzt etwas höher als
 * ihr großer Kopf – bewusst: so bleiben die Proportionen freundlich (siehe docs/vr.md).
 */

/** Maßstab der Figur (Modell 0,78 m hoch → etwa 1,65 m; größer wirkt sie neben Stühlen und Tischen wuchtig). */
export const AVATAR_SCALE = 2.1;

/** Ab dieser Kopfdrehung gegenüber dem Rumpf dreht der Rumpf nach (rad, ≈ 35°). */
export const BODY_LAG = 0.6;

/** Kürzeste Winkeldifferenz in (−π, π]. */
export function wrap(a: number): number {
  let d = a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d <= -Math.PI) d += 2 * Math.PI;
  return d;
}

/**
 * Neue Rumpfdrehung: folgt dem Kopf, sobald er mehr als `BODY_LAG` daneben schaut, und beim Gehen
 * immer (dann schaut man, wohin man geht). `k` ist der Anteil je Bild (0…1).
 */
export function followYaw(body: number, head: number, moving: boolean, k: number): number {
  const d = wrap(head - body);
  if (moving) return body + d * Math.min(1, k * 2);
  if (Math.abs(d) <= BODY_LAG) return body;
  const over = d - Math.sign(d) * BODY_LAG;
  return body + over * Math.min(1, k);
}

export type Gait = 'idle' | 'walk' | 'sprint' | 'sit';

/** Gangart aus Geschwindigkeit (m/s) und Sitzen; mit etwas Abstand zwischen den Schwellen gegen Flackern. */
export function gaitFor(speed: number, seated: boolean, previous: Gait): Gait {
  if (seated) return 'sit';
  if (previous === 'sprint' ? speed > 2.0 : speed > 2.6) return 'sprint';
  if (previous === 'walk' || previous === 'sprint' ? speed > 0.15 : speed > 0.35) return 'walk';
  return 'idle';
}

/** Drehung um die Hochachse aus einem Quaternion (Blickrichtung −z wie die Kamera). */
export function yawOf(q: { x: number; y: number; z: number; w: number }): number {
  return Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x));
}

/** Neigung nach oben/unten aus einem Quaternion (positiv = nach oben). */
export function pitchOf(q: { x: number; y: number; z: number; w: number }): number {
  const s = 2 * (q.w * q.x - q.y * q.z);
  return Math.asin(Math.max(-1, Math.min(1, s)));
}

/** Kopf darf sich gegenüber dem Rumpf nur begrenzt drehen und neigen. */
export function headTurn(headYaw: number, bodyYaw: number, pitch: number): { yaw: number; pitch: number } {
  return { yaw: Math.max(-BODY_LAG, Math.min(BODY_LAG, wrap(headYaw - bodyYaw))), pitch: Math.max(-0.6, Math.min(0.5, pitch)) };
}
