import type { Vec3 } from '../light/types';
import { findPath, type NavGrid } from './navgrid';

/*
 * Figurenverhalten auf dem Raster (#2110): Folgen, Wandern, Hingehen, Ausweichen.
 * Reine Schritt-Funktion; Zufall kommt von außen (`rand`), damit der Host deterministisch bleibt.
 * Berechnet wird nur bei der Raumleitung; Gäste bekommen `NavAgentPose` über die Weltzustände.
 */

export type NavMode = 'idle' | 'follow' | 'wander' | 'goto';

export interface NavAgent {
  id: string;
  pos: Vec3;
  yaw: number;
  mode: NavMode;
  /** Ziel beim Hingehen (`goto`) bzw. Wanderziel. */
  target: Vec3 | null;
  /** Wen `follow` verfolgt (Standort wird je Schritt mitgegeben). */
  path: Vec3[];
  pathIndex: number;
  /** Sekunden bis zur nächsten Neuberechnung bzw. bis zum Ende der Wanderpause. */
  timer: number;
  /** Ziel, zu dem `path` berechnet wurde (um Verfolgte nur bei Bewegung neu zu suchen). */
  pathGoal: Vec3 | null;
}

export interface NavAgentConfig {
  speed: number;
  /** Folgen: so nah heran, dann stehen bleiben (Meter). */
  followStop: number;
  /** Folgen: näher als das wird nichts neu gesucht (Meter). */
  repathDistance: number;
  repathInterval: number;
  wanderRadius: number;
  wanderPauseMin: number;
  wanderPauseMax: number;
  /** Ausweichradius um andere Figuren (Meter). */
  avoidRadius: number;
  /** Höchstens so viele Felder je Suche. */
  maxNodes: number;
}

export const DEFAULT_NAV_CONFIG: NavAgentConfig = {
  speed: 2.2,
  followStop: 2.2,
  repathDistance: 1.5,
  repathInterval: 0.6,
  wanderRadius: 8,
  wanderPauseMin: 1,
  wanderPauseMax: 4,
  avoidRadius: 0.9,
  maxNodes: 2500,
};

export interface NavAgentPose {
  id: string;
  pos: Vec3;
  yaw: number;
  moving: boolean;
}

export interface NavStepContext {
  grid: NavGrid;
  dt: number;
  rand: () => number;
  /** Standort des Verfolgten für `follow`. */
  followTarget?: Vec3 | null;
  /** Andere Figuren (Spieler, andere Agenten), denen ausgewichen wird. */
  others?: readonly Vec3[];
  config?: Partial<NavAgentConfig>;
}

export function createNavAgent(id: string, pos: Vec3, mode: NavMode = 'idle'): NavAgent {
  return { id, pos: [pos[0], pos[1], pos[2]], yaw: 0, mode, target: null, path: [], pathIndex: 0, timer: 0, pathGoal: null };
}

export function setNavMode(agent: NavAgent, mode: NavMode, target: Vec3 | null = null): void {
  agent.mode = mode;
  agent.target = target ? [target[0], target[1], target[2]] : null;
  agent.path = [];
  agent.pathIndex = 0;
  agent.pathGoal = null;
  agent.timer = 0;
}

export function navAgentPose(agent: NavAgent, moving = agent.pathIndex < agent.path.length): NavAgentPose {
  return { id: agent.id, pos: agent.pos, yaw: agent.yaw, moving };
}

function dist2(a: Vec3, b: Vec3): number {
  const dx = a[0] - b[0];
  const dz = a[2] - b[2];
  return dx * dx + dz * dz;
}

function setPath(agent: NavAgent, grid: NavGrid, goal: Vec3, maxNodes: number): void {
  const res = findPath(grid, agent.pos, goal, { maxNodes });
  agent.path = res.points;
  agent.pathIndex = res.points.length > 1 ? 1 : res.points.length;
  agent.pathGoal = [goal[0], goal[1], goal[2]];
}

function pickWanderGoal(agent: NavAgent, grid: NavGrid, rand: () => number, radius: number): Vec3 | null {
  for (let i = 0; i < 8; i += 1) {
    const a = rand() * Math.PI * 2;
    const r = (0.3 + 0.7 * rand()) * radius;
    const probe: Vec3 = [agent.pos[0] + Math.cos(a) * r, agent.pos[1], agent.pos[2] + Math.sin(a) * r];
    const cell = grid.nearestWalkable(probe, 1);
    if (cell && grid.cellOf(probe)[0] === cell[0] && grid.cellOf(probe)[2] === cell[2]) return grid.centerOf(...cell);
  }
  return null;
}

/** Ein Schritt. Gibt zurück, ob sich die Figur bewegt hat. */
export function stepNavAgent(agent: NavAgent, ctx: NavStepContext): boolean {
  const cfg: NavAgentConfig = { ...DEFAULT_NAV_CONFIG, ...ctx.config };
  const { grid, dt } = ctx;
  agent.timer -= dt;

  if (agent.mode === 'follow') {
    const t = ctx.followTarget;
    if (!t) return false;
    if (dist2(agent.pos, t) <= cfg.followStop * cfg.followStop) {
      agent.path = [];
      agent.pathIndex = 0;
      faceTo(agent, t);
      return false;
    }
    const moved = !agent.pathGoal || dist2(agent.pathGoal, t) > cfg.repathDistance * cfg.repathDistance;
    if ((moved && agent.timer <= 0) || agent.pathIndex >= agent.path.length) {
      if (agent.timer <= 0) {
        setPath(agent, grid, t, cfg.maxNodes);
        agent.timer = cfg.repathInterval;
      }
    }
  } else if (agent.mode === 'wander') {
    if (agent.pathIndex >= agent.path.length) {
      if (agent.timer <= 0) {
        const goal = pickWanderGoal(agent, grid, ctx.rand, cfg.wanderRadius);
        if (goal) setPath(agent, grid, goal, cfg.maxNodes);
        agent.timer = cfg.wanderPauseMin + ctx.rand() * (cfg.wanderPauseMax - cfg.wanderPauseMin);
      }
    }
  } else if (agent.mode === 'goto') {
    if (agent.target && agent.pathIndex >= agent.path.length && !agent.pathGoal) setPath(agent, grid, agent.target, cfg.maxNodes);
  }

  if (agent.pathIndex >= agent.path.length) return false;
  return advance(agent, ctx, cfg);
}

function advance(agent: NavAgent, ctx: NavStepContext, cfg: NavAgentConfig): boolean {
  let budget = cfg.speed * ctx.dt;
  let moved = false;
  while (budget > 1e-6 && agent.pathIndex < agent.path.length) {
    // Wegpunkte, die in einer anderen Figur liegen, überspringen (nie den letzten).
    while (agent.pathIndex < agent.path.length - 1 && occupied(agent.path[agent.pathIndex]!, ctx.others, cfg.avoidRadius * 0.7)) agent.pathIndex += 1;
    const wp = agent.path[agent.pathIndex]!;
    const dx = wp[0] - agent.pos[0];
    const dz = wp[2] - agent.pos[2];
    const d = Math.hypot(dx, dz);
    // Ausweichen: von nahen Figuren wegdrücken, dazu seitlich vorbei (immer nach rechts, damit zwei Figuren nicht blockieren).
    const hx = d > 1e-6 ? dx / d : 0;
    const hz = d > 1e-6 ? dz / d : 0;
    let sx = hx;
    let sz = hz;
    let avoiding = false;
    for (const o of ctx.others ?? []) {
      const ox = agent.pos[0] - o[0];
      const oz = agent.pos[2] - o[2];
      const od = Math.hypot(ox, oz);
      if (od > 1e-3 && od < cfg.avoidRadius && ox * hx + oz * hz < od * 0.9) {
        const w = (cfg.avoidRadius - od) / cfg.avoidRadius;
        sx += (ox / od) * w * 1.2 + hz * w * 1.5;
        sz += (oz / od) * w * 1.2 - hx * w * 1.5;
        avoiding = true;
      }
    }
    if (!avoiding && d <= budget) {
      agent.pos = [wp[0], wp[1], wp[2]];
      agent.pathIndex += 1;
      budget -= d;
      moved = moved || d > 0;
      if (d > 0) agent.yaw = Math.atan2(dx, dz);
      continue;
    }
    const sl = Math.hypot(sx, sz) || 1;
    sx /= sl;
    sz /= sl;
    const step = Math.min(budget, d > 0.15 ? budget : d);
    const nx = agent.pos[0] + sx * step;
    const nz = agent.pos[2] + sz * step;
    // Im eigenen Feld geht es immer weiter: schräg hinab sinkt die Figur vor der Kante schon unter die halbe Stufe, dann gilt weder ihre
    // Höhe noch die des Wegpunkts als begehbar, und sie bliebe stehen (#2230).
    const cs = ctx.grid.cellSize;
    const sameCell = Math.floor(nx / cs) === Math.floor(agent.pos[0] / cs) && Math.floor(nz / cs) === Math.floor(agent.pos[2] / cs);
    if (sameCell || walkableAt(ctx.grid, nx, agent.pos[1], nz, wp)) {
      const dy = wp[1] - agent.pos[1];
      agent.pos = [nx, agent.pos[1] + Math.sign(dy) * Math.min(Math.abs(dy), step), nz];
      agent.yaw = Math.atan2(sx, sz);
      moved = true;
    }
    if (avoiding && d <= 0.15) agent.pathIndex += 1;
    budget = 0;
  }
  return moved;
}

/** Ausweichschritt gilt nur, wenn das Zielfeld begehbar ist (auf Höhe des Wegpunkts oder der Figur). */
function walkableAt(grid: NavGrid, x: number, y: number, z: number, wp: Vec3): boolean {
  const cx = Math.floor(x / grid.cellSize);
  const cz = Math.floor(z / grid.cellSize);
  return grid.isWalkable(cx, Math.round(y), cz) || grid.isWalkable(cx, Math.round(wp[1]), cz);
}

function faceTo(agent: NavAgent, t: Vec3): void {
  agent.yaw = Math.atan2(t[0] - agent.pos[0], t[2] - agent.pos[2]);
}

function occupied(p: Vec3, others: readonly Vec3[] | undefined, radius: number): boolean {
  for (const o of others ?? []) if (dist2(p, o) < radius * radius) return true;
  return false;
}
