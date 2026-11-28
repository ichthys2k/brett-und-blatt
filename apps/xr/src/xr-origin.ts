/**
 * Der eigene Standpunkt in der Brille (VR-Taverne T2, #909): Lage und Drehung des `XROrigin`.
 * Controller, Hände und Gelenke liefert die Brille in ihrem eigenen Raum; seit man laufen und sich
 * drehen kann, reicht „+ Standpunkt“ nicht mehr – alle Stellen rechnen hier um. `Locomotion` setzt
 * die Werte in jedem Bild. Reine Rechnung ohne three.js.
 */
export type V3 = { x: number; y: number; z: number };

export const xrOrigin = { x: 0, y: 0, z: 0, yaw: 0 };

/** Richtung (ohne Verschiebung) aus dem Raum der Brille in die Welt drehen. */
export function originDirToWorld(p: V3): [number, number, number] {
  const c = Math.cos(xrOrigin.yaw);
  const s = Math.sin(xrOrigin.yaw);
  return [p.x * c + p.z * s, p.y, -p.x * s + p.z * c];
}

/** Punkt aus dem Raum der Brille in die Welt. */
export function originToWorld(p: V3): [number, number, number] {
  const [x, y, z] = originDirToWorld(p);
  return [x + xrOrigin.x, y + xrOrigin.y, z + xrOrigin.z];
}

/** Punkt aus der Welt in den Raum der Brille (Umkehrung von `originToWorld`). */
export function worldToOrigin(p: V3): [number, number, number] {
  const x = p.x - xrOrigin.x;
  const z = p.z - xrOrigin.z;
  const c = Math.cos(xrOrigin.yaw);
  const s = Math.sin(xrOrigin.yaw);
  return [x * c - z * s, p.y - xrOrigin.y, x * s + z * c];
}

/** Drehung des Standpunkts als Quaternion (um die Hochachse), zum Vorschalten vor Controller-Drehungen. */
export function originQuaternion(): [number, number, number, number] {
  return [0, Math.sin(xrOrigin.yaw / 2), 0, Math.cos(xrOrigin.yaw / 2)];
}
