import { landschaftsAnteil } from '@brett-und-blatt/weltbau';
import { ALLE_BIOME } from './biome/index';
import { hash2 } from './rng';
import type { Relief } from './relief';
import { bodenAt, type Boden } from './umland';

/*
 * Gelände-Netz aus dem Relief: Kacheln von `KACHEL` Metern, je mit einer Gitterweite (`step`) für die Entfernungsstufe.
 * Jedes Dreieck hat eigene Eckpunkte und eine Farbe (Low-Poly mit sichtbaren Facetten, passend zu Kenney); am Kachelrand hängt ein
 * „Röckchen“ nach unten, damit Kacheln mit verschiedener Gitterweite ohne Naht aneinanderstoßen. Rein, ohne three.
 */

/** Kantenlänge einer Gelände-Kachel in Metern. */
export const KACHEL = 64;
/** Erlaubte Gitterweiten (Meter), fein nach grob; `KACHEL` muss durch sie teilbar sein. */
export const STUFEN = [1, 2, 4, 8, 16] as const;
export type Stufe = (typeof STUFEN)[number];

/** Stufen nach Entfernung (ohne das Meterraster der Feinarbeit). */
const GROBSTUFEN = [2, 4, 8, 16] as const;

/** Entfernungen (Meter), bis zu denen eine Stufe gilt. */
export const STUFEN_BIS: readonly number[] = [110, 260, 480, Infinity];

/** Entfernung, bis zu der bearbeitetes Gelände im Meterraster gezeichnet wird (Feinarbeit des Welt-Editors). */
export const FEIN_BIS = 70;

/** Stufe einer Kachel: nah an bearbeitetem Gelände Meterraster (Stufe 1), sonst nach Entfernung. */
export function kachelStufe(relief: Relief, cx: number, cz: number, entfernung: number): Stufe {
  if (entfernung < FEIN_BIS && relief.bearbeitet?.(cx * KACHEL, cz * KACHEL, (cx + 1) * KACHEL, (cz + 1) * KACHEL)) return 1;
  return stufeFuer(entfernung);
}

/** Welche Stufe gehört zu einer Entfernung? */
export function stufeFuer(entfernung: number): Stufe {
  const i = STUFEN_BIS.findIndex((bis) => entfernung < bis);
  return GROBSTUFEN[i < 0 ? GROBSTUFEN.length - 1 : i]!;
}

export interface KachelNetz {
  /** x, y, z je Eckpunkt, drei Eckpunkte je Dreieck. */
  positions: Float32Array;
  /** r, g, b (linear) je Eckpunkt. */
  colors: Float32Array;
  dreiecke: number;
}

const FARBEN: Record<Boden, readonly [number, number, number]> = {
  wiese: [0x7f, 0xc4, 0x6b],
  acker: [0xcf, 0xb0, 0x6a],
  sand: [0xd8, 0xc6, 0x90],
  fels: [0x90, 0x8c, 0x85],
  weg: [0xb9, 0x97, 0x66],
};

function linear(c: number): number {
  return (c / 255) ** 2.2;
}

/** Bodenfarbe mit der Tönung der Landschaften (#2256): Wiese, Acker und Fels, Wege und Sand bleiben. */
function grundFarbe(boden: Boden, x: number, z: number): readonly [number, number, number] {
  let f = FARBEN[boden];
  if (boden === 'weg' || boden === 'sand') return f;
  for (const { landschaft, boden: t } of ALLE_BIOME) {
    // Steile Wände bleiben Fels, wo die Landschaft das will (Nebelschlucht).
    if (boden === 'fels' && t.felsBleibt) continue;
    const a = landschaftsAnteil(landschaft, x, z) * t.staerke;
    const zu = boden === 'fels' && t.fels ? t.fels : t.farbe;
    if (a > 0) f = [f[0] + (zu[0] - f[0]) * a, f[1] + (zu[1] - f[1]) * a, f[2] + (zu[2] - f[2]) * a];
  }
  return f;
}

function farbe(boden: Boden, h: number, licht: number, grund: readonly [number, number, number] = FARBEN[boden]): [number, number, number] {
  const [r, g, b] = grund;
  // Höhere Wiese etwas heller und gelber; Fels oben heller.
  const hoch = Math.min(1, Math.max(0, h / 60));
  const mixR = boden === 'wiese' ? r + 30 * hoch : boden === 'fels' ? r + 30 * hoch : r;
  const mixG = boden === 'wiese' ? g + 5 * hoch : boden === 'fels' ? g + 30 * hoch : g;
  const mixB = boden === 'fels' ? b + 30 * hoch : b;
  return [linear(Math.min(255, mixR * licht)), linear(Math.min(255, mixG * licht)), linear(Math.min(255, mixB * licht))];
}

/** Baut das Netz der Kachel `(cx, cz)` mit Gitterweite `step`. */
export function baueKachel(relief: Relief, seed: number, cx: number, cz: number, step: Stufe): KachelNetz {
  const n = KACHEL / step;
  const x0 = cx * KACHEL;
  const z0 = cz * KACHEL;
  const w = n + 1;
  const hoehe = new Float32Array(w * w);
  for (let j = 0; j <= n; j += 1) for (let i = 0; i <= n; i += 1) hoehe[j * w + i] = relief.y(x0 + i * step, z0 + j * step);
  const dreiecke = 2 * n * n + 8 * n;
  const positions = new Float32Array(dreiecke * 9);
  const colors = new Float32Array(dreiecke * 9);
  const skirt = step * 0.9 + 0.6;
  let o = 0;
  const tri = (
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cxp: number, cy: number, czp: number,
    col: readonly [number, number, number],
  ): void => {
    positions.set([ax, ay, az, bx, by, bz, cxp, cy, czp], o * 9);
    for (let k = 0; k < 3; k += 1) colors.set(col, o * 9 + k * 3);
    o += 1;
  };
  const faceColor = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, cxp: number, cy: number, czp: number): [number, number, number] => {
    const ux = bx - ax;
    const uy = by - ay;
    const uz = bz - az;
    const vx = cxp - ax;
    const vy = cy - ay;
    const vz = czp - az;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    const steigung = Math.sqrt(Math.max(0, 1 - (ny / len) ** 2)) / Math.max(0.05, Math.abs(ny / len));
    const mx = (ax + bx + cxp) / 3;
    const mz = (az + bz + czp) / 3;
    const my = (ay + by + cy) / 3;
    const licht = 0.94 + 0.12 * hash2(seed + 61, Math.round(mx * 4), Math.round(mz * 4));
    // Vom Welt-Editor bemalter Boden behält seine Farbe.
    const bemalt = relief.boden?.(mx, mz);
    if (bemalt) return farbe(bemalt, my, licht);
    const art = bodenAt(seed, mx, mz, my, steigung);
    return farbe(art, my, licht, grundFarbe(art, mx, mz));
  };
  for (let j = 0; j < n; j += 1) {
    for (let i = 0; i < n; i += 1) {
      const xa = x0 + i * step;
      const xb = xa + step;
      const za = z0 + j * step;
      const zb = za + step;
      const h00 = hoehe[j * w + i]!;
      const h10 = hoehe[j * w + i + 1]!;
      const h01 = hoehe[(j + 1) * w + i]!;
      const h11 = hoehe[(j + 1) * w + i + 1]!;
      // Beide Dreiecke so gewunden, dass die Oberseite nach oben zeigt (gegen den Uhrzeigersinn von oben, y nach oben).
      tri(xa, h00, za, xa, h01, zb, xb, h10, za, faceColor(xa, h00, za, xa, h01, zb, xb, h10, za));
      tri(xb, h10, za, xa, h01, zb, xb, h11, zb, faceColor(xb, h10, za, xa, h01, zb, xb, h11, zb));
    }
  }
  // Röckchen an den vier Rändern: senkrechte Streifen, außen sichtbar von beiden Seiten (Material ist doppelseitig).
  const rand = (ax: number, ay: number, az: number, bx: number, by: number, bz: number): void => {
    const col = farbe('fels', ay, 0.9);
    tri(ax, ay, az, bx, by, bz, ax, ay - skirt, az, col);
    tri(bx, by, bz, bx, by - skirt, bz, ax, ay - skirt, az, col);
  };
  for (let i = 0; i < n; i += 1) {
    rand(x0 + i * step, hoehe[i]!, z0, x0 + (i + 1) * step, hoehe[i + 1]!, z0);
    rand(x0 + i * step, hoehe[n * w + i]!, z0 + KACHEL, x0 + (i + 1) * step, hoehe[n * w + i + 1]!, z0 + KACHEL);
    rand(x0, hoehe[i * w]!, z0 + i * step, x0, hoehe[(i + 1) * w]!, z0 + (i + 1) * step);
    rand(x0 + KACHEL, hoehe[i * w + n]!, z0 + i * step, x0 + KACHEL, hoehe[(i + 1) * w + n]!, z0 + (i + 1) * step);
  }
  return { positions, colors, dreiecke: o };
}
