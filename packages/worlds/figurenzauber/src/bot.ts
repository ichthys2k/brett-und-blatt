/**
 * Computerspieler. Ein Bot bekommt nur, was ein Mensch in seiner Rolle auch hat: seine eigene Sicht (`viewFor`) und die
 * Zauber, die er selbst gesehen hat. Von den anderen nimmt er nur wahr, wer nah genug und nicht von Wänden verdeckt ist,
 * und handelt erst nach einer Reaktionszeit. Ob ein Zug gilt, prüft wie bei Menschen `act`. Rein und ohne Netz.
 */
import type { BotLevel, Rng } from '@brett-und-blatt/engine';
import { distance, sightClear } from './geometry';
import type { FzBox, FzMap } from './map';
import { edgeBetween, navOf, nearestNode, route, walkClear, type NavGraph } from './nav';
import { FZ_CARD, FZ_LANTERN, FZ_REACH, FZ_SAY_RANGE, FZ_TOUCH, FZ_TWO_FROM, FZ_WITNESS_RANGE, sees } from './round';
import { fzSayId } from './sayings';
import type { FzAction, FzEffect, FzView, Vec3 } from './types';

/**
 * Tempo in m/s, Sichtweite in m, Reaktionszeit in ms – alles unter dem, was Menschen können. `aim`: so weit wirft der Bot
 * seine Karte; `restMs`: so lange hält er nach einem Zauber still, damit die Runde nicht nach einer Minute vorbei ist.
 */
export const FZ_BOT_SKILL: Record<BotLevel, { speed: number; sight: number; reactMs: number; notice: number; aim: number; restMs: number }> = {
  easy: { speed: 3.6, sight: 22, reactMs: 2200, notice: 0.5, aim: 8, restMs: 34_000 },
  medium: { speed: 4.3, sight: 28, reactMs: 1400, notice: 0.85, aim: 12, restMs: 22_000 },
  hard: { speed: 5, sight: 32, reactMs: 900, notice: 1, aim: 16, restMs: 14_000 },
};
const CLIMB_SPEED = 2.5;
const DROP_SPEED = 5;
/** So lange erinnert sich ein Bot, wo er jemanden zuletzt gesehen hat. */
const MEMORY_MS = 15_000;
/** Kurz vor Schluss zaubert ein Verwandler auch vor Zeugen. */
const DESPERATE_MS = 60_000;
/** Im Dunkeln sieht ein Bot nur so weit – mit eigener Laterne weiter; leuchtende Laternen sieht er von fern. */
const DARK_SIGHT = 9;
const DARK_SIGHT_LANTERN = 14;
/** Vor einem bekannten Verwandler ohne Laterne: ab diesem Abstand weglaufen. */
const FLEE_RANGE = 12;
/** Wartet niemand an der freien Winde, geht nach dieser Zeit auch ein anderer hin. */
const PATIENCE_MS = 15_000;

/** Gedächtnis eines Bots; JSON, liegt nur auf dem Server. */
export interface FzBotMind {
  round: number;
  /** Zuletzt erreichter Wegpunkt (null: noch nicht auf dem Netz) und die nächsten. */
  at: string | null;
  path: string[];
  goal: string | null;
  yaw: number;
  /** Seit wann jemand ununterbrochen zu sehen ist. */
  since: Record<string, number>;
  last: Record<string, { pos: Vec3; t: number }>;
  /** Beim Zaubern beobachtet (Zeitpunkt). */
  suspects: Record<string, number>;
  /** Wen er mit einer Laterne gesehen hat. */
  keeper: string | null;
  /** Ab wann ein bereitliegendes „Benutzen“ ausgeführt wird. */
  useAt: number | null;
  /** Verwandler: vorher zaubert er nicht (null: Runde hat noch nicht begonnen). */
  strikeAt: number | null;
  guessAt: number | null;
  patrol: string | null;
  restUntil: number;
  waitSince: number | null;
  /** Sätze (fehlt in älteren Ständen): wann er zuletzt einen Zauber sah, zuletzt sprach und was er diese Runde schon gesagt hat. */
  sawAt?: number;
  saidAt?: number;
  said?: string[];
}

export const freshMind = (round = 0): FzBotMind => ({ round, at: null, path: [], goal: null, yaw: 0, since: {}, last: {}, suspects: {}, keeper: null, useAt: null, strikeAt: null, guessAt: null, patrol: null, restUntil: 0, waitSince: null });

export interface FzBotStep {
  /** Neuer Fußpunkt, falls der Bot sich bewegt. */
  pos?: Vec3;
  yaw: number;
  action?: FzAction;
  /** Nummer eines festen Satzes (`FZ_SAYINGS`), den er jetzt sagen möchte. */
  say?: number;
}

/** Alles, was gerade die Sicht versperrt – aus der Sicht gelesen, wie beim Client. */
function wallsOf(map: FzMap, view: FzView): FzBox[] {
  return [...map.solids, ...(map.doors ?? []).filter((d) => !view.doors.includes(d.id)).map((d) => d.box), ...(view.gateOpen ? [] : [map.exit.gate])];
}

/** Ein Zauber, den der Bot gesehen hat: Wer stand dort, wo er ausging? */
export function botSee(mind: FzBotMind, level: BotLevel, view: FzView, effect: FzEffect, now: number, rng: Rng): void {
  if (rng.next() > FZ_BOT_SKILL[level].notice) return;
  mind.sawAt = now;
  const near = view.players.filter((p) => p.pos && Math.hypot(p.pos[0] - effect.from[0], p.pos[2] - effect.from[2]) < 1.5 && Math.abs(p.pos[1] + 1 - effect.from[1]) < 1.5);
  // Stehen mehrere beieinander, ist nicht zu erkennen, wer es war.
  const who = near.length === 1 ? near[0]!.id : null;
  if (!who || who === view.you.id) return;
  if (effect.kind === 'lantern') mind.keeper = who;
  else mind.suspects[who] = now;
}

interface Seen {
  id: string;
  pos: Vec3;
  dist: number;
  /** Lange genug im Blick, um zu reagieren. */
  ready: boolean;
}

function look(mind: FzBotMind, level: BotLevel, view: FzView, me: Vec3, walls: readonly FzBox[], now: number): Seen[] {
  const skill = FZ_BOT_SKILL[level];
  const seen: Seen[] = [];
  const since: Record<string, number> = {};
  for (const p of view.players) {
    if (p.id === view.you.id || p.state !== 'alive' || !p.pos) continue;
    const dist = distance(me, p.pos);
    const limit = !view.dark || view.glowing?.includes(p.id) ? skill.sight : view.you.lantern ? DARK_SIGHT_LANTERN : DARK_SIGHT;
    if (dist > limit || !sees(me, p.pos, walls)) continue;
    since[p.id] = mind.since[p.id] ?? now;
    mind.last[p.id] = { pos: [...p.pos], t: now };
    seen.push({ id: p.id, pos: p.pos, dist, ready: now - since[p.id]! >= skill.reactMs });
  }
  mind.since = since;
  return seen.sort((a, b) => a.dist - b.dist);
}

const nodeNear = (nav: NavGraph, pos: Vec3): string => nearestNode(nav, pos);

/** Ein Ziel zum Umherstreifen: Siegel, Winden, Start und ein paar Ecken. */
function patrol(mind: FzBotMind, map: FzMap, nav: NavGraph, now: number, rng: Rng): string {
  if (mind.patrol && mind.at === mind.patrol && !mind.path.length) {
    mind.restUntil ||= now + 1000 + rng.int(3000);
    if (now < mind.restUntil) return mind.patrol;
    mind.patrol = null;
  }
  if (!mind.patrol) {
    const places = [...map.seals.map((s) => s.pos), ...(map.winches ?? []).map((w) => w.pos), ...map.spawns.filter((_, i) => i % 8 === 0)].map((p) => nodeNear(nav, p));
    // Dazu beliebige Punkte unten (nicht auf Leitern und Dächern).
    places.push(...Object.entries(nav.nodes).filter(([, p]) => p[1] <= 0).map(([id]) => id).filter(() => rng.next() < 0.15));
    mind.patrol = rng.pick(places);
    mind.restUntil = 0;
  }
  return mind.patrol;
}

/** Weg zum Ziel: auf dem Netz bleiben, auch wenn sich das Ziel mitten auf einer Kante ändert. */
function plan(mind: FzBotMind, map: FzMap, nav: NavGraph, me: Vec3, goal: string): void {
  if (mind.goal === goal && (mind.path.length || mind.at === goal)) return;
  mind.goal = goal;
  if (mind.at === null) {
    const start = mind.path[0] ?? nearestNode(nav, me, (p) => walkClear(me, p, map.solids));
    mind.path = [start, ...(route(nav, start, goal) ?? [])];
    return;
  }
  const next = mind.path[0];
  if (!next || distance(me, nav.nodes[mind.at]!) < 0.05) {
    mind.path = route(nav, mind.at, goal) ?? [];
    return;
  }
  const rest = route(nav, next, goal) ?? [];
  if (rest[0] === mind.at) {
    // Umdrehen: dieselbe Kante zurück.
    mind.at = next;
    mind.path = rest;
  } else mind.path = [next, ...rest];
}

function walk(mind: FzBotMind, level: BotLevel, view: FzView, nav: NavGraph, me: Vec3, dt: number): Vec3 | undefined {
  let pos: Vec3 = [...me];
  let time = dt;
  let moved = false;
  while (time > 1e-6 && mind.path.length) {
    const next = nav.nodes[mind.path[0]!]!;
    const edge = mind.at ? edgeBetween(nav, mind.at, mind.path[0]!) : undefined;
    // Vor einer geschlossenen Tür warten (wer schon mitten darin ist, geht weiter).
    if (edge?.door && distance(pos, nav.nodes[mind.at!]!) < 0.05 && !(edge.door === 'ausgang' ? view.gateOpen : view.doors.includes(edge.door))) break;
    const d = distance(pos, next);
    const speed = edge?.kind === 'climb' ? (next[1] < pos[1] - 0.05 ? DROP_SPEED : CLIMB_SPEED) : FZ_BOT_SKILL[level].speed;
    if (Math.hypot(next[0] - pos[0], next[2] - pos[2]) > 0.05) mind.yaw = Math.atan2(next[0] - pos[0], next[2] - pos[2]);
    moved ||= d > 0.01;
    if (d <= speed * time) {
      pos = [...next];
      time -= d / speed;
      mind.at = mind.path.shift()!;
    } else {
      const k = (speed * time) / d;
      pos = [pos[0] + (next[0] - pos[0]) * k, pos[1] + (next[1] - pos[1]) * k, pos[2] + (next[2] - pos[2]) * k];
      time = 0;
    }
  }
  return moved ? pos : undefined;
}

/** Erst nach der Reaktionszeit zugreifen. */
function after(mind: FzBotMind, level: BotLevel, now: number, action: FzAction): FzAction | undefined {
  mind.useAt ??= now + FZ_BOT_SKILL[level].reactMs;
  if (now < mind.useAt) return undefined;
  mind.useAt = null;
  return action;
}

interface Decision {
  goal?: string;
  action?: FzAction | undefined;
}

function changer(mind: FzBotMind, level: BotLevel, view: FzView, map: FzMap, nav: NavGraph, seen: Seen[], now: number, rng: Rng): Decision {
  const allies = new Set(view.you.allies ?? []);
  const prey = seen.filter((o) => !allies.has(o.id));
  // Wer die Laterne trägt, ist zuerst dran.
  const target = prey.find((o) => o.id === mind.keeper && o.ready) ?? prey.find((o) => o.ready);
  const skill = FZ_BOT_SKILL[level];
  let action: FzAction | undefined;
  if (view.phase === 'play') mind.strikeAt ??= now + skill.restMs / 2;
  const rested = mind.strikeAt !== null && now >= mind.strikeAt;
  if (view.phase === 'play' && target && rested) {
    const witnessed = prey.some((o) => o.id !== target.id && o.dist <= FZ_WITNESS_RANGE);
    if (!witnessed || view.until! - now < DESPERATE_MS) {
      if (target.dist <= FZ_TOUCH.range && (view.you.touchAt ?? 0) <= now) action = { act: 'touch', target: target.id };
      else if (target.dist <= Math.min(skill.aim, FZ_CARD.range) && (view.you.cardAt ?? 0) <= now) action = { act: 'card', target: target.id };
    }
    // Ob der Zauber gilt, entscheidet die Regel; danach ruht er in jedem Fall eine Weile.
    if (action) mind.strikeAt = now + skill.restMs;
  }
  if (view.phase === 'play') {
    const chase = prey[0]?.pos ?? Object.entries(mind.last)
      .filter(([id, l]) => !allies.has(id) && now - l.t < MEMORY_MS && view.players.some((p) => p.id === id && p.state === 'alive'))
      .sort((a, b) => b[1].t - a[1].t)[0]?.[1].pos;
    if (chase) {
      const goal = nodeNear(nav, chase);
      // Angekommen und niemand da: die Spur ist kalt.
      if (prey.length || mind.at !== goal || mind.path.length) return { goal, action };
      mind.last = {};
    }
  }
  return { goal: patrol(mind, map, nav, now, rng), action };
}

function innocent(mind: FzBotMind, level: BotLevel, view: FzView, map: FzMap, nav: NavGraph, me: Vec3, seen: Seen[], walls: readonly FzBox[], now: number, rng: Rng): Decision {
  const suspect = seen.find((o) => mind.suspects[o.id] !== undefined);
  if (view.phase === 'play' && view.you.lantern) {
    // Nur auf wen er beim Zaubern gesehen hat: daneben zu leuchten, kostet ihn selbst.
    if (suspect && suspect.ready && suspect.dist <= FZ_LANTERN.range && view.you.lantern.readyAt <= now) return { goal: nodeNear(nav, suspect.pos), action: { act: 'lantern', target: suspect.id } };
    const track = Object.keys(mind.suspects)
      .map((id) => ({ id, last: mind.last[id] }))
      .find((s) => s.last && now - s.last.t < MEMORY_MS && view.players.some((p) => p.id === s.id && p.state === 'alive'));
    if (track) return { goal: nodeNear(nav, track.last!.pos) };
  } else if (view.phase === 'play' && suspect && suspect.dist < FLEE_RANGE) {
    const away = Object.entries(nav.nodes)
      .filter(([, p]) => distance(me, p) < 25)
      .sort((a, b) => distance(b[1], suspect.pos) - distance(a[1], suspect.pos))[0];
    if (away) return { goal: away[0] };
  }
  if (view.phase !== 'play') return { goal: patrol(mind, map, nav, now, rng) };

  const near = (p: Vec3, r: number) => distance(me, p) <= r && sees(me, p, walls);
  if (view.you.role === 'gast' && !view.you.lantern) {
    const lantern = view.lanterns.find((l) => distance(me, l.pos) <= FZ_BOT_SKILL[level].sight && sees(me, l.pos, walls));
    if (lantern) return { goal: nodeNear(nav, lantern.pos), action: near(lantern.pos, FZ_REACH) ? after(mind, level, now, { act: 'pickup' }) : undefined };
  }

  const index = Number(view.you.id.replace(/\D/g, '')) || 0;
  const open = map.seals.filter((s) => !view.seals.includes(s.id));
  if (open.length) {
    const reach = open.find((s) => near(s.pos, FZ_REACH));
    // Die Bots teilen sich auf die Siegel auf.
    const mine = open[index % open.length]!;
    return { goal: nodeNear(nav, mine.pos), action: reach ? after(mind, level, now, { act: 'seal', seal: reach.id }) : undefined };
  }

  const winches = map.winches ?? [];
  const exit = map.exit.pos;
  const waitAt = nodeNear(nav, [map.exit.gate.x, map.exit.gate.y, map.exit.gate.z - 2]);
  const onWinch = (p: Vec3, w: (typeof winches)[number]) => Math.hypot(p[0] - w.pos[0], p[2] - w.pos[2]) <= w.radius && Math.abs(p[1] - w.pos[1]) <= 1;
  const mineNow = winches.find((w) => onWinch(me, w));
  if (view.gateOpen) {
    if (distance(me, exit) <= map.exit.radius && sees(me, exit, walls)) return { goal: nodeNear(nav, exit), action: after(mind, level, now, { act: 'escape' }) };
    // Von der nächsten Winde aus schafft man es noch durchs Tor, bevor es zufällt; die anderen bleiben stehen.
    const closest = [...winches].sort((a, b) => distance(a.pos, exit) - distance(b.pos, exit))[0];
    if (mineNow && !view.winchLatches && mineNow !== closest) return { goal: nodeNear(nav, mineNow.pos) };
    return { goal: nodeNear(nav, exit) };
  }
  const free = winches.filter((w) => !view.winches.find((v) => v.id === w.id)?.held);
  if (mineNow) return { goal: nodeNear(nav, mineNow.pos) };
  if (free.length) {
    const bots = (view.bots ?? []).filter((b) => view.players.some((p) => p.id === b.id && p.state === 'alive' && p.pos && !winches.some((w) => onWinch(p.pos!, w))));
    let rank = bots.findIndex((b) => b.id === view.you.id);
    mind.waitSince ??= now;
    // Wird eine Winde lange nicht besetzt, geht auch hin, wer sonst am Tor wartet.
    if (rank >= free.length && now - mind.waitSince > PATIENCE_MS) rank = index;
    else if (rank >= free.length) return { goal: waitAt };
    return { goal: nodeNear(nav, free[Math.max(0, rank) % free.length]!.pos) };
  }
  return { goal: waitAt };
}

/** Höchstens so oft sagt ein Bot etwas. */
export const FZ_BOT_SAY_GAP_MS = 20_000;

/**
 * Sparsam ein fester Satz, nur aus der eigenen Sicht: nur wenn jemand in Hörweite zu sehen ist, jeder Satz höchstens
 * einmal je Runde. Für alle Rollen gleich (auch Verwandler), damit weder Reden noch Schweigen eine Rolle verrät. Zieht
 * nichts aus dem Zufall.
 */
function chatter(mind: FzBotMind, view: FzView, map: FzMap, me: Vec3, seen: readonly Seen[], walls: readonly FzBox[], now: number): number | undefined {
  if (view.quiet || (mind.saidAt !== undefined && now - mind.saidAt < FZ_BOT_SAY_GAP_MS)) return undefined;
  const near = seen.find((o) => o.ready && o.dist <= FZ_SAY_RANGE);
  if (!near) return undefined;
  const open = (map.winches ?? []).map((w) => ({ w, held: view.winches.find((v) => v.id === w.id)?.held === true }));
  const atWinch = open.some(({ w }) => Math.hypot(me[0] - w.pos[0], me[2] - w.pos[2]) <= w.radius && Math.abs(me[1] - w.pos[1]) <= 1);
  const options: [boolean, string][] = [
    [view.gateOpen, 'tor'],
    [atWinch && !view.gateOpen && open.some((o) => !o.held), 'hilfwinde'],
    [view.phase === 'play' && mind.sawAt !== undefined && now - mind.sawAt < 8000, 'gesehen'],
    [map.seals.some((s) => !view.seals.includes(s.id) && distance(me, s.pos) <= 8 && sees(me, s.pos, walls)), 'siegel'],
    [view.phase === 'head', Number(view.you.id.replace(/\D/g, '')) % 2 ? 'komm' : 'winken'],
    [near.dist <= 5, 'hallo'],
  ];
  const id = options.find(([when, say]) => when && !mind.said?.includes(say))?.[1];
  if (!id) return undefined;
  mind.saidAt = now;
  mind.said = [...(mind.said ?? []), id];
  return fzSayId(id);
}

/** Ein Schritt eines Bots: `dt` Sekunden weitergehen und höchstens einen Zug versuchen. Verändert `mind`. */
export function botStep(mind: FzBotMind, level: BotLevel, view: FzView, map: FzMap, now: number, dt: number, rng: Rng): FzBotStep {
  if (mind.round !== view.round) Object.assign(mind, freshMind(view.round));
  const me = view.you.pos;
  if (view.phase === 'end') {
    if (view.you.state !== 'figure' || view.you.role === 'verwandler' || view.you.guess || !view.ending || now >= view.ending.revealAt) return { yaw: mind.yaw };
    mind.guessAt ??= now + 2000 + rng.int(4000);
    if (now < mind.guessAt) return { yaw: mind.yaw };
    const count = view.players.length >= FZ_TWO_FROM ? 2 : 1;
    const known = Object.keys(mind.suspects).sort((a, b) => mind.suspects[b]! - mind.suspects[a]!);
    const rest = rng.shuffle(view.players.map((p) => p.id).filter((id) => id !== view.you.id && !known.includes(id)));
    return { yaw: mind.yaw, action: { act: 'guess', targets: [...known, ...rest].slice(0, count) } };
  }
  if ((view.phase !== 'head' && view.phase !== 'play') || view.you.state !== 'alive' || !me) return { yaw: mind.yaw };
  const nav = navOf(map);
  const walls = wallsOf(map, view);
  const seen = look(mind, level, view, me, walls, now);
  const decision = view.you.role === 'verwandler' ? changer(mind, level, view, map, nav, seen, now, rng) : innocent(mind, level, view, map, nav, me, seen, walls, now, rng);
  if (decision.goal) plan(mind, map, nav, me, decision.goal);
  const pos = walk(mind, level, view, nav, me, dt);
  const say = chatter(mind, view, map, me, seen, walls, now);
  return { ...(pos ? { pos } : {}), yaw: mind.yaw, ...(decision.action ? { action: decision.action } : {}), ...(say !== undefined ? { say } : {}) };
}
