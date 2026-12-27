import { Rng } from '@brett-und-blatt/engine';
import { HAND, ITEMS, LAUNCHERS, WARM_ITEMS, clothingHits, type LauncherDef } from './items';
import { wayThrough, type Point } from './bau/wege';
import type { Building } from './bau/orte';
import { aloft, blockedAt, buildingsOf, heightAt, inArea, isFlat, obstaclesNear, sightLine, treesNear, tightFromOf, zoneAt, type ArenaSpots, type MapSpec } from './map';
import { findWay, standable, wayOut } from './nav';
import { SLEDS, headingOf, isDriver, ridePlan, sledOf } from './schlitten';
import { canReach, gliderFrom, glideRange, itemHeight, stepRound, teamOf } from './sim';
import { VORRAT_BALLS, VORRAT_REACH } from './modi';
import { pileFor, thawTarget, voelkerFoe, voelkerHurry, voelkerSpot } from './modi-bot';
import * as T from './tuning';
import type { BotLevelId, Figure, FigureInput, GroundItem, Inputs, RoundState, Sled, Vec2 } from './types';
import { viewFor, type SeenBall, type SquadView, type Stranger } from './view';

/*
 * Einfache Bots. Sie sehen nur die Sicht ihres Squads (`SquadView`) und merken sich selbst, was sie brauchen. Alle
 * `think` Sekunden wird neu entschieden, dazwischen gelten die gehaltenen Eingaben weiter.
 */

export interface BotMind {
  id: number;
  level: BotLevelId;
  /** Faktoren auf Streuung und Reaktionszeit der Stufe (Ausgleich im gemeinsamen Spiel gegen Bots). */
  edge: Pick<T.FoeStart, 'spread' | 'think'>;
  rng: Rng;
  /** Gemeinsame Startwerte für die Landewahl: des Squads und der Runde. */
  squadRoll: number;
  roundRoll: number;
  nextThink: number;
  held: FigureInput;
  /** Ziel beim Umherstreifen, wie viele Schritte er noch dorthin laufen mag, und wann er zuletzt dorthin lief. */
  target: Spot | null;
  targetLeft: number;
  targetSeen: number;
  /** Zuletzt gesehene Orte fremder Figuren für den Vorhalt. */
  seen: Map<number, { x: number; z: number; tick: number }>;
  /** Weicht bis zu diesem Schritt seitlich aus (Kästen im Weg). */
  detour: { until: number; side: number };
  last: Vec2 | null;
  /** Weg über das Gelände zum Ziel `goal` mit dem nächsten Punkt `at`; `t` ist der Schritt der Suche. */
  way: { goal: Vec2; points: Vec2[]; at: number; t: number } | null;
  /** Genauer Weg durch oder um ein Bauwerk; ihm folgt der Bot in jedem Schritt (`steer`), nicht nur bei jeder Entscheidung. */
  trail: Trail | null;
  /** Zuletzt gesuchter Weg dieser Art, solange er noch passt. */
  path: Trail | null;
  /** Fund, zu dem der Bot unterwegs ist, und bis wann; danach lässt er ihn liegen (`skip`). Sonst pendelte er zwischen zwei Geschossen. */
  loot: { id: number; until: number } | null;
  skip: Set<number>;
  /** Bis wann er in Deckung läuft und ab wann er wieder darf. */
  cover: { until: number; again: number };
  /** Sturmschritt, für den der Bot zum nächsten Kreis aufgebrochen ist, und ob er gerade zur Leitfigur aufschließt. */
  zone: number;
  follow: boolean;
  dodged: number;
  /** Schlittenfahrt: geplanter Weg bis zum Absteigen. `fetch` = noch auf dem Fußweg zum Schlitten. */
  ride: { sled: number; points: Vec2[]; at: number; until: number; fetch: boolean; waitUntil: number; moved: number } | null;
  /** Vorher denkt der Bot nicht wieder ans Fahren. */
  rideAgain: number;
  /** Schlitten, die an ihrem Platz nicht loskamen (`spotOf`); dort versucht er es nicht noch einmal. */
  duds: Set<string>;
  /** Wo er seit dem Schritt `since` höchstens `JAM_REACH` weit gekommen ist, obwohl er läuft, und welche Funde er dabei wollte. */
  jam: { x: number; y: number; z: number; since: number; seen: number; items: Set<number> } | null;
  /** Kommt gerade aus einer Klemme: Weg hinaus, und bis wann er auch nahe Ziele über die Wegsuche anläuft statt geradeaus. */
  out: { trail: Trail; until: number } | null;
  roundabout: number;
  /** Bis wann er eine fremde Figur über die Wegsuche anläuft, weil er geradeaus nicht auf Wurfweite kam (Wand, Fenster, Zaun). */
  around: number;
}

interface Trail {
  zone: Building | null;
  goal: Vec2;
  points: Point[];
  at: number;
  t: number;
  /** Richtung am Ende: weiter nach draußen oder stehen bleiben. */
  leave: Vec2;
}
type Spot = Vec2 & { y?: number };

export function createBot(seed: string, id: number, squad: number, level: BotLevelId, edge: BotMind['edge'] = T.EVEN_FOES): BotMind {
  return {
    id, level, edge, rng: Rng.fromSeed(seed, `bot-${id}`), squadRoll: Rng.fromSeed(seed, `squad-${squad}`).next(), roundRoll: Rng.fromSeed(seed, 'landung').next(),
    nextThink: 0, held: {}, target: null, targetLeft: 0, targetSeen: 0, seen: new Map(), detour: { until: 0, side: 1 }, last: null, way: null, trail: null, path: null, loot: null, skip: new Set(), cover: { until: 0, again: 0 }, zone: -1, follow: false, dodged: -1, ride: null, rideAgain: 0, duds: new Set(), jam: null, out: null, roundabout: 0, around: 0,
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
  const pick = view.squadCount <= FEW_SQUADS ? Math.floor(mind.roundRoll * options.length) + teamOf(view, view.squad) : Math.floor(roll * options.length);
  return options[pick % options.length]!;
}

function launcher(me: Figure): LauncherDef {
  const slot = me.gear >= 0 ? me.bar[me.gear] : null;
  return slot && slot.type in LAUNCHERS ? LAUNCHERS[slot.type as keyof typeof LAUNCHERS] : HAND;
}

/** Steigung des flachen Bogens zu einem Ziel in `d` Metern (`rise` = Höhenunterschied, bergab negativ; dann geht der Wurf auch nach unten). */
function arc(d: number, rise: number, speed: number): number {
  const g = T.BALL_GRAVITY;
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
  if (isFlat(view.map) || dist(me, to) < (view.tick < mind.roundabout ? ARRIVED : WAY_FROM)) return to;
  let way = mind.way;
  const lost = way !== null && way.at < way.points.length && dist(me, way.points[way.at]!) > 60;
  // Neu suchen, wenn das Ziel gewandert ist oder der Bot vom Weg abkam, aber höchstens alle zwei Sekunden.
  if (!way || ((lost || way.at >= way.points.length || dist(way.goal, to) > 40) && view.tick - way.t > 2 * T.TICK_HZ)) {
    way = { goal: { ...to }, points: findWay(view.map, me, to) ?? [], at: 0, t: view.tick };
    mind.way = way;
  }
  const zone = zoneAt(view.map, me.x, me.z);
  const passed = (p: Vec2): boolean => dist(me, p) < 12 || (zone !== null && zoneAt(view.map, p.x, p.z) === zone);
  while (way.at < way.points.length && passed(way.points[way.at]!)) way.at += 1;
  return way.points[way.at] ?? to;
}

/** Trägt der Gleitschirm den Bot ein gutes Stück Richtung Ziel? Dann Blick und Leistenplatz für den Absprung. */
function leap(view: SquadView, me: Figure, to: Vec2): FigureInput | null {
  if (isFlat(view.map) || me.gliderT > 0 || dist(me, to) < 120) return null;
  const slot = me.bar.findIndex((s) => s?.type === 'glider');
  if (slot < 0) return null;
  const yaw = yawTo(me, to);
  const land = gliderFrom(view.map, me, yaw);
  return land && dist(land, to) < dist(me, to) - 60 ? { look: yaw, use: slot } : null;
}

/** So nah am Ziel bleibt ein Bot stehen (kleiner als jede Reichweite zum Aufheben oder Helfen). */
const ARRIVED = 1.5;

/** So nah muss ein Bot an einen Punkt des genauen Wegs heran, bevor der nächste gilt (ein Schritt ist 0,25 m lang). */
const TRAIL_NEAR = 0.3;

/** Folgt dem genauen Weg einen Schritt weiter. */
function steer(trail: Trail, me: Point): Vec2 {
  while (trail.at < trail.points.length && dist(me, trail.points[trail.at]!) < TRAIL_NEAR && Math.abs(me.y - trail.points[trail.at]!.y) < 0.8) trail.at += 1;
  const p = trail.points[trail.at];
  if (!p) return trail.leave;
  const d = Math.max(0.01, dist(me, p));
  return { x: (p.x - me.x) / d, z: (p.z - me.z) / d };
}

/** In der Randzone eines Bauwerks: genauer Weg zum Ziel darin oder hinaus in Richtung des nächsten Wegpunkts. */
function findTrail(view: SquadView, mind: BotMind, me: Figure, goal: Spot): Trail | null {
  const zone = zoneAt(view.map, me.x, me.z);
  if (!zone) return null;
  const inside = zoneAt(view.map, goal.x, goal.z) === zone;
  const to = inside ? goal : via(view, mind, me, goal);
  const old = mind.path;
  if (old && old.zone === zone && dist(old.goal, to) < 1 && view.tick - old.t < 4 * T.TICK_HZ) {
    const p = old.points[old.at];
    if (p ? dist(me, p) < 1.2 && Math.abs(p.y - me.y) < 1 : inside && dist(me, to) < 1) return old;
  }
  const points = wayThrough(view.map, zone, me, { x: to.x, z: to.z, y: goal.y !== undefined && inside ? goal.y : heightAt(view.map, to.x, to.z) });
  if (!points) return null;
  return { zone, goal: { x: to.x, z: to.z }, points, at: 0, t: view.tick, leave: inside ? { x: 0, z: 0 } : towards(points.at(-1) ?? me, to) };
}

/** Deckung vor `foe` in höchstens so vielen Metern: hinter einem Baum oder Kasten oder in einem Haus. */
const COVER_REACH = 14;
function coverFrom(view: SquadView, me: Figure, foe: Stranger): Spot | null {
  const { map } = view;
  const behind = (x: number, z: number, r: number): Spot => {
    const d = Math.max(0.1, Math.hypot(x - foe.x, z - foe.z));
    return { x: x + ((x - foe.x) / d) * r, z: z + ((z - foe.z) / d) * r };
  };
  const spots: Spot[] = [
    ...[...treesNear(map, me.x, me.z, COVER_REACH)].map((t) => behind(t.x, t.z, t.r + 0.8)),
    ...[...obstaclesNear(map, me.x, me.z, COVER_REACH)].map((b) => behind(b.x, b.z, Math.hypot(b.w, b.d) / 2 + 0.6)),
    ...buildingsOf(map).filter((b) => dist(b, me) < COVER_REACH + 6).flatMap((b) => b.loot.filter((l) => !aloft(map, l.x, l.y, l.z))),
    // Kleine Hindernisse der Arena: Kisten, Felsen, Buden, Schneewälle.
    ...(map.arena ? buildingsOf(map).filter((b) => dist(b, me) < COVER_REACH && b.x1 - b.x0 < 6 && b.z1 - b.z0 < 6 && b.y1 > me.y + 1.1).map((b) => behind((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, Math.hypot(b.x1 - b.x0, b.z1 - b.z0) / 2 + 0.6)) : []),
  ];
  return (
    spots
      .map((p) => ({ p, d: dist(me, p) }))
      .filter((e) => e.d <= COVER_REACH && Math.abs((e.p.y ?? me.y) - me.y) < 2)
      .sort((a, b) => a.d - b.d)
      .slice(0, 6)
      .find(({ p }) => !sightLine(map, view.walls, p.x, p.z, foe.x, foe.z, 1.2, (p.y ?? heightAt(map, p.x, p.z)) + 1.2, foe.y + 1.2))?.p ?? null
  );
}

/** Wer so viele Sekunden laufen will und dabei keine `JAM_REACH` Meter weit kommt, hängt fest. */
const JAM_SECONDS = 8;
const JAM_REACH = 4;
/** Auch ein Stockwerk hinauf oder hinunter ist ein Fortschritt (Treppe im Turm). */
const JAM_RISE = 1.5;
/** So lange nimmt er danach auch für nahe Ziele die Wegsuche (Sekunden). */
const ROUNDABOUT_SECONDS = 20;

/** Hängt der Bot fest? Zählt nur Laufen zu einem Ziel, nicht Stehen, Formen oder Ausweichen. */
function jammed(view: SquadView, mind: BotMind, me: Figure, goal: Spot): boolean {
  const moves = mind.held.move && Math.hypot(mind.held.move.x, mind.held.move.z) > 0.5;
  if (me.state !== 'up' || !moves) mind.jam = null;
  if (me.state !== 'up') return false;
  if (!mind.jam || dist(mind.jam, me) > JAM_REACH || Math.abs(mind.jam.y - me.y) > JAM_RISE || view.tick - mind.jam.seen > 2 * T.TICK_HZ) mind.jam = { x: me.x, y: me.y, z: me.z, since: view.tick, seen: view.tick, items: new Set() };
  mind.jam.seen = view.tick;
  for (const i of view.items) if (i.x === goal.x && i.z === goal.z) mind.jam.items.add(i.id);
  return view.tick - mind.jam.since > JAM_SECONDS * T.TICK_HZ;
}

/** Aus der Klemme: die Funde liegen lassen, die ihn hielten, Streifziel und Wege vergessen und zuerst ein Stück ins Freie gehen. */
function breakFree(view: SquadView, mind: BotMind, me: Figure): void {
  for (const id of mind.jam!.items) mind.skip.add(id);
  const sled = view.sleds.find((s) => s.id === mind.ride?.sled);
  if (sled) mind.duds.add(spotOf(sled));
  mind.jam = null;
  mind.target = null;
  mind.loot = null;
  mind.way = null;
  mind.path = null;
  mind.ride = null;
  mind.rideAgain = view.tick + 15 * T.TICK_HZ;
  mind.roundabout = view.tick + ROUNDABOUT_SECONDS * T.TICK_HZ;
  // In Bauten hilft `wayThrough` weiter; `wayOut` kennt nur das Gelände.
  const points = zoneAt(view.map, me.x, me.z) ? null : wayOut(view.map, view.walls, me, 10 + mind.rng.next() * 15);
  mind.out = points && { trail: { zone: null, goal: points.at(-1)!, points, at: 0, t: view.tick, leave: { x: 0, z: 0 } }, until: view.tick + JAM_SECONDS * T.TICK_HZ };
}

/** Geht zum Ziel; bleibt der Bot an einem Kasten hängen, weicht er eine Weile seitlich aus. */
function walk(view: SquadView, mind: BotMind, me: Figure, goal: Spot): Vec2 {
  // Nah genug: stehen bleiben, statt bei jeder Entscheidung über das Ziel hinaus zu pendeln.
  const zone = zoneAt(view.map, me.x, me.z);
  if (!zone && dist(me, goal) < ARRIVED) return { x: 0, z: 0 };
  const stuck = mind.last && mind.held.move && Math.hypot(mind.held.move.x, mind.held.move.z) > 0.5 && dist(mind.last, me) < 0.2;
  if (jammed(view, mind, me, goal)) breakFree(view, mind, me);
  else if (stuck) mind.out = null;
  if (mind.out) {
    if (view.tick < mind.out.until && mind.out.trail.at < mind.out.trail.points.length) {
      mind.trail = mind.out.trail;
      return steer(mind.trail, me);
    }
    mind.out = null;
  }
  if (zone && view.tick >= mind.detour.until) {
    if (stuck) {
      // Jemand oder etwas Neues steht im Weg: kurz in eine zufällige Richtung, dann neu suchen.
      mind.path = null;
      mind.detour = { until: view.tick + 6 + mind.rng.int(10), side: 1 };
      const a = mind.rng.next() * Math.PI * 2;
      return { x: Math.cos(a), z: Math.sin(a) };
    }
    mind.path = findTrail(view, mind, me, goal);
    if (mind.path) {
      mind.trail = mind.path;
      return steer(mind.trail, me);
    }
  }
  const dir = towards(me, via(view, mind, me, goal));
  if (view.tick < mind.detour.until) return { x: -dir.z * mind.detour.side + dir.x * 0.3, z: dir.x * mind.detour.side + dir.z * 0.3 };
  const ahead = blockedAt(view.map, view.walls, me.x + dir.x * 1.2, me.z + dir.z * 1.2, T.FIGURE_RADIUS, false);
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
  const left = st.stage === 'wait' ? st.t + T.modeTune(view.mode).storm[st.step]!.shrink * st.k * 0.5 : st.t * 0.5;
  // Im Gelände ist der Weg länger und bergauf langsamer.
  return outside / (T.WALK_SPEED * (isFlat(view.map) ? 0.8 : 0.5)) >= left - T.modeTune(view.mode).early;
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

/** Höchstens einige Sekunden in Deckung laufen, dann eine Weile nicht: Sonst wichen sich zwei Figuren ohne Schneebälle endlos aus. */
function mayHide(view: SquadView, mind: BotMind): boolean {
  if (view.tick >= mind.cover.again) mind.cover = { until: view.tick + 3 * T.TICK_HZ, again: view.tick + 15 * T.TICK_HZ };
  return view.tick < mind.cover.until;
}

/** Der nächste lohnende Fund; ein einmal gewählter bleibt es, bis er weg ist oder der Weg zu lange dauert. */
function chooseLoot(view: SquadView, mind: BotMind, me: Figure, candidates: readonly GroundItem[]): GroundItem | undefined {
  const kept = mind.loot && candidates.find((i) => i.id === mind.loot!.id);
  if (kept) {
    if (view.tick < mind.loot!.until) return kept;
    mind.skip.add(kept.id);
  }
  // Ein Stockwerk zählt wie ein Umweg von gut zehn Metern.
  const cost = (i: GroundItem): number => dist(me, i) + Math.abs(itemHeight(view.map, i) - me.y) * 4;
  const next = candidates.filter((i) => !mind.skip.has(i.id)).sort((a, b) => cost(a) - cost(b) || a.id - b.id)[0];
  mind.loot = next ? { id: next.id, until: view.tick + (15 + dist(me, next) / 2) * T.TICK_HZ } : null;
  return next;
}

/** Fund als Ziel mit seiner Höhe. */
const lying = (view: SquadView, i: GroundItem): Spot => ({ x: i.x, z: i.z, y: itemHeight(view.map, i) });

/* ---------- Schlitten ---------- */

/** So weit läuft ein Bot für einen Schlitten, und ab dieser Entfernung zum Ziel denkt er daran. */
const SLED_FETCH = 140;
const SLED_FAR = 90;
/** So viele Sekunden muss die Fahrt samt Umweg einsparen. */
const SLED_WORTH = 3;
/** Kommt eine fremde Figur so nah, steigt er ab. */
const SLED_FOE = 18;
/** Auf Mitglieder in der Nähe wartet ein Hörnerschlitten so lange. */
const SLED_WAIT = 4;

/** Kennung eines Schlittens an seinem Platz: Steht er woanders, ist es ein neuer Versuch. */
const spotOf = (s: Sled): string => `${s.id}:${Math.round(s.x / 6)}:${Math.round(s.z / 6)}`;

/** Lohnt sich ein freier Schlitten in der Nähe für den Weg zum Ziel? Dann holt der Bot ihn. */
function planRide(view: SquadView, mind: BotMind, me: Figure, goal: Vec2): void {
  if (mind.ride || view.tick < mind.rideAgain || dist(me, goal) < SLED_FAR) return;
  const free = view.sleds.filter((s) => s.riders.length === 0 && s.v <= 0 && dist(s, me) < SLED_FETCH && !mind.duds.has(spotOf(s))).sort((a, b) => dist(a, me) - dist(b, me) || a.id - b.id).slice(0, 2);
  if (free.length === 0) return;
  mind.rideAgain = view.tick + 4 * T.TICK_HZ;
  for (const sled of free) {
    const points = isFlat(view.map) ? [{ x: goal.x, z: goal.z }] : findWay(view.map, sled, goal);
    if (!points) continue;
    const plan = ridePlan(view.map, sled, points);
    const detour = Math.max(0, dist(me, sled) + dist(sled, goal) - dist(me, goal)) / (T.WALK_SPEED * 0.8);
    if (plan.gain - detour < SLED_WORTH) continue;
    mind.ride = { sled: sled.id, points: points.slice(0, plan.count), at: 0, until: view.tick + (10 + dist(me, sled) / 2) * T.TICK_HZ, fetch: true, waitUntil: 0, moved: 0 };
    return;
  }
}

/** Absteigen und eine Weile zu Fuß weiter. */
function hopOff(view: SquadView, mind: BotMind, seconds: number): FigureInput {
  mind.ride = null;
  mind.way = null;
  mind.rideAgain = view.tick + seconds * T.TICK_HZ;
  return { ride: true };
}

/** Richtung des Lenkers in diesem Schritt; ist der Weg zu Ende, bremst er. */
function drive(mind: BotMind, sled: Sled, tick: number): Vec2 | undefined {
  const ride = mind.ride;
  if (!ride || tick < ride.waitUntil) return undefined;
  const h = headingOf(sled.yaw);
  while (ride.at < ride.points.length && dist(sled, ride.points[ride.at]!) < Math.max(7, sled.v * 0.9)) ride.at += 1;
  const p = ride.points[ride.at];
  return p ? towards(sled, p) : { x: -h.x, z: -h.z };
}

/** Entscheidung auf dem Schlitten: als Lenker dem Plan folgen, als Mitfahrer werfen und formen; absteigen, wenn es sich nicht mehr lohnt. */
function decideRide(view: SquadView, mind: BotMind, me: Figure, sled: Sled, foe: Stranger | undefined, out: FigureInput): FigureInput {
  const near = foe ? dist(me, foe) : Infinity;
  const fallen = view.own.some((m) => m.state === 'snowed' && dist(me, m) < 60);
  if (!isDriver(sled, me.id)) {
    if (sled.v > 0.5 || !mind.ride) mind.ride = { sled: sled.id, points: [], at: 0, until: 0, fetch: false, waitUntil: 0, moved: view.tick };
    if (fallen || view.tick - mind.ride.moved > 8 * T.TICK_HZ) return hopOff(view, mind, 8);
    return out.throw || me.balls >= T.BAG_MAX ? out : { ...out, pack: true };
  }
  const ride = mind.ride;
  if (!ride || ride.points.length === 0) return hopOff(view, mind, 3);
  if (ride.fetch) {
    ride.fetch = false;
    ride.moved = view.tick;
    ride.waitUntil = SLEDS[sled.kind].seats > 1 && view.own.some((m) => m.id !== me.id && m.state === 'up' && m.sled < 0 && dist(m, me) < 25) ? view.tick + SLED_WAIT * T.TICK_HZ : 0;
  }
  if (sled.riders.length >= SLEDS[sled.kind].seats) ride.waitUntil = 0;
  if (sled.v > 1.5 || view.tick < ride.waitUntil) ride.moved = view.tick;
  // Vor Fremden, am Ziel und wo der Schlitten nicht mehr vorankommt, geht es zu Fuß weiter.
  if (near < SLED_FOE || fallen) return hopOff(view, mind, 10);
  if (ride.at >= ride.points.length && sled.v < 4) return hopOff(view, mind, 6);
  if (view.tick - ride.moved > 2.5 * T.TICK_HZ) {
    mind.duds.add(spotOf(sled));
    return hopOff(view, mind, 25);
  }
  const move = drive(mind, sled, view.tick);
  return move ? { move, look: sled.yaw } : { look: sled.yaw };
}

/** Zufälliges Ziel beim Umherstreifen. */
function strollTo(view: SquadView, mind: BotMind, me: Figure): Vec2 {
  const n = view.storm.next;
  const a = mind.rng.next() * Math.PI * 2;
  const r = Math.min(n.r * 0.7, 40 + mind.rng.next() * 100);
  const c = n.r > 150 ? me : n;
  const p = { x: c.x + Math.cos(a) * r, z: c.z + Math.sin(a) * r };
  return dist(p, n) > n.r ? { x: n.x + Math.cos(a) * n.r * 0.5, z: n.z + Math.sin(a) * n.r * 0.5 } : p;
}

/** Streifziel in der Arena: ein Fund- oder Startplatz, meist quer durch die Mitte, damit sich alle begegnen. */
function patrolTo(map: MapSpec, arena: ArenaSpots, mind: BotMind, me: Figure): Spot {
  const spots: readonly Spot[] = [...arena.loot.filter((l) => !aloft(map, l.x, l.y, l.z)), ...arena.spawns];
  let to = spots[mind.rng.int(spots.length)]!;
  for (let i = 0; i < 4 && (dist(to, me) < 15 || dist(to, me) > 55); i += 1) to = spots[mind.rng.int(spots.length)]!;
  return to;
}

/** Wurf auf `foe` mit Vorhalt aus seiner letzten Bewegung; die Streuung folgt der Stufe. */
function throwAt(view: SquadView, mind: BotMind, me: Figure, foe: Stranger): NonNullable<FigureInput['throw']> {
  const speed = launcher(me).maxSpeed;
  const spread = T.BOT_TUNE[mind.level].spread * edgeOf(view, mind).spread;
  const before = mind.seen.get(foe.id);
  const dt = before ? (view.tick - before.tick) * T.DT : 0;
  const vx = before && dt > 0 && dt < 1 ? (foe.x - before.x) / dt : 0;
  const vz = before && dt > 0 && dt < 1 ? (foe.z - before.z) / dt : 0;
  const fly = Math.hypot(dist(me, foe), foe.y - me.y) / speed;
  const aim = { x: foe.x + vx * fly, z: foe.z + vz * fly };
  const yaw = yawTo(me, aim) + (mind.rng.next() * 2 - 1) * spread;
  const pitch = arc(dist(me, aim), foe.y - me.y - 0.6, speed) + (mind.rng.next() - 0.5) * spread * 0.5;
  return { yaw, pitch, power: 1 };
}

/** Völkerball: werfen, was da ist, und in Bewegung bleiben. Fangen und Ausweichen entscheidet `botInput` wie überall. */
function voelkern(view: SquadView, mind: BotMind, me: Figure): FigureInput {
  const foe = voelkerFoe(view, me);
  const out: FigureInput = {};
  if (foe) {
    out.look = yawTo(me, foe);
    // Nicht sofort jeden Ball verschleudern: Mit mehreren wirft er eher, und kurz überlegt er immer.
    if (me.balls > 0 && me.cooldown <= 0 && (voelkerHurry(me) || mind.rng.chance(0.55))) {
      out.throw = throwAt(view, mind, me, foe);
      out.look = out.throw.yaw;
    }
  }
  if (!mind.target || view.tick >= mind.targetLeft || dist(me, mind.target) < 0.8 || Math.sign(mind.target.z) !== Math.sign(me.z)) {
    mind.target = voelkerSpot(me, foe, [mind.rng.next(), mind.rng.next()]);
    mind.targetLeft = view.tick + (1 + mind.rng.next()) * T.TICK_HZ;
  }
  out.move = towards(me, mind.target);
  return out;
}

/** Ausgleich, der gerade gilt: im ersten Sturmschritt noch keiner. */
const edgeOf = (view: SquadView, mind: BotMind): BotMind['edge'] => (view.storm.step >= T.COOP_SHARP_FROM ? mind.edge : T.EVEN_FOES);

function decide(view: SquadView, mind: BotMind, me: Figure): FigureInput {
  const tune = T.BOT_TUNE[mind.level];
  mind.trail = null;
  if (view.mode === 'voelkerball') return voelkern(view, mind, me);
  const mates = view.own.filter((f) => f.id !== me.id);
  const sled = sledOf(view.sleds, me);
  // Abgeworfen: erst eine Weile zu Fuß.
  if (!sled && mind.ride && !mind.ride.fetch) {
    mind.ride = null;
    mind.rideAgain = Math.max(mind.rideAgain, view.tick + 12 * T.TICK_HZ);
  }
  const arena = view.map.arena;
  // Wer gerade zurückgekehrt ist, ist geschützt: Auf ihn wirft niemand.
  const strangers = view.others.filter((o) => o.state === 'up' && o.busy !== 3).sort((a, b) => dist(me, a) - dist(me, b) || a.id - b.id);
  const foe: Stranger | undefined = strangers.find((o) => sightLine(view.map, view.walls, me.x, me.z, o.x, o.z, 1.2, me.y + 1.2, o.y + 1.2));
  const near = foe ? dist(me, foe) : Infinity;
  const inside = dist(me, view.storm) < view.storm.r;

  if (me.state === 'snowed') {
    // In der Arena geht es von selbst weiter.
    if (arena && view.mode !== 'frost') return {};
    const helper = [...mates, ...view.friends].filter((m) => m.state === 'up').sort((a, b) => dist(me, a) - dist(me, b))[0];
    return helper && dist(me, helper) > 1.5 ? { move: walk(view, mind, me, helper) } : {};
  }

  const out: FigureInput = {};
  // Bessere Kleidung, Wurfgerät oder Fund direkt vor den Füßen.
  const itemsNear = view.items.filter((i) => wants(me, i) && !aloft(view.map, i.x, itemHeight(view.map, i), i.z)).sort((a, b) => dist(me, a) - dist(me, b) || a.id - b.id);

  if (sled && isDriver(sled, me.id)) return decideRide(view, mind, me, sled, foe, {});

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
  const frost = view.mode === 'frost';
  const fallen = frost ? thawTarget(view, me) : arena ? undefined : [...mates, ...view.friends].filter((m) => m.state === 'snowed' && dist(me, m) < 80).sort((a, b) => dist(me, a) - dist(me, b))[0];
  if (fallen) mind.ride = null;
  // „Einfrieren und Auftauen“: Wer schon da ist, taut auch unter Beschuss weiter.
  const reached = fallen !== undefined && dist(me, fallen) <= T.THAW_REACH - 0.3 && Math.abs(me.y - fallen.y) < 1.4;
  if (fallen && !sled && (near > (frost ? 6 : 8) || (frost && reached))) {
    if (reached) return { ...out, thaw: true };
    return { ...out, move: walk(view, mind, me, fallen), look: foe ? yawTo(me, foe) : yawTo(me, fallen) };
  }

  const returning = view.storm.step < T.modeTune(view.mode).returnSteps;
  const fire = returning && me.caps.length > 0 ? nearestFire(view, me) : undefined;
  const cap = returning ? view.items.find((i) => i.type === 'cap' && !aloft(view.map, i.x, itemHeight(view.map, i), i.z) && !mind.skip.has(i.id) && dist(me, i) < CAP_REACH && !mustMove(view, i)) : undefined;

  let goal: Spot | null = null;
  if (mustMove(view, me)) mind.zone = view.storm.step;
  else if (view.storm.stage === 'done' || dist(me, view.storm.next) <= view.storm.next.r * ZONE_DONE + 1) mind.zone = -1;
  if (mind.zone === view.storm.step) goal = zoneGoal(view, me);
  // Wer einen Schlitten in der Nähe hat, bricht früh zum nächsten Kreis auf statt im letzten Augenblick zu Fuß.
  else if (!sled && !mind.ride && !fire && !cap && near > 30 && view.phase === 'play' && (view.phaseT > 75 || view.storm.step > 0) && dist(me, view.storm.next) > view.storm.next.r * 0.85 + 60) {
    planRide(view, mind, me, zoneGoal(view, me));
    if (mind.ride) {
      goal = zoneGoal(view, me);
      mind.zone = view.storm.step;
    }
  }
  // Mit Mütze lohnt ein nahes Feuer auch auf dem Weg in den nächsten Kreis, solange der Sturm noch nicht da ist.
  if (goal && fire && inside && dist(me, fire) < FIRE_DETOUR) goal = null;
  // Ein fremdes Glöckchen macht neugierig, solange niemand zu sehen ist.
  const bell = !foe ? view.bells.find((b) => !b.own && dist(me, b) > 3 && dist(me, b) < T.BELL_HEAR) : undefined;
  if (!goal && bell) goal = bell;

  // Ein Mitglied hält mit freiem Platz neben mir: aufsteigen.
  const lift = !sled && !foe && view.tick >= mind.rideAgain && (!mind.ride || mind.ride.fetch) ? view.sleds.find((s) => s.riders.length === 1 && s.v <= T.SLED_MOUNT_SPEED && SLEDS[s.kind].seats > 1 && mates.some((m) => m.id === s.riders[0]) && dist(me, s) < 25) : undefined;
  if (lift) {
    mind.ride = null;
    return dist(me, lift) < T.SLED_REACH - 0.2 ? { ...out, ride: true } : { ...out, move: walk(view, mind, me, lift) };
  }

  // Werfen mit Vorhalt.
  if (foe && armed && me.shield < 0 && near <= tune.range * (launcher(me).maxSpeed / HAND.maxSpeed)) {
    out.throw = throwAt(view, mind, me, foe);
    out.look = out.throw.yaw;
  } else if (foe) out.look = yawTo(me, foe);
  if (sled) return decideRide(view, mind, me, sled, foe, out);

  // In der Arena stehen überall Häuser und Mauern: Wer außer Wurfweite ist, wird über die Wegsuche angelaufen, nicht geradeaus.
  if (!goal && arena && foe && armed && near > tune.range * 0.8) goal = { x: foe.x, z: foe.z, y: foe.y };
  // Schneeballvorrat: Leer (oder ohne Gegenüber in der Nähe nicht voll) geht es zum nächsten Haufen.
  if (view.mode === 'vorrat' && (me.balls === 0 || (me.balls < VORRAT_BALLS && near > 22))) {
    goal = pileFor(me, foe);
    if (dist(me, goal) <= VORRAT_REACH - 0.6) return out;
  }

  if (!goal) {
    if (fire) {
      if (dist(me, fire) <= T.REDEEM_REACH - 0.5) return { ...out, thaw: true };
      goal = fire;
    } else if (cap) goal = lying(view, cap);
    // Ohne Schneeball vor einer fremden Figur: erst hinter einen Baum oder ins Haus, dort wird geformt.
    else if (foe && !armed && near < 30 && mayHide(view, mind) && (goal = coverFrom(view, me, foe))) return { ...out, move: walk(view, mind, me, goal) };
    // Durchs Fenster gesehen, aber zu weit weg: hinausgehen, statt drinnen an der Wand zu tanzen.
    else if (foe && armed && near < 45 && near > tune.range * 0.8 && ((mind.last && dist(mind.last, me) < 0.3 && zoneAt(view.map, me.x, me.z)) || view.tick < mind.around)) goal = { x: foe.x, z: foe.z };
    else if (foe && armed && near < 45) {
      // Auf Wurfweite bleiben und dabei zur Seite gehen.
      const dir = towards(me, foe);
      const side = mind.rng.chance(0.5) ? 1 : -1;
      const push = near > tune.range * 0.8 ? 0.8 : near < 7 ? -0.8 : 0;
      // Kommt er dabei nicht näher heran, geht es eine Weile außen herum.
      if (push > 0 && jammed(view, mind, me, foe)) {
        mind.jam = null;
        mind.around = view.tick + JAM_SECONDS * T.TICK_HZ;
      }
      out.move = { x: dir.x * push - dir.z * side * 0.7, z: dir.z * push + dir.x * side * 0.7 };
      return out;
    }
  }

  if (view.mode !== 'vorrat' && !goal && me.balls < (near < 45 ? 3 : 8) && near > (view.storm.step >= tightFromOf(view.map, view.mode) ? T.PACK_NEAR_TIGHT : T.PACK_NEAR)) return { ...out, pack: true };

  if (!goal) {
    const leader = arena ? undefined : view.own.find((f) => f.state === 'up');
    const behind = leader && leader.id !== me.id ? dist(me, leader) : 0;
    mind.follow = behind > (mind.follow ? FOLLOW_DONE : FOLLOW_FAR);
    // Funde, von denen es gleich wieder in die Zone ginge oder die weit von der Leitfigur liegen, bleiben liegen.
    const loot = chooseLoot(view, mind, me, itemsNear.filter((i) => !mustMove(view, i) && (!leader || leader.id === me.id || dist(i, leader) <= FOLLOW_LOOT)));
    if (mind.follow) goal = leader!;
    else if (loot) goal = lying(view, loot);
    else {
      if (!mind.target || mind.targetLeft <= 0 || dist(me, mind.target) < 3 || dist(mind.target, view.storm.next) > view.storm.next.r) {
        let to: Spot;
        if (arena) to = patrolTo(view.map, arena, mind, me);
        else {
          // Liegt der Punkt in einer Steilwand oder in einem Bauwerk, wird neu gewürfelt.
          to = strollTo(view, mind, me);
          for (let i = 0; i < 8 && !standable(view.map, to); i += 1) to = strollTo(view, mind, me);
        }
        mind.target = to;
        // Großzügig bemessen: Es läuft nur ab, wenn er etwa vor einer Wand auf und ab läuft.
        mind.targetLeft = (30 + dist(me, to) / 1.5) * T.TICK_HZ;
      }
      mind.targetLeft -= Math.min(view.tick - mind.targetSeen, T.TICK_HZ);
      mind.targetSeen = view.tick;
      goal = mind.target;
    }
  }
  const jump = near > 40 ? leap(view, me, goal) : null;
  if (jump) return jump;
  if (near > 30) planRide(view, mind, me, goal);
  if (mind.ride) {
    const to = view.sleds.find((s) => s.id === mind.ride!.sled);
    if (!to || to.riders.length > 0 || view.tick > mind.ride.until || near <= SLED_FOE) mind.ride = null;
    else if (dist(me, to) < T.SLED_REACH - 0.2) return { ...out, ride: true };
    else goal = to;
  }
  out.move = walk(view, mind, me, goal);
  return out;
}

/** Zwischen zwei Entscheidungen: Gehaltenes weiter, auf dem genauen Weg mit neuer Richtung. */
function follow(mind: BotMind, me: Point, sled: Sled | undefined, tick: number): FigureInput {
  if (sled && isDriver(sled, mind.id)) {
    const move = drive(mind, sled, tick);
    return move ? { move, look: sled.yaw } : { look: sled.yaw };
  }
  if (mind.trail && mind.held.move) mind.held = { ...mind.held, move: steer(mind.trail, me) };
  return mind.held;
}

/** Die Eingabe eines Bots für diesen Schritt. */
export function botInput(view: SquadView, mind: BotMind): FigureInput {
  const me = view.own.find((f) => f.id === mind.id);
  if (!me || me.state === 'out' || me.state === 'gliding' || view.phase === 'lobby') return {};
  // Pause zwischen zwei Durchgängen.
  if (view.arena?.freeze?.pause) return {};
  if (me.state === 'ship') {
    const spot = landingSpot(view, mind);
    const k = view.phaseT / T.modeTune(view.mode).flight;
    // Ein Mensch oder Mitglied ist schon gesprungen: hinterher.
    const lead = view.own.find((f) => f.state === 'gliding' && f.glide);
    if (lead) return { jump: { x: lead.glide!.tx, z: lead.glide!.tz } };
    return k >= spot.jumpAt ? { jump: { x: spot.x + (mind.rng.next() - 0.5) * 30, z: spot.z + (mind.rng.next() - 0.5) * 30 } } : {};
  }

  const tune = T.BOT_TUNE[mind.level];
  // Anfliegende Bälle: je Ball einmal entscheiden, ob gefangen oder ausgewichen wird.
  if (me.state === 'up' && !isDriver(sledOf(view.sleds, me), me.id)) {
    for (const b of view.balls) {
      if (b.id <= mind.dodged || incoming(me, b) === null) continue;
      const eta = incoming(me, b)!;
      if (eta > T.CATCH_WINDOW * 0.8) continue;
      mind.dodged = b.id;
      const roll = mind.rng.next();
      if (roll < tune.catch) return { ...mind.held, move: undefined, look: Math.atan2(-b.vx, b.vz), catch: true };
      if (roll < tune.catch + tune.dodge) {
        mind.trail = null;
        mind.held = { move: { x: -b.vz, z: b.vx } };
        mind.nextThink = view.tick + 8;
        return mind.held;
      }
    }
  }

  if (view.tick < mind.nextThink) return follow(mind, me, sledOf(view.sleds, me), view.tick);
  mind.nextThink = view.tick + Math.max(1, Math.round((tune.think * edgeOf(view, mind).think + mind.rng.next() * 0.1) / T.DT));
  const input = decide(view, mind, me);
  for (const o of view.others) mind.seen.set(o.id, { x: o.x, z: o.z, tick: view.tick });
  mind.last = { x: me.x, z: me.z };
  // Einmalige Handlungen gelten nur für diesen Schritt.
  const { throw: _throw, use: _use, catch: _catch, swap: _swap, drop: _drop, ride: _ride, jump: _jump, ping: _ping, ...held } = input;
  mind.held = held;
  return input;
}

/** Der Bot für eine Figur. Gemeinsam gegen Bots landen Verbündete am selben Ort, und im Team spielt er auf fester Stufe. */
export function botFor(s: RoundState, f: Figure): BotMind {
  if (f.squad < s.allies) return createBot(s.seed, f.id, teamOf(s, f.squad), T.COOP_MATE_LEVEL);
  return createBot(s.seed, f.id, f.squad, s.botLevel, T.coopStart(s.allies, s.squads.length, 0).foes);
}

/** Bots für alle Plätze ohne Mensch. */
export function createBots(s: RoundState): BotMind[] {
  return s.figures.filter((f) => !f.by).map((f) => botFor(s, f));
}

/** Außerhalb des nächsten Sturmkreises rennen auch Bots. */
function hurry(s: RoundState, f: Figure, input: FigureInput): FigureInput {
  const next = s.storm.next;
  return input.move && f.state === 'up' && Math.hypot(f.x - next.x, f.z - next.z) > next.r ? { ...input, sprint: true } : input;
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
      out[mind.id] = hurry(s, f, follow(mind, f, sledOf(s.sleds, f), s.tick));
      continue;
    }
    let view = views.get(f.squad);
    if (!view) {
      view = viewFor(s, f.squad);
      views.set(f.squad, view);
    }
    out[mind.id] = hurry(s, f, botInput(view, mind));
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
