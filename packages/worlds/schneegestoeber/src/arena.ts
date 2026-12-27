import { Rng } from '@brett-und-blatt/engine';
import { ITEMS, ITEM_TYPES, foundCount, type Rarity } from './items';
import { freezeLeft, freezeView, type FreezeView } from './frost';
import type { ArenaSpots } from './map';
import { VB_HALF_W, VB_START_BALLS, VORRAT_BALLS, homeSide } from './modi';
import * as T from './tuning';
import type { Figure, GroundItem, RoundState } from './types';

/*
 * Regeln der Spielart „Arena“: kleine Karte ohne Luftschiff und Sturm, feste Zeit. Wer eingeschneit wird, kommt nach kurzer Zeit an
 * einem freien Startpunkt mit voller Wärme zurück und ist einen Augenblick geschützt. Gezählt wird, wie oft ein Squad andere
 * eingeschneit hat; wer wen getroffen hat, steht nirgends. Läuft in `stepRound` mit und bleibt genauso deterministisch.
 */

type Spot = { x: number; z: number };

const spotsOf = (s: RoundState): ArenaSpots => s.map.arena!;
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

function roll<R>(s: RoundState, run: (rng: Rng) => R): R {
  const rng = new Rng(s.rng);
  const out = run(rng);
  s.rng = rng.state;
  return out;
}

/** Blick zur Mitte des Kessels. */
export const inward = (p: Spot): number => Math.atan2(-p.x, p.z);

function pick(rng: Rng, weights: readonly number[]): number {
  let left = rng.next() * weights.reduce((a, b) => a + b, 0);
  const i = weights.findIndex((w) => (left -= w) < 0);
  return i < 0 ? weights.length - 1 : i;
}

function itemFor(rng: Rng, spot: ArenaSpots['loot'][number], id: number): GroundItem {
  const rarity = (pick(rng, T.RARITY_WEIGHTS[spot.fine ? 'fine' : 'town']) + 1) as Rarity;
  const type = ITEM_TYPES[pick(rng, ITEM_TYPES.map((t) => ((T.ARENA_NO_ITEMS as readonly string[]).includes(t) ? 0 : ITEMS[t].weight)))]!;
  return { id, type, rarity, count: foundCount(type, rarity), x: spot.x, z: spot.z, y: spot.y };
}

/** Ein Startpunkt je Figur: Teams stehen sich in Nord und Süd gegenüber, sonst alle möglichst weit auseinander. */
export function startSpots(s: RoundState, swap = false): Spot[] {
  // Völkerball: jedes Team in seiner Hälfte, abwechselnd weiter vorn und hinten; die Seiten wechseln nie.
  if (s.mode === 'voelkerball') {
    const seen = new Map<number, number>();
    return s.figures.map((f) => {
      const n = seen.get(f.squad) ?? 0;
      seen.set(f.squad, n + 1);
      const step = (2 * VB_HALF_W - 3) / Math.max(1, s.squadSize - 1);
      return { x: -VB_HALF_W + 1.5 + n * step, z: homeSide(f.squad) * (n % 2 ? 9 : 6) };
    });
  }
  const rng = Rng.fromSeed(s.seed, 'startpunkte');
  const free = rng.shuffle([...spotsOf(s).spawns]);
  if (s.squadSize > 1) {
    free.sort((a, b) => a.z - b.z);
    const flip = rng.chance(0.5) !== swap;
    const [north, south] = [free.slice(0, free.length / 2), free.slice(free.length / 2).reverse()];
    const seen = new Map<number, number>();
    return s.figures.map((f) => {
      const n = seen.get(f.squad) ?? 0;
      seen.set(f.squad, n + 1);
      const side = (f.squad === 0) !== flip ? north : south;
      return side[n % side.length]!;
    });
  }
  const out: Spot[] = [];
  const near = (p: Spot): number => Math.min(...out.map((o) => (o.x - p.x) ** 2 + (o.z - p.z) ** 2));
  for (let i = 0; i < s.figures.length; i += 1) {
    if (free.length === 0) free.push(...spotsOf(s).spawns);
    const best = out.length === 0 ? free[0]! : free.reduce((a, b) => (near(b) > near(a) ? b : a));
    out.push(best);
    free.splice(free.indexOf(best), 1);
  }
  return out;
}

export function stand(f: Figure, p: Spot, y: number): void {
  delete f.motion;
  delete f.duck;
  delete f.pose;
  Object.assign(f, { state: 'up', x: p.x, y, z: p.z, yaw: inward(p), warmth: T.MAX_WARMTH, balls: Math.max(f.balls, T.ARENA_BALLS), snowT: 0, coldT: 0, slowT: 0, springT: 0, dazeT: 0, thaw: null });
}

/** Stellt alle auf und legt die Funde aus; `floor` ist die Höhe des Bodens. */
export function startArena(s: RoundState, floor: (x: number, z: number) => number): void {
  s.storm = { ...s.storm, step: 0, stage: 'done', t: 0, r: 1000, x: s.area.x, z: s.area.z, from: { x: 0, z: 0, r: 1000 }, next: { x: 0, z: 0, r: 1000 } };
  const spots = startSpots(s);
  s.figures.forEach((f, i) => {
    stand(f, spots[i]!, floor(spots[i]!.x, spots[i]!.z));
    f.score = 0;
    f.guardT = 0;
  });
  if (s.mode === 'vorrat') for (const f of s.figures) f.balls = VORRAT_BALLS;
  else if (s.mode === 'voelkerball') for (const f of s.figures) f.balls = VB_START_BALLS;
  else layLoot(s, Rng.fromSeed(s.seed, 'loot'));
}

/** Legt auf jeden Fundplatz etwas Neues. */
export function layLoot(s: RoundState, rng: Rng): void {
  s.items = spotsOf(s).loot.map((spot) => itemFor(rng, spot, s.nextId++));
}

/** Prallt ein Schneeball an dieser Figur gerade ab? */
export const guarded = (f: Pick<Figure, 'guardT'>): boolean => (f.guardT ?? 0) > 1e-9;

/** Startpunkt für die Rückkehr: möglichst weit weg von allen, die einen gleich wieder abwerfen könnten. */
function backAt(s: RoundState, f: Figure): Spot {
  return roll(s, (rng) => {
    let best = spotsOf(s).spawns[0]!;
    let most = -Infinity;
    for (const p of spotsOf(s).spawns) {
      let room = 45;
      for (const o of s.figures) {
        if (o === f || (o.state !== 'up' && o.state !== 'snowed')) continue;
        const d = Math.hypot(o.x - p.x, o.z - p.z);
        room = Math.min(room, o.squad === f.squad ? (d < 2 ? 0 : 45) : d);
      }
      const value = room + rng.next() * 14;
      if (value > most) [best, most] = [p, value];
    }
    return best;
  });
}

export function refill(s: RoundState): void {
  if (s.tick % Math.round(T.ARENA_REFILL_SECONDS * T.TICK_HZ) !== 0) return;
  const empty = spotsOf(s).loot.filter((l) => !s.items.some((i) => Math.hypot(i.x - l.x, i.z - l.z) < 0.6 && Math.abs((i.y ?? l.y) - l.y) < 1) && !s.figures.some((f) => f.state === 'up' && Math.hypot(f.x - l.x, f.z - l.z) < 4));
  if (empty.length > 0) roll(s, (rng) => s.items.push(itemFor(rng, empty[rng.int(empty.length)]!, s.nextId++)));
}

/** Punkte und eigene Treffer eines Squads. */
export function scoreOf(figures: readonly Figure[], squad: number): { score: number; hits: number } {
  const own = figures.filter((f) => f.squad === squad);
  return { score: own.reduce((n, f) => n + (f.score ?? 0), 0), hits: own.reduce((n, f) => n + f.hits, 0) };
}

/** Nach jedem Schritt: Rückkehr, Schutz, neue Funde und das Ende nach Zeit. */
export function arenaStep(s: RoundState, floor: (x: number, z: number) => number): void {
  for (const f of s.figures) {
    if (guarded(f)) f.guardT = f.guardT! - T.DT;
    if (f.state !== 'snowed') continue;
    f.snowT -= T.DT;
    if (f.snowT > 1e-9) continue;
    const p = backAt(s, f);
    stand(f, p, floor(p.x, p.z));
    if (s.mode === 'vorrat') f.balls = VORRAT_BALLS;
    f.guardT = T.ARENA_GUARD_SECONDS;
    s.stats.returns += 1;
  }
  if (s.mode !== 'vorrat') refill(s);
  if (s.phaseT < T.ARENA_SECONDS - 1e-9) return;
  const board = s.squads.map((q) => ({ q, ...scoreOf(s.figures, q.id) })).sort((a, b) => b.score - a.score || b.hits - a.hits || a.q.id - b.q.id);
  // Gleich viele Punkte und Treffer teilen sich den Platz.
  board.forEach((e, i) => (e.q.place = i > 0 && board[i - 1]!.score === e.score && board[i - 1]!.hits === e.hits ? board[i - 1]!.q.place : i + 1));
  s.winner = board[0]?.q.id ?? null;
  s.phase = 'over';
  s.phaseT = 0;
}

export interface ArenaBoardRow {
  squad: number;
  score: number;
  /** Kennungen der Menschen in diesem Squad; leer bei Bots. */
  by: string[];
}
export interface ArenaView {
  /** Restzeit in ganzen Sekunden. */
  left: number;
  /** Nach Punkten sortiert. */
  board: ArenaBoardRow[];
  /** Nur „Einfrieren und Auftauen“: Durchgänge und wer noch warm ist; `left` gilt dann für den Durchgang. */
  freeze?: FreezeView;
}

/** Was alle sehen dürfen: Restzeit und Punktestand. */
export const arenaView = (s: RoundState): ArenaView => ({
  ...(s.freeze ? { freeze: freezeView(s) } : {}),
  left: s.phase === 'over' ? 0 : s.freeze ? freezeLeft(s) : s.phase === 'play' ? Math.ceil(T.ARENA_SECONDS * clamp01(1 - s.phaseT / T.ARENA_SECONDS)) : T.ARENA_SECONDS,
  board: s.squads.map((q) => ({ squad: q.id, score: scoreOf(s.figures, q.id).score, by: s.figures.filter((f) => f.squad === q.id && f.by).map((f) => f.by) })).sort((a, b) => b.score - a.score || a.squad - b.squad),
});
