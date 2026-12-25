import { Rng } from '@brett-und-blatt/engine';

import { KITS, PARCOURS, isParcours, type KitId, type KitPart, type Rect } from './saetze';
import { turned, type Part, type Rise, type Trim } from './teile';

/*
 * Setzt die Bausätze auf die Karte. Wie der Wald gehören die Bauten zur Karte, nicht zum Spielstand: Jedes Gerät berechnet sie aus
 * Kartenkennung und Höhenfeld gleich (`buildingsOf` in `map.ts`), sie gehen weder in Rahmen noch in den Übergabe-Stand.
 */

/** Wunsch eines Orts: so viele Bauten je Bausatz; feste Lagen (relativ zur Ortsmitte) nur für die Wahrzeichen. */
export interface SitePlan {
  kits: Partial<Record<KitId, number>>;
  fixed?: readonly { kit: KitId; x: number; z: number; turn?: number }[];
}

/** Leiter an einer Wand: Punkt an der Wand, Richtung von ihr weg, unten und oben (Füße). */
export interface Ladder {
  x: number;
  z: number;
  nx: number;
  nz: number;
  y0: number;
  y1: number;
}

/** Fertig gesetztes Bauwerk in Kartenkoordinaten. */
export interface Building {
  /** Bausatz; `kenney` = fest gesetzte Teile aus dem Kenney-Baukasten (`kenney.ts`). */
  kit: KitId | 'kenney';
  /** Kennung des Orts, zu dem es gehört. */
  place: string;
  x: number;
  z: number;
  turn: number;
  parts: readonly Part[];
  trims: readonly Trim[];
  ladders?: readonly Ladder[];
  /** Hülle aller Bauteile. */
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  y1: number;
  loot: readonly { x: number; y: number; z: number }[];
  fine: boolean;
}

/** Rand um ein Bauwerk, in dem Bots genau (statt auf dem groben Raster) laufen. */
export const ZONE = 2.5;
/** Größter Höhenunterschied unter einem Haus; die Rampe vor der Tür gleicht ihn aus. */
const MAX_DROP = 1.5;
/** Steigung der Rampen vor Türen. */
const APRON = 0.5;

type Ground = (x: number, z: number) => number;

function range(ground: Ground, r: Rect): { min: number; max: number } {
  let [min, max] = [Infinity, -Infinity];
  const nx = Math.max(1, Math.ceil((r.x1 - r.x0) / 2));
  const nz = Math.max(1, Math.ceil((r.z1 - r.z0) / 2));
  for (let i = 0; i <= nx; i += 1) {
    for (let j = 0; j <= nz; j += 1) {
      const y = ground(r.x0 + ((r.x1 - r.x0) * i) / nx, r.z0 + ((r.z1 - r.z0) * j) / nz);
      min = Math.min(min, y);
      max = Math.max(max, y);
    }
  }
  return { min, max };
}

function rectOf(p: Rect, x: number, z: number, turn: number): Rect {
  const [ax, az] = turned(p.x0, p.z0, turn);
  const [bx, bz] = turned(p.x1, p.z1, turn);
  return { x0: x + Math.min(ax, bx), x1: x + Math.max(ax, bx), z0: z + Math.min(az, bz), z1: z + Math.max(az, bz) };
}

/** Stellt einen Bausatz auf das Gelände. */
export function erect(kit: KitId, place: string, x: number, z: number, turn: number, ground: Ground): Building {
  const def = KITS[kit];
  const mods = def.mods ?? [{ x0: -def.hw, x1: def.hw, z0: -def.hd, z1: def.hd }];
  const levels = mods.map((m) => range(ground, rectOf(m, x, z, turn)).max + 0.06);
  const levelOf = (p: { mod?: number }): number => levels[p.mod ?? 0]!;
  const parts: Part[] = def.parts.map((p: KitPart): Part => {
    const r = rectOf(p, x, z, turn);
    const base = p.land ? ground((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2) : levelOf(p);
    // Was auf dem Boden steht, reicht am Hang bis unter die tiefste Stelle.
    const y0 = p.y0 <= 0 ? Math.min(base + p.y0, range(ground, r).min - 0.6) : base + p.y0;
    return { ...r, y0, y1: base + p.y1, skin: p.skin, ...(p.snow ? { snow: true } : {}), ...(p.bounce ? { bounce: p.bounce } : {}), ...(p.run ? { run: true } : {}), ...(p.up === undefined ? {} : { up: ((p.up + turn) % 4) as Rise, lo: base + p.lo! }) };
  });
  // Rampen vor den Türen, so lang, wie das Gelände darunter es verlangt.
  for (const d of def.doors) {
    const level = levelOf(d) + (d.y ?? 0);
    const at = (len: number): number => {
      const [dx, dz] = turned(d.out === 0 ? d.x + len : d.x, d.out === 1 ? d.z + len : d.out === 3 ? d.z - len : d.z, turn);
      return ground(x + dx, z + dz);
    };
    let len = 0.6;
    while (len < 9 && at(len) < level - len * APRON) len += 0.2;
    if (level - at(0.6) < 0.2) continue;
    const local: Rect = d.out === 1 ? { x0: d.x - d.w / 2, x1: d.x + d.w / 2, z0: d.z, z1: d.z + len } : { x0: d.x - d.w / 2, x1: d.x + d.w / 2, z0: d.z - len, z1: d.z };
    const r = rectOf(local, x, z, turn);
    parts.push({ ...r, y0: range(ground, r).min - 0.6, lo: Math.min(level - 0.05, at(len)), y1: level, up: (((d.out + 2) % 4) + turn) % 4 as Rise, skin: 'boden' });
  }
  const point = ([px, py, pz]: Trim['a'], level: number): [number, number, number] => {
    const [tx, tz] = turned(px, pz, turn);
    return [x + tx, level + py, z + tz];
  };
  const trims = def.trims.map((t): Trim => ({ a: point(t.a, levelOf(t)), b: point(t.b, levelOf(t)), w: t.w, skin: t.skin }));
  const ladders = def.ladders?.map((l): Ladder => {
    const [lx, lz] = turned(l.x, l.z, turn);
    const [nx, nz] = turned(l.out === 0 ? 1 : l.out === 2 ? -1 : 0, l.out === 1 ? 1 : l.out === 3 ? -1 : 0, turn);
    const level = levelOf(l);
    return { x: x + lx, z: z + lz, nx, nz, y0: l.y0 <= 0 ? Math.min(level + l.y0, ground(x + lx + nx * 0.5, z + lz + nz * 0.5) - 0.2) : level + l.y0, y1: level + l.y1 };
  });
  const loot = def.loot.map((l) => {
    const [tx, tz] = turned(l.x, l.z, turn);
    return { x: x + tx, z: z + tz, y: l.land ? ground(x + tx, z + tz) : levelOf(l) + l.y };
  });
  const hull = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity, y1: -Infinity };
  for (const p of parts) {
    hull.x0 = Math.min(hull.x0, p.x0);
    hull.x1 = Math.max(hull.x1, p.x1);
    hull.z0 = Math.min(hull.z0, p.z0);
    hull.z1 = Math.max(hull.z1, p.z1);
    hull.y1 = Math.max(hull.y1, p.y1);
  }
  return { kit, place, x, z, turn, parts, trims, ...(ladders ? { ladders } : {}), ...hull, loot, fine: def.fine };
}

export interface SiteWorld {
  id: string;
  places: readonly { id: string; x: number; z: number; r: number }[];
  campfires: readonly { x: number; z: number }[];
  ground: Ground;
  /** Entfernung zum nächsten Weg, wenn einer nah ist. */
  pathNear: (x: number, z: number) => number;
}

const apart = (a: Rect, b: Rect, gap: number): boolean => a.x0 - gap > b.x1 || a.x1 + gap < b.x0 || a.z0 - gap > b.z1 || a.z1 + gap < b.z0;

/** Verteilt die Bauten aller Orte: auf ebenen Stellen, neben Wegen und Feuern, mit Gassen dazwischen. */
export function settle(world: SiteWorld, plans: Readonly<Record<string, SitePlan>>): Building[] {
  const rng = Rng.fromSeed(world.id, 'bauten');
  const out: Building[] = [];
  for (const p of world.places) {
    const plan = plans[p.id];
    if (!plan) continue;
    for (const f of plan.fixed ?? []) out.push(erect(f.kit, p.id, p.x + f.x, p.z + f.z, f.turn ?? 0, world.ground));
    for (const kit of ['scheune', 'turm', 'fachwerk', 'huette', 'haeusle'] as const) {
      for (let n = plan.kits[kit] ?? 0; n > 0; n -= 1) {
        for (let i = 0; i < 160; i += 1) {
          // Immer gleich viele Würfe je Versuch.
          const [a, b, t] = [rng.next() * Math.PI * 2, rng.next(), rng.int(4)];
          const d = p.r * (0.12 + 0.76 * Math.sqrt(b));
          const [x, z] = [Math.round(p.x + Math.cos(a) * d), Math.round(p.z + Math.sin(a) * d)];
          const def = KITS[kit];
          const r = rectOf({ x0: -def.hw - 0.5, x1: def.hw + 0.5, z0: -def.hd - 0.5, z1: def.hd + 0.5 }, x, z, t);
          const { min, max } = range(world.ground, r);
          if (max - min > MAX_DROP * (i < 80 ? 0.6 : 1)) continue;
          const reach = Math.hypot(def.hw, def.hd);
          if (world.pathNear(x, z) < reach + 3) continue;
          if (world.campfires.some((c) => !apart(r, { x0: c.x, x1: c.x, z0: c.z, z1: c.z }, 5))) continue;
          // Zwei Randzonen dürfen sich nicht überlappen, auch nicht mit der Rampe vor der Tür.
          if (out.some((o) => !apart(r, o, ZONE * 2 + 2.5))) continue;
          out.push(erect(kit, p.id, x, z, t, world.ground));
          break;
        }
      }
    }
  }
  return [...out, ...courses(world, plans, out)];
}

/** Größter Höhenunterschied unter einem Parcours: Seine Höhen sind auf Sprung und Griff abgestimmt. */
const COURSE_DROP = 0.5;

/**
 * Ein Parcours je Ort, abwechselnd Gerüst und Sprungturm, in einem zweiten Durchgang mit eigenem Zufall: So bleiben die übrigen
 * Bauten, wo sie sind. Er steht am Ortsrand oder daneben, auf ebenem Grund, frei von Wegen, Feuern und anderen Bauten.
 */
function courses(world: SiteWorld, plans: Readonly<Record<string, SitePlan>>, built: readonly Building[]): Building[] {
  const rng = Rng.fromSeed(world.id, 'parcours');
  const out: Building[] = [];
  for (const [n, p] of world.places.filter((q) => plans[q.id]).entries()) {
    const kit = PARCOURS[n % PARCOURS.length]!;
    const def = KITS[kit];
    for (let i = 0; i < 400; i += 1) {
      const [a, b, t] = [rng.next() * Math.PI * 2, rng.next(), rng.int(4)];
      const d = p.r * (0.25 + 1.1 * b);
      const [x, z] = [Math.round(p.x + Math.cos(a) * d), Math.round(p.z + Math.sin(a) * d)];
      const r = rectOf({ x0: -def.hw - 0.5, x1: def.hw + 0.5, z0: -def.hd - 0.5, z1: def.hd + 0.5 }, x, z, t);
      const { min, max } = range(world.ground, r);
      if (max - min > COURSE_DROP) continue;
      if (world.pathNear(x, z) < Math.hypot(def.hw, def.hd) + 2) continue;
      if (world.campfires.some((c) => !apart(r, { x0: c.x, x1: c.x, z0: c.z, z1: c.z }, 5))) continue;
      if ([...built, ...out].some((o) => !apart(r, o, ZONE * 2 + 1))) continue;
      out.push(erect(kit, p.id, x, z, t, world.ground));
      break;
    }
  }
  return out;
}

/** Bauten ohne geschlossenen Grundriss. */
const OPEN: readonly KitId[] = ['ruine', 'wasserfall', 'burgrest', 'pferch', 'schloss', 'quelle'];
/** Umrisse für die Karte: ein Haus als ein Rechteck, offene Bauten als ihre Mauern, Felsen und Zäune. */
export const outlines = (b: Building): readonly Rect[] => (isParcours(b.kit) ? b.parts.filter((p) => p.y1 - p.y0 > 0.2) : b.kit === 'kenney' ? b.parts.filter((p) => p.up === undefined && p.skin !== 'boden' && p.y1 - p.y0 > 0.8) : OPEN.includes(b.kit) ? b.parts.filter((p) => p.up === undefined && (p.skin === 'stein' || p.skin === 'fels' || (b.kit === 'pferch' && p.skin === 'dunkel') || (b.kit === 'schloss' && p.skin === 'putz'))) : [b]);
