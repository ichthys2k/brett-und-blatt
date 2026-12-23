import {
  BLOCK_AIR,
  BLOCK_BRICK,
  BLOCK_COBBLE,
  BLOCK_DUNKELHOLZ,
  BLOCK_GLUEHPILZ,
  BLOCK_KISTE,
  BLOCK_LANTERN,
  BLOCK_LEHM,
  BLOCK_LEUCHTSTEIN,
  BLOCK_MARMOR,
  BLOCK_MOOS,
  BLOCK_PLANKS,
  BLOCK_ROOF,
  BLOCK_SCHILD,
  BLOCK_STONE,
  BLOCK_TABLE,
  BLOCK_WATER,
  BLOCK_WOLLE_GELB,
  BLOCK_WOLLE_LILA,
  BLOCK_WOLLE_ROT,
  BLOCK_WOLLE_SCHWARZ,
  BLOCK_WOLLE_WEISS,
  BLOCK_WOOD,
  VOXEL_WATER_LEVEL,
  chunkIndex,
  chunkKey,
  voxelHash2D,
} from './chunks';
import { CHUNK_SIZE, CHUNK_VOLUME } from '../light/types';
import { terrainColumnHeightGen2 } from './biome';
import { strukturBedeckt } from './strukturen';

/*
 * Dungeons der Generator-Version 3 (#2230, Etappe 6). Sie liegen auf den Grenzen zwischen den Höhlen-Regionen: Dort kommt keine
 * Halle und keine Rampe hin, und die Gänge laufen tiefer darunter durch. Aufbau immer gleich: Häuschen mit Warnschild, Wendeltreppe,
 * zwei Räume aus geprüften Bausteinen, Rastplatz, Bossraum mit Truhe. Alles steht fest aus Seed und Region, für jeden gleich.
 * Rein und ohne three/DOM. Nutzt Bindungen aus `chunks.ts` nur in Funktionen (zyklischer Import bleibt sicher).
 */

export type DungeonThema = 'backstube' | 'wuerfelkeller' | 'schachgewoelbe';
export const DUNGEON_THEMEN: readonly DungeonThema[] = ['backstube', 'wuerfelkeller', 'schachgewoelbe'];
export const DUNGEON_NAMES: Readonly<Record<DungeonThema, string>> = { backstube: 'Alte Backstube', wuerfelkeller: 'Würfelkeller', schachgewoelbe: 'Schachgewölbe' };

const REGION = 64;
/** Bodenblock aller Räume; Gänge und Stollen darunter enden spätestens bei Höhe 10. */
export const DUNGEON_FLOOR = 12;
/** Hülle quer: `-9 … 8` um die Regionsgrenze, innen 16 breit. */
const U0 = -9;
const U1 = 8;
/** Trennwände längs: Treppe, Raum 1, Raum 2, Rastplatz, Bossraum. */
const WAENDE = [0, 8, 20, 32, 39, 58] as const;
const ROOM_H = 6;
const BOSS_H = 8;
/** Blöcke je Umdrehung der Wendeltreppe. */
const TURN = 8;
/** So weit vom Ursprung beginnt frühestens ein Dungeon. */
const START_FREE = 60;
const NONE = 255;

export interface DungeonRaum {
  /** Innenmaße in Weltblöcken (einschließlich). */
  min: readonly [number, number];
  max: readonly [number, number];
}

export interface DungeonPlan {
  region: readonly [number, number];
  thema: DungeonThema;
  /** Höhe der Füße in allen Räumen. */
  y: number;
  /** Boden vor der Tür an der Oberfläche. */
  eingang: readonly [number, number, number];
  schild: readonly [number, number, number];
  treppe: DungeonRaum;
  /** Räume 1 und 2, dann der Bossraum. */
  raeume: readonly [DungeonRaum, DungeonRaum];
  rast: DungeonRaum;
  arena: DungeonRaum;
  /** Tür des Bossraums (Füße, Mitte). */
  tor: readonly [number, number];
  /** Wasserbecken der Backstube: Mitten in Weltkoordinaten. */
  becken: readonly (readonly [number, number])[];
  truhe: readonly [number, number, number];
  /** Rotes Siegel über der Truhe; der Sieg macht daraus einen Leuchtstein (`DUNGEON_SIEG_BLOCK`). */
  siegel: readonly [number, number, number];
  /** Fester Block je Zelle und Chunk; 255 = gehört nicht zum Dungeon. */
  cells: ReadonlyMap<string, Uint8Array>;
}

export const dungeonSiegBlock = (): number => BLOCK_LEUCHTSTEIN;

class Bau {
  readonly cells = new Map<string, Uint8Array>();
  constructor(
    private readonly x0: number,
    private readonly z0: number,
    private readonly flip: boolean,
  ) {}
  /** Weltspalte zu Plan-Koordinaten (quer u, längs v). */
  at(u: number, v: number): readonly [number, number] {
    return this.flip ? [this.x0 - 1 - u, this.z0 + WAENDE[5] - v] : [this.x0 + u, this.z0 + v];
  }
  set(u: number, y: number, v: number, block: number): void {
    const [x, z] = this.at(u, v);
    const [cx, cy, cz] = [Math.floor(x / CHUNK_SIZE), Math.floor(y / CHUNK_SIZE), Math.floor(z / CHUNK_SIZE)];
    const key = chunkKey([cx, cy, cz]);
    let list = this.cells.get(key);
    if (!list) this.cells.set(key, (list = new Uint8Array(CHUNK_VOLUME).fill(NONE)));
    list[chunkIndex(x - cx * CHUNK_SIZE, y - cy * CHUNK_SIZE, z - cz * CHUNK_SIZE)] = block;
  }
  box(u0: number, u1: number, y0: number, y1: number, v0: number, v1: number, block: number): void {
    for (let v = v0; v <= v1; v += 1) for (let y = y0; y <= y1; y += 1) for (let u = u0; u <= u1; u += 1) this.set(u, y, v, block);
  }
  raum(v0: number, v1: number, u0 = U0 + 1, u1 = U1 - 1): DungeonRaum {
    const a = this.at(u0, v0);
    const b = this.at(u1, v1);
    return { min: [Math.min(a[0], b[0]), Math.min(a[1], b[1])], max: [Math.max(a[0], b[0]), Math.max(a[1], b[1])] };
  }
}

const roll = (rx: number, rz: number, seedHash: number, salt: number): number => voxelHash2D(rx, rz, seedHash ^ salt);

interface Farben {
  wand: number;
  boden: number;
  boden2: number;
  decke: number;
  akzent: number;
}
const farbenOf = (t: DungeonThema): Farben =>
  t === 'backstube'
    ? { wand: BLOCK_BRICK, boden: BLOCK_COBBLE, boden2: BLOCK_LEHM, decke: BLOCK_PLANKS, akzent: BLOCK_LEHM }
    : t === 'wuerfelkeller'
      ? { wand: BLOCK_DUNKELHOLZ, boden: BLOCK_PLANKS, boden2: BLOCK_WOLLE_ROT, decke: BLOCK_DUNKELHOLZ, akzent: BLOCK_WOLLE_WEISS }
      : { wand: BLOCK_STONE, boden: BLOCK_MARMOR, boden2: BLOCK_WOLLE_SCHWARZ, decke: BLOCK_STONE, akzent: BLOCK_MARMOR };

/** Einrichtung eines Raums (11 lang, 16 breit); die Mitte `u` −2 … 1 bleibt in jedem Baustein frei. */
type Baustein = (b: Bau, v0: number, f: Farben) => void;
const F = DUNGEON_FLOOR;
export const DUNGEON_BAUSTEINE: readonly Baustein[] = [
  // Vier Säulen
  (b, v0, f) => {
    for (const u of [-5, 4]) for (const v of [2, 8]) b.box(u, u, F + 1, F + ROOM_H - 1, v0 + v, v0 + v, f.akzent);
  },
  // Zwei lange Tische an den Seiten
  (b, v0, f) => {
    for (const u of [-6, 5]) {
      b.box(u, u, F + 1, F + 1, v0 + 2, v0 + 8, BLOCK_TABLE);
      b.set(u, F + 1, v0 + 5, f.akzent);
    }
  },
  // Halbhohe Mauern, versetzt: Deckung gegen alles, was geradeaus kommt
  (b, v0, f) => {
    b.box(-7, -3, F + 1, F + 2, v0 + 3, v0 + 3, f.wand);
    b.box(2, 6, F + 1, F + 2, v0 + 7, v0 + 7, f.wand);
  },
  // Kisten- und Klötzchenstapel in den Ecken
  (b, v0, f) => {
    for (const [u, v] of [[-8, 0], [7, 0], [-8, 10], [7, 10]] as const) {
      const [du, dv] = [u < 0 ? 1 : -1, v === 0 ? 1 : -1];
      b.box(u, u, F + 1, F + 2, v0 + v, v0 + v, f.akzent);
      b.set(u + du, F + 1, v0 + v, f.akzent);
      b.set(u, F + 1, v0 + v + dv, f.akzent);
    }
  },
];

const planCache = new Map<string, DungeonPlan | null>();
const PLAN_CACHE_MAX = 48;

/** Dungeon an der Westgrenze der Region `(rx, rz)` oder `null`; das Ergebnis wird zwischengespeichert. */
export function dungeonInRegion(rx: number, rz: number, seedHash: number): DungeonPlan | null {
  // Schachbrett: nie zwei hintereinander, damit Treppenhaus und Bossraum des nächsten sich nicht stören.
  if (((rx + rz) & 1) !== (seedHash & 1)) return null;
  const key = `${seedHash}:${rx},${rz}`;
  const have = planCache.get(key);
  if (have !== undefined) return have;
  const plan = planDungeon(rx, rz, seedHash);
  if (planCache.size >= PLAN_CACHE_MAX) planCache.delete(planCache.keys().next().value as string);
  planCache.set(key, plan);
  return plan;
}

const SEITEN = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const;
/** Winkel 0 … 1 auf der Treppe, ab der unteren Tür (`v` positiv) über `u` positiv. */
const winkel = (a: number, b: number): number => (Math.atan2(a, b) / (Math.PI * 2) + 1) % 1;

interface Platz {
  flip: boolean;
  uc: number;
  top: number;
  seite: number;
}

function planDungeon(rx: number, rz: number, seedHash: number): DungeonPlan | null {
  const x0 = rx * REGION;
  const z0 = rz * REGION + 2;
  const nx = Math.max(x0 + U0, Math.min(0, x0 + U1));
  const nz = Math.max(z0 - 6, Math.min(0, z0 + WAENDE[5] + 6));
  if (Math.hypot(nx, nz) < START_FREE) return null;
  const known = new Map<number, number>();
  const surface = (x: number, z: number): number => {
    const key = (x + 8192) * 32768 + z + 8192;
    let h = known.get(key);
    if (h === undefined) known.set(key, (h = terrainColumnHeightGen2(x, z, seedHash) + 16));
    return h;
  };
  // Überall genug Dach: erst grob, dann jede Spalte.
  for (const step of [6, 1]) {
    for (let v = 0; v <= WAENDE[5]; v += step) {
      for (let u = U0; u <= U1; u += step) {
        const boss = v >= WAENDE[4] - 1 || v <= WAENDE[5] - WAENDE[4];
        if (surface(x0 + u, z0 + v) < F + (boss ? BOSS_H : ROOM_H) + 3) return null;
        if (step === 6 && strukturBedeckt(x0 + u, z0 + v, seedHash, 4)) return null;
      }
    }
  }
  const platz = findPlatz(rx, rz, seedHash, x0, z0, surface);
  if (!platz) return null;
  const { flip, uc, top, seite } = platz;
  // Reihum über das Schachbrett, damit alle drei nah beieinander vorkommen
  const thema = DUNGEON_THEMEN[(((Math.floor((rx + rz) / 2) - Math.floor((rx - rz) / 2) + seedHash) % 3) + 3) % 3]!;
  const f = farbenOf(thema);
  const b = new Bau(x0, z0, flip);

  // Hülle: Boden, Decke und Wände in einem Stück, dann die Räume aushöhlen
  for (let i = 1; i < 5; i += 1) {
    const [v0, v1] = [WAENDE[i]!, WAENDE[i + 1]!];
    const h = i === 4 ? BOSS_H : ROOM_H;
    b.box(U0, U1, F - 1, F, v0, v1, f.wand);
    b.box(U0, U1, F + 1, F + h, v0, v1, f.wand);
    b.box(U0, U1, F + h + 1, F + h + 1, v0, v1, f.decke);
  }
  for (let i = 1; i < 5; i += 1) {
    const [v0, v1] = [WAENDE[i]! + 1, WAENDE[i + 1]! - 1];
    const h = i === 4 ? BOSS_H : ROOM_H;
    b.box(U0 + 1, U1 - 1, F + 1, F + h, v0, v1, BLOCK_AIR);
    for (let v = v0; v <= v1; v += 1) {
      for (let u = U0 + 1; u <= U1 - 1; u += 1) {
        const dunkel = i === 4 ? ((Math.floor((u + 8) / 2) + Math.floor((v - 41) / 2)) & 1) === 1 : thema === 'schachgewoelbe' ? ((u + v) & 1) === 1 : u === -3 || u === 2;
        b.set(u, F, v, dunkel ? f.boden2 : f.boden);
      }
    }
    // Durchgang zum nächsten Raum: zwei breit, drei hoch
    if (i < 4) b.box(-1, 0, F + 1, F + 3, WAENDE[i + 1]!, WAENDE[i + 1]!, BLOCK_AIR);
    if (i < 4) b.box(-1, 0, F, F, WAENDE[i + 1]!, WAENDE[i + 1]!, f.boden);
  }

  // Räume 1 und 2
  const first = Math.floor(roll(rx, rz, seedHash, 0x4b02) * DUNGEON_BAUSTEINE.length);
  const second = (first + 1 + Math.floor(roll(rx, rz, seedHash, 0x4b03) * (DUNGEON_BAUSTEINE.length - 1))) % DUNGEON_BAUSTEINE.length;
  [first, second].forEach((k, i) => {
    const v0 = WAENDE[1 + i]! + 1;
    DUNGEON_BAUSTEINE[k]!(b, v0, f);
    for (const u of [-5, 4]) b.set(u, F + ROOM_H, v0 + 5, BLOCK_LANTERN);
  });

  // Rastplatz: Moos, Bänke und viel Licht
  const r0 = WAENDE[3] + 1;
  b.box(-6, -4, F, F, r0 + 1, r0 + 4, BLOCK_MOOS);
  b.box(3, 5, F, F, r0 + 1, r0 + 4, BLOCK_MOOS);
  for (const u of [-5, 4]) {
    b.set(u, F, r0 + 2, BLOCK_LEUCHTSTEIN);
    b.set(u, F + ROOM_H, r0 + 3, BLOCK_LANTERN);
  }
  for (const u of [-8, 7]) {
    b.box(u, u, F + 1, F + 1, r0 + 1, r0 + 4, BLOCK_PLANKS);
    b.set(u, F + 1, r0, BLOCK_GLUEHPILZ);
  }

  // Bossraum: Felder 2 × 2 von v 41 bis 56, Truhe an der hinteren Wand
  const becken: (readonly [number, number])[] = [];
  if (thema === 'backstube') {
    for (const u of [-6, 4]) {
      for (const v of [43, 53]) {
        b.box(u, u + 1, F, F, v, v + 1, BLOCK_WATER);
        const p = b.at(u, v);
        const q = b.at(u + 1, v + 1);
        becken.push([(p[0] + q[0] + 1) / 2, (p[1] + q[1] + 1) / 2]);
      }
    }
    // Backöfen als Nischen in den Seitenwänden
    for (const v of [48, 50]) for (const u of [U0, U1]) b.set(u, F + 1, v, BLOCK_LEUCHTSTEIN);
  } else if (thema === 'wuerfelkeller') {
    // Augen eines Würfels an den Seitenwänden
    for (const u of [U0, U1]) for (const [y, v] of [[2, 46], [2, 51], [4, 48], [4, 49], [6, 46], [6, 51]] as const) b.set(u, F + y, v, BLOCK_WOLLE_WEISS);
  }
  for (const u of [U0, U1]) for (const v of [44, 53]) b.set(u, F + 3, v, BLOCK_LANTERN);
  // Farbige Fahne neben der Truhe und eine Schwelle vor dem Bossraum
  const fahne = thema === 'backstube' ? BLOCK_WOLLE_GELB : thema === 'wuerfelkeller' ? BLOCK_WOLLE_ROT : BLOCK_WOLLE_LILA;
  for (const u of [-3, 2]) b.box(u, u, F + 2, F + 5, WAENDE[5], WAENDE[5], fahne);
  b.box(-1, 0, F, F, WAENDE[4], WAENDE[4], fahne);
  for (const u of [-2, 1]) b.box(u, u, F + 1, F + 3, WAENDE[4], WAENDE[4], f.akzent);
  b.set(-1, F + 1, 57, BLOCK_KISTE);
  b.set(-1, F + 3, WAENDE[5], BLOCK_WOLLE_ROT);

  treppenhaus(b, uc, top, seite, f);

  const w = (u: number, y: number, v: number): readonly [number, number, number] => {
    const [x, z] = b.at(u, v);
    return [x, y, z];
  };
  const [sa, sb] = SEITEN[seite]!;
  const tor = b.at(-1, WAENDE[4] + 2);
  return {
    region: [rx, rz],
    thema,
    y: F + 1,
    eingang: w(uc + sa * 6, top, 4 + sb * 6),
    schild: w(uc + sa * 5 + (sa === 0 ? 2 : 0), top + 1, 4 + sb * 5 + (sb === 0 ? 2 : 0)),
    treppe: b.raum(1, 7, uc - 3, uc + 3),
    raeume: [b.raum(WAENDE[1] + 1, WAENDE[2] - 1), b.raum(WAENDE[2] + 1, WAENDE[3] - 1)],
    rast: b.raum(WAENDE[3] + 1, WAENDE[4] - 1),
    arena: b.raum(WAENDE[4] + 1, WAENDE[5] - 1),
    tor: [tor[0] + (flip ? 0 : 1), tor[1] + 0.5],
    becken,
    truhe: w(-1, F + 1, 57),
    siegel: w(-1, F + 3, WAENDE[5]),
    cells: b.cells,
  };
}

/** Oberer Ausgang: Seite, an der die Treppe eben auf den gewachsenen Boden führt. */
function findPlatz(rx: number, rz: number, seedHash: number, x0: number, z0: number, surface: (x: number, z: number) => number): Platz | null {
  const first = Math.floor(roll(rx, rz, seedHash, 0x4b04) * 6);
  for (let k = 0; k < 6; k += 1) {
    const i = (first + k) % 6;
    const flip = i >= 3;
    const uc = [-1, -5, 3][i % 3]!;
    const b = new Bau(x0, z0, flip);
    for (let seite = 0; seite < 4; seite += 1) {
      const [sa, sb] = SEITEN[seite]!;
      // Quer darf der Vorplatz nicht in die Rampe der Nachbarhalle reichen; längs nach innen ist Platz.
      if (sa !== 0 && Math.abs(uc + sa * 8 + 0.5) > 9.5) continue;
      const outside = b.at(uc + sa * 6, 4 + sb * 6);
      const top = surface(outside[0], outside[1]);
      if (top < VOXEL_WATER_LEVEL + 16 + 2 || top > 46 || !landung(top, seite)) continue;
      let ok = true;
      for (let out = 5; out <= 8 && ok; out += 1) {
        for (let q = -2; q <= 2 && ok; q += 1) {
          const [x, z] = b.at(uc + sa * out + (sa === 0 ? q : 0), 4 + sb * out + (sb === 0 ? q : 0));
          const h = surface(x, z);
          ok = Math.abs(h - top) <= 1 && !strukturBedeckt(x, z, seedHash, 2);
        }
      }
      if (ok) return { flip, uc, top, seite };
    }
  }
  return null;
}

/** Liegt die Mitte dieser Seite auf dem oberen Absatz der Treppe (mit Kopffreiheit über der Stufe darunter)? */
function landung(top: number, seite: number): boolean {
  const [a, b] = SEITEN[seite]!;
  for (const side of [-1, 0, 1]) {
    const w = winkel(a * 3 + (a === 0 ? side : 0), b * 3 + (b === 0 ? side : 0));
    const below = (((top - F - Math.floor(w * TURN)) % TURN) + TURN) % TURN;
    if (below !== 0 && below < 5) return false;
  }
  return true;
}

function treppenhaus(b: Bau, uc: number, top: number, seite: number, f: Farben): void {
  const vc = 4;
  const roof = top + 5;
  // Vorplatz und Raum über dem Häuschen: Bäume und Hang weichen
  b.box(uc - 4, uc + 4, F - 1, roof - 1, vc - 4, vc + 4, f.wand);
  for (let i = -4; i <= 4; i += 1) for (let j = -4; j <= 4; j += 1) b.set(uc + i, roof, vc + j, BLOCK_ROOF);
  b.box(uc - 3, uc + 3, roof + 1, roof + 1, vc - 3, vc + 3, BLOCK_ROOF);
  b.box(uc - 2, uc + 2, roof + 2, roof + 6, vc - 2, vc + 2, BLOCK_AIR);
  for (let q = -3; q <= 3; q += 1) {
    for (let p = -3; p <= 3; p += 1) {
      if (Math.abs(p) <= 1 && Math.abs(q) <= 1) continue;
      const step = Math.floor(winkel(p, q) * TURN);
      for (let y = F + 1 + step; y < roof; y += 1) b.set(uc + p, y, vc + q, BLOCK_AIR);
      let last = F + step;
      for (let y = F + step; y <= top; y += TURN) {
        b.set(uc + p, y, vc + q, BLOCK_COBBLE);
        last = y;
      }
      // Oberer Absatz auf Höhe der Tür
      if (top - last >= 5) b.set(uc + p, top, vc + q, f.boden);
    }
  }
  // Leuchtsteine in der Spindel
  for (let y = F + 3, k = 0; y < top + 3; y += 3, k += 1) b.set(uc + [1, 0, -1, 0][k % 4]!, y, vc + [0, -1, 0, 1][k % 4]!, BLOCK_LEUCHTSTEIN);
  // Untere Tür
  b.box(uc, uc + 1, F + 1, F + 3, WAENDE[1], WAENDE[1], BLOCK_AIR);
  // Obere Tür, Vorplatz, Laternen und Warnschild
  const [sa, sb] = SEITEN[seite]!;
  const out = (o: number, q: number): readonly [number, number] => [uc + sa * o + (sa === 0 ? q : 0), vc + sb * o + (sb === 0 ? q : 0)];
  for (let o = 5; o <= 8; o += 1) {
    for (let q = -2; q <= 2; q += 1) {
      const [u, v] = out(o, q);
      if (o <= 6) b.set(u, top, v, BLOCK_COBBLE);
      for (let y = top + (o <= 6 ? 1 : 2); y <= top + 7; y += 1) b.set(u, y, v, BLOCK_AIR);
    }
  }
  for (const q of [-1, 0, 1]) for (let y = 1; y <= 3; y += 1) b.set(out(4, q)[0], top + y, out(4, q)[1], BLOCK_AIR);
  for (const q of [-2, 2]) {
    const [u, v] = out(4, q);
    b.box(u, u, top + 1, top + 3, v, v, BLOCK_WOOD);
    b.set(out(5, q)[0], top + 4, out(5, q)[1], BLOCK_LANTERN);
  }
  const [u, v] = out(5, 2);
  b.set(u, top + 1, v, BLOCK_SCHILD);
}

/** Schreibt Dungeons in einen Chunk der Version 3, nach den Höhlen. */
export function applyDungeons(blocks: Uint8Array, cx: number, cy: number, cz: number, seedHash: number): void {
  // Nur die beiden Chunk-Spalten an einer Regionsgrenze
  const m = ((cx % 4) + 4) % 4;
  if (m !== 0 && m !== 3) return;
  const rx = Math.floor((cx + 1) / 4);
  const rz = Math.floor(cz / 4);
  const n = ((cz % 4) + 4) % 4;
  const key = chunkKey([cx, cy, cz]);
  for (const r of n === 0 ? [rz - 1, rz] : n === 3 ? [rz, rz + 1] : [rz]) {
    const list = dungeonInRegion(rx, r, seedHash)?.cells.get(key);
    if (list) for (let i = 0; i < CHUNK_VOLUME; i += 1) if (list[i] !== NONE) blocks[i] = list[i]!;
  }
}

/** Dungeon, zu dessen Bauwerk diese Zelle gehört, mit dem Block, den der Plan dort vorsieht; sonst `null`. */
export function dungeonZelle(wx: number, wy: number, wz: number, seedHash: number): { plan: DungeonPlan; block: number } | null {
  const [cx, cy, cz] = [Math.floor(wx / CHUNK_SIZE), Math.floor(wy / CHUNK_SIZE), Math.floor(wz / CHUNK_SIZE)];
  const m = ((cx % 4) + 4) % 4;
  if (m !== 0 && m !== 3) return null;
  const rx = Math.floor((cx + 1) / 4);
  const rz = Math.floor(cz / 4);
  const key = chunkKey([cx, cy, cz]);
  const i = chunkIndex(wx - cx * CHUNK_SIZE, wy - cy * CHUNK_SIZE, wz - cz * CHUNK_SIZE);
  for (const r of [rz, rz - 1, rz + 1]) {
    const plan = dungeonInRegion(rx, r, seedHash);
    const block = plan?.cells.get(key)?.[i];
    if (plan && block !== undefined && block !== NONE) return { plan, block };
  }
  return null;
}

/** Nächste Dungeons im Umkreis von `radius` Blöcken um den Eingang, nächste zuerst. */
export function dungeonsUm(wx: number, wz: number, radius: number, seedHash: number): DungeonPlan[] {
  const out: DungeonPlan[] = [];
  const d = (p: DungeonPlan) => Math.hypot(p.eingang[0] - wx, p.eingang[2] - wz);
  for (let rz = Math.floor((wz - radius) / REGION) - 1; rz <= Math.floor((wz + radius) / REGION); rz += 1) {
    for (let rx = Math.floor((wx - radius) / REGION); rx <= Math.floor((wx + radius) / REGION) + 1; rx += 1) {
      const p = dungeonInRegion(rx, rz, seedHash);
      if (p && d(p) <= radius) out.push(p);
    }
  }
  return out.sort((a, b) => d(a) - d(b));
}
