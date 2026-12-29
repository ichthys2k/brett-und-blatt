/*
 * Leichte Darstellung der Fabrik im Gelände für einfache Geräte (Fire-Tablets, höchstens 4 GB Speicher, „Sparsam“): ein
 * Bildpunkt je CSS-Pixel, keine Kantenglättung und ein Boden, dessen Licht vorab in die Eckpunktfarben gerechnet ist.
 * `?leicht=1` bzw. `?leicht=0` schaltet sie zum Vergleichen fest an oder aus. Die Lichter der Bühne stehen hier, damit
 * gerechneter und gezeichneter Boden gleich aussehen.
 */
import { ZIEL, useGrafik } from '@brett-und-blatt/welt3d/grafik';
import { useMemo } from 'react';
import { Color, Vector3 } from 'three';

export const SKY_LIGHT = { sky: '#ffffff', ground: '#7d8a5c', intensity: 1.35 } as const;
export const SUN_LIGHT = { position: [-70, 46, 38] as [number, number, number], color: '#fff1d6', intensity: 2.9 };

export function useLightGraphics(): boolean {
  const { sparsam } = useGrafik();
  const forced = useMemo(() => /[?&]leicht=([01])\b/.exec(window.location.hash)?.[1], []);
  return forced !== undefined ? forced === '1' : sparsam || ZIEL.max <= 1;
}

/** Rechnet Himmels- und Sonnenlicht wie `MeshLambertMaterial` in die Farben ein (ohne Nebel, den zeichnet der Shader). */
export function bakeLight(colors: ArrayLike<number>, normals: ArrayLike<number>, out: Float32Array = new Float32Array(colors.length)): Float32Array {
  const sky = new Color(SKY_LIGHT.sky).multiplyScalar(SKY_LIGHT.intensity / Math.PI);
  const ground = new Color(SKY_LIGHT.ground).multiplyScalar(SKY_LIGHT.intensity / Math.PI);
  const sun = new Color(SUN_LIGHT.color).multiplyScalar(SUN_LIGHT.intensity / Math.PI);
  const to = new Vector3(...SUN_LIGHT.position).normalize();
  for (let p = 0; p < colors.length; p += 3) {
    const [x, y, z] = [normals[p]!, normals[p + 1]!, normals[p + 2]!];
    const length = Math.hypot(x, y, z) || 1;
    const up = 0.5 * (y / length) + 0.5;
    const facing = Math.max(0, (x * to.x + y * to.y + z * to.z) / length);
    out[p] = colors[p]! * (ground.r + (sky.r - ground.r) * up + sun.r * facing);
    out[p + 1] = colors[p + 1]! * (ground.g + (sky.g - ground.g) * up + sun.g * facing);
    out[p + 2] = colors[p + 2]! * (ground.b + (sky.b - ground.b) * up + sun.b * facing);
  }
  return out;
}
