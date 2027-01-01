/*
 * Was in der neuen Stadt (`stadt=neu`, #2577) frei bleiben muss: Gebautes, Wege, Tore, Durchgänge, Wegweiser und die
 * Plätze für Gemeinschaftsdinge. Die Begrünung (`gruen.ts`) fragt das ab, bevor sie etwas hinstellt. Rein.
 */
import type { Schild } from '../schilder';
import type { Blocker, WeltTeil } from '../spec';
import type { ZeilenHaus } from './haeuser';
import { NEUE_TORE, VERSATZ, WEG_BREIT, WEGE, ZEILEN } from './plan';

export interface Rechteck {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

const um = (x: number, z: number, rx: number, rz = rx): Rechteck => ({ x0: x - rx, z0: z - rz, x1: x + rx, z1: z + rz });

/** Je Viertel ein freier Platz für Gemeinschaftsdinge; hier steht weder Grün noch ein zusätzliches Haus. */
export const PLAETZE: readonly Rechteck[] = [
  um(-70, 69, 11), // Gelehrtenhof
  um(-76, -20, 8), // Westfeld der Brettgasse
  um(-92, -78, 6), // Spielgärten
  um(86, -56, 8), // Kirchberg, Ostfuß
  um(86, 66, 7), // Abenteuerviertel
  um(-6, 52, 4), // Torviertel
  { x0: 40, z0: -81, x1: 72, z1: -67 }, // die Kuppe: Platz der Kirche
];

/** Gebautes (außer Flachem), Wege, Tore, Durchgänge und Wegweiser als Rechtecke. */
export function gesperrt(teile: readonly WeltTeil[], blocker: readonly Blocker[], haeuser: readonly ZeilenHaus[], schilder: readonly Schild[], maass?: (t: WeltTeil) => Rechteck & { hoch: number }): Rechteck[] {
  const out: Rechteck[] = [...blocker];
  if (maass) for (const t of teile) {
    const m = maass(t);
    if (m.hoch > 0.45) out.push(m);
  }
  for (const h of haeuser) out.push(um(h.cx, h.cz, h.w / 2, h.d / 2));
  for (const weg of WEGE) {
    for (let i = 1; i < weg.length; i += 1) {
      const [ax, az] = weg[i - 1]!;
      const [cx, cz] = weg[i]!;
      const h = WEG_BREIT / 2;
      out.push({ x0: Math.min(ax, cx) - h, z0: Math.min(az, cz) - h, x1: Math.max(ax, cx) + h, z1: Math.max(az, cz) + h });
    }
  }
  for (const t of NEUE_TORE) out.push(um(t.x, t.z, 9));
  for (const z of ZEILEN) {
    if (z.durch === undefined) continue;
    const s = z.seite ?? 1;
    const waagrecht = z.von[1] === z.bis[1];
    const quer = waagrecht ? z.von[1] : z.von[0];
    const [a, b] = [quer - s * 7, quer + s * (VERSATZ + 7)].sort((m, n) => m - n) as [number, number];
    out.push(waagrecht ? { x0: z.durch - 5, z0: a, x1: z.durch + 5, z1: b } : { x0: a, z0: z.durch - 5, x1: b, z1: z.durch + 5 });
  }
  for (const s of schilder) out.push(um(s.x, s.z, 1.5));
  return out;
}
