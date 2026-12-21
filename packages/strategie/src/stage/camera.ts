import type { CameraView } from './types';

/*
 * Reine Kamerarechnung der Bühne (ohne three und DOM): schräge Draufsicht, Norden (−z) oben, der Blickpunkt liegt am
 * Boden. Zeichnen, Treffen mit dem Zeiger und Minikarte nutzen dieselben Formeln.
 */

/** Neigung gegen den Boden. */
export const CAMERA_PITCH = (52 * Math.PI) / 180;
const SIN = Math.sin(CAMERA_PITCH);
const COS = Math.cos(CAMERA_PITCH);

export interface Viewport {
  width: number;
  height: number;
}

/** Senkrechter Öffnungswinkel in Grad; im Hochformat weiter, damit seitlich genug zu sehen ist. */
export function fovFor(v: Viewport): number {
  const aspect = v.width / Math.max(1, v.height);
  return aspect >= 1.2 ? 38 : aspect <= 0.6 ? 52 : 52 - ((aspect - 0.6) / 0.6) * 14;
}

const tanHalf = (v: Viewport): number => Math.tan((fovFor(v) * Math.PI) / 360);

/** Ort der Kamera zum Blickpunkt. */
export const cameraPosition = (c: CameraView): [number, number, number] => [c.x, c.dist * SIN, c.z + c.dist * COS];

/** Weltpunkt → Bildschirm (px) mit Tiefe in Metern; `null` hinter der Kamera. */
export function projectPoint(c: CameraView, v: Viewport, x: number, y: number, z: number): { x: number; y: number; depth: number } | null {
  const dx = x - c.x;
  const dy = y - c.dist * SIN;
  const dz = z - (c.z + c.dist * COS);
  const depth = -dy * SIN - dz * COS;
  if (depth < 0.1) return null;
  const up = dy * COS - dz * SIN;
  const px = v.height / 2 / tanHalf(v) / depth;
  return { x: v.width / 2 + dx * px, y: v.height / 2 - up * px, depth };
}

/** Pixel je Meter in einer Tiefe. */
export const pixelsPerMeter = (v: Viewport, depth: number): number => v.height / 2 / tanHalf(v) / Math.max(0.1, depth);

/** Bodenpunkt (y = 0) unter einem Bildschirmpunkt. */
export function groundPoint(c: CameraView, v: Viewport, px: number, py: number): [number, number] | null {
  const t = tanHalf(v);
  const sx = ((px - v.width / 2) / (v.height / 2)) * t;
  const sy = ((v.height / 2 - py) / (v.height / 2)) * t;
  // Strahl = vorn + rechts·sx + oben·sy mit vorn = (0, −sin, −cos), oben = (0, cos, −sin).
  const ry = -SIN + sy * COS;
  const rz = -COS - sy * SIN;
  if (ry > -1e-3) return null;
  const k = (c.dist * SIN) / -ry;
  return [c.x + sx * k, c.z + c.dist * COS + rz * k];
}

/** Vier Ecken des Ausschnitts am Boden im Uhrzeigersinn ab oben links. */
export function groundFrame(c: CameraView, v: Viewport): [number, number][] {
  const corners: [number, number][] = [
    [0, 0],
    [v.width, 0],
    [v.width, v.height],
    [0, v.height],
  ];
  return corners.map(([x, y]) => groundPoint(c, v, x, y) ?? [c.x, c.z]);
}

export interface CameraLimits {
  /** Halbe Kantenlänge der Karte in Metern. */
  half: number;
  minDist: number;
  maxDist: number;
}

/** Hält Abstand und Blickpunkt in den Grenzen; je weiter weg, desto weniger Tischrand muss zu sehen sein. */
export function clampView(c: CameraView, l: CameraLimits): CameraView {
  const num = (v: number, or: number) => (Number.isFinite(v) ? v : or);
  const dist = Math.max(l.minDist, Math.min(l.maxDist, num(c.dist, l.maxDist)));
  const reach = Math.max(0, l.half - Math.min(l.half, dist * 0.14));
  const clamp = (v: number) => Math.max(-reach, Math.min(reach, num(v, 0)));
  return { x: clamp(c.x), z: clamp(c.z), dist };
}

/** Zoom um einen Faktor, wobei der Bodenpunkt `anchor` unter dem Zeiger bleibt. */
export function zoomView(c: CameraView, factor: number, l: CameraLimits, anchor: readonly [number, number] | null): CameraView {
  const dist = Math.max(l.minDist, Math.min(l.maxDist, c.dist * factor));
  if (!anchor) return clampView({ ...c, dist }, l);
  const k = dist / c.dist;
  return clampView({ x: anchor[0] + (c.x - anchor[0]) * k, z: anchor[1] + (c.z - anchor[1]) * k, dist }, l);
}

/** Anteil einer weichen Annäherung nach `dt` Sekunden, unabhängig von der Bildrate. */
export const easeStep = (rate: number, dt: number): number => 1 - Math.exp(-rate * Math.max(0, dt));
