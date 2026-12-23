import {
  BLOCK_AIR,
  BLOCK_COBBLE,
  BLOCK_DUNKELHOLZ,
  BLOCK_GLUEHPILZ,
  BLOCK_KISTE,
  BLOCK_LANTERN,
  BLOCK_LEUCHTSTEIN,
  BLOCK_MOOS,
  BLOCK_PLANKS,
  BLOCK_STONE,
  BLOCK_WATER,
  BLOCK_WOOD,
  VOXEL_WATER_LEVEL,
  chunkIndex,
  chunkKey,
  voxelHash2D,
} from './chunks';
import { CHUNK_SIZE } from '../light/types';
import { BIOME_START_RADIUS, terrainColumnHeightGen2 } from './biome';
import { strukturBedeckt } from './strukturen';

/*
 * Tiefe Höhlen der Generator-Version 3 (#2230, Etappe 5). Die Welt der Version 2 steht hier `GEN3_SHIFT` Blöcke höher; darunter
 * liegt eine ganze Chunk-Lage Fels. Je Region (4 × 4 Chunks) gibt es eine Halle, die mit den Hallen im Osten und Süden verbunden
 * ist: durch einen engen Gang oder einen Stollen mit alten Stützbalken. Von vielen Hallen führt eine Rampe im Bogen nach oben.
 * In manchen Hallen liegt ein Nest mit einer Kiste. Alles steht fest aus Seed und Region, für jeden gleich.
 * Rein und ohne three/DOM. Nutzt Bindungen aus `chunks.ts` nur in Funktionen (zyklischer Import bleibt sicher).
 */

/** So viele Blöcke höher als in Version 2 liegt der Boden in Version 3: genau eine Chunk-Lage. */
export const GEN3_SHIFT = 16;
/** Kantenlänge einer Höhlen-Region in Blöcken. */
export const HOEHLEN_REGION = 64;
/** Abstand der Rampe von der Mitte der Halle. */
const RAMP_RADIUS = 14;

export interface HoehlenHalle {
  region: readonly [number, number];
  /** Mitte und Höhe des Bodens (der Block unter den Füßen). */
  x: number;
  z: number;
  floorY: number;
  /** Halbe Breiten und Höhe. */
  rx: number;
  rz: number;
  h: number;
  /** Kiste im Nest (Weltzelle) oder `null`. */
  nest: readonly [number, number, number] | null;
}

export interface HoehlenPlan {
  halle: HoehlenHalle;
  /** Verbindung nach Osten und nach Süden. */
  wege: readonly ['gang' | 'stollen', 'gang' | 'stollen'];
  /** Oberer Rand der Rampe: Weltzelle des Bodens am Eingang oder `null` (kein trockener Platz). */
  eingang: readonly [number, number, number] | null;
  /** Ausgehöhltes je Chunk (`idx, block, …`), danach Einrichtung (gewinnt immer). */
  hohl: ReadonlyMap<string, readonly number[]>;
  moebel: ReadonlyMap<string, readonly number[]>;
}

/** Kennzeichen in `hohl`: nur setzen, wo Luft ist (Boden unter Gängen, die eine Blase im Fels schneiden). */
const FILL = 0x100;

const roll = (rx: number, rz: number, seedHash: number, salt: number): number => voxelHash2D(rx, rz, seedHash ^ salt);

/** Halle einer Region, ohne ihre Wege (schnell). */
export function halleInRegion(rx: number, rz: number, seedHash: number): HoehlenHalle {
  const x = rx * HOEHLEN_REGION + 32 + Math.round((roll(rx, rz, seedHash, 0x4a11) - 0.5) * 12);
  const z = rz * HOEHLEN_REGION + 32 + Math.round((roll(rx, rz, seedHash, 0x4a12) - 0.5) * 12);
  const floorY = 3 + Math.floor(roll(rx, rz, seedHash, 0x4a13) * 4);
  const nestDir = Math.floor(roll(rx, rz, seedHash, 0x4a18) * 4);
  const nest = roll(rx, rz, seedHash, 0x4a17) < 0.7 ? ([x + [4, -4, 0, 0][nestDir]!, floorY + 1, z + [0, 0, 4, -4][nestDir]!] as const) : null;
  return {
    region: [rx, rz],
    x,
    z,
    floorY,
    rx: 8 + Math.floor(roll(rx, rz, seedHash, 0x4a14) * 3),
    rz: 8 + Math.floor(roll(rx, rz, seedHash, 0x4a15) * 3),
    h: 6 + Math.floor(roll(rx, rz, seedHash, 0x4a16) * 3),
    nest,
  };
}

const planCache = new Map<string, HoehlenPlan>();
const PLAN_CACHE_MAX = 128;

/** Höhlen der Region `(rx, rz)`; das Ergebnis wird zwischengespeichert. */
export function hoehlenInRegion(rx: number, rz: number, seedHash: number): HoehlenPlan {
  const key = `${seedHash}:${rx},${rz}`;
  const have = planCache.get(key);
  if (have) return have;
  const plan = planRegion(rx, rz, seedHash);
  if (planCache.size >= PLAN_CACHE_MAX) planCache.delete(planCache.keys().next().value as string);
  planCache.set(key, plan);
  return plan;
}

class Zellen {
  readonly chunks = new Map<string, number[]>();
  set(x: number, y: number, z: number, block: number): void {
    if (y < 1) return;
    const [cx, cy, cz] = [Math.floor(x / CHUNK_SIZE), Math.floor(y / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE)];
    const key = chunkKey([cx, cy, cz]);
    let list = this.chunks.get(key);
    if (!list) this.chunks.set(key, (list = []));
    list.push(chunkIndex(x - cx * CHUNK_SIZE, y - cy * CHUNK_SIZE, z - cz * CHUNK_SIZE), block);
  }
}

function planRegion(rx: number, rz: number, seedHash: number): HoehlenPlan {
  const boden = new Zellen();
  const luft = new Zellen();
  const moebel = new Zellen();
  const halle = halleInRegion(rx, rz, seedHash);
  const { x: hx, z: hz, floorY } = halle;

  // Halle: flacher Boden, gewölbte Decke, unruhiger Rand, ein paar Säulen
  for (let dz = -halle.rz; dz <= halle.rz; dz += 1) {
    for (let dx = -halle.rx; dx <= halle.rx; dx += 1) {
      const edge = (dx / halle.rx) ** 2 + (dz / halle.rz) ** 2 + (voxelHash2D(hx + dx, hz + dz, seedHash ^ 0x4a20) - 0.5) * 0.16;
      if (edge >= 1) continue;
      const top = Math.max(3, Math.round(halle.h * Math.sqrt(1 - Math.max(0, edge))));
      boden.set(hx + dx, floorY, hz + dz, FILL | BLOCK_STONE);
      for (let y = 1; y <= top; y += 1) luft.set(hx + dx, floorY + y, hz + dz, BLOCK_AIR);
      const near = Math.hypot(dx, dz);
      const r = voxelHash2D(hx + dx, hz + dz, seedHash ^ 0x4a21);
      if (near > 5.5 && r < 0.05) {
        // Tropfstein: vom Boden, manche bis an die Decke
        const tall = r < 0.012 ? top : 1 + Math.floor(r * 60) % 2;
        for (let y = 1; y <= tall; y += 1) moebel.set(hx + dx, floorY + y, hz + dz, BLOCK_STONE);
      } else if (near > 5.5 && r > 0.988) moebel.set(hx + dx, floorY + 1, hz + dz, BLOCK_GLUEHPILZ);
    }
  }
  // Kleiner Teich gegenüber dem Nest
  const nx = halle.nest ? Math.sign(halle.nest[0] - hx) : 1;
  const nz = halle.nest ? Math.sign(halle.nest[2] - hz) : 0;
  for (let dz = -2; dz <= 2; dz += 1) {
    for (let dx = -2; dx <= 2; dx += 1) {
      const [px, pz] = [hx - nx * 4 + dx, hz - nz * 4 + dz];
      moebel.set(px, floorY - 1, pz, BLOCK_STONE);
      moebel.set(px, floorY, pz, Math.abs(dx) < 2 && Math.abs(dz) < 2 && Math.abs(dx) + Math.abs(dz) < 2 ? BLOCK_WATER : BLOCK_STONE);
    }
  }
  if (halle.nest) {
    // Nest: Reisig aus dunklem Holz und Moos um eine Kiste, zu allen vier Seiten offen
    const [kx, ky, kz] = halle.nest;
    for (let dz = -1; dz <= 1; dz += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        moebel.set(kx + dx, ky - 1, kz + dz, (dx + dz) % 2 === 0 ? BLOCK_MOOS : BLOCK_DUNKELHOLZ);
        if (dx !== 0 && dz !== 0) moebel.set(kx + dx, ky, kz + dz, dx * dz > 0 ? BLOCK_DUNKELHOLZ : BLOCK_COBBLE);
      }
    }
    moebel.set(kx, ky, kz, BLOCK_KISTE);
  }

  const wege = [roll(rx, rz, seedHash, 0x4a31) < 0.5 ? 'stollen' : 'gang', roll(rx, rz, seedHash, 0x4a32) < 0.5 ? 'stollen' : 'gang'] as const;
  const ziele = [halleInRegion(rx + 1, rz, seedHash), halleInRegion(rx, rz + 1, seedHash)] as const;
  wege.forEach((art, i) => (art === 'stollen' ? stollen : gang)(halle, ziele[i]!, seedHash, boden, luft, moebel));
  const eingang = rampe(halle, seedHash, boden, luft, moebel);

  const hohl = new Map<string, readonly number[]>(boden.chunks);
  for (const [key, list] of luft.chunks) hohl.set(key, [...(hohl.get(key) ?? []), ...list]);
  return { halle, wege, eingang, hohl, moebel: moebel.chunks };
}

/** Ein Schritt eines Weges: runder Querschnitt, drei bis vier Blöcke hoch. */
function schritt(x: number, y: number, z: number, r: number, h: number, boden: Zellen, luft: Zellen): void {
  const n = Math.ceil(r);
  for (let dz = -n; dz <= n; dz += 1) {
    for (let dx = -n; dx <= n; dx += 1) {
      const d = Math.hypot(dx, dz);
      if (d > r) continue;
      boden.set(x + dx, y, z + dz, FILL | BLOCK_STONE);
      const top = d > r - 0.7 ? h - 1 : h;
      for (let dy = 1; dy <= top; dy += 1) luft.set(x + dx, y + dy, z + dz, BLOCK_AIR);
    }
  }
}

/** Enger, gewundener Gang zwischen zwei Hallen. */
function gang(a: HoehlenHalle, b: HoehlenHalle, seedHash: number, boden: Zellen, luft: Zellen, moebel: Zellen): void {
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  const ux = (b.x - a.x) / len;
  const uz = (b.z - a.z) / len;
  const k = roll(a.x, a.z, seedHash, 0x4a41 + (Math.abs(ux) > Math.abs(uz) ? 0 : 7));
  const bow = (k < 0.5 ? -1 : 1) * (4 + k * 5);
  let last = '';
  for (let s = 0; s <= len; s += 0.5) {
    const t = s / len;
    const side = Math.sin(t * Math.PI) * bow + Math.sin(t * Math.PI * 5) * 1.6 * Math.sin(t * Math.PI);
    const x = Math.round(a.x + ux * s - uz * side);
    const z = Math.round(a.z + uz * s + ux * side);
    const y = Math.round(a.floorY + (b.floorY - a.floorY) * t);
    const at = `${x},${y},${z}`;
    if (at === last) continue;
    last = at;
    const wide = voxelHash2D(Math.floor(s / 6), a.x + a.z, seedHash ^ 0x4a42);
    schritt(x, y, z, wide > 0.75 ? 2.3 : 1.5, wide > 0.75 ? 4 : 3, boden, luft);
    if (s > 14 && s < len - 14 && voxelHash2D(x, z, seedHash ^ 0x4a43) < 0.035) moebel.set(x, y, z, BLOCK_LEUCHTSTEIN);
  }
}

/** Gerader Stollen mit einem Knick; alle fünf Blöcke ein Türstock aus zwei Stützen und einem Balken. */
function stollen(a: HoehlenHalle, b: HoehlenHalle, seedHash: number, boden: Zellen, luft: Zellen, moebel: Zellen): void {
  const alongX = Math.abs(b.x - a.x) > Math.abs(b.z - a.z);
  const total = Math.abs(b.x - a.x) + Math.abs(b.z - a.z);
  // Knick in der Mitte der langen Strecke
  const mid = alongX ? Math.round((a.x + b.x) / 2) : Math.round((a.z + b.z) / 2);
  const pts: (readonly [number, number, boolean])[] = [];
  const sx = Math.sign(b.x - a.x) || 1;
  const sz = Math.sign(b.z - a.z) || 1;
  if (alongX) {
    for (let x = a.x; x !== mid; x += sx) pts.push([x, a.z, true]);
    for (let z = a.z; z !== b.z; z += sz) pts.push([mid, z, false]);
    for (let x = mid; x !== b.x + sx; x += sx) pts.push([x, b.z, true]);
  } else {
    for (let z = a.z; z !== mid; z += sz) pts.push([a.x, z, false]);
    for (let x = a.x; x !== b.x; x += sx) pts.push([x, mid, true]);
    for (let z = mid; z !== b.z + sz; z += sz) pts.push([b.x, z, false]);
  }
  const frei = RAMP_RADIUS + 4;
  pts.forEach(([x, z, xDir], i) => {
    const y = Math.round(a.floorY + (b.floorY - a.floorY) * (i / Math.max(1, total)));
    for (let q = -1; q <= 1; q += 1) {
      const [px, pz] = xDir ? [x, z + q] : [x + q, z];
      boden.set(px, y, pz, FILL | BLOCK_STONE);
      for (let dy = 1; dy <= 3; dy += 1) luft.set(px, y + dy, pz, BLOCK_AIR);
      const straight = pts[i - 2]?.[2] === xDir && pts[i + 2]?.[2] === xDir;
      if (!straight || Math.hypot(x - a.x, z - a.z) < frei || Math.hypot(x - b.x, z - b.z) < frei) continue;
      if (q === 0 && voxelHash2D(x, z, seedHash ^ 0x4a52) < 0.3) moebel.set(px, y, pz, BLOCK_PLANKS);
      if (i % 5 !== 0 || pts[i - 1]?.[2] !== xDir || q !== 0) continue;
      for (const s of [-2, 2]) for (let dy = 1; dy <= 3; dy += 1) moebel.set(xDir ? x : x + s, y + dy, xDir ? z + s : z, BLOCK_WOOD);
      for (let s = -2; s <= 2; s += 1) moebel.set(xDir ? x : x + s, y + 4, xDir ? z + s : z, BLOCK_PLANKS);
    }
  });
  // Eine alte Laterne am Knick, sonst ist es im Stollen stockdunkel
  const corner = pts[Math.floor(pts.length / 2)]!;
  const y = Math.round(a.floorY + (b.floorY - a.floorY) * 0.5);
  moebel.set(corner[0], y + 4, corner[1], BLOCK_LANTERN);
}

/** Rampe im Bogen um die Halle bis an die Oberfläche; `null`, wenn ringsum Wasser oder ein Bauwerk im Weg ist. */
function rampe(halle: HoehlenHalle, seedHash: number, boden: Zellen, luft: Zellen, moebel: Zellen): readonly [number, number, number] | null {
  const known = new Map<number, number>();
  const surface = (x: number, z: number) => {
    const key = (x + 4096) * 8192 + (z + 4096);
    let h = known.get(key);
    if (h === undefined) known.set(key, (h = terrainColumnHeightGen2(x, z, seedHash) + GEN3_SHIFT));
    return h;
  };
  const first = Math.floor(roll(halle.region[0], halle.region[1], seedHash, 0x4a61) * 12);
  const turn = roll(halle.region[0], halle.region[1], seedHash, 0x4a62) < 0.5 ? -1 : 1;
  for (let k = 0; k < 12; k += 1) {
    const a0 = ((first + k * 5) % 12) * (Math.PI / 6);
    const mx = halle.x + Math.round(Math.cos(a0) * RAMP_RADIUS);
    const mz = halle.z + Math.round(Math.sin(a0) * RAMP_RADIUS);
    if (Math.hypot(mx, mz) < BIOME_START_RADIUS + 6) continue;
    const top = surface(mx, mz);
    const steps: (readonly [number, number, number])[] = [];
    // Zwei Blöcke Strecke je Block Tiefe; am Ende geradewegs in die Halle
    const len = (top - halle.floorY) * 2;
    for (let s = 0; s <= len; s += 0.5) {
      const a = a0 + (turn * s) / RAMP_RADIUS;
      steps.push([halle.x + Math.round(Math.cos(a) * RAMP_RADIUS), Math.max(halle.floorY, top - Math.floor(s / 2)), halle.z + Math.round(Math.sin(a) * RAMP_RADIUS)]);
    }
    const end = a0 + (turn * len) / RAMP_RADIUS;
    for (let r = RAMP_RADIUS; r >= 5; r -= 0.5) steps.push([halle.x + Math.round(Math.cos(end) * r), halle.floorY, halle.z + Math.round(Math.sin(end) * r)]);
    const water = VOXEL_WATER_LEVEL + GEN3_SHIFT;
    const ok = steps.every(([x, y, z], i) => {
      let dry = true;
      let low = Infinity;
      for (const [dx, dz] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]] as const) {
        const h = surface(x + dx, z + dz);
        low = Math.min(low, h);
        dry &&= h >= water + 2;
      }
      if (strukturBedeckt(x, z, seedHash, 3) && y + 4 > low - 12) return false;
      // Offen nur auf den ersten Schritten, sonst bleibt ein Dach aus mindestens drei Blöcken.
      return y + 4 <= low - 3 || (dry && i < 24 && Math.hypot(x, z) > BIOME_START_RADIUS + 3);
    });
    if (!ok) continue;
    const seen = new Set<string>();
    for (const [x, y, z] of steps) {
      const at = `${x},${y},${z}`;
      if (seen.has(at)) continue;
      seen.add(at);
      schritt(x, y, z, 1.5, 4, boden, luft);
      // Trittsteine: fest, auch wo ein Stollen die Rampe kreuzt – sonst käme man hinunter, aber nicht wieder hinauf.
      if (y > halle.floorY && y < top) for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const) moebel.set(x + dx, y, z + dz, BLOCK_COBBLE);
      // Wo die Rampe offen liegt, weichen Bäume und Hang darüber.
      for (let dz = -1; dz <= 1; dz += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const h = surface(x + dx, z + dz);
          if (h <= y + 6) for (let wy = y + 1; wy <= h + 8; wy += 1) luft.set(x + dx, wy, z + dz, BLOCK_AIR);
        }
      }
    }
    // Tor aus Holz mit zwei Laternen, damit der Eingang auffällt
    const [ox, oz] = [Math.cos(a0), Math.sin(a0)];
    const wideX = Math.abs(ox) >= Math.abs(oz);
    for (const s of [-2, 2]) {
      const [px, pz] = wideX ? [mx + s, mz] : [mx, mz + s];
      const h = surface(px, pz);
      for (let wy = Math.min(h, top) + 1; wy <= top + 4; wy += 1) moebel.set(px, wy, pz, BLOCK_WOOD);
      moebel.set(px, top + 6, pz, BLOCK_LANTERN);
    }
    for (let s = -2; s <= 2; s += 1) moebel.set(wideX ? mx + s : mx, top + 5, wideX ? mz : mz + s, BLOCK_PLANKS);
    return [mx, top, mz];
  }
  return null;
}

/** Schreibt Hallen, Gänge, Stollen, Rampen und Nester in einen Chunk der Version 3 (Weltkoordinaten der Version 3). */
export function applyHoehlen(blocks: Uint8Array, cx: number, cy: number, cz: number, seedHash: number): void {
  const key = chunkKey([cx, cy, cz]);
  const rx = Math.floor((cx * CHUNK_SIZE) / HOEHLEN_REGION);
  const rz = Math.floor((cz * CHUNK_SIZE) / HOEHLEN_REGION);
  // Halle, Rampe und Bögen bleiben in ihrer Region; nur die Wege reichen in die Region im Osten bzw. Süden.
  const plans = [hoehlenInRegion(rx - 1, rz, seedHash), hoehlenInRegion(rx, rz - 1, seedHash), hoehlenInRegion(rx, rz, seedHash)];
  for (const p of plans) {
    const list = p.hohl.get(key);
    if (!list) continue;
    for (let i = 0; i < list.length; i += 2) {
      const b = list[i + 1]!;
      if ((b & FILL) === 0) blocks[list[i]!] = b;
      else if (blocks[list[i]!] === BLOCK_AIR) blocks[list[i]!] = b & 0xff;
    }
  }
  for (const p of plans) {
    const list = p.moebel.get(key);
    if (list) for (let i = 0; i < list.length; i += 2) blocks[list[i]!] = list[i + 1]!;
  }
}

/** Nest einer Höhle an dieser Kisten-Stelle (Version 3), sonst `null`. */
export function nestAt(wx: number, wy: number, wz: number, seedHash: number): HoehlenHalle | null {
  const h = halleInRegion(Math.floor(wx / HOEHLEN_REGION), Math.floor(wz / HOEHLEN_REGION), seedHash);
  return h.nest && h.nest[0] === wx && h.nest[1] === wy && h.nest[2] === wz ? h : null;
}

/** Nester im Umkreis von `radius` Blöcken (Version 3), nächste zuerst. */
export function nesterUm(wx: number, wz: number, radius: number, seedHash: number): (readonly [number, number, number])[] {
  const out: (readonly [number, number, number])[] = [];
  for (let rz = Math.floor((wz - radius) / HOEHLEN_REGION); rz <= Math.floor((wz + radius) / HOEHLEN_REGION); rz += 1) {
    for (let rx = Math.floor((wx - radius) / HOEHLEN_REGION); rx <= Math.floor((wx + radius) / HOEHLEN_REGION); rx += 1) {
      const { nest } = halleInRegion(rx, rz, seedHash);
      if (nest && Math.hypot(nest[0] - wx, nest[2] - wz) <= radius) out.push(nest);
    }
  }
  return out.sort((a, b) => Math.hypot(a[0] - wx, a[2] - wz) - Math.hypot(b[0] - wx, b[2] - wz));
}
