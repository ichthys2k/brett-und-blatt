/*
 * Klötzchen-Wesen (#2230, Etappe 1): Datentabelle, Gangarten, Verhalten und Netzform – ohne three, React und DOM.
 *
 * Ein Wesen ist ein Datensatz aus Quadern; ein neues kommt als Eintrag in `MOBS` dazu. Gerechnet wird nur auf dem Gerät,
 * das die Welt führt (`authority`), die anderen gleiten zu den zuletzt gemeldeten Lagen. Wechselt die Führung, rechnet das
 * nächste Gerät mit genau diesen Lagen weiter. Wesen ändern nie Blöcke und erzeugen nie Chunks. In Etappe 1 sind sie in
 * jedem Modus friedlich; `courage` und `maxLight` liest erst Etappe 2.
 */
import {
  LazyVoxelNavGrid, VOXEL_WATER_LEVEL, createNavAgent, gen2Column, hashVoxelSeed, setNavMode, stepNavAgent, terrainHeightFor,
  type NavAgent, type Vec3, type VoxelBiome, type VoxelWorldGrid,
} from '@brett-und-blatt/welt3d/light';
import { hashText, hashUnit } from './tiere';

/** Ein Quader: Mitte (Füße des Wesens = 0, vorn = +Z), Größe in Blöcken, Farbe. */
export interface MobPart {
  at: readonly [number, number, number];
  size: readonly [number, number, number];
  color: string;
}

/** Gangart: eine Funktion bewegt alle Quader eines Wesens (`mobPartPose`). */
export type MobGait = 'huepfen' | 'dehnen' | 'schweben' | 'wippen';

export interface MobDef {
  id: string;
  name: string;
  biomes: readonly VoxelBiome[];
  gait: MobGait;
  /** Tempo in Blöcken je Sekunde. */
  speed: number;
  /** Körper für die Wegfindung. */
  radius: number;
  height: number;
  /** So viele erscheinen zusammen (kleinste, größte Gruppe). */
  group: readonly [number, number];
  wanderRadius: number;
  /** Pause zwischen zwei Wegen in Sekunden. */
  pause: readonly [number, number];
  /** Etappe 2: Mut des Wesens in Punkten; bei 0 zerfällt es zu Bröseln. */
  courage: number;
  /** Etappe 2: Bis zu dieser Helligkeit (0–15) erscheint es im Überlebensmodus; 15 = auch bei Tag. */
  maxLight: number;
  parts: readonly MobPart[];
}

const p = (x: number, y: number, z: number, w: number, h: number, d: number, color: string): MobPart => ({ at: [x, y, z], size: [w, h, d], color });
/** Freundliches Gesicht: zwei Augen und ein Lächeln auf der Vorderseite bei `z`. */
const face = (y: number, z: number, gap: number, s: number, ink = '#2e2622'): MobPart[] => [
  p(-gap, y, z, s, s * 1.4, 0.03, ink),
  p(gap, y, z, s, s * 1.4, 0.03, ink),
  p(0, y - s * 1.9, z, gap * 1.3, s * 0.55, 0.03, ink),
];

/**
 * Alle Wesen. Die Stelle in der Liste ist die Nummer im Netz: neue nur **anhängen**, nie umsortieren.
 * Höchstens `MOB_PARTS_MAX` Quader je Wesen (ein gemeinsames Netz für alle).
 */
export const MOBS: readonly MobDef[] = [
  {
    id: 'kruemling', name: 'Krümling', biomes: ['wiese'], gait: 'huepfen', speed: 1.5, radius: 0.3, height: 0.8, group: [2, 4], wanderRadius: 7, pause: [0.8, 3], courage: 4, maxLight: 7,
    parts: [
      p(0, 0.3, 0, 0.5, 0.44, 0.44, '#e8bd78'), p(-0.27, 0.42, -0.04, 0.2, 0.22, 0.24, '#d9a55b'), p(0.27, 0.22, 0.04, 0.22, 0.2, 0.26, '#f0cd92'),
      p(0.15, 0.58, -0.08, 0.2, 0.16, 0.2, '#f3d7a4'), p(-0.12, 0.6, 0.06, 0.12, 0.12, 0.12, '#cf9648'), p(-0.14, 0.05, 0, 0.14, 0.1, 0.18, '#cf9648'), p(0.13, 0.05, 0, 0.14, 0.1, 0.18, '#cf9648'), ...face(0.38, 0.23, 0.1, 0.06),
    ],
  },
  {
    id: 'teigling', name: 'Teigling', biomes: ['wald', 'wiese'], gait: 'dehnen', speed: 0.9, radius: 0.35, height: 0.95, group: [1, 2], wanderRadius: 6, pause: [1.5, 5], courage: 8, maxLight: 7,
    parts: [
      p(0, 0.36, 0, 0.7, 0.72, 0.62, '#f0dfc0'), p(0, 0.79, 0, 0.5, 0.14, 0.44, '#f7ead2'), p(-0.4, 0.34, 0.04, 0.14, 0.26, 0.2, '#e6d0a9'),
      p(0.4, 0.34, 0.04, 0.14, 0.26, 0.2, '#e6d0a9'), p(-0.23, 0.36, 0.315, 0.1, 0.07, 0.02, '#eba99a'), p(0.23, 0.36, 0.315, 0.1, 0.07, 0.02, '#eba99a'), ...face(0.5, 0.32, 0.14, 0.08),
    ],
  },
  {
    id: 'mehlwolke', name: 'Mehlwolke', biomes: ['wiese', 'wald', 'wueste', 'sumpf'], gait: 'schweben', speed: 1.2, radius: 0.35, height: 1.3, group: [1, 1], wanderRadius: 9, pause: [0.5, 2.5], courage: 5, maxLight: 7,
    parts: [
      p(0, 0.85, 0, 0.44, 0.38, 0.4, '#fbf8f1'), p(-0.3, 0.8, 0.02, 0.26, 0.24, 0.26, '#efe9dc'), p(0.3, 0.83, -0.02, 0.28, 0.26, 0.28, '#f4efe4'),
      p(0.08, 1.12, -0.04, 0.26, 0.2, 0.26, '#ffffff'), p(-0.14, 0.58, -0.06, 0.18, 0.14, 0.18, '#e8e1d2'), p(0.16, 0.5, 0, 0.12, 0.1, 0.12, '#efe9dc'), ...face(0.9, 0.21, 0.1, 0.06),
    ],
  },
  {
    id: 'frostling', name: 'Frostling', biomes: ['schnee'], gait: 'wippen', speed: 1.1, radius: 0.35, height: 1.25, group: [1, 3], wanderRadius: 7, pause: [1, 4], courage: 8, maxLight: 7,
    parts: [
      p(0, 0.24, 0, 0.62, 0.48, 0.58, '#e9f4fb'), p(0, 0.65, 0, 0.48, 0.36, 0.46, '#d8ecf8'), p(0, 0.99, 0, 0.38, 0.32, 0.36, '#f3fafe'),
      p(0, 0.95, 0.27, 0.08, 0.08, 0.2, '#8fd0ee'), p(-0.12, 1.2, 0, 0.07, 0.14, 0.07, '#a9dcf3'), p(0.1, 1.21, -0.03, 0.08, 0.16, 0.08, '#8fd0ee'),
      p(-0.09, 1.05, 0.19, 0.05, 0.07, 0.03, '#27405a'), p(0.09, 1.05, 0.19, 0.05, 0.07, 0.03, '#27405a'), p(0, 0.86, 0.19, 0.13, 0.03, 0.03, '#27405a'),
    ],
  },
];
export const MOB_PARTS_MAX = 14;

/** Gleichzeitig höchstens: Handy, Tablet und VR 12, Rechner 24. */
export const MOB_LIMIT_SMALL = 12;
export const MOB_LIMIT_DESKTOP = 24;
/** So nah und so weit um eine Person entstehen Wesen (Blöcke). */
export const MOB_SPAWN_MIN = 12;
export const MOB_SPAWN_MAX = 28;
/** Weiter als das von allen Personen weg verschwindet ein Wesen. */
export const MOB_DESPAWN = 44;
/** Um den Startplatz entsteht nichts. */
export const MOB_SAFE_RADIUS = 14;
/** So viele Wesen je Person, damit eine einzelne nicht alle bekommt. */
const PER_PLAYER = 8;
const SPAWN_INTERVAL = 0.9;
/** So oft liest das Wegraster Bauten neu (Sekunden). */
const FORGET_INTERVAL = 2;
/** Felder je Wegsuche: kurze Wege, damit ein Bild nie hängt. */
const MAX_NODES = 220;
/** So oft schickt die Raumleitung den Stand (Millisekunden, vier je Sekunde). */
export const MOB_SYNC_MS = 250;
/** Ohne neuen Stand räumen Gäste nach so vielen Sekunden auf. */
const MIRROR_TIMEOUT = 8;

export interface Mob {
  nr: number;
  /** Stelle in `MOBS`. */
  kind: number;
  agent: NavAgent;
  moving: boolean;
  /** Laufende Zeit für die Gangart (Sekunden), je Wesen versetzt. */
  t: number;
  /** Gast: gemeldete Lage, zu der es gleitet. */
  goal: { pos: Vec3; yaw: number } | null;
}

/** Ein Wesen im Netz: Nummer, Art, Lage und Blick in Hundertsteln, Zustand (Bit 0 = geht). */
export type MobTuple = readonly [nr: number, kind: number, x: number, y: number, z: number, yaw: number, state: number];
export type MobNetEvent = { type: 'mobs'; l: MobTuple[]; by: string };

export function isValidMobList(raw: unknown): raw is MobTuple[] {
  return (
    Array.isArray(raw) && raw.length <= 32 &&
    raw.every((m) => Array.isArray(m) && m.length === 7 && m.every((n) => Number.isInteger(n) && Math.abs(n as number) <= 1_000_000_000) && (m[0] as number) > 0 && (m[1] as number) >= 0)
  );
}

const flat = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[2] - b[2]);
const turn = (from: number, to: number, k: number): number => {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + d * k;
};

export interface MobWorldOptions {
  limit: number;
  /** Zufall 0–1; Tests geben einen festen. */
  rand?: () => number;
  /** Startplatz, um den nichts entsteht. */
  home?: readonly [number, number];
}

export class MobWorld {
  readonly mobs = new Map<number, Mob>();
  private readonly navs = new Map<string, LazyVoxelNavGrid>();
  private readonly seedHash: number;
  private readonly rand: () => number;
  private nextNr: number;
  private sinceSpawn = 0;
  private sinceForget = 0;
  private sinceNews = 0;

  constructor(
    readonly grid: VoxelWorldGrid,
    private readonly options: MobWorldOptions,
  ) {
    this.seedHash = hashVoxelSeed(grid.seed);
    let n = 0;
    const salt = hashText(grid.seed) ^ (Date.now() | 0);
    this.rand = options.rand ?? (() => hashUnit(salt, (n += 1)));
    // Zufälliger Anfang, damit Nummern nach einem Wechsel der Raumleitung nicht zusammenstoßen.
    this.nextNr = 1 + Math.floor(this.rand() * 1_000_000);
  }

  private nav(def: MobDef): LazyVoxelNavGrid {
    const key = `${def.radius}:${def.height}`;
    let nav = this.navs.get(key);
    if (!nav) this.navs.set(key, (nav = new LazyVoxelNavGrid(this.grid, { radius: def.radius, height: def.height })));
    return nav;
  }

  list(): Mob[] {
    return [...this.mobs.values()];
  }

  /** Ein Bild weiter. `authority`: dieses Gerät rechnet; sonst gleiten alle zu den gemeldeten Lagen. */
  step(dtRaw: number, players: readonly Vec3[], authority: boolean): void {
    const dt = Number.isFinite(dtRaw) ? Math.min(0.1, Math.max(0, dtRaw)) : 0;
    if (authority) this.stepHost(dt, players);
    else this.stepMirror(dt);
  }

  private stepHost(dt: number, players: readonly Vec3[]): void {
    this.sinceNews = 0;
    this.sinceForget += dt;
    const check = this.sinceForget >= FORGET_INTERVAL;
    if (check) {
      this.sinceForget = 0;
      for (const nav of this.navs.values()) nav.forget();
    }
    this.sinceSpawn += dt;
    if (this.sinceSpawn >= SPAWN_INTERVAL) {
      this.sinceSpawn = 0;
      this.spawnNear(players);
    }
    const all = this.list();
    for (const mob of all) {
      const def = MOBS[mob.kind]!;
      const { agent } = mob;
      const nav = this.nav(def);
      mob.goal = null;
      mob.t += dt;
      const [cx, cy, cz] = nav.cellOf(agent.pos);
      if (players.every((q) => flat(q, agent.pos) > MOB_DESPAWN) || !nav.loadedAt(cx, cy, cz)) {
        this.mobs.delete(mob.nr);
        continue;
      }
      if (check && !mob.moving && !nav.isWalkable(cx, Math.round(agent.pos[1]), cz)) {
        // Jemand hat hier gebaut oder gegraben: auf den nächsten freien Platz, sonst ist das Wesen weg.
        const free = nav.nearestWalkable(agent.pos, 1);
        if (!free) {
          this.mobs.delete(mob.nr);
          continue;
        }
        agent.pos = nav.centerOf(...free);
        agent.path = [];
        agent.pathIndex = 0;
      }
      if (agent.mode !== 'wander') setNavMode(agent, 'wander');
      const others: Vec3[] = [];
      for (const q of players) if (flat(q, agent.pos) < 3) others.push(q);
      for (const o of all) if (o !== mob && flat(o.agent.pos, agent.pos) < 2) others.push(o.agent.pos);
      mob.moving = stepNavAgent(agent, {
        grid: nav, dt, rand: this.rand, others,
        config: { speed: def.speed, wanderRadius: def.wanderRadius, wanderPauseMin: def.pause[0], wanderPauseMax: def.pause[1], avoidRadius: 0.9, maxNodes: MAX_NODES },
      });
    }
  }

  private stepMirror(dt: number): void {
    this.sinceNews += dt;
    if (this.sinceNews > MIRROR_TIMEOUT) this.mobs.clear();
    const k = 1 - Math.exp(-dt * 7);
    for (const mob of this.mobs.values()) {
      mob.t += dt;
      const { agent, goal } = mob;
      if (!goal) continue;
      agent.pos = [agent.pos[0] + (goal.pos[0] - agent.pos[0]) * k, agent.pos[1] + (goal.pos[1] - agent.pos[1]) * k, agent.pos[2] + (goal.pos[2] - agent.pos[2]) * k];
      agent.yaw = turn(agent.yaw, goal.yaw, k);
    }
  }

  /** Eine Gruppe im Ring um eine Person, auf gewachsenem Boden unter freiem Himmel; oft ergibt ein Versuch nichts. */
  private spawnNear(players: readonly Vec3[]): void {
    if (players.length === 0 || this.mobs.size >= this.options.limit) return;
    const q = players[Math.min(players.length - 1, Math.floor(this.rand() * players.length))]!;
    if (this.list().filter((m) => flat(m.agent.pos, q) < MOB_SPAWN_MAX + 4).length >= PER_PLAYER) return;
    const a = this.rand() * Math.PI * 2;
    const r = MOB_SPAWN_MIN + this.rand() * (MOB_SPAWN_MAX - MOB_SPAWN_MIN);
    const x = Math.floor(q[0] + Math.cos(a) * r);
    const z = Math.floor(q[2] + Math.sin(a) * r);
    const biome = this.grid.gen === 2 ? gen2Column(x, z, this.seedHash).surface : 'wiese';
    const fits = MOBS.map((d, i) => [d, i] as const).filter(([d]) => d.biomes.includes(biome));
    if (fits.length === 0) return;
    const [def, kind] = fits[Math.min(fits.length - 1, Math.floor(this.rand() * fits.length))]!;
    const count = def.group[0] + Math.floor(this.rand() * (def.group[1] - def.group[0] + 0.999));
    for (let i = 0; i < count && this.mobs.size < this.options.limit; i += 1) {
      const sx = x + Math.floor(this.rand() * 5) - 2;
      const sz = z + Math.floor(this.rand() * 5) - 2;
      const pos = this.freeGround(def, sx, sz, players);
      if (pos) this.add(kind, pos);
    }
  }

  /** Standort auf dem gewachsenen Boden der Spalte oder `null` (Wasser, verbaut, überdacht, Start, ungeladen, zu nah). */
  freeGround(def: MobDef, x: number, z: number, players: readonly Vec3[] = []): Vec3 | null {
    const home = this.options.home ?? [8, 8];
    if (Math.hypot(x - home[0], z - home[1]) < MOB_SAFE_RADIUS) return null;
    const ground = terrainHeightFor(this.grid.gen, x, z, this.seedHash);
    if (ground < VOXEL_WATER_LEVEL) return null;
    const nav = this.nav(def);
    const y = [ground + 1, ground].find((level) => nav.isWalkable(x, level, z));
    if (y === undefined) return null;
    const pos = nav.centerOf(x, y, z);
    if (players.some((q) => flat(q, pos) < MOB_SPAWN_MIN - 3)) return null;
    // Freier Himmel: über dem Wesen kein Block (Baumkronen, Dächer, Brücken).
    for (let up = y + 1; up < y + 14; up += 1) {
      if (!nav.loadedAt(x, up, z)) break;
      if (this.grid.getBlock(x, up, z) !== 0) return null;
    }
    return pos;
  }

  add(kind: number, pos: Vec3): Mob {
    const nr = this.nextNr;
    this.nextNr += 1;
    const agent = createNavAgent(String(nr), pos, 'wander');
    agent.yaw = this.rand() * Math.PI * 2;
    agent.timer = this.rand() * 2;
    const mob: Mob = { nr, kind, agent, moving: false, t: this.rand() * 10, goal: null };
    this.mobs.set(nr, mob);
    return mob;
  }

  /** Stand fürs Netz. */
  pack(): MobTuple[] {
    const c = (v: number) => Math.round(v * 100);
    return this.list().map(({ nr, kind, agent, moving }) => [nr, kind, c(agent.pos[0]), c(agent.pos[1]), c(agent.pos[2]), c(Math.atan2(Math.sin(agent.yaw), Math.cos(agent.yaw))), moving ? 1 : 0]);
  }

  /** Stand der Raumleitung übernehmen; unbekannte Arten (neuere Fassung) entfallen. */
  receive(list: unknown): boolean {
    if (!isValidMobList(list)) return false;
    this.sinceNews = 0;
    const live = new Set<number>();
    for (const [nr, kind, x, y, z, yaw, state] of list) {
      if (!MOBS[kind]) continue;
      live.add(nr);
      const pos: Vec3 = [x / 100, y / 100, z / 100];
      let mob = this.mobs.get(nr);
      if (!mob || mob.kind !== kind) {
        mob = { nr, kind, agent: createNavAgent(String(nr), pos), moving: false, t: hashUnit(nr, 7) * 10, goal: null };
        mob.agent.yaw = yaw / 100;
        this.mobs.set(nr, mob);
      } else if (flat(mob.agent.pos, pos) > 6) mob.agent.pos = pos;
      mob.goal = { pos, yaw: yaw / 100 };
      mob.moving = (state & 1) === 1;
    }
    for (const nr of this.mobs.keys()) if (!live.has(nr)) this.mobs.delete(nr);
    return true;
  }
}

/** Lage eines Quaders relativ zum Wesen; `calm` = reduzierte Bewegung. Füllt `out` (kein Müll je Bild). */
export interface MobPartPose {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
}

export function mobPartPose(def: MobDef, part: MobPart, index: number, t: number, moving: boolean, calm: boolean, out: MobPartPose): MobPartPose {
  const [x, y, z] = part.at;
  out.x = x;
  out.y = y;
  out.z = z;
  [out.sx, out.sy, out.sz] = part.size as [number, number, number];
  const lift = def.gait === 'schweben' ? 0.12 : 0;
  if (calm) {
    out.y += lift;
    return out;
  }
  switch (def.gait) {
    case 'huepfen': {
      const hop = moving ? Math.abs(Math.sin(t * 7)) * 0.2 : 0;
      const squash = 1 + (moving ? Math.sin(t * 14) * 0.06 : Math.sin(t * 2.4) * 0.03);
      out.y = y * squash + hop;
      out.sy *= squash;
      // Die oberen Krümel hinken beim Hüpfen etwas nach.
      if (moving && y > 0.4) out.y += Math.abs(Math.sin(t * 7 - 0.5)) * 0.05;
      return out;
    }
    case 'dehnen': {
      const s = 1 + Math.sin(t * (moving ? 6 : 1.8)) * (moving ? 0.14 : 0.04);
      const w = 1 / Math.sqrt(s);
      out.y = y * s;
      out.sy *= s;
      out.x *= w;
      out.z *= w;
      out.sx *= w;
      out.sz *= w;
      return out;
    }
    case 'schweben': {
      out.y += lift + Math.sin(t * 1.7) * 0.08;
      // Jeder Würfel der Wolke atmet für sich, das Gesicht bleibt am Kern.
      if (index > 0 && index < 6) {
        out.y += Math.sin(t * 2.1 + index * 1.7) * 0.05;
        out.x += Math.cos(t * 1.3 + index * 2.3) * 0.03;
      }
      return out;
    }
    case 'wippen': {
      // Je höher der Würfel, desto weiter schwankt er.
      out.x += Math.sin(t * (moving ? 6 : 1.6)) * (moving ? 0.09 : 0.03) * y;
      out.y += moving ? Math.abs(Math.sin(t * 6)) * 0.06 : 0;
      return out;
    }
  }
}
