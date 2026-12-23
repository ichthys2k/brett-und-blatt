import { kenneyModelBox, type KenneyPlacement, type KenneyRotY } from '@brett-und-blatt/kenney3d/light';
import {
  BLOCK_AIR,
  BLOCK_GRASS,
  BLOCK_MOOS,
  BLOCK_SAND,
  BLOCK_SNOW,
  BLOCK_WOOD,
  CHUNK_SIZE,
  HIDE_PLANT,
  chunkIndex,
  waterLevelFor,
  generateVoxelChunk,
  hashVoxelSeed,
  terrainForSeed,
  terrainHeightFor,
  voxelGeneratedTrees,
  type ChunkCoord,
  type VoxelBiome,
  type VoxelGeneratorVersion,
  type VoxelGeneratedTree,
  type VoxelDeltaTuple,
  type VoxelHideBox,
  type VoxelWorldBounds,
} from '@brett-und-blatt/welt3d/light';

/*
 * Klötzchenland im Kenney-Stil (K6 #1851): Ein zuschaltbarer Stil (Standard aus, die Stilbibel nennt die Klötzchen für diese
 * Welt richtig), der das erzeugte Gelände mit Kenney-Modellen (CC0) zeichnet: Bäume statt der Voxelbäume und, nur als Optik,
 * Blumen, Büsche, Pilze und Felsen auf dem Boden. Die Voxel bleiben Boden, Kollision, Bauen und Speicherstand; die Voxelbäume
 * werden nur beim Vernetzen weggelassen (`VoxelHideBox` mit `HIDE_PLANT`, nur Holz und Laub) und bleiben in den Chunks. Was die
 * Spielerin anfasst, zeigt sich wieder in Klötzchen: Jede Änderung an Stamm, Krone oder Boden unter einem Stück lässt genau
 * dieses Stück fallen (`noteChange`), die Voxel darunter erscheinen wieder. Rein, ohne three und DOM.
 *
 * Nicht erfasst (bleiben Voxel): Dorf, Spielplatz, Strukturen, Kakteen, Wasser, Wege, alles, was die Spielerin baut.
 */

/** Schalter: `?kenneyklotz=1` in der Adresse (oder im Hash) bzw. gespeichert `1` unter diesem Schlüssel; Standard aus. */
export const KLOTZ_STIL_SWITCH_KEY = 'brett-und-blatt:kenneyklotz';

export function klotzStilEnabled(loc: { search: string; hash: string } | undefined, stored?: string | null): boolean {
  const pick = (s: string): string | null => {
    const i = s.indexOf('?');
    return i < 0 ? null : new URLSearchParams(s.slice(i)).get('kenneyklotz');
  };
  const v = (loc ? (pick(loc.search) ?? pick(loc.hash)) : null) ?? stored ?? null;
  return v === '1' || v === 'an';
}

export type KlotzArt = 'laub' | 'tanne' | 'schneetanne' | 'blume' | 'busch' | 'pilz' | 'fels' | 'kiesel';

interface Modell {
  kit: string;
  model: string;
  /** Gewünschte Höhe in Metern (bei Bäumen so hoch wie der Voxelbaum, sonst Zierhöhe). */
  hoehe: number;
}

const TOWN = 'fantasy-town-kit';
const PLATFORMER = 'platformer-kit';

/**
 * Tabelle: Art → Modelle (eines wählt der Zufall der Stelle aus). `hoehe` ist die Höhe in der Welt; der Maßstab ergibt sich aus
 * der Modellbox im Manifest. Voxel-Laubbaum: Stamm 3 + Krone 3 = 6 m; Voxel-Tanne: 7 m.
 */
export const KLOTZ_MODELLE: Readonly<Record<KlotzArt, readonly Modell[]>> = {
  laub: [
    { kit: TOWN, model: 'tree-high-round', hoehe: 6.2 },
    { kit: TOWN, model: 'tree', hoehe: 5.6 },
    { kit: TOWN, model: 'tree-high', hoehe: 6.4 },
    { kit: TOWN, model: 'tree-crooked', hoehe: 5.6 },
  ],
  tanne: [
    { kit: PLATFORMER, model: 'tree-pine', hoehe: 7 },
    { kit: PLATFORMER, model: 'tree-pine-small', hoehe: 5.6 },
  ],
  schneetanne: [
    { kit: PLATFORMER, model: 'tree-pine-snow', hoehe: 7 },
    { kit: PLATFORMER, model: 'tree-pine-snow-small', hoehe: 5.6 },
  ],
  blume: [
    { kit: PLATFORMER, model: 'flowers', hoehe: 0.45 },
    { kit: PLATFORMER, model: 'flowers-tall', hoehe: 0.9 },
  ],
  busch: [
    { kit: PLATFORMER, model: 'plant', hoehe: 0.8 },
    { kit: PLATFORMER, model: 'grass', hoehe: 0.8 },
  ],
  pilz: [{ kit: PLATFORMER, model: 'mushrooms', hoehe: 0.7 }],
  fels: [
    { kit: TOWN, model: 'rock-large', hoehe: 1.4 },
    { kit: TOWN, model: 'rock-wide', hoehe: 1.1 },
    { kit: TOWN, model: 'rock-small', hoehe: 0.9 },
  ],
  kiesel: [
    { kit: PLATFORMER, model: 'rocks', hoehe: 0.6 },
    { kit: PLATFORMER, model: 'stones', hoehe: 0.2 },
  ],
};

/** Welche Bodenfläche (oberster Block) welche Zierarten trägt, mit Wahrscheinlichkeiten je Zelle (Summe klein: Dekor ist spärlich). */
const BODEN_ZIER: ReadonlyMap<number, readonly (readonly [KlotzArt, number])[]> = new Map([
  [BLOCK_GRASS, [['blume', 0.02], ['busch', 0.012], ['fels', 0.003], ['kiesel', 0.004]]],
  [BLOCK_MOOS, [['pilz', 0.025], ['busch', 0.012], ['fels', 0.003]]],
  [BLOCK_SAND, [['kiesel', 0.01], ['fels', 0.004]]],
  [BLOCK_SNOW, [['kiesel', 0.01], ['fels', 0.005]]],
]);

/** Ein gesetztes Stück Gelände-Dekor. */
export interface KlotzStueck {
  /** Eindeutig je Stelle (`x,z`). */
  key: string;
  art: KlotzArt;
  placements: KenneyPlacement[];
  /** Kästen, in denen Voxel (nur Holz und Laub) unsichtbar werden; leer bei Zierdekor. */
  hide: VoxelHideBox[];
  /** Block-Kasten `[x0,y0,z0,x1,y1,z1]`, dessen Änderung das Stück fallen lässt. */
  fuss: readonly [number, number, number, number, number, number];
}

/** Stabiler Wurf 0 … 1 je Stelle und Salz. */
function wurf(x: number, z: number, hash: number, salt: number): number {
  let h = (Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(hash ^ salt, 2246822519)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}

const round3 = (v: number) => Math.round(v * 1000) / 1000;

function platziere(m: Modell, x: number, y: number, z: number, rot: KenneyRotY, mass = 1): KenneyPlacement {
  const box = kenneyModelBox(m);
  const s = (m.hoehe * mass) / Math.max(0.01, box.max[1]);
  return { kit: m.kit, model: m.model, pos: [round3(x), round3(y), round3(z)], rotY: rot, scale: round3(s) };
}

const ROTS: readonly KenneyRotY[] = [0, 90, 180, 270];

function baumArt(t: VoxelGeneratedTree): KlotzArt {
  if (!t.tanne) return 'laub';
  return t.biome === 'schnee' ? 'schneetanne' : 'tanne';
}

/** Zeichnet einen Generatorbaum: Kenney-Modell über dem Stamm, ein Kasten für die Voxel von Stamm und Krone. */
export function baumStueck(t: VoxelGeneratedTree, hash: number): KlotzStueck {
  const art = baumArt(t);
  const liste = KLOTZ_MODELLE[art];
  const m = liste[Math.floor(wurf(t.x, t.z, hash, 0x71) * liste.length)]!;
  const rot = ROTS[Math.floor(wurf(t.x, t.z, hash, 0x72) * 4)]!;
  const mass = 0.94 + wurf(t.x, t.z, hash, 0x73) * 0.14;
  const oben = t.tanne ? t.ground + 6 : t.ground + 5;
  const box: [number, number, number, number, number, number] = [t.x - 1, t.ground + 1, t.z - 1, t.x + 1, oben, t.z + 1];
  return {
    key: `${t.x},${t.z}`,
    art,
    placements: [platziere(m, t.x + 0.5, t.ground + 1, t.z + 0.5, rot, mass)],
    hide: [[...box, HIDE_PLANT]],
    fuss: box,
  };
}

/** Vorhandene, nicht abgebaute Chunks der Welt, wie sie der Generator zuerst erzeugt (ohne Änderungen der Spielerin). */
const PRISTINE_MAX = 64;

export class GelaendeDekor {
  readonly seed: string;
  readonly gen: VoxelGeneratorVersion;
  readonly bounds: VoxelWorldBounds;
  private readonly hash: number;
  private readonly fallen = new Set<string>();
  /** Stück je Stelle (`null` = dort steht nichts oder es passt nicht zum erzeugten Boden). */
  private readonly stuecke = new Map<string, KlotzStueck | null>();
  private readonly pristine = new Map<string, Uint8Array>();

  constructor(seed: string, gen: VoxelGeneratorVersion, bounds: VoxelWorldBounds, deltas: readonly VoxelDeltaTuple[] = []) {
    this.seed = seed;
    this.gen = gen;
    this.bounds = bounds;
    this.hash = hashVoxelSeed(seed);
    this.reset(deltas);
  }

  /** Beginnt mit einem neuen Stand der Änderungen (Zurücksetzen, Laden): alles, was angefasst wurde, ist gefallen. */
  reset(deltas: readonly VoxelDeltaTuple[] = []): void {
    this.fallen.clear();
    this.noteDeltas(deltas);
  }

  /** Ob Gelände-Dekor in dieser Welt überhaupt möglich ist (feste Karten wie das Dorf haben es nicht). */
  get available(): boolean {
    return !terrainForSeed(this.seed);
  }

  /** Block des unveränderten Geländes. */
  private blockAt(wx: number, wy: number, wz: number): number {
    const cx = Math.floor(wx / CHUNK_SIZE);
    const cy = Math.floor(wy / CHUNK_SIZE);
    const cz = Math.floor(wz / CHUNK_SIZE);
    const key = `${cx},${cy},${cz}`;
    let blocks = this.pristine.get(key);
    if (!blocks) {
      blocks = generateVoxelChunk([cx, cy, cz], this.seed, this.bounds, { gen: this.gen }).blocks;
      if (this.pristine.size >= PRISTINE_MAX) this.pristine.delete(this.pristine.keys().next().value as string);
      this.pristine.set(key, blocks);
    }
    return blocks[chunkIndex(wx - cx * CHUNK_SIZE, wy - cy * CHUNK_SIZE, wz - cz * CHUNK_SIZE)]!;
  }

  private baum(t: VoxelGeneratedTree): KlotzStueck | null {
    // Nur, wenn der Stamm im erzeugten Chunk wirklich steht (Dorf, Spielplatz oder Bauten können ihn überbaut haben).
    for (let dy = 1; dy <= 3; dy += 1) if (this.blockAt(t.x, t.ground + dy, t.z) !== BLOCK_WOOD) return null;
    return baumStueck(t, this.hash);
  }

  private zier(x: number, z: number, nahBaum: (x: number, z: number) => boolean): KlotzStueck | null {
    if (nahBaum(x, z)) return null;
    const g = terrainHeightFor(this.gen, x, z, this.hash);
    if (g <= waterLevelFor(this.gen) + 1) return null;
    const boden = this.blockAt(x, g, z);
    const arten = BODEN_ZIER.get(boden);
    if (!arten) return null;
    if (this.blockAt(x, g + 1, z) !== BLOCK_AIR) return null;
    let r = wurf(x, z, this.hash, 0x2f);
    let art: KlotzArt | null = null;
    for (const [a, p] of arten) {
      if (r < p) {
        art = a;
        break;
      }
      r -= p;
    }
    if (!art) return null;
    const liste = KLOTZ_MODELLE[art];
    const m = liste[Math.floor(wurf(x, z, this.hash, 0x30) * liste.length)]!;
    const rot = ROTS[Math.floor(wurf(x, z, this.hash, 0x31) * 4)]!;
    const mass = 0.85 + wurf(x, z, this.hash, 0x32) * 0.3;
    const px = x + 0.2 + wurf(x, z, this.hash, 0x33) * 0.6;
    const pz = z + 0.2 + wurf(x, z, this.hash, 0x34) * 0.6;
    return {
      key: `${x},${z}`,
      art,
      placements: [platziere(m, px, g + 1, pz, rot, mass)],
      hide: [],
      fuss: [x, g, z, x, g + 1, z],
    };
  }

  /** Alle Stücke in `[x0..x1] × [z0..z1]` (Blöcke), ohne gefallene. */
  stueckeIn(x0: number, z0: number, x1: number, z1: number): KlotzStueck[] {
    if (!this.available) return [];
    const out: KlotzStueck[] = [];
    const baeume = new Map(voxelGeneratedTrees(this.seed, this.gen, this.bounds, x0 - 4, z0 - 4, x1 + 4, z1 + 4).map((t) => [`${t.x},${t.z}`, t]));
    // Zierdekor hält Abstand zu Baumstellen (Gitter x mod 4 = 1, z mod 4 = 2, auch wo gerade kein Baum steht).
    const nahBaum = (x: number, z: number): boolean => {
      const dx = (((x - 1) % 4) + 4) % 4;
      const dz = (((z - 2) % 4) + 4) % 4;
      return (dx <= 1 || dx === 3) && (dz <= 1 || dz === 3);
    };
    for (const t of baeume.values()) {
      if (t.x < x0 || t.x > x1 || t.z < z0 || t.z > z1) continue;
      const key = `${t.x},${t.z}`;
      if (this.fallen.has(key)) continue;
      let s = this.stuecke.get(key);
      if (s === undefined) {
        s = this.baum(t);
        this.stuecke.set(key, s);
      }
      if (s) out.push(s);
    }
    for (let z = z0; z <= z1; z += 1) {
      for (let x = x0; x <= x1; x += 1) {
        // Schneller Vorabwurf: die meisten Zellen tragen nichts.
        if (wurf(x, z, this.hash, 0x2f) >= 0.05) continue;
        const key = `${x},${z}`;
        if (this.fallen.has(key) || baeume.has(key)) continue;
        let s = this.stuecke.get(key);
        if (s === undefined) {
          s = this.zier(x, z, nahBaum);
          this.stuecke.set(key, s);
        }
        if (s) out.push(s);
      }
    }
    return out;
  }

  /** Kenney-Platzierungen aller Stücke in einem Rechteck von Chunk-Spalten `[cx0..cx1] × [cz0..cz1]`. */
  placementsIn(cx0: number, cz0: number, cx1: number, cz1: number): KenneyPlacement[] {
    const out: KenneyPlacement[] = [];
    for (const s of this.stueckeIn(cx0 * CHUNK_SIZE, cz0 * CHUNK_SIZE, (cx1 + 1) * CHUNK_SIZE - 1, (cz1 + 1) * CHUNK_SIZE - 1)) out.push(...s.placements);
    return out;
  }

  /** Kästen für den Vernetzer eines Chunks: Bäume bis in die Nachbar-Chunks (Kronen und Licht reichen hinüber). */
  hideNear(coord: ChunkCoord): VoxelHideBox[] {
    if (!this.available) return [];
    const bx = coord[0] * CHUNK_SIZE;
    const bz = coord[2] * CHUNK_SIZE;
    const out: VoxelHideBox[] = [];
    for (const t of voxelGeneratedTrees(this.seed, this.gen, this.bounds, bx - CHUNK_SIZE - 1, bz - CHUNK_SIZE - 1, bx + 2 * CHUNK_SIZE, bz + 2 * CHUNK_SIZE)) {
      const key = `${t.x},${t.z}`;
      if (this.fallen.has(key)) continue;
      let s = this.stuecke.get(key);
      if (s === undefined) {
        s = this.baum(t);
        this.stuecke.set(key, s);
      }
      if (s) out.push(...s.hide);
    }
    return out;
  }

  /**
   * Meldet geänderte Blöcke (Weltstellen). Ein Stück, dessen Fuß betroffen ist, fällt (bleibt gefallen, bis `reset`).
   * Liefert die Chunk-Koordinaten, die neu vernetzt werden müssen (leer, wenn nichts fiel).
   */
  noteChanges(punkte: readonly (readonly [number, number, number])[]): ChunkCoord[] {
    if (!this.available || punkte.length === 0) return [];
    const neu = new Map<string, ChunkCoord>();
    for (const [x, y, z] of punkte) {
      for (const s of this.stueckeIn(x - 2, z - 2, x + 2, z + 2)) {
        const f = s.fuss;
        if (x < f[0] || x > f[3] || y < f[1] || y > f[4] || z < f[2] || z > f[5]) continue;
        this.fallen.add(s.key);
        for (const b of s.hide) {
          for (let cz = Math.floor(b[2] / CHUNK_SIZE); cz <= Math.floor(b[5] / CHUNK_SIZE); cz += 1)
            for (let cy = Math.floor(b[1] / CHUNK_SIZE); cy <= Math.floor(b[4] / CHUNK_SIZE); cy += 1)
              for (let cx = Math.floor(b[0] / CHUNK_SIZE); cx <= Math.floor(b[3] / CHUNK_SIZE); cx += 1) neu.set(`${cx},${cy},${cz}`, [cx, cy, cz]);
        }
      }
    }
    return [...neu.values()];
  }

  /** Wie `noteChanges`, mit Änderungen im Speicherformat `[cx, cy, cz, Index, …]`. */
  noteDeltas(deltas: readonly VoxelDeltaTuple[]): ChunkCoord[] {
    return this.noteChanges(
      deltas.map((d) => [d[0]! * CHUNK_SIZE + (d[3]! & 15), d[1]! * CHUNK_SIZE + ((d[3]! >> 8) & 15), d[2]! * CHUNK_SIZE + ((d[3]! >> 4) & 15)] as const),
    );
  }

  /** Ob das Stück an dieser Stelle gefallen ist (für Tests und Anzeigen). */
  isFallen(key: string): boolean {
    return this.fallen.has(key);
  }
}

/** Biome, in denen der Stil Bäume zeichnet (für die Schauseite und Tests). */
export const KLOTZ_BAUM_BIOME: readonly VoxelBiome[] = ['wiese', 'wald', 'schnee', 'sumpf'];
