import { Rng } from '@brett-und-blatt/engine';
import { HAND, ITEMS, LAUNCHERS, WARM_ITEMS, clothingHits, type LauncherDef } from './items';
import { blockedAt, heightAt, inArea, isFlat, sightLine } from './map';
import { findWay } from './nav';
import { gliderLanding, glideRange, stepRound } from './sim';
import * as T from './tuning';
import type { BotLevelId, Figure, FigureInput, GroundItem, Inputs, RoundState, Vec2 } from './types';
import { viewFor, type SeenBall, type SquadView, type Stranger } from './view';

/*
 * Einfache Bots. Sie sehen nur die Sicht ihres Squads (`SquadView`) und merken sich selbst, was sie brauchen. Alle
 * `think` Sekunden wird neu entschieden, dazwischen gelten die gehaltenen Eingaben weiter.
 */

export interface BotMind {
  id: number;
  level: BotLevelId;
  rng: Rng;
  /** Gemeinsame Startwerte für die Landewahl: des Squads und der Runde. */
  squadRoll: number;
  roundRoll: number;
  nextThink: number;
  held: FigureInput;
  target: Vec2 | null;
  /** Zuletzt gesehene Orte fremder Figuren für den Vorhalt. */
  seen: Map<number, { x: number; z: number; tick: number }>;
  /** Weicht bis zu diesem Schritt seitlich aus (Kästen im Weg). */
  detour: { until: number; side: number };
  last: Vec2 | null;
  /** Weg über das Gelände zum Ziel `goal` mit dem nächsten Punkt `at`; `t` ist der Schritt der Suche. */
  way: { goal: Vec2; points: Vec2[]; at: number; t: number } | null;
  /** Sturmschritt, für den der Bot zum nächsten Kreis aufgebrochen ist, und ob er gerade zur Leitfigur aufschließt. */
  zone: number;
  follow: boolean;
  dodged: number;
}

export function createBot(seed: string, id: number, squad: number, level: BotLevelId): BotMind {
  return {
    id, level, rng: Rng.fromSeed(seed, `bot-${id}`), squadRoll: Rng.fromSeed(seed, `squad-${squad}`).next(), roundRoll: Rng.fromSeed(seed, 'landung').next(),
    nextThink: 0, held: {}, target: null, seen: new Map(), detour: { until: 0, side: 1 }, last: null, way: null, zone: -1, follow: false, dodged: -1,
  };
}

const dist = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.z - b.z);
const towards = (from: Vec2, to: Vec2): Vec2 => {
  const d = dist(from, to);
  return d < 0.3 ? { x: 0, z: 0 } : { x: (to.x - from.x) / d, z: (to.z - from.z) / d };
};
const yawTo = (from: Vec2, to: Vec2): number => Math.atan2(to.x - from.x, -(to.z - from.z));

/** Bis zu so vielen Squads wählt jedes einen anderen Landeplatz; freie Plätze liegen mindestens `APART` Meter auseinander. */
const FEW_SQUADS = 4;
const APART = 250;

/** Ort, an dem das Squad landet: ein von der Route aus erreichbarer, für alle Mitglieder derselbe. */
function landingSpot(view: SquadView, mind: BotMind): Vec2 & { jumpAt: number } {
  const roll = mind.squadRoll;
  const { ship, map } = view;
  const dx = ship.tx - ship.fx;
  const dz = ship.tz - ship.fz;
  const len2 = dx * dx + dz * dz;
  const options: (Vec2 & { jumpAt: number })[] = map.places
    .filter((p) => inArea(view.area, p))
    .map((p) => {
      const k = Math.max(0.1, Math.min(0.9, ((p.x - ship.fx) * dx + (p.z - ship.fz) * dz) / len2));
      return { x: p.x, z: p.z, jumpAt: k, far: Math.hypot(ship.fx + dx * k - p.x, ship.fz + dz * k - p.z) };
    })
    .filter((o) => o.far <= glideRange(map, view.area, ship.y - heightAt(map, ship.fx + dx * o.jumpAt, ship.fz + dz * o.jumpAt)));
  // Wenige Squads verteilen sich: jedes auf einen eigenen Ort, reicht die Route nicht an genug Orte, auf freies Feld an der
  // Route. Sonst träfen sich alle gleich an einem Ort und die Runde wäre kurz.
  if (view.squadCount <= FEW_SQUADS) {
    for (const k of [0.15, 0.85, 0.5, 0.33, 0.67]) {
      if (options.length >= view.squadCount) break;
      const free = { x: ship.fx + dx * k, z: ship.fz + dz * k, jumpAt: k };
      if (inArea(view.area, free) && options.every((o) => dist(o, free) > APART)) options.push(free);
    }
  }
  if (options.length === 0) {
    const k = 0.15 + roll * 0.7;
    return { x: ship.fx + dx * k, z: ship.fz + dz * k, jumpAt: k };
  }
  const pick = view.squadCount <= FEW_SQUADS ? Math.floor(mind.roundRoll * options.length) + view.squad : Math.floor(roll * options.length);
  return options[pick % options.length]!;
}

function launcher(me: Figure): LauncherDef {
  const slot = me.gear >= 0 ? me.bar[me.gear] : null;
  return slot && slot.type in LAUNCHERS ? LAUNCHERS[slot.type as keyof typeof LAUNCHERS] : HAND;
}

/** Steigung des flachen Bogens zu einem Ziel in `d` Metern (`rise` = Höhenunterschied). */
function arc(d: number, rise: number, speed: number): number {
  const g = 9.81;
  // Der Luftwiderstand bremst; die Flugzeit wird grob eingerechnet.
  const v = speed * (1 - (0.075 * d) / speed);
  const root = v ** 4 - g * (g * d * d + 2 * rise * v * v);
  return root < 0 ? Math.PI / 4 : Math.atan((v * v - Math.sqrt(root)) / (g * d));
}

/** Kommt der Ball innerhalb von `within` Sekunden bei mir an? Dann die Zeit bis dahin. */
export function incoming(me: Vec2, b: SeenBall, within = 0.6): number | null {
  if (b.own) return null;
  const rx = me.x - b.x;
  const rz = me.z - b.z;
  const v2 = b.vx * b.vx + b.vz * b.vz;
  if (v2 < 1) return null;
  const t = (rx * b.vx + rz * b.vz) / v2;
  if (t <= 0 || t > within) return null;
  return Math.hypot(rx - b.vx * t, rz - b.vz * t) < 0.8 ? t : null;
}

function wants(me: Figure, item: GroundItem): boolean {
  if (item.type === 'cap') return true;
  if (item.type === 'bell') return false;
  const def = ITEMS[item.type];
  if (def.category === 'clothing') return clothingHits(item.rarity) > me.clothing;
  const have = me.bar.find((s) => s?.type === item.type);
  if (have) {
    if (def.category === 'launcher') return item.rarity > have.rarity;
    if (item.type === 'umbrella') return item.count > have.count;
    if (item.type === 'snowshoes' || item.type === 'glider') return item.rarity > have.rarity;
    return have.count < T.STACK_MAX;
  }
  return me.bar.includes(null);
}

/** Ab dieser Entfernung sucht ein Bot auf Karten mit Gelände einen Weg (Rasterweite der Suche: 20 m). */
const WAY_FROM = 30;

/** Nächster Punkt auf dem Weg zum Ziel: auf Karten mit Höhen über Steigen und um Steilhänge herum. */
function via(view: SquadView, mind: BotMind, me: Figure, to: Vec2): Vec2 {
  if (isFlat(view.map) || dist(me, to) < WAY_FROM) return to;
  let way = mind.way;
  const lost = way !== null && way.at < way.points.length && dist(me, way.points[way.at]!) > 60;
  // Neu suchen, wenn das Ziel gewandert ist oder der Bot vom Weg abkam, aber höchstens alle zwei Sekunden.
  if (!way || ((lost || way.at >= way.points.length || dist(way.goal, to) > 40) && view.tick - way.t > 2 * T.TICK_HZ)) {
    way = { goal: { ...to }, points: findWay(view.map, me, to) ?? [], at: 0, t: view.tick };
    mind.way = way;
  }
  while (way.at < way.points.length && dist(me, way.points[way.at]!) < 12) way.at += 1;
  return way.points[way.at] ?? to;
}

/** Trägt der Gleitschirm den Bot ein gutes Stück Richtung Ziel? Dann Blick und Leistenplatz für den Absprung. */
function leap(view: SquadView, me: Figure, to: Vec2): FigureInput | null {
  if (isFlat(view.map) || me.gliderT > 0 || dist(me, to) < 120) return null;
  const slot = me.bar.findIndex((s) => s?.type === 'glider');
  if (slot < 0) return null;
  const yaw = yawTo(me, to);
  const land = gliderLanding(view.map, me.x, me.z, yaw);
  return land && dist(land, to) < dist(me, to) - 60 ? { look: yaw, use: slot } : null;
}

/** So nah am Ziel bleibt ein Bot stehen (kleiner als jede Reichweite zum Aufheben oder Helfen). */
const ARRIVED = 1.5;

/** Geht zum Ziel; bleibt der Bot an einem Kasten hängen, weicht er eine Weile seitlich aus. */
function walk(view: SquadView, mind: BotMind, me: Figure, goal: Vec2): Vec2 {
  // Nah genug: stehen bleiben, statt bei jeder Entscheidung über das Ziel hinaus zu pendeln.
  if (dist(me, goal) < ARRIVED) return { x: 0, z: 0 };
  const dir = towards(me, via(view, mind, me, goal));
  if (view.tick < mind.detour.until) return { x: -dir.z * mind.detour.side + dir.x * 0.3, z: dir.x * mind.detour.side + dir.z * 0.3 };
  const ahead = blockedAt(view.map, view.walls, me.x + dir.x * 1.2, me.z + dir.z * 1.2, T.FIGURE_RADIUS, false);
  const stuck = mind.last && mind.held.move && Math.hypot(mind.held.move.x, mind.held.move.z) > 0.5 && dist(mind.last, me) < 0.2;
  if (ahead || stuck) {
    if (stuck) mind.way = null;
    mind.detour = { until: view.tick + 30 + mind.rng.int(30), side: mind.rng.chance(0.5) ? 1 : -1 };
    return { x: -dir.z * mind.detour.side, z: dir.x * mind.detour.side };
  }
  return dir;
}

/** Punkt im nächsten Kreis, den die Figur von hier aus anläuft. */
function zoneGoal(view: SquadView, me: Figure): Vec2 {
  const n = view.storm.next;
  const d = Math.max(0.001, dist(me, n));
  const inner = n.r * 0.6;
  return d <= inner ? { x: me.x, z: me.z } : { x: n.x + ((me.x - n.x) / d) * inner, z: n.z + ((me.z - n.z) / d) * inner };
}

/** Wer aufgebrochen ist, läuft bis hierher (Anteil des nächsten Kreises), statt an der Grenze hin und her zu pendeln. */
const ZONE_DONE = 0.65;
/** Ab diesem Abstand zur Leitfigur schließt ein Bot auf, bis er auf `FOLLOW_DONE` heran ist. */
const FOLLOW_FAR = 25;
const FOLLOW_DONE = 12;
/** Funde, die weiter als so weit von der Leitfigur liegen, lässt er liegen. */
const FOLLOW_LOOT = 22;

/** Muss, wer an diesem Ort ist, jetzt los, um rechtzeitig in der Zone zu sein? */
function mustMove(view: SquadView, me: Vec2): boolean {
  const st = view.storm;
  if (st.stage === 'done') return false;
  if (dist(me, st) > st.r - 2) return true;
  const outside = dist(me, st.next) - st.next.r * 0.85;
  if (outside <= 0) return false;
  const left = st.stage === 'wait' ? st.t + T.STORM_STEPS[st.step]!.shrink * st.k * 0.5 : st.t * 0.5;
  // Im Gelände ist der Weg länger und bergauf langsamer.
  return outside / (T.WALK_SPEED * (isFlat(view.map) ? 0.8 : 0.5)) >= left - 10;
}

/** So weit läuft ein Bot für die Mütze eines Mitglieds. */
const CAP_REACH = 300;
/** Bis zu diesem Abstand geht das Einlösen dem Weg in den nächsten Kreis vor. */
const FIRE_DETOUR = 150;

/** Nächstes Lagerfeuer, das noch im Ausschnitt und so in der Zone liegt, dass die Zeit zum Einlösen reicht. */
export function nearestFire(view: SquadView, me: Vec2): Vec2 | undefined {
  const st = view.storm;
  const usable = view.map.campfires.filter((c) => inArea(view.area, c) && dist(c, st) < st.r - 5);
  // Feuer, die auch der nächste Kreis noch einschließt, gehen vor, wenn der Umweg klein bleibt.
  const cost = (c: Vec2): number => dist(me, c) + (dist(c, st.next) < st.next.r ? 0 : 150);
  return usable.sort((a, b) => cost(a) - cost(b))[0];
}

function decide(view: SquadView, mind: BotMind, me: Figure): FigureInput {
  const tune = T.BOT_TUNE[mind.level];
  const mates = view.own.filter((f) => f.id !== me.id);
  const strangers = view.others.filter((o) => o.state === 'up').sort((a, b) => dist(me, a) - dist(me, b) || a.id - b.id);
  const foe: Stranger | undefined = strangers.find((o) => sightLine(view.map, view.walls, me.x, me.z, o.x, o.z, 1.2, me.y + 1.2, o.y + 1.2));
  const near = foe ? dist(me, foe) : Infinity;
  const inside = dist(me, view.storm) < view.storm.r;

  if (me.state === 'snowed') {
    const helper = mates.filter((m) => m.state === 'up').sort((a, b) => dist(me, a) - dist(me, b))[0];
    return helper && dist(me, helper) > 1.5 ? { move: walk(view, mind, me, helper) } : {};
  }

  const out: FigureInput = {};
  // Bessere Kleidung, Wurfgerät oder Fund direkt vor den Füßen.
  const itemsNear = view.items.filter((i) => wants(me, i)).sort((a, b) => dist(me, a) - dist(me, b) || a.id - b.id);
  if (itemsNear[0] && dist(me, itemsNear[0]) <= T.PICKUP_REACH) out.pickup = true;

  const ammo = me.ammo >= 0 ? me.bar[me.ammo] : null;
  if (!ammo) {
    const i = me.bar.findIndex((s) => s?.type === 'ice' || s?.type === 'slush');
    if (i >= 0) out.use = i;
  }
  const umbrella = me.bar.findIndex((s) => s?.type === 'umbrella');
  const armed = !!ammo || me.balls >= launcher(me).cost;
  // Schirm auf, wenn nichts zum Werfen da ist und jemand nah ist; sonst wieder zu.
  if (umbrella >= 0 && me.shield < 0 && !armed && near < 25) out.use = umbrella;
  else if (me.shield >= 0 && (armed || near >= 25)) out.use = me.shield;

  if (me.warmth < T.MAX_WARMTH && near > 35 && inside && !me.using) {
    const i = me.bar.findIndex((s) => s && s.type in WARM_ITEMS);
    if (i >= 0) return { use: i };
  }
  if (me.using && near > 20 && inside) return {};

  // Eingeschneite Mitglieder auftauen.
  const fallen = mates.filter((m) => m.state === 'snowed' && dist(me, m) < 80).sort((a, b) => dist(me, a) - dist(me, b))[0];
  if (fallen && near > 8) {
    if (dist(me, fallen) <= T.THAW_REACH - 0.3) return { ...out, thaw: true };
    return { ...out, move: walk(view, mind, me, fallen), look: foe ? yawTo(me, foe) : yawTo(me, fallen) };
  }

  const returning = view.storm.step < T.RETURN_STEPS;
  const fire = returning && me.caps.length > 0 ? nearestFire(view, me) : undefined;
  const cap = returning ? view.items.find((i) => i.type === 'cap' && dist(me, i) < CAP_REACH && !mustMove(view, i)) : undefined;

  let goal: Vec2 | null = null;
  if (mustMove(view, me)) mind.zone = view.storm.step;
  else if (view.storm.stage === 'done' || dist(me, view.storm.next) <= view.storm.next.r * ZONE_DONE + 1) mind.zone = -1;
  if (mind.zone === view.storm.step) goal = zoneGoal(view, me);
  // Mit Mütze lohnt ein nahes Feuer auch auf dem Weg in den nächsten Kreis, solange der Sturm noch nicht da ist.
  if (goal && fire && inside && dist(me, fire) < FIRE_DETOUR) goal = null;
  // Ein fremdes Glöckchen macht neugierig, solange niemand zu sehen ist.
  const bell = !foe ? view.bells.find((b) => !b.own && dist(me, b) > 3 && dist(me, b) < T.BELL_HEAR) : undefined;
  if (!goal && bell) goal = bell;

  // Werfen mit Vorhalt.
  if (foe && armed && me.shield < 0 && near <= tune.range * (launcher(me).maxSpeed / HAND.maxSpeed)) {
    const speed = launcher(me).maxSpeed;
    const before = mind.seen.get(foe.id);
    const dt = before ? (view.tick - before.tick) * T.DT : 0;
    const vx = before && dt > 0 && dt < 1 ? (foe.x - before.x) / dt : 0;
    const vz = before && dt > 0 && dt < 1 ? (foe.z - before.z) / dt : 0;
    const fly = near / speed;
    const aim = { x: foe.x + vx * fly, z: foe.z + vz * fly };
    const yaw = yawTo(me, aim) + (mind.rng.next() * 2 - 1) * tune.spread;
    const pitch = Math.max(0, arc(dist(me, aim), foe.y - me.y - 0.6, speed) + (mind.rng.next() - 0.5) * tune.spread * 0.5);
    out.look = yaw;
    out.throw = { yaw, pitch, power: 1 };
  } else if (foe) out.look = yawTo(me, foe);

  if (!goal) {
    if (fire) {
      if (dist(me, fire) <= T.REDEEM_REACH - 0.5) return { ...out, thaw: true };
      goal = fire;
    } else if (cap) goal = cap;
    else if (foe && armed && near < 45) {
      // Auf Wurfweite bleiben und dabei zur Seite gehen.
      const dir = towards(me, foe);
      const side = mind.rng.chance(0.5) ? 1 : -1;
      const push = near > tune.range * 0.8 ? 0.8 : near < 7 ? -0.8 : 0;
      out.move = { x: dir.x * push - dir.z * side * 0.7, z: dir.z * push + dir.x * side * 0.7 };
      return out;
    }
  }

  if (!goal && me.balls < (near < 45 ? 3 : 8) && near > 12) return { ...out, pack: true };

  if (!goal) {
    const leader = view.own.find((f) => f.state === 'up');
    const behind = leader && leader.id !== me.id ? dist(me, leader) : 0;
    mind.follow = behind > (mind.follow ? FOLLOW_DONE : FOLLOW_FAR);
    // Funde, von denen es gleich wieder in die Zone ginge oder die weit von der Leitfigur liegen, bleiben liegen.
    const loot = itemsNear.find((i) => !mustMove(view, i) && (!leader || leader.id === me.id || dist(i, leader) <= FOLLOW_LOOT));
    if (mind.follow) goal = leader!;
    else if (loot) goal = loot;
    else {
      if (!mind.target || dist(me, mind.target) < 3 || dist(mind.target, view.storm.next) > view.storm.next.r) {
        const n = view.storm.next;
        const a = mind.rng.next() * Math.PI * 2;
        const r = Math.min(n.r * 0.7, 40 + mind.rng.next() * 100);
        const c = n.r > 150 ? me : n;
        mind.target = { x: c.x + Math.cos(a) * r, z: c.z + Math.sin(a) * r };
        if (dist(mind.target, n) > n.r) mind.target = { x: n.x + Math.cos(a) * n.r * 0.5, z: n.z + Math.sin(a) * n.r * 0.5 };
      }
      goal = mind.target;
    }
  }
  const jump = near > 40 ? leap(view, me, goal) : null;
  if (jump) return jump;
  out.move = walk(view, mind, me, goal);
  return out;
}

/** Die Eingabe eines Bots für diesen Schritt. */
export function botInput(view: SquadView, mind: BotMind): FigureInput {
  const me = view.own.find((f) => f.id === mind.id);
  if (!me || me.state === 'out' || me.state === 'gliding' || view.phase === 'lobby') return {};
  if (me.state === 'ship') {
    const spot = landingSpot(view, mind);
    const k = view.phaseT / T.FLIGHT_SECONDS;
    // Ein Mensch oder Mitglied ist schon gesprungen: hinterher.
    const lead = view.own.find((f) => f.state === 'gliding' && f.glide);
    if (lead) return { jump: { x: lead.glide!.tx, z: lead.glide!.tz } };
    return k >= spot.jumpAt ? { jump: { x: spot.x + (mind.rng.next() - 0.5) * 30, z: spot.z + (mind.rng.next() - 0.5) * 30 } } : {};
  }

  const tune = T.BOT_TUNE[mind.level];
  // Anfliegende Bälle: je Ball einmal entscheiden, ob gefangen oder ausgewichen wird.
  if (me.state === 'up') {
    for (const b of view.balls) {
      if (b.id <= mind.dodged || incoming(me, b) === null) continue;
      const eta = incoming(me, b)!;
      if (eta > T.CATCH_WINDOW * 0.8) continue;
      mind.dodged = b.id;
      const roll = mind.rng.next();
      if (roll < tune.catch) return { ...mind.held, move: undefined, look: Math.atan2(-b.vx, b.vz), catch: true };
      if (roll < tune.catch + tune.dodge) {
        mind.held = { move: { x: -b.vz, z: b.vx } };
        mind.nextThink = view.tick + 8;
        return mind.held;
      }
    }
  }

  if (view.tick < mind.nextThink) return mind.held;
  mind.nextThink = view.tick + Math.max(1, Math.round((tune.think + mind.rng.next() * 0.1) / T.DT));
  const input = decide(view, mind, me);
  for (const o of view.others) mind.seen.set(o.id, { x: o.x, z: o.z, tick: view.tick });
  mind.last = { x: me.x, z: me.z };
  // Einmalige Handlungen gelten nur für diesen Schritt.
  const { throw: _throw, use: _use, catch: _catch, pickup: _pickup, jump: _jump, ping: _ping, ...held } = input;
  mind.held = held;
  return input;
}

/** Bots für alle Plätze ohne Mensch. */
export function createBots(s: RoundState): BotMind[] {
  return s.figures.filter((f) => !f.by).map((f) => createBot(s.seed, f.id, f.squad, s.botLevel));
}

/** Eingaben aller Bots für den nächsten Schritt; die Sicht wird je Squad höchstens einmal berechnet. */
export function botInputs(s: RoundState, bots: readonly BotMind[]): Inputs {
  const out: Record<number, FigureInput> = {};
  if (s.phase === 'lobby' || s.phase === 'over') return out;
  const views = new Map<number, SquadView>();
  for (const mind of bots) {
    const f = s.figures[mind.id]!;
    if (f.state === 'out' || f.state === 'gliding') continue;
    // Die Sicht ist der teuerste Teil: nur zur Entscheidung, im Luftschiff alle paar Schritte und bei einem Ball auf dem Weg hierher.
    const busy =
      f.state === 'ship'
        ? s.tick % 4 === 0
        : s.tick >= mind.nextThink ||
          s.balls.some((b) => b.id > mind.dodged && b.squad !== f.squad && Math.abs(b.x - f.x) < 12 && Math.abs(b.z - f.z) < 12 && (f.x - b.x) * b.vx + (f.z - b.z) * b.vz > 0);
    if (!busy) {
      out[mind.id] = mind.held;
      continue;
    }
    let view = views.get(f.squad);
    if (!view) {
      view = viewFor(s, f.squad);
      views.set(f.squad, view);
    }
    out[mind.id] = botInput(view, mind);
  }
  return out;
}

/** Eine ganze Runde nur mit Bots (für Tests und Messungen). Gibt die Spielzeit in Sekunden zurück. */
export function playBotRound(s: RoundState, maxSeconds = 20 * 60, onTick?: (s: RoundState) => void): number {
  const bots = createBots(s);
  while (s.phase !== 'over' && s.tick < maxSeconds * T.TICK_HZ) {
    stepRound(s, botInputs(s, bots));
    onTick?.(s);
  }
  return s.tick * T.DT;
}
