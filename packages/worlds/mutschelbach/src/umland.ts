import { HEX_W, STADT_R, WELT_R, type Blocker, type WeltTeil } from './spec';
import { hash2, seedNumber, valueNoise } from './rng';

/*
 * Umland aus Hexagon-Kacheln (Kenney Hexagon Kit) und Bäumen (Nature Kit): Wiesen, Felder, Wald, die Echaz, Hügel,
 * die Achalm und die Kette des Albtraufs. Die Kacheln sind Kulisse im Maßstab `HEX_W`; begehbar ist das Tal auf Höhe 0,
 * Hügel, Berge und Wasser sind für Figuren gesperrt (Hybrid-Entscheidung, #2101). Rein, ohne three und DOM.
 */

const HEX = 'hexagon-kit';
const TOWN = 'fantasy-town-kit';

/** Modellhöhe der Hexkacheln (aus dem Manifest, docs/spiele/mutschelbach-kenney-masse.md). */
const MODELL_H: Record<string, number> = {
  grass: 0.2,
  dirt: 0.2,
  water: 0.1,
  bridge: 0.54,
  'grass-hill': 0.8,
  'stone-hill': 0.64,
  'stone-mountain': 1.09,
};
/** Tiefe, die jede Kachel unter den Boden reicht, damit zwischen Kacheln keine Lücke zu sehen ist. */
const UNTER = 2;

/** Mittelpunkt des Achalm-Kegels (Südosten der Stadt) und Radius der Kachelringe. */
export const ACHALM = { x: 470, z: 640, ringe: 3 } as const;
/** Höhe der Achalm-Kuppe über dem Tal in Metern. */
export const ACHALM_TOP = 62;

/** Linie der Echaz südlich der Stadt (von Osten nach Westen). */
export const ECHAZ: readonly (readonly [number, number])[] = [
  [1500, 470],
  [900, 420],
  [500, 330],
  [200, 300],
  [-100, 270],
  [-500, 340],
  [-900, 260],
  [-1500, 330],
];

/** Mittellinie des Albtraufs: Bergkette im Süden, die die Welt abschließt. */
export function traufZ(x: number): number {
  return 1020 + 90 * Math.sin(x / 260) + 40 * Math.sin(x / 90);
}

function distToSegment(px: number, pz: number, a: readonly [number, number], b: readonly [number, number]): number {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - (a[0] + t * dx), pz - (a[1] + t * dz));
}

/** Abstand zur Echaz in Metern. */
export function echazDistance(x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i + 1 < ECHAZ.length; i += 1) best = Math.min(best, distToSegment(x, z, ECHAZ[i]!, ECHAZ[i + 1]!));
  return best;
}

export type Kachel = 'grass' | 'dirt' | 'water' | 'bridge' | 'grass-hill' | 'stone-hill' | 'stone-mountain';

/** Mittelpunkt der Hexkachel in Reihe `row`, Spalte `col` (spitze Kacheln: Reihenabstand 0,866·Breite). */
export function hexCenter(col: number, row: number): [number, number] {
  return [col * HEX_W + (row & 1 ? HEX_W / 2 : 0), row * HEX_W * 0.8660254];
}

/** Welche Kachel liegt bei Spalte/Reihe? Reine Funktion des Seeds, damit Tests und Darstellung dasselbe sehen. */
export function kachelAt(seed: number, x: number, z: number): { typ: Kachel; hoehe: number; wald: boolean } {
  const dAchalm = Math.hypot(x - ACHALM.x, z - ACHALM.z);
  const ring = dAchalm / HEX_W;
  if (ring < 1.1) return { typ: 'stone-mountain', hoehe: ACHALM_TOP, wald: false };
  if (ring < ACHALM.ringe) return { typ: 'stone-hill', hoehe: ACHALM_TOP * (1 - (ring - 1) / (ACHALM.ringe - 0.6)) * 0.6, wald: false };
  if (ring < ACHALM.ringe + 1.2) return { typ: 'grass-hill', hoehe: 16, wald: true };
  // Albtrauf: steile Berge südlich der Kette, Hügel davor.
  const t = traufZ(x);
  if (z > t + 30) return { typ: 'stone-mountain', hoehe: 34 + 26 * valueNoise(seed + 11, x, z, 140), wald: false };
  if (z > t - 90) return { typ: 'grass-hill', hoehe: 14 + 12 * valueNoise(seed + 12, x, z, 100), wald: true };
  const d = echazDistance(x, z);
  if (d < HEX_W * 0.55) {
    return Math.abs(x) < HEX_W * 0.6 ? { typ: 'bridge', hoehe: 0, wald: false } : { typ: 'water', hoehe: -0.5, wald: false };
  }
  const hill = valueNoise(seed + 21, x, z, 260);
  if (hill > 0.8 && Math.hypot(x, z) > STADT_R + 260) return { typ: 'grass-hill', hoehe: 10 + 14 * (hill - 0.8) * 5, wald: true };
  const feld = valueNoise(seed + 31, x, z, 180);
  if (feld > 0.55 && Math.hypot(x, z) < 520) return { typ: 'dirt', hoehe: 0, wald: false };
  return { typ: 'grass', hoehe: 0, wald: valueNoise(seed + 41, x, z, 150) > 0.58 };
}

/** Ist ein Punkt im begehbaren Tal (Wiese, Acker, Brücke), nicht auf Hügel, Berg oder Wasser? */
export function walkableTile(seed: number, x: number, z: number): boolean {
  const k = kachelAt(seed, x, z);
  return k.typ === 'grass' || k.typ === 'dirt' || k.typ === 'bridge';
}

export interface Umland {
  teile: WeltTeil[];
  blocker: Blocker[];
  baeume: number;
}

/** Baut alle Kacheln und Bäume innerhalb `WELT_R`. Die Stadtfläche bleibt frei. */
export function buildUmland(seedText: string, radius = WELT_R): Umland {
  const seed = seedNumber(seedText);
  const teile: WeltTeil[] = [];
  const blocker: Blocker[] = [];
  let baeume = 0;
  const rowMax = Math.ceil(radius / (HEX_W * 0.866)) + 1;
  const colMax = Math.ceil(radius / HEX_W) + 1;
  const frei = STADT_R + HEX_W * 0.9;
  for (let row = -rowMax; row <= rowMax; row += 1) {
    for (let col = -colMax; col <= colMax; col += 1) {
      const [x, z] = hexCenter(col, row);
      if (Math.hypot(x, z) > radius) continue;
      if (Math.abs(x) < frei && Math.abs(z) < frei) continue;
      const k = kachelAt(seed, x, z);
      const h = MODELL_H[k.typ]!;
      const flach = k.typ === 'grass' || k.typ === 'dirt' || k.typ === 'bridge';
      const top = flach ? 0 : k.hoehe;
      const sy = (top + UNTER) / h;
      teile.push({ kit: HEX, model: k.typ, pos: [x, -UNTER, z], scale: [HEX_W, sy, HEX_W], from: 'umland', solid: !flach });
      if (!flach) blocker.push({ x0: x - HEX_W / 2, z0: z - HEX_W / 2, x1: x + HEX_W / 2, z1: z + HEX_W / 2, from: k.typ });
      if (k.wald && Math.hypot(x, z) < 520) {
        const n = k.typ === 'grass' ? 7 : 4;
        for (let i = 0; i < n; i += 1) {
          const bx = x + (hash2(seed + 1, col * 31 + i, row) - 0.5) * HEX_W * 0.8;
          const bz = z + (hash2(seed + 2, col, row * 31 + i) - 0.5) * HEX_W * 0.7;
          const y = flach ? 0 : top;
          const hoch = hash2(seed + 3, col + i, row) > 0.45;
          const s = 2.6 + hash2(seed + 4, col, row + i) * 1.4;
          teile.push({
            kit: TOWN,
            model: hoch ? 'tree-high-round' : 'tree',
            pos: [bx, y, bz],
            rotY: ([0, 90, 180, 270] as const)[Math.floor(hash2(seed + 5, col + i, row - i) * 4)]!,
            scale: s,
            from: 'wald',
            solid: flach,
          });
          baeume += 1;
          if (flach) blocker.push({ x0: bx - 0.7, z0: bz - 0.7, x1: bx + 0.7, z1: bz + 0.7, from: 'baum' });
        }
      }
    }
  }
  return { teile, blocker, baeume };
}
