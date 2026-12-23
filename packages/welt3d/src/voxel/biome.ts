import { GEN3_SHIFT } from './hoehlen';
import { VOXEL_WATER_LEVEL, terrainBaseHeight, terrainColumnHeight, voxelFbm2D, voxelHash2D, voxelNoise2D } from './chunks';

/*
 * Landschaften (Welten-Ausbau 3.F, #1847): Biome der Generator-Version 2. Zwei niederfrequente Rauschfelder (Wärme und
 * Feuchte) ergeben Anteile von Wiese, Wald, Wüste, Schneeland und Sumpf; an den Rändern mischen sie sich weich.
 * Erst ab `BIOME_START_RADIUS` Blöcken Abstand vom Ursprung, damit Startlichtung, Dorf und Spielplatz unverändert bleiben.
 * Rein und ohne three/DOM (`./light`). Nutzt Bindungen aus `chunks.ts` nur in Funktionen (zyklischer Import bleibt sicher).
 */

export type VoxelBiome = 'wiese' | 'wald' | 'wueste' | 'schnee' | 'sumpf';
export const VOXEL_BIOMES: readonly VoxelBiome[] = ['wiese', 'wald', 'wueste', 'schnee', 'sumpf'];

/** Anzeigenamen der Biome (Kopfzeile, Tests). */
export const VOXEL_BIOME_NAMES: Readonly<Record<VoxelBiome, string>> = {
  wiese: 'Wiese',
  wald: 'Wald',
  wueste: 'Wüste',
  schnee: 'Schneeland',
  sumpf: 'Sumpf',
};

/**
 * Generator-Version einer Welt: 1 = ein Geländetyp (bis #1846, bleibt unverändert), 2 = Biome und Strukturen (3.F).
 * 3 = Version 2 eine Chunk-Lage höher, darunter tiefe Höhlen (`hoehlen.ts`, #2230). Gespeicherte Welten ohne Angabe sind Version 1.
 */
export type VoxelGeneratorVersion = 1 | 2 | 3;
export const VOXEL_GENERATOR_LATEST: VoxelGeneratorVersion = 3;

export function isVoxelGeneratorVersion(v: unknown): v is VoxelGeneratorVersion {
  return v === 1 || v === 2 || v === 3;
}

/** Bis zu diesem Abstand vom Ursprung (Blöcke) bleibt alles Wiese wie in Version 1. */
export const BIOME_START_RADIUS = 48;
/** Über so viele Blöcke wächst das Biom aus der Wiese heraus (weicher Übergang hinter dem Startbereich). */
export const BIOME_BLEND_WIDTH = 40;
/** Größte Geländehöhe der Version 2 (Welt 32 Blöcke hoch, Platz für Tannen darüber). */
export const GEN2_MAX_HEIGHT = 26;

/** Wärme und Feuchte ändern sich langsam: etwa alle 150 Blöcke ein neues Biom. */
const CLIMATE_SCALE = 1 / 150;

export type BiomeMix = Record<VoxelBiome, number>;

const smooth = (x: number, a: number, b: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Klima wird auf einem Gitter aus 16 Blöcken gerechnet und dazwischen gleitend verbunden (spart Rauschen je Spalte). */
const CLIMATE_STEP = 16;
let climateSeed: number | null = null;
const climateCache = new Map<number, readonly [number, number]>();

function climateLattice(ix: number, iz: number, seedHash: number): readonly [number, number] {
  if (climateSeed !== seedHash) {
    climateSeed = seedHash;
    climateCache.clear();
  }
  const key = (ix + 4096) * 8192 + (iz + 4096);
  const have = climateCache.get(key);
  if (have) return have;
  const x = ix * CLIMATE_STEP * CLIMATE_SCALE;
  const z = iz * CLIMATE_STEP * CLIMATE_SCALE;
  const v = [voxelFbm2D(x, z, seedHash ^ 0x6b10e, 2), voxelFbm2D(x + 31.7, z - 17.3, seedHash ^ 0x3e7a1, 2)] as const;
  if (climateCache.size >= 16384) climateCache.clear();
  climateCache.set(key, v);
  return v;
}

/** Wärme und Feuchte in `[0, 1]` an einer Spalte. */
export function climateAt(wx: number, wz: number, seedHash: number): { heat: number; wet: number } {
  const gx = wx / CLIMATE_STEP;
  const gz = wz / CLIMATE_STEP;
  const ix = Math.floor(gx);
  const iz = Math.floor(gz);
  const tx = gx - ix;
  const tz = gz - iz;
  const a = climateLattice(ix, iz, seedHash);
  const b = climateLattice(ix + 1, iz, seedHash);
  const c = climateLattice(ix, iz + 1, seedHash);
  const d = climateLattice(ix + 1, iz + 1, seedHash);
  const mix = (k: 0 | 1) => (a[k] * (1 - tx) + b[k] * tx) * (1 - tz) + (c[k] * (1 - tx) + d[k] * tx) * tz;
  return { heat: mix(0), wet: mix(1) };
}

/** Anteil des Bioms gegenüber der Wiese (0 im Startbereich, 1 ab `BIOME_START_RADIUS + BIOME_BLEND_WIDTH`). */
export function biomeStrength(wx: number, wz: number): number {
  return smooth(Math.hypot(wx, wz), BIOME_START_RADIUS, BIOME_START_RADIUS + BIOME_BLEND_WIDTH);
}

/** Anteile aller Biome an einer Spalte (Summe 1); im Startbereich reine Wiese. */
export function biomeMixAt(wx: number, wz: number, seedHash: number, out: BiomeMix = { wiese: 1, wald: 0, wueste: 0, schnee: 0, sumpf: 0 }): BiomeMix {
  const strength = biomeStrength(wx, wz);
  if (strength <= 0) {
    out.wiese = 1;
    out.wald = out.wueste = out.schnee = out.sumpf = 0;
    return out;
  }
  const { heat, wet } = climateAt(wx, wz, seedHash);
  const hot = smooth(heat, 0.56, 0.64);
  const cold = 1 - smooth(heat, 0.33, 0.41);
  const soaked = smooth(wet, 0.58, 0.66);
  const dry = 1 - smooth(wet, 0.45, 0.53);
  const lush = smooth(wet, 0.42, 0.5);
  const wueste = hot * dry;
  const schnee = cold;
  const sumpf = soaked * (1 - cold) * (1 - wueste);
  const wald = lush * (1 - soaked) * (1 - cold) * (1 - wueste);
  const sum = wueste + schnee + sumpf + wald;
  const wiese = Math.max(0, 1 - sum);
  const total = sum + wiese;
  out.wueste = (wueste / total) * strength;
  out.schnee = (schnee / total) * strength;
  out.sumpf = (sumpf / total) * strength;
  out.wald = (wald / total) * strength;
  out.wiese = 1 - out.wueste - out.schnee - out.sumpf - out.wald;
  return out;
}

/** Vorherrschendes Biom an einer Spalte (größter Anteil). */
export function biomeAt(wx: number, wz: number, seedHash: number): VoxelBiome {
  return dominantBiome(biomeMixAt(wx, wz, seedHash));
}

export function dominantBiome(mix: BiomeMix): VoxelBiome {
  let best: VoxelBiome = 'wiese';
  let bestW = -1;
  for (const b of VOXEL_BIOMES) {
    if (mix[b] > bestW) {
      bestW = mix[b];
      best = b;
    }
  }
  return best;
}

/**
 * Biom der Oberfläche einer Spalte: in Mischzonen nach den Anteilen gestreut (fester Hash je Spalte), damit Sand, Moos
 * und Schnee ineinander ausfransen statt an einer Linie zu wechseln.
 */
export function surfaceBiome(mix: BiomeMix, wx: number, wz: number, seedHash: number): VoxelBiome {
  if (mix.wiese >= 1) return 'wiese';
  let r = voxelHash2D(wx, wz, seedHash ^ 0x5eed5);
  for (const b of VOXEL_BIOMES) {
    r -= mix[b];
    if (r < 0) return b;
  }
  return dominantBiome(mix);
}

/** Höhen je Biom aus der Grundhöhe (ungerundet). */
function biomeHeights(wx: number, wz: number, seedHash: number, base: number, mix: BiomeMix): number {
  let h = mix.wiese * base;
  if (mix.wald > 0) h += mix.wald * (base + 1);
  if (mix.wueste > 0) {
    // Wüste: flach mit sanften Dünen, kaum Seen
    const dune = voxelNoise2D(wx * 0.07, wz * 0.045, seedHash ^ 0xd00e);
    h += mix.wueste * (9 + (base - 9) * 0.3 + dune * 2.6);
  }
  if (mix.schnee > 0) {
    // Schneeland: hügelig bis bergig
    const hills = voxelFbm2D(wx * 0.028, wz * 0.028, seedHash ^ 0x5ee1, 2);
    h += mix.schnee * (base + 2 + hills * 12);
  }
  if (mix.sumpf > 0) {
    // Sumpf: flach um den Wasserspiegel, Tümpel dazwischen
    const puddle = voxelNoise2D(wx * 0.16, wz * 0.16, seedHash ^ 0x50f);
    h += mix.sumpf * (6.6 + (base - 8) * 0.18 + puddle * 1.9);
  }
  return h;
}

/** Spalte der Version 2: Höhe, vorherrschendes Biom und Biom der Oberfläche. */
export interface Gen2Column {
  height: number;
  biome: VoxelBiome;
  surface: VoxelBiome;
  mix: BiomeMix;
}

/**
 * Oberflächenhöhe der Version 2. Im Startbereich (bis `BIOME_START_RADIUS`) genau die Höhe der Version 1, dahinter
 * mit Biom-Faktoren (Wüste flach, Schnee hügelig, Sumpf um den Wasserspiegel).
 */
export function terrainColumnHeightGen2(wx: number, wz: number, seedHash: number, mix?: BiomeMix): number {
  const m = mix ?? biomeMixAt(wx, wz, seedHash);
  if (m.wiese >= 1) return terrainColumnHeight(wx, wz, seedHash);
  const h = biomeHeights(wx, wz, seedHash, terrainBaseHeight(wx, wz, seedHash), m);
  return Math.max(2, Math.min(GEN2_MAX_HEIGHT, Math.round(h)));
}

/** Alles, was der Generator je Spalte braucht, in einem Durchgang (füllt `out`). */
export function gen2Column(wx: number, wz: number, seedHash: number, out: Gen2Column = { height: 0, biome: 'wiese', surface: 'wiese', mix: { wiese: 1, wald: 0, wueste: 0, schnee: 0, sumpf: 0 } }): Gen2Column {
  biomeMixAt(wx, wz, seedHash, out.mix);
  out.height = terrainColumnHeightGen2(wx, wz, seedHash, out.mix);
  out.biome = dominantBiome(out.mix);
  out.surface = surfaceBiome(out.mix, wx, wz, seedHash);
  return out;
}

/** Um so viele Blöcke liegt das ganze Gelände höher als in den Versionen 1 und 2 (Wasserspiegel, Dorf, Bäume, Fundorte). */
export const terrainShift = (gen: VoxelGeneratorVersion): number => (gen === 3 ? GEN3_SHIFT : 0);

/** Höhe des Wasserspiegels in der gewünschten Generator-Version. */
export const waterLevelFor = (gen: VoxelGeneratorVersion): number => VOXEL_WATER_LEVEL + terrainShift(gen);

/** Höhe der Spalte in der gewünschten Generator-Version. */
export function terrainHeightFor(gen: VoxelGeneratorVersion, wx: number, wz: number, seedHash: number): number {
  return gen >= 2 ? terrainColumnHeightGen2(wx, wz, seedHash) + terrainShift(gen) : terrainColumnHeight(wx, wz, seedHash);
}
