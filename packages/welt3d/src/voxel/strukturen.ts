import {
  BLOCK_AIR,
  BLOCK_COBBLE,
  BLOCK_DIRT,
  BLOCK_GLASS,
  BLOCK_GLUEHPILZ,
  BLOCK_HALBSTUFE_PLANKEN,
  BLOCK_KISTE,
  BLOCK_LANTERN,
  BLOCK_LEITER,
  BLOCK_LEUCHTSTEIN,
  BLOCK_MOOS,
  BLOCK_PLANKS,
  BLOCK_STONE,
  BLOCK_WOOD,
  BLOCK_ZAUN_HOLZ,
  VOXEL_GEN_MAX_Y,
  VOXEL_WATER_LEVEL,
  chunkIndex,
  propBlockAt,
  voxelHash2D,
} from './chunks';
import { CHUNK_SIZE } from '../light/types';
import { BIOME_START_RADIUS, biomeAt, terrainColumnHeightGen2, type VoxelBiome } from './biome';
import type { Vorlage, VorlagenBlock } from './vorlagen';

/*
 * Strukturen der Generator-Version 2 (Welten-Ausbau 3.F, #1847): Ruine, Brunnen, Höhlenfund und Aussichtsturm.
 * Je Region (4 × 4 Chunks) höchstens eine, fest aus Seed und Region – für jeden Spieler gleich, ohne Zufall zur Laufzeit.
 * Die Bauwerke sind `Vorlage`n im Format der Stempel (`vorlagen.ts`); die Platzierung prüft das Gelände (Neigung,
 * Wasser, Höhe) wie `houseFloorY`. Freundliche Orte: helle Steine, Moos, Laternen; die Höhle hat Leuchtstein.
 * Rein und ohne three/DOM. Nutzt Bindungen aus `chunks.ts` nur in Funktionen (zyklischer Import bleibt sicher).
 */

export type StrukturArt = 'ruine' | 'brunnen' | 'fund' | 'turm';
export const STRUKTUR_ARTEN: readonly StrukturArt[] = ['ruine', 'brunnen', 'fund', 'turm'];

/** Kantenlänge einer Region in Blöcken (4 × 4 Chunks). */
export const STRUKTUR_REGION = 64;
/** Abstand zum Regionsrand: Strukturen benachbarter Regionen berühren sich nie. */
const REGION_MARGIN = 6;
/** Höchste Neigung im Grundriss (wie `HOUSE_MAX_SLOPE`). */
const MAX_SLOPE = 3;

type Box = readonly [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number];

interface StrukturDef {
  art: StrukturArt;
  vorlage: Vorlage;
  /** Lage der Vorlage, die auf Bodenhöhe steht (darunter liegt Unterirdisches). */
  boden: number;
  /** So viele Blöcke über dem Boden werden im Grundriss freigeräumt. */
  frei: number;
  /** Füllung unter dem Boden, wo das Gelände tiefer liegt. */
  fundament: number;
  /** Luft in Vorlagen-Koordinaten (Innenräume), vor den Blöcken gesetzt. */
  luft: readonly Box[];
  /** Ort der Kiste mit festem Inhalt (nur Höhlenfund). */
  kiste?: readonly [number, number, number];
}

/** Kleiner Baukasten für feste Vorlagen (ohne `Bau` aus `vorlagen.ts`, damit der Import zu `chunks.ts` sicher bleibt). */
function vorlageAus(id: string, name: string, cells: Map<string, VorlagenBlock>): Vorlage {
  const bloecke = [...cells.values()].sort((a, b) => a[1] - b[1] || a[2] - b[2] || a[0] - b[0]);
  let w = 0;
  let h = 0;
  let d = 0;
  for (const [x, y, z] of bloecke) {
    w = Math.max(w, x + 1);
    h = Math.max(h, y + 1);
    d = Math.max(d, z + 1);
  }
  return { id, name, kategorie: 'Fundorte', groesse: [w, h, d], bloecke };
}

function zellen(): { set: (x: number, y: number, z: number, b: number) => void; cells: Map<string, VorlagenBlock> } {
  const cells = new Map<string, VorlagenBlock>();
  return {
    cells,
    set: (x, y, z, b) => {
      if (b === BLOCK_AIR) cells.delete(`${x},${y},${z}`);
      else cells.set(`${x},${y},${z}`, [x, y, z, b]);
    },
  };
}

function ruine(): StrukturDef {
  const { set, cells } = zellen();
  for (let z = 0; z < 9; z += 1) {
    for (let x = 0; x < 9; x += 1) {
      set(x, 0, z, (x * 7 + z * 3) % 5 === 0 ? BLOCK_MOOS : BLOCK_COBBLE);
      const ring = x === 0 || x === 8 || z === 0 || z === 8;
      if (!ring) continue;
      const corner = (x === 0 || x === 8) && (z === 0 || z === 8);
      if (z === 8 && x >= 3 && x <= 5) continue; // Eingang im Süden
      const hoehe = corner ? 4 : (x * 5 + z * 3) % 4;
      for (let y = 1; y <= hoehe; y += 1) set(x, y, z, y === hoehe && (x + z) % 3 === 0 ? BLOCK_MOOS : BLOCK_COBBLE);
    }
  }
  // Laterne auf einem Sockel in der Mitte, zwei Bänke
  set(4, 1, 4, BLOCK_COBBLE);
  set(4, 2, 4, BLOCK_LANTERN);
  set(6, 1, 2, BLOCK_HALBSTUFE_PLANKEN);
  set(6, 1, 3, BLOCK_HALBSTUFE_PLANKEN);
  set(2, 1, 5, BLOCK_HALBSTUFE_PLANKEN);
  set(2, 1, 6, BLOCK_HALBSTUFE_PLANKEN);
  return { art: 'ruine', vorlage: vorlageAus('fund-ruine', 'Alte Mauern', cells), boden: 0, frei: 5, fundament: BLOCK_COBBLE, luft: [] };
}

function brunnen(): StrukturDef {
  const { set, cells } = zellen();
  // Lage 0 = eine unter dem Boden (Wasser im Schacht), Lage 1 = Platz
  for (let z = 0; z < 7; z += 1) {
    for (let x = 0; x < 7; x += 1) {
      const corner = (x === 0 || x === 6) && (z === 0 || z === 6);
      set(x, 1, z, corner ? BLOCK_MOOS : BLOCK_COBBLE);
    }
  }
  for (let rel = -1; rel <= 3; rel += 1) {
    for (let dz = 0; dz < 3; dz += 1) {
      for (let dx = 0; dx < 3; dx += 1) set(2 + dx, rel + 1, 2 + dz, propBlockAt('well', dx, rel, dz));
    }
  }
  for (const [x, z] of [[0, 0], [6, 6]] as const) {
    set(x, 2, z, BLOCK_WOOD);
    set(x, 3, z, BLOCK_LANTERN);
  }
  return { art: 'brunnen', vorlage: vorlageAus('fund-brunnen', 'Alter Brunnen', cells), boden: 1, frei: 5, fundament: BLOCK_DIRT, luft: [] };
}

function turm(): StrukturDef {
  const { set, cells } = zellen();
  for (let z = 0; z < 5; z += 1) {
    for (let x = 0; x < 5; x += 1) {
      set(x, 0, z, BLOCK_COBBLE);
      const ring = x === 0 || x === 4 || z === 0 || z === 4;
      if (ring) for (let y = 1; y <= 9; y += 1) set(x, y, z, y === 5 && (x === 2 || z === 2) ? BLOCK_GLASS : y % 4 === 0 && (x + z) % 2 === 0 ? BLOCK_MOOS : BLOCK_COBBLE);
      set(x, 10, z, BLOCK_PLANKS);
      const corner = (x === 0 || x === 4) && (z === 0 || z === 4);
      if (ring) set(x, 11, z, corner ? BLOCK_LANTERN : BLOCK_ZAUN_HOLZ);
    }
  }
  set(2, 1, 4, BLOCK_AIR); // Tür im Süden
  set(2, 2, 4, BLOCK_AIR);
  set(2, 5, 4, BLOCK_COBBLE);
  // Leiter innen an der Nordwand bis unter die Plattform; daneben ein Loch in der Plattform zum Hinaufsteigen
  for (let y = 1; y <= 10; y += 1) set(2, y, 1, BLOCK_LEITER);
  set(2, 10, 2, BLOCK_AIR);
  return {
    art: 'turm',
    vorlage: vorlageAus('fund-turm', 'Aussichtsturm', cells),
    boden: 0,
    frei: 13,
    fundament: BLOCK_COBBLE,
    luft: [
      [1, 1, 1, 3, 9, 3],
      [2, 1, 4, 2, 2, 4],
      [2, 10, 2, 2, 10, 2],
    ],
  };
}

function fund(): StrukturDef {
  const { set, cells } = zellen();
  // Kammer: Lage 0 Boden, 1–3 Wände, 4 Decke; Lage 5 Schacht, Lage 6 Eingang auf Bodenhöhe
  for (let z = 0; z < 7; z += 1) {
    for (let x = 0; x < 7; x += 1) {
      set(x, 0, z, (x + z) % 4 === 0 ? BLOCK_MOOS : BLOCK_COBBLE);
      const ring = x === 0 || x === 6 || z === 0 || z === 6;
      if (ring) for (let y = 1; y <= 3; y += 1) set(x, y, z, (x * 3 + y + z) % 5 === 0 ? BLOCK_MOOS : BLOCK_COBBLE);
      set(x, 4, z, BLOCK_STONE);
    }
  }
  for (const y of [5, 6]) for (let z = 0; z <= 2; z += 1) for (let x = 2; x <= 4; x += 1) set(x, y, z, BLOCK_COBBLE);
  for (let y = 1; y <= 6; y += 1) set(3, y, 0, BLOCK_LEITER);
  for (let y = 4; y <= 6; y += 1) set(3, y, 1, BLOCK_AIR);
  // Kiste mit festem Inhalt, helles Licht, Glühpilze
  set(5, 1, 5, BLOCK_KISTE);
  set(1, 1, 5, BLOCK_LEUCHTSTEIN);
  set(5, 1, 1, BLOCK_GLUEHPILZ);
  set(1, 1, 1, BLOCK_GLUEHPILZ);
  // Pfosten mit Laterne am Eingang
  set(4, 7, 2, BLOCK_WOOD);
  set(4, 8, 2, BLOCK_LANTERN);
  return {
    art: 'fund',
    vorlage: vorlageAus('fund-hoehle', 'Höhlenfund', cells),
    boden: 6,
    frei: 3,
    fundament: BLOCK_DIRT,
    luft: [
      [1, 1, 1, 5, 3, 5],
      [3, 4, 1, 3, 6, 1],
    ],
    kiste: [5, 1, 5],
  };
}

let defs: Readonly<Record<StrukturArt, StrukturDef>> | null = null;
function strukturDefs(): Readonly<Record<StrukturArt, StrukturDef>> {
  defs ??= { ruine: ruine(), brunnen: brunnen(), fund: fund(), turm: turm() };
  return defs;
}

/** Die Bauwerke als Vorlagen (gleiches Format wie die Stempel), z. B. für den Vorlagen-Katalog. */
export function strukturVorlagen(): readonly Vorlage[] {
  return STRUKTUR_ARTEN.map((a) => strukturDefs()[a].vorlage);
}

/** Welche Arten in welchem Biom vorkommen (Reihenfolge = Wahl aus dem Hash). */
const ARTEN_JE_BIOM: Readonly<Record<VoxelBiome, readonly StrukturArt[]>> = {
  wiese: ['brunnen', 'ruine', 'turm', 'fund'],
  wald: ['ruine', 'turm', 'fund', 'brunnen'],
  wueste: ['ruine', 'brunnen', 'fund', 'turm'],
  schnee: ['turm', 'fund', 'ruine'],
  sumpf: ['ruine', 'turm'],
};

/** Eine platzierte Struktur: Art, Lage und alle Zellen (auch Luft) in Weltkoordinaten. */
export interface StrukturPlan {
  art: StrukturArt;
  region: readonly [number, number];
  biome: VoxelBiome;
  /** Westnordecke und Größe des gedrehten Grundrisses. */
  x: number;
  z: number;
  w: number;
  d: number;
  /** Bodenhöhe (Lage `boden` der Vorlage). */
  floorY: number;
  viertel: number;
  /** Zellen flach als `[x, y, z, block, …]`, in Schreibreihenfolge (spätere gewinnen). */
  cells: readonly number[];
  minY: number;
  maxY: number;
  /** Weltlage der Kiste mit festem Inhalt (Höhlenfund). */
  kiste?: readonly [number, number, number];
}

/** Dreht `(x, z)` einer Vorlage der Größe `w × d` um `q` Viertel im Uhrzeigersinn (wie `drehe` in `vorlagen.ts`). */
function dreheXZ(x: number, z: number, w: number, d: number, q: number): readonly [number, number] {
  if (q === 1) return [d - 1 - z, x];
  if (q === 2) return [w - 1 - x, d - 1 - z];
  if (q === 3) return [z, w - 1 - x];
  return [x, z];
}

let planSeed: number | null = null;
const planCache = new Map<number, StrukturPlan | null>();
const PLAN_CACHE_MAX = 1024;

/** Struktur der Region `(rx, rz)` oder `null`; fest aus Seed und Region, das Ergebnis wird zwischengespeichert. */
export function strukturInRegion(rx: number, rz: number, seedHash: number): StrukturPlan | null {
  if (planSeed !== seedHash) {
    planSeed = seedHash;
    planCache.clear();
  }
  const key = (rx + 4096) * 8192 + (rz + 4096);
  const have = planCache.get(key);
  if (have !== undefined) return have;
  const plan = planRegion(rx, rz, seedHash);
  if (planCache.size >= PLAN_CACHE_MAX) {
    const first = planCache.keys().next().value;
    if (first !== undefined) planCache.delete(first);
  }
  planCache.set(key, plan);
  return plan;
}

function planRegion(rx: number, rz: number, seedHash: number): StrukturPlan | null {
  const roll = voxelHash2D(rx, rz, seedHash ^ 0x57c70);
  if (roll < 0.3) return null;
  const pick = voxelHash2D(rx + 101, rz - 37, seedHash ^ 0x57c71);
  const viertel = Math.floor(voxelHash2D(rx - 53, rz + 11, seedHash ^ 0x57c72) * 4) % 4;
  const ux = voxelHash2D(rx + 7, rz + 19, seedHash ^ 0x57c73);
  const uz = voxelHash2D(rx - 29, rz - 3, seedHash ^ 0x57c74);
  const midX = rx * STRUKTUR_REGION + (STRUKTUR_REGION >> 1);
  const midZ = rz * STRUKTUR_REGION + (STRUKTUR_REGION >> 1);
  const arten = ARTEN_JE_BIOM[biomeAt(midX, midZ, seedHash)];
  const art = arten[Math.floor(pick * arten.length) % arten.length]!;
  const def = strukturDefs()[art];
  const [vw, vh, vd] = def.vorlage.groesse;
  const w = viertel % 2 === 1 ? vd : vw;
  const d = viertel % 2 === 1 ? vw : vd;
  const x = rx * STRUKTUR_REGION + REGION_MARGIN + Math.floor(ux * (STRUKTUR_REGION - 2 * REGION_MARGIN - w));
  const z = rz * STRUKTUR_REGION + REGION_MARGIN + Math.floor(uz * (STRUKTUR_REGION - 2 * REGION_MARGIN - d));
  // Startbereich bleibt wie in Version 1: der ganze Grundriss liegt hinter `BIOME_START_RADIUS`.
  const nearX = Math.max(x, Math.min(0, x + w - 1));
  const nearZ = Math.max(z, Math.min(0, z + d - 1));
  if (Math.hypot(nearX, nearZ) <= BIOME_START_RADIUS + 2) return null;

  // Grundriss am Boden: die Spalten mit einem Block in Lage `boden`
  const bodenSpalten = new Map<string, readonly [number, number, number]>();
  for (const [bx, by, bz] of def.vorlage.bloecke) {
    if (by !== def.boden) continue;
    const [ox, oz] = dreheXZ(bx, bz, vw, vd, viertel);
    const wx = x + ox;
    const wz = z + oz;
    bodenSpalten.set(`${wx},${wz}`, [wx, wz, terrainColumnHeightGen2(wx, wz, seedHash)]);
  }
  let minH = Infinity;
  let maxH = -Infinity;
  for (const [, , h] of bodenSpalten.values()) {
    minH = Math.min(minH, h);
    maxH = Math.max(maxH, h);
  }
  if (maxH - minH > MAX_SLOPE || minH <= VOXEL_WATER_LEVEL + 1) return null;
  const floorY = terrainColumnHeightGen2(x + (w >> 1), z + (d >> 1), seedHash);
  const minY = floorY - def.boden;
  const maxY = Math.max(minY + vh - 1, floorY + def.frei);
  if (minY < 2 || maxY >= VOXEL_GEN_MAX_Y - 1) return null;

  const cells: number[] = [];
  for (const [wx, wz, h] of bodenSpalten.values()) {
    for (let wy = h + 1; wy < floorY; wy += 1) cells.push(wx, wy, wz, def.fundament);
    for (let wy = floorY + 1; wy <= floorY + def.frei; wy += 1) cells.push(wx, wy, wz, BLOCK_AIR);
  }
  for (const [x0, y0, z0, x1, y1, z1] of def.luft) {
    for (let by = y0; by <= y1; by += 1) {
      for (let bz = z0; bz <= z1; bz += 1) {
        for (let bx = x0; bx <= x1; bx += 1) {
          const [ox, oz] = dreheXZ(bx, bz, vw, vd, viertel);
          cells.push(x + ox, minY + by, z + oz, BLOCK_AIR);
        }
      }
    }
  }
  for (const [bx, by, bz, block] of def.vorlage.bloecke) {
    const [ox, oz] = dreheXZ(bx, bz, vw, vd, viertel);
    cells.push(x + ox, minY + by, z + oz, block);
  }
  let kiste: readonly [number, number, number] | undefined;
  if (def.kiste) {
    const [ox, oz] = dreheXZ(def.kiste[0], def.kiste[2], vw, vd, viertel);
    kiste = [x + ox, minY + def.kiste[1], z + oz];
  }
  return {
    art,
    region: [rx, rz],
    biome: biomeAt(x + (w >> 1), z + (d >> 1), seedHash),
    x,
    z,
    w,
    d,
    floorY,
    viertel,
    cells,
    minY,
    maxY,
    ...(kiste ? { kiste } : {}),
  };
}

/** Alle Strukturen, deren Grundriss (plus `margin`) das Rechteck `[x0, x1] × [z0, z1]` berührt. */
export function strukturenIn(x0: number, z0: number, x1: number, z1: number, seedHash: number, margin = 0): StrukturPlan[] {
  const out: StrukturPlan[] = [];
  const r0x = Math.floor((x0 - margin) / STRUKTUR_REGION);
  const r1x = Math.floor((x1 + margin) / STRUKTUR_REGION);
  const r0z = Math.floor((z0 - margin) / STRUKTUR_REGION);
  const r1z = Math.floor((z1 + margin) / STRUKTUR_REGION);
  for (let rz = r0z; rz <= r1z; rz += 1) {
    for (let rx = r0x; rx <= r1x; rx += 1) {
      const p = strukturInRegion(rx, rz, seedHash);
      if (!p) continue;
      if (p.x - margin > x1 || p.x + p.w - 1 + margin < x0 || p.z - margin > z1 || p.z + p.d - 1 + margin < z0) continue;
      out.push(p);
    }
  }
  return out;
}

/** Steht an der Spalte (mit `margin` Blöcken Rand) eine Struktur? Bäume und Pflanzen weichen ihr aus. */
export function strukturBedeckt(wx: number, wz: number, seedHash: number, margin = 2): boolean {
  const r0x = Math.floor((wx - margin) / STRUKTUR_REGION);
  const r1x = Math.floor((wx + margin) / STRUKTUR_REGION);
  const r0z = Math.floor((wz - margin) / STRUKTUR_REGION);
  const r1z = Math.floor((wz + margin) / STRUKTUR_REGION);
  for (let rz = r0z; rz <= r1z; rz += 1) {
    for (let rx = r0x; rx <= r1x; rx += 1) {
      const p = strukturInRegion(rx, rz, seedHash);
      if (p && wx >= p.x - margin && wx <= p.x + p.w - 1 + margin && wz >= p.z - margin && wz <= p.z + p.d - 1 + margin) return true;
    }
  }
  return false;
}

/** Schreibt alle Strukturen, die den Chunk berühren, in seine Blöcke. */
export function applyStrukturen(blocks: Uint8Array, baseX: number, baseY: number, baseZ: number, seedHash: number): void {
  const plans = strukturenIn(baseX, baseZ, baseX + CHUNK_SIZE - 1, baseZ + CHUNK_SIZE - 1, seedHash);
  for (const p of plans) {
    if (p.maxY < baseY || p.minY >= baseY + CHUNK_SIZE) continue;
    const c = p.cells;
    for (let i = 0; i < c.length; i += 4) {
      const lx = c[i]! - baseX;
      const ly = c[i + 1]! - baseY;
      const lz = c[i + 2]! - baseZ;
      if (lx < 0 || lx >= CHUNK_SIZE || ly < 0 || ly >= CHUNK_SIZE || lz < 0 || lz >= CHUNK_SIZE || c[i + 1]! <= 0) continue;
      blocks[chunkIndex(lx, ly, lz)] = c[i + 3]!;
    }
  }
}

/** Höhlenfund an dieser Kisten-Stelle (Version 2; ab Version 3 mit `shift` = `terrainShift`), sonst `null`: Art und Biom des Fundorts. */
export function hoehlenfundAt(wx: number, wy: number, wz: number, seedHash: number, shift = 0): { biome: VoxelBiome; region: readonly [number, number] } | null {
  const p = strukturInRegion(Math.floor(wx / STRUKTUR_REGION), Math.floor(wz / STRUKTUR_REGION), seedHash);
  if (!p?.kiste) return null;
  const [kx, ky, kz] = p.kiste;
  return kx === wx && ky + shift === wy && kz === wz ? { biome: p.biome, region: p.region } : null;
}
