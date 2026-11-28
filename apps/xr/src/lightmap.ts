/**
 * Lichtatlas der Taverne (VR-Taverne T1, #908): vorberechnetes Licht (Lightmap) für Boden, Decke und
 * die vier Wände in **einem** Bild. Diese reine Rechnung legt fest, wo jeder Punkt der Raumhülle im
 * Atlas liegt – die App (zweite Texturkoordinate `uv1` in `RoomShell`) und das Backskript
 * (`scripts/xr/lichtszene.mjs` → Blender) nutzen dieselbe Funktion, damit Bild und Raum zusammenpassen.
 *
 * Aufteilung (u nach rechts, v nach oben, 0…1):
 *   Boden (0, 0, ½ × ½) · Decke (½, 0, ¼ × ¼)
 *   Wand hinten (0, ½) · vorn (½, ½) · links (0, ¾) · rechts (½, ¾), je ½ × 0,2
 */
import { ROOM, type Vec3 } from './world';

export type Region = 'boden' | 'decke' | 'hinten' | 'vorn' | 'links' | 'rechts';

/** Bereich im Atlas: linke untere Ecke und Größe. */
export const ATLAS: Record<Region, { u: number; v: number; w: number; h: number }> = {
  boden: { u: 0, v: 0, w: 0.5, h: 0.5 },
  decke: { u: 0.5, v: 0, w: 0.25, h: 0.25 },
  hinten: { u: 0, v: 0.5, w: 0.5, h: 0.2 },
  vorn: { u: 0.5, v: 0.5, w: 0.5, h: 0.2 },
  links: { u: 0, v: 0.75, w: 0.5, h: 0.2 },
  rechts: { u: 0.5, v: 0.75, w: 0.5, h: 0.2 },
};

/** Bildpunkte des Atlas (Kantenlänge). */
export const ATLAS_SIZE = 2048;

/** Ein schmaler Rand je Bereich bleibt frei, damit sich Nachbarbereiche beim Filtern nicht mischen. */
const INSET = 6 / ATLAS_SIZE;

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

function place(region: Region, s: number, t: number): [number, number] {
  const r = ATLAS[region];
  return [r.u + INSET + clamp01(s) * (r.w - 2 * INSET), r.v + INSET + clamp01(t) * (r.h - 2 * INSET)];
}

/** Zu welchem Bereich gehört ein Punkt der Raumhülle (mit Flächennormale)? */
export function regionOf(p: Vec3, n: Vec3): Region {
  const { halfX, halfZ, height } = ROOM;
  const toWall = { hinten: p[2] + halfZ, vorn: halfZ - p[2], links: p[0] + halfX, rechts: halfX - p[0] };
  const nearest = (Object.entries(toWall) as [Region, number][]).sort((a, b) => a[1] - b[1])[0]!;
  const nearWall = nearest[1] <= 0.3;
  // Boden und Decke selbst; waagerechte Flächen nah an einer Wand (Leisten) gehören zur Wand.
  if (n[1] > 0.7 && (p[1] < 0.01 || !nearWall)) return p[1] < height / 2 ? 'boden' : 'decke';
  if (n[1] < -0.7 && (p[1] > height - 0.01 || !nearWall)) return p[1] < height / 2 ? 'boden' : 'decke';
  // Deckenbalken mitten im Raum (Seitenflächen): zur Decke.
  if (p[1] > height - 0.45 && !nearWall) return 'decke';
  // In den Ecken sind zwei Wände gleich nah: dann zählt, wohin die Fläche schaut (in den Raum hinein).
  const facing: Region | null = n[2] > 0.7 ? 'hinten' : n[2] < -0.7 ? 'vorn' : n[0] > 0.7 ? 'links' : n[0] < -0.7 ? 'rechts' : null;
  if (facing && toWall[facing as keyof typeof toWall] <= 0.3) return facing;
  return nearest[0];
}

/** Koordinate im Lichtatlas für einen Punkt der Raumhülle. */
export function lightmapUV(p: Vec3, n: Vec3): [number, number] {
  const { halfX, halfZ, height } = ROOM;
  const region = regionOf(p, n);
  const sx = (p[0] + halfX) / (2 * halfX);
  const sz = (p[2] + halfZ) / (2 * halfZ);
  const ty = p[1] / height;
  switch (region) {
    case 'boden':
    case 'decke':
      return place(region, sx, sz);
    case 'hinten':
    case 'vorn':
      return place(region, sx, ty);
    case 'links':
    case 'rechts':
      return place(region, sz, ty);
  }
}
