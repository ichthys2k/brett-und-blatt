import type { KenneyRotY } from '@brett-und-blatt/kenney3d/light';

/** Raster der Stadt: eine Wandplatte ist 1 Kenney-Einheit = 2,4 m (`CELL` in Mutschelbach). */
export const ZELLE = 2.4;
/** Höhenstufe beim Stapeln (halbe Zelle). */
export const STUFE = 1.2;

export type RasterModus = 'zelle' | 'halb' | 'fein' | 'frei';

export const RASTER_MODI: Record<RasterModus, { name: string; schritt: number }> = {
  zelle: { name: 'Zelle (2,4 m)', schritt: ZELLE },
  halb: { name: 'Halbe Zelle (1,2 m)', schritt: ZELLE / 2 },
  fein: { name: 'Fein (0,3 m)', schritt: 0.3 },
  frei: { name: 'Frei', schritt: 0 },
};

export function rasten(v: number, schritt: number): number {
  if (schritt <= 0) return Math.round(v * 1000) / 1000;
  return Math.round(Math.round(v / schritt) * schritt * 1000) / 1000 || 0;
}

export function rastenXZ(x: number, z: number, modus: RasterModus): [number, number] {
  const s = RASTER_MODI[modus].schritt;
  return [rasten(x, s), rasten(z, s)];
}

/** Winkel auf 0 bis unter 360 Grad, auf ein Zehntelgrad genau. */
export function winkel(grad: number): number {
  return (((Math.round(grad * 10) % 3600) + 3600) % 3600) / 10;
}

export function drehen(rotY: KenneyRotY, richtung: 1 | -1 = 1, schritt = 90): KenneyRotY {
  return winkel(rotY + schritt * richtung);
}

/** Dreht einen Punkt um `(cx, cz)` um `grad` so, wie three.js `rotation.y` es tut; 90° bildet (x, z) auf (z, −x) ab. */
export function drehePunkt(x: number, z: number, cx: number, cz: number, grad = 90): [number, number] {
  const dx = x - cx;
  const dz = z - cz;
  const g = winkel(grad);
  if (g === 0) return [x, z];
  if (g === 90) return [cx + dz, cz - dx];
  if (g === 180) return [cx - dx, cz - dz];
  if (g === 270) return [cx - dz, cz + dx];
  const c = Math.cos((g * Math.PI) / 180);
  const s = Math.sin((g * Math.PI) / 180);
  return [rasten(cx + dx * c + dz * s, 0), rasten(cz - dx * s + dz * c, 0)];
}
