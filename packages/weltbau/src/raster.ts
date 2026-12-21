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

export function drehen(rotY: KenneyRotY, richtung: 1 | -1 = 1): KenneyRotY {
  return ((((rotY + 90 * richtung) % 360) + 360) % 360) as KenneyRotY;
}

/** Dreht einen Punkt um `(cx, cz)` um 90° so, wie three.js `rotation.y` es tut (x, z) → (z, −x). */
export function drehePunkt(x: number, z: number, cx: number, cz: number, richtung: 1 | -1 = 1): [number, number] {
  const dx = x - cx;
  const dz = z - cz;
  return richtung === 1 ? [cx + dz, cz - dx] : [cx - dz, cz + dx];
}
