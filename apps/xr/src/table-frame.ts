/**
 * Lage des Tisches im Raum (#370, #387): Größe `scale` und Drehung `yaw` um die Hochachse durch
 * die Tischmitte. Die Szene setzt beides bei jedem Aufbau; Stellen, die Punkte aus dem Raum ins
 * Tischsystem (eigener Platz vorn) brauchen – Treffpunkt, Fächer, Tischgriff –, rechnen hier.
 * Reine Rechnung ohne three.js, damit sie sich testen lässt.
 */
import { GAME_TABLE, type Vec3 } from './world';

export type { Vec3 };

const CENTER: Vec3 = GAME_TABLE.center;

export const tableFrame = { scale: 1, yaw: 0 };

/** Raum → Tischsystem: erst um die Mitte zurückdrehen, dann auf Normalgröße. */
export function worldToTable(p: Vec3, scale = tableFrame.scale, yaw = tableFrame.yaw): Vec3 {
  const x = p[0] - CENTER[0];
  const y = p[1] - CENTER[1];
  const z = p[2] - CENTER[2];
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  return [CENTER[0] + (x * cos - z * sin) / scale, CENTER[1] + y / scale, CENTER[2] + (x * sin + z * cos) / scale];
}

/** Tischsystem → Raum (Umkehrung von `worldToTable`). */
export function tableToWorld(p: Vec3, scale = tableFrame.scale, yaw = tableFrame.yaw): Vec3 {
  const x = (p[0] - CENTER[0]) * scale;
  const y = (p[1] - CENTER[1]) * scale;
  const z = (p[2] - CENTER[2]) * scale;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  return [CENTER[0] + x * cos + z * sin, CENTER[1] + y, CENTER[2] - x * sin + z * cos];
}

/** Winkel (um die Hochachse) der Verbindung von `a` nach `b`, für das Drehen mit zwei Händen. */
export function lineAngle(a: Vec3, b: Vec3): number {
  return Math.atan2(b[0] - a[0], b[2] - a[2]);
}

/** Kürzeste Winkeldifferenz in (−π, π]. */
export function angleDelta(from: number, to: number): number {
  let d = to - from;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d <= -Math.PI) d += 2 * Math.PI;
  return d;
}

/** Auf Vielfache von `step` Grad gerastet, damit der Tisch nach dem Loslassen gerade steht. */
export function snapYaw(yaw: number, stepDeg = 15, withinDeg = 4): number {
  const step = (stepDeg * Math.PI) / 180;
  const nearest = Math.round(yaw / step) * step;
  return Math.abs(angleDelta(yaw, nearest)) <= (withinDeg * Math.PI) / 180 ? nearest : yaw;
}

/**
 * Taverne-Koordinaten (T9b, #916): Am Spieltisch sieht jede Person ihren eigenen Platz vorn, deshalb
 * drehen die Empfänger Posen um die Tischmitte. Wer sich vom Tisch entfernt, soll aber für alle an
 * derselben Stelle der Taverne stehen (am Kamin, an einem Nebentisch). Darum gilt die Drehung nur in
 * der Nähe des Spieltischs voll und läuft nach außen weich aus: innerhalb `inner` ganz, ab `outer` gar nicht.
 */
export const TABLE_ZONE = { inner: 1.4, outer: 2.2 } as const;

/** Wie stark das Tischsystem an diesem Punkt gilt (1 am Tisch … 0 in der übrigen Taverne). */
export function tableWeight(p: Vec3): number {
  const d = Math.hypot(p[0] - CENTER[0], p[2] - CENTER[2]);
  if (d <= TABLE_ZONE.inner) return 1;
  if (d >= TABLE_ZONE.outer) return 0;
  const t = (d - TABLE_ZONE.inner) / (TABLE_ZONE.outer - TABLE_ZONE.inner);
  return 1 - t * t * (3 - 2 * t);
}

/** Winkel auf (−π, π] bringen. */
const wrap = (a: number): number => {
  const r = Math.atan2(Math.sin(a), Math.cos(a));
  return r === -Math.PI ? Math.PI : r;
};

/** Drehung, mit der ein Empfänger die Pose an diesem Punkt (im Tischsystem des Senders) dreht. */
export function blendedSeatAngle(angle: number, p: Vec3): number {
  return wrap(angle) * tableWeight(p);
}

/** Raum → Tischsystem nur in der Nähe des Tisches; weiter weg bleibt der Punkt in Taverne-Koordinaten. */
export function worldToTableBlended(p: Vec3, scale = tableFrame.scale, yaw = tableFrame.yaw): Vec3 {
  const w = tableWeight(p);
  if (w === 1) return worldToTable(p, scale, yaw);
  if (w === 0) return p;
  return worldToTable(p, 1 + (scale - 1) * w, wrap(yaw) * w);
}
