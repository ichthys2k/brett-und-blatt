import type { KenneyPlacement, KenneyRotY } from '@brett-und-blatt/kenney3d/light';
import type { Land } from '../land';

/* Feste Landschaft als Kenney-Teile (CC0), damit Wald, Fels und Brücken zu den übrigen Welten passen. */

const NATURE = 'nature-kit';
const TREES: Readonly<Record<Land['theme'], readonly string[]>> = {
  wiese: ['tree_fat', 'tree_oak', 'tree_default', 'tree_detailed', 'tree_pineRoundA'],
  herbst: ['tree_pineRoundA', 'tree_pineTallA', 'tree_oak', 'tree_tall', 'tree_pineTallB'],
  strand: ['tree_default', 'tree_fat', 'tree_oak'],
};
const ROCKS = ['rock_tallA', 'rock_largeC', 'rock_tallC', 'rock_largeE', 'rock_largeA'];
const FLOWERS = ['flower_purpleA', 'flower_redC', 'flower_yellowB', 'flower_redA', 'flower_yellowA'];

/** Feste Streuung aus dem Ort, damit alle Geräte dieselbe Landschaft sehen. */
const mix = (x: number, z: number, i: number): number => {
  const v = Math.sin(x * 12.9898 + z * 78.233 + i * 37.719) * 43758.5453;
  return v - Math.floor(v);
};
const turn = (r: number): KenneyRotY => ((((Math.round((r * 180) / Math.PI / 90) % 4) + 4) % 4) * 90) as KenneyRotY;
const pick = <T,>(list: readonly T[], r: number): T => list[Math.min(list.length - 1, Math.floor(r * list.length))]!;

export function sceneryOf(land: Land): KenneyPlacement[] {
  const out: KenneyPlacement[] = [];
  const put = (kit: string, model: string, x: number, z: number, scale: KenneyPlacement['scale'], rotY: KenneyRotY = 0, y = 0) => out.push({ kit, model, pos: [x, y, z], rotY, ...(scale !== undefined ? { scale } : {}) });
  for (const s of land.scenery) {
    switch (s.what) {
      case 'baumgruppe': {
        const n = Math.max(3, Math.round(s.size * s.size * 1.15));
        for (let i = 0; i < n; i += 1) {
          const a = i * 2.39996 + s.rot;
          const d = Math.max(0, s.size - 0.35) * Math.sqrt((i + 0.4) / n);
          const x = s.x + Math.cos(a) * d;
          const z = s.z + Math.sin(a) * d;
          const r = mix(x, z, i);
          if (land.theme === 'strand' && i % 3 === 0) put('pirate-kit', 'palm-bend', x, z, 0.62 + r * 0.2, turn(r * 6));
          else put(NATURE, pick(TREES[land.theme], mix(z, x, i)), x, z, 1.65 + r * 0.75, turn(r * 6));
        }
        break;
      }
      case 'fels': {
        const n = Math.max(1, Math.round(s.size * 2.2));
        for (let i = 0; i < n; i += 1) {
          const a = i * 2.39996 + s.rot;
          const d = i === 0 ? 0 : s.size * 0.62;
          const x = s.x + Math.cos(a) * d;
          const z = s.z + Math.sin(a) * d;
          const r = mix(x, z, i);
          put(NATURE, pick(ROCKS, r), x, z, (i === 0 ? 1.7 : 1.15) * Math.max(0.75, s.size * 0.85), turn(r * 6));
        }
        break;
      }
      case 'busch':
        put(NATURE, mix(s.x, s.z, 1) > 0.5 ? 'plant_bush' : 'plant_bushLarge', s.x, s.z, 1.9 * s.size, turn(s.rot));
        break;
      case 'blumen':
        for (let i = 0; i < 3; i += 1) put(NATURE, pick(FLOWERS, mix(s.x, s.z, i)), s.x + Math.cos(s.rot + i * 2.1) * 0.35, s.z + Math.sin(s.rot + i * 2.1) * 0.35, 1.7 * s.size, turn(s.rot + i));
        break;
      case 'zaun':
        put(NATURE, 'fence_simple', s.x, s.z, 1.5, turn(s.rot));
        break;
      case 'bruecke':
      case 'steg': {
        const rotY = turn(s.rot);
        // Schräge Übergänge bleiben ein Weg durchs Wasser: Kenney-Teile stehen nur im rechten Winkel.
        if (Math.abs(Math.sin(2 * s.rot)) > 0.35) break;
        const along = rotY === 90 || rotY === 270;
        const n = Math.max(1, Math.round(s.size / 1.6));
        const step = s.size / n;
        for (let i = 0; i < n; i += 1) {
          const t = (i + 0.5) * step - s.size / 2;
          put(NATURE, 'bridge_wood', s.x + (along ? t : 0), s.z + (along ? 0 : t), [s.what === 'steg' ? 1.8 : 3, 0.7, step], rotY, -0.12);
        }
        break;
      }
    }
  }
  return out;
}
