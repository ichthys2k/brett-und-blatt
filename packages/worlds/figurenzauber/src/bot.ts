/**
 * Computerspieler. Ein Bot bekommt nur, was ein Mensch in seiner Rolle auch hat: seine eigene Sicht (`viewFor`) und die
 * Zauber, die er selbst gesehen hat. Von den anderen nimmt er nur wahr, wer nah genug und nicht von Wänden verdeckt ist,
 * und handelt erst nach einer Reaktionszeit. Ob ein Zug gilt, prüft wie bei Menschen `act`. Rein und ohne Netz.
 */
import type { BotLevel, Rng } from '@brett-und-blatt/engine';
import { distance, sightClear } from './geometry';
import type { FzBox, FzLift, FzMap } from './map';
import { edgeBetween, navOf, nearestNode, neighbours, route, walkClear, type NavGraph, type NavWeight } from './nav';
import { FZ_CARD, FZ_LANTERN, FZ_POWER_HOLD_MS, FZ_REACH, FZ_SAY_RANGE, FZ_TOUCH, FZ_TWO_FROM, FZ_WITNESS_RANGE, liftUp, sees } from './round';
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

/** Tempo der Aufzugplattform (7,8 m in 3 s), so wie die Clients sie zeigen. */
const LIFT_SPEED = 2.6;
/** So lange vor der Abfahrt muss man die Plattform spätestens betreten, und so früh darf man (sie steht dann unten). */
const BOARD_LAST_MS = 400;
const BOARD_FIRST_MS = 3000;
/** So nah muss der Schalter bzw. der Aufzug sein, damit ein Bot ihn zur Flucht nimmt. */
const FLEE_SWITCH = 14;
const FLEE_LIFT = 16;
/** Bis zu dieser Entfernung geht ein Verwandler zum Stromschalter, und so kurz vor seinem nächsten Zauber. */
const DARKEN_RANGE = 22;
const DARKEN_AHEAD_MS = 10_000;
/** So lange verfolgt er den Gang zum Schalter höchstens. */
const ERRAND_MS = 20_000;

/** Kommt noch eine Abfahrt, mit der man vor dem Ende der Dunkelheit oben ankommt? */
function canRide(lift: FzLift, dark: FzView['dark'], now: number): boolean {
  if (!dark) return false;
  const departure = dark.from + Math.max(1, Math.ceil((now - dark.from) / lift.periodMs)) * lift.periodMs;
  return departure + 3200 <= dark.until;
}

/** Steht die Plattform unten und bleibt Zeit genug, sie zu betreten? */
function boardable(lift: FzLift, dark: FzView['dark'], now: number): boolean {
  if (!canRide(lift, dark, now)) return false;
  const phase = (now - dark!.from) % lift.periodMs;
  return phase >= lift.periodMs - BOARD_FIRST_MS && phase < lift.periodMs - BOARD_LAST_MS;
}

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
  /** Unterwegs zum Stromschalter, höchstens bis zu diesem Zeitpunkt. */
  errand?: number;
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

/** Knoten auf der Aufzugplattform: nie selbst ein Ziel zum Umherstreifen oder Nachsetzen. */
const onLift = (nav: NavGraph, pos: Vec3): boolean => nav.edges.some((e) => e.kind === 'lift' && (nav.nodes[e.a] === pos || nav.nodes[e.b] === pos));
const liftEdge = (nav: NavGraph) => nav.edges.find((e) => e.kind === 'lift');

const nodeNear = (nav: NavGraph, pos: Vec3): string => nearestNode(nav, pos, (p) => !onLift(nav, p));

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
    // Nie hinter das Schultor: Ist es zu, stünde er ewig davor.
    mind.patrol = rng.pick(places.filter((id) => id !== 'ausgang'));
    mind.restUntil = 0;
  }
  return mind.patrol;
}

/**
 * Was dieser Bot gerade gehen kann und lieber geht: Der Aufzug zählt nur, solange er ihn noch erreicht; manche Bots
 * nehmen lieber das Gittertor als die Leiter über die Hofmauer.
 */
function weights(mind: FzBotMind, view: FzView, map: FzMap, now: number): NavWeight {
  const lift = map.lifts?.[0];
  const rides = lift !== undefined && canRide(lift, view.dark, now);
  const viaGate = map.doors?.some((d) => d.holdMs) === true && (indexOf(view) + view.round) % 3 !== 0;
  return (from, to, edge) => {
    if (edge.kind === 'lift' || (edge.kind === 'board' && to === edge.b)) return rides ? 1 : null;
    return viaGate && edge.kind === 'climb' && WALL_LADDER.has(to) ? 4 : 1;
  };
}
/** Die Sprossen über die Hofmauer der Schule. */
const WALL_LADDER = new Set(['lzNo', 'lzSo']);
const indexOf = (view: FzView): number => Number(view.you.id.replace(/\D/g, '')) || 0;

/** Weg zum Ziel: auf dem Netz bleiben, auch wenn sich das Ziel mitten auf einer Kante ändert. */
function plan(mind: FzBotMind, map: FzMap, nav: NavGraph, me: Vec3, goal: string, weight: NavWeight): void {
  // Während der Fahrt wird nicht umgeplant.
  if (mind.at !== null && mind.path[0] !== undefined && edgeBetween(nav, mind.at, mind.path[0])?.kind === 'lift' && me[1] > nav.nodes[mind.at]![1] + 0.01) return;
  // Führt der alte Weg über den Aufzug und der kommt nicht mehr, neu planen.
  const stale = mind.path.some((to, i) => {
    const from = i ? mind.path[i - 1]! : mind.at;
    const edge = from === null ? undefined : edgeBetween(nav, from, to);
    return edge !== undefined && weight(from!, to, edge) === null;
  });
  if (!stale && mind.goal === goal && (mind.path.length || mind.at === goal)) return;
  mind.goal = goal;
  if (mind.at === null) {
    const start = mind.path[0] ?? nearestNode(nav, me, (p) => !onLift(nav, p) && walkClear(me, p, map.solids));
    mind.path = [start, ...(route(nav, start, goal, weight) ?? [])];
    return;
  }
  const next = mind.path[0];
  if (!next || distance(me, nav.nodes[mind.at]!) < 0.05) {
    mind.path = route(nav, mind.at, goal, weight) ?? [];
    return;
  }
  const rest = route(nav, next, goal, weight) ?? [];
  if (rest[0] === mind.at) {
    // Umdrehen: dieselbe Kante zurück.
    mind.at = next;
    mind.path = rest;
  } else mind.path = [next, ...rest];
}

/** Die Platte am Knoten `at`, mit der sich die geschlossene Tür davor öffnen lässt. */
function plateNode(map: FzMap, nav: NavGraph, at: string, doorId: string): string | undefined {
  const door = map.doors?.find((d) => d.id === doorId);
  const plates = door?.holdMs ? [door.plate, door.back].filter((p) => p !== undefined) : [];
  return neighbours(nav, at).find((n) => plates.some((p) => distance(p.pos, nav.nodes[n.to]!) <= p.radius))?.to;
}

function walk(mind: FzBotMind, level: BotLevel, view: FzView, map: FzMap, nav: NavGraph, me: Vec3, dt: number, now: number): Vec3 | undefined {
  let pos: Vec3 = [...me];
  let time = dt;
  let moved = false;
  const lift = map.lifts?.[0];
  while (time > 1e-6 && mind.path.length) {
    const target = mind.path[0]!;
    const next = nav.nodes[target]!;
    const edge = mind.at ? edgeBetween(nav, mind.at, target) : undefined;
    const atStart = mind.at !== null && distance(pos, nav.nodes[mind.at]!) < 0.05;
    // Vor einer geschlossenen Tür warten (wer schon mitten darin ist, geht weiter) – oder erst zurück auf die Platte.
    if (edge?.door && atStart && !(edge.door === 'ausgang' ? view.gateOpen : view.doors.includes(edge.door))) {
      const plate = plateNode(map, nav, mind.at!, edge.door);
      if (plate) mind.path.unshift(plate, mind.at!);
      else break;
      continue;
    }
    // Erst auf die Plattform treten, wenn sie unten steht.
    if (edge?.kind === 'board' && target === edge.b && atStart && !(lift && boardable(lift, view.dark, now))) break;
    if (edge?.kind === 'lift' && lift) {
      // Auf der Plattform: Man fährt, wohin sie fährt.
      const up = liftUp(lift.periodMs, view.dark, now);
      const floor = nav.nodes[edge.a]![1];
      const y = up ? Math.min(next[1], pos[1] + LIFT_SPEED * time) : Math.max(floor, pos[1] - LIFT_SPEED * time);
      moved ||= Math.abs(y - pos[1]) > 0.01;
      pos = [next[0], y, next[2]];
      if (y >= next[1] - 0.01) mind.at = mind.path.shift()!;
      // Unten und keine Fahrt mehr: wieder aussteigen.
      else if (!up && y <= floor + 0.01 && !canRide(lift, view.dark, now)) mind.path = [neighbours(nav, edge.a).find((n) => n.edge.kind === 'board')!.to];
      break;
    }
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

/** Ist der Stromschalter gerade frei zum Umlegen? */
const switchReady = (map: FzMap, view: FzView, now: number): boolean => map.power !== undefined && !view.dark && (view.powerAt ?? 0) <= now;

/** Zum Stromschalter gehen und ihn, dort angekommen, nach der Reaktionszeit umlegen – dieselbe Reichweite wie für Menschen. */
function toSwitch(mind: FzBotMind, level: BotLevel, map: FzMap, nav: NavGraph, me: Vec3, walls: readonly FzBox[], now: number): Decision {
  const { pos, radius } = map.power!;
  const reach = distance(me, pos) <= radius && sees(me, pos, walls);
  return { goal: nodeNear(nav, pos), action: reach ? after(mind, level, now, { act: 'power' }) : undefined };
}

function changer(mind: FzBotMind, level: BotLevel, view: FzView, map: FzMap, nav: NavGraph, me: Vec3, seen: Seen[], walls: readonly FzBox[], now: number, rng: Rng): Decision {
  const allies = new Set(view.you.allies ?? []);
  const prey = seen.filter((o) => !allies.has(o.id));
  // Wer die Laterne trägt, ist zuerst dran.
  const target = prey.find((o) => o.id === mind.keeper && o.ready) ?? prey.find((o) => o.ready);
  const skill = FZ_BOT_SKILL[level];
  let action: FzAction | undefined;
  if (view.phase === 'play') mind.strikeAt ??= now + skill.restMs / 2;
  const rested = mind.strikeAt !== null && now >= mind.strikeAt;
  if (view.phase === 'play' && target && rested) {
    // Im Dunkeln sehen Zeugen nicht weit.
    const witnessed = prey.some((o) => o.id !== target.id && o.dist <= (view.dark ? DARK_SIGHT_LANTERN : FZ_WITNESS_RANGE));
    if (!witnessed || view.until! - now < DESPERATE_MS) {
      if (target.dist <= FZ_TOUCH.range && (view.you.touchAt ?? 0) <= now) action = { act: 'touch', target: target.id };
      else if (target.dist <= Math.min(skill.aim, FZ_CARD.range) && (view.you.cardAt ?? 0) <= now) action = { act: 'card', target: target.id };
    }
    // Ob der Zauber gilt, entscheidet die Regel; danach ruht er in jedem Fall eine Weile.
    if (action) mind.strikeAt = now + skill.restMs;
  }
  // Das Dunkel nutzen: Kurz bevor er wieder zaubern kann, legt er den Strom um, wenn der Schalter in der Nähe ist.
  if (!switchReady(map, view, now) || (mind.errand !== undefined && now >= mind.errand)) delete mind.errand;
  else if (view.phase === 'play' && !action && mind.strikeAt !== null && now >= mind.strikeAt - DARKEN_AHEAD_MS && distance(me, map.power!.pos) <= DARKEN_RANGE) mind.errand ??= now + ERRAND_MS;
  if (mind.errand !== undefined && !action) return toSwitch(mind, level, map, nav, me, walls, now);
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
  const lift = map.lifts?.[0];
  const shaft = liftEdge(nav);
  const rides = lift !== undefined && shaft !== undefined && canRide(lift, view.dark, now);
  /** Unten vor dem Aufzug (Entfernung von hier). */
  const liftFar = shaft ? distance(me, nav.nodes[shaft.a]!) : Infinity;
  const index = indexOf(view);
  if (view.phase === 'play' && view.you.lantern) {
    // Nur auf wen er beim Zaubern gesehen hat: daneben zu leuchten, kostet ihn selbst.
    if (suspect && suspect.ready && suspect.dist <= FZ_LANTERN.range && view.you.lantern.readyAt <= now) return { goal: nodeNear(nav, suspect.pos), action: { act: 'lantern', target: suspect.id } };
    const track = Object.keys(mind.suspects)
      .map((id) => ({ id, last: mind.last[id] }))
      .find((s) => s.last && now - s.last.t < MEMORY_MS && view.players.some((p) => p.id === s.id && p.state === 'alive'));
    if (track) return { goal: nodeNear(nav, track.last!.pos) };
  } else if (view.phase === 'play' && suspect && suspect.dist < FLEE_RANGE) {
    // Zur Flucht: Licht aus (dann sieht man schlecht) oder mit dem Aufzug aufs Dach.
    if (switchReady(map, view, now) && distance(me, map.power!.pos) <= FLEE_SWITCH && distance(suspect.pos, map.power!.pos) > 4) return toSwitch(mind, level, map, nav, me, walls, now);
    if (rides && me[1] < 1 && liftFar <= FLEE_LIFT) return { goal: shaft!.b };
    const away = Object.entries(nav.nodes)
      .filter(([, p]) => distance(me, p) < 25 && !onLift(nav, p))
      .sort((a, b) => distance(b[1], suspect.pos) - distance(a[1], suspect.pos))[0];
    if (away) return { goal: away[0] };
  }
  if (view.phase !== 'play') return { goal: patrol(mind, map, nav, now, rng) };
  // Konter: Wer die Laterne trägt, leuchtet im Dunkeln weithin – am Schalter vorbei legen manche ihn zurück.
  if (view.you.lantern && view.dark && map.power && (index + view.round) % 2 && now >= view.dark.from + FZ_POWER_HOLD_MS && distance(me, map.power.pos) <= 4) return toSwitch(mind, level, map, nav, me, walls, now);

  const near = (p: Vec3, r: number) => distance(me, p) <= r && sees(me, p, walls);
  if (view.you.role === 'gast' && !view.you.lantern) {
    const lantern = view.lanterns.find((l) => distance(me, l.pos) <= FZ_BOT_SKILL[level].sight && sees(me, l.pos, walls));
    if (lantern) return { goal: nodeNear(nav, lantern.pos), action: near(lantern.pos, FZ_REACH) ? after(mind, level, now, { act: 'pickup' }) : undefined };
  }

  const open = map.seals.filter((s) => !view.seals.includes(s.id));
  if (open.length) {
    const reach = open.find((s) => near(s.pos, FZ_REACH));
    // Die Bots teilen sich auf die Siegel auf.
    const mine = open[index % open.length]!;
    // Liegt das Siegel so hoch wie der Aufzug fährt, holen es sich die meisten mit ihm: Schalter umlegen, einsteigen, hochfahren.
    if (!reach && lift && shaft && me[1] < 1 && mine.pos[1] >= nav.nodes[shaft.b]![1] - 0.5 && (index + view.round) % 3 !== 0) {
      if (rides) return { goal: shaft.b };
      if (switchReady(map, view, now)) return toSwitch(mind, level, map, nav, me, walls, now);
    }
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
  const decision = view.you.role === 'verwandler' ? changer(mind, level, view, map, nav, me, seen, walls, now, rng) : innocent(mind, level, view, map, nav, me, seen, walls, now, rng);
  if (decision.goal) plan(mind, map, nav, me, decision.goal, weights(mind, view, map, now));
  const pos = walk(mind, level, view, map, nav, me, dt, now);
  const say = chatter(mind, view, map, me, seen, walls, now);
  return { ...(pos ? { pos } : {}), yaw: mind.yaw, ...(decision.action ? { action: decision.action } : {}), ...(say !== undefined ? { say } : {}) };
}
