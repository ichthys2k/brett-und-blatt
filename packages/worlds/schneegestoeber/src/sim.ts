import { Rng } from '@brett-und-blatt/engine';
import { SNOWBALL, THROW_DT, launchThrow, stepThrow, type ThrowBall, type ThrowParams } from '@brett-und-blatt/welt3d/light';
import { createWallMotion, stepCharacterVelocity, type CharacterEnvironment, type CharacterMotionState, type CharacterMoveInput } from '@brett-und-blatt/physik3d/character';
import { ladderContact, ledgeContact, springUnder, wallContact } from './klettern';
import { HAND, ITEMS, ITEM_TYPES, LAUNCHERS, RARITY_BONUS, WARM_ITEMS, clothingHits, foundCount, type ItemType, type LauncherDef, type Rarity } from './items';
import { GRAUKARTE_1KM, areaOf, areaSize, blockedAt, buildingsOf, ceilingAt, clampTo, climbable, easeOut, firstPart, floorAt, footOf, heightAt, inArea, insideBox, isFlat, obstaclesNear, offMap, partsNear, pathFactor, perchAt, roofAt, sectionOf, slopeAt, slopeFactor, stormTimeOf, treeAt, treesNear, type Area, type Box, type MapSpec, type Place } from './map';
import { inPart } from './bau/teile';
import { dismount, driveStep, driverOf, isDriver, mount, placeSleds, seatRider, sledInReach, sledOf, tumble } from './schlitten';
import { arena, voelkerwiese } from './karten/arena';
import { arenaStep, guarded, startArena } from './arena';
import { frostPause, frostStep, startFrost } from './frost';
import { VB_GUARD_SECONDS, VB_OUT_FROM, VB_OUT_TO, VORRAT_BALLS, VORRAT_FILL_SECONDS, VB_BALLS, atPile, frostSquadSize, homeSide, isKessel, isOuter, isSeries, mayThaw, zoneOfPlayer } from './modi';
import * as T from './tuning';
import { PHRASES, PING_KINDS, type Ball, type BotLevelId, type Figure, type FigureInput, type GroundItem, type Inputs, type RoundState, type Slot, type SquadSize, type Vec2, type Kletter } from './types';

/*
 * Ablauf einer Runde: Aufbau und ein Rechenschritt. Deterministisch: Zufall nur über den Seed-Rng der Engine (Zustand im
 * Spielstand), fester Zeitschritt `DT`, feste Reihenfolge. Gleiche Eingaben ergeben denselben Verlauf.
 */

export interface RoundOptions {
  seed: string;
  squadSize: SquadSize;
  /** Menschen in Beitrittsreihenfolge; sie füllen die Squads nacheinander, damit Freunde zusammenbleiben. */
  players?: readonly string[];
  /** Freie Plätze mit Bots füllen (Standard: ja). */
  fillWithBots?: boolean;
  /** Plätze der Runde (höchstens `MAX_SLOTS`). */
  slots?: number;
  botLevel?: BotLevelId;
  map?: MapSpec;
  /** Spielart (Standard: klassisch). */
  mode?: T.ModeId;
}

function withRng<R>(s: RoundState, run: (rng: Rng) => R): R {
  const rng = new Rng(s.rng);
  const out = run(rng);
  s.rng = rng.state;
  return out;
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const dist2 = (a: Vec2, b: Vec2): number => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;

/** Gleitweite; startet der Flug höher als üblich über dem Boden, reicht er weiter. */
export function glideRange(map: MapSpec, area: Area = areaOf(map), height = T.GLIDE_HEIGHT): number {
  const base = Math.min(T.GLIDE_RANGE, areaSize(area) * T.GLIDE_RANGE_SHARE);
  return Math.min(base * T.GLIDE_GAIN_MAX, base + Math.max(0, height - T.GLIDE_HEIGHT) * T.GLIDE_GAIN);
}
/** Höhe, auf der hier jemand landen kann (Gelände, Dach oder Plattform); `null`, wenn etwas im Weg oder das Gelände zu steil ist. */
function landHeight(s: RoundState, x: number, z: number): number | null {
  const y = perchAt(s.map, x, z);
  if (y === null || blockedAt(s.map, s.walls, x, z, T.FIGURE_RADIUS, true, y)) return null;
  return y > heightAt(s.map, x, z) + 0.05 || slopeAt(s.map, x, z).steep <= T.MAX_SLOPE ? y : null;
}
export const isWarm = (f: Figure): boolean => f.state === 'ship' || f.state === 'gliding' || f.state === 'up';
/** Gehören zwei Squads zusammen? Außer beim gemeinsamen Spiel gegen Bots ist jedes für sich. */
export const allied = (s: { allies: number }, a: number, b: number): boolean => a === b || (a < s.allies && b < s.allies);
/** Kennung, unter der verbündete Squads als eines zählen. */
export const teamOf = (s: { allies: number }, squad: number): number => (squad < s.allies ? 0 : squad);
export const squadAlive = (s: RoundState, squad: number): boolean => s.squads[squad]!.place === 0;

/* ---------- Aufbau ---------- */

function newFigure(id: number, by: string, squad: number): Figure {
  return {
    id, by, squad, state: 'ship', x: 0, y: T.GLIDE_HEIGHT, z: 0, yaw: 0, warmth: T.MAX_WARMTH, clothing: 0, balls: T.START_BALLS,
    bar: Array.from({ length: T.BAR_SLOTS }, () => null), gear: -1, ammo: -1, shield: -1, cooldown: 0, packT: 0, catchT: 0, catchCooldown: 0,
    using: null, slowT: 0, springT: 0, snowT: 0, thaw: null, redeemT: 0, caps: [], coldT: 0, glide: null, gliderT: 0, pingT: 0, sled: -1, dazeT: 0, hits: 0, thawed: 0,
  };
}

function weighted(rng: Rng, weights: readonly number[]): number {
  let pick = rng.next() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < weights.length; i += 1) {
    pick -= weights[i]!;
    if (pick < 0) return i;
  }
  return weights.length - 1;
}

function randomItem(rng: Rng, rarity: Rarity, id: number, x: number, z: number): GroundItem {
  const type = ITEM_TYPES[weighted(rng, ITEM_TYPES.map((t) => ITEMS[t].weight))]!;
  return { id, type, rarity, count: foundCount(type, rarity), x, z };
}

/** Steiler legt der Zufall nichts ab (Funde, Abwürfe). */
const LOOT_SLOPE = 0.55;

/** Liegt hier etwas frei auf dem Gelände? */
const lootable = (map: MapSpec, x: number, z: number): boolean => !blockedAt(map, [], x, z) && roofAt(map, x, z, T.FIGURE_RADIUS) === null && slopeAt(map, x, z).steep <= LOOT_SLOPE;

/** Steht jemand auf diesem Fundplatz eines Bauwerks frei? Ein Platz in einer Mauer zählt nicht mit. */
const openSpot = (map: MapSpec, l: { x: number; y: number; z: number }): boolean => !blockedAt(map, [], l.x, l.z, T.FIGURE_RADIUS, true, floorAt(map, l.x, l.z, l.y));

/** Freier Punkt in einer Kreisfläche (nicht in einem Kasten oder Bau, nicht am Steilhang); findet sich lange keiner, wächst der Kreis. */
function freePoint(rng: Rng, map: MapSpec, area: Area, x: number, z: number, r: number): Vec2 {
  for (let i = 0; i < 400; i += 1) {
    const a = rng.next() * Math.PI * 2;
    const d = Math.sqrt(rng.next()) * (r + Math.max(0, i - 39));
    const p = clampTo(area, { x: x + Math.cos(a) * d, z: z + Math.sin(a) * d });
    if (lootable(map, p.x, p.z)) return p;
  }
  return { x, z };
}

/** Höhe, auf der ein Gegenstand liegt. */
export const itemHeight = (map: MapSpec, i: { x: number; z: number; y?: number }): number => i.y ?? heightAt(map, i.x, i.z);

/** Höhe für `GroundItem.y`: nur, wenn der Platz nicht auf dem Gelände liegt. */
const levelOf = (map: MapSpec, x: number, y: number, z: number): { y?: number } => (y > heightAt(map, x, z) + 0.05 ? { y } : {});

/** Verteilt die Ausrüstung aus dem Startwert: dichter und besser an heißen Orten, die meiste in den Bauten, die beste in den Wahrzeichen. */
function placeLoot(s: RoundState): void {
  const rng = Rng.fromSeed(s.seed, 'loot');
  const add = (p: Vec2 & { y?: number }, weights: readonly number[]): void => {
    s.items.push({ ...randomItem(rng, (weighted(rng, weights) + 1) as Rarity, s.nextId++, p.x, p.z), ...(p.y === undefined ? {} : levelOf(s.map, p.x, p.y, p.z)) });
  };
  const { loot } = T.modeTune(s.mode);
  const area = s.area;
  for (const place of s.map.places) {
    if (!inArea(area, place)) continue;
    const count = Math.round(T.LOOT_PER_PLACE[place.class] * loot.place);
    // Jeder Platz in einem Haus höchstens einmal; was übrig bleibt, liegt im Freien.
    const spots = buildingsOf(s.map).filter((b) => b.place === place.id).flatMap((b) => b.loot.filter((l) => inArea(area, l, 1) && openSpot(s.map, l)).map((l) => ({ ...l, fine: b.fine })));
    let inside = Math.min(spots.length, Math.round(count * T.LOOT_INDOORS));
    for (let i = 0; i < count; i += 1) {
      if (inside > 0) {
        inside -= 1;
        const spot = spots.splice(rng.int(spots.length), 1)[0]!;
        add({ x: spot.x, y: spot.y, z: spot.z }, T.RARITY_WEIGHTS[spot.fine ? 'fine' : place.class]);
      } else add(freePoint(rng, s.map, area, place.x, place.z, place.r), T.RARITY_WEIGHTS[place.class]);
    }
  }
  const wild = Math.round((T.LOOT_WILD_PER_KM2 * loot.wild * area.w * area.d) / 1e6);
  for (let i = 0; i < wild; i += 1) {
    const p = { x: area.x + (rng.next() - 0.5) * (area.w - 4), z: area.z + (rng.next() - 0.5) * (area.d - 4) };
    if (lootable(s.map, p.x, p.z)) add(p, T.RARITY_WEIGHTS.wild);
  }
}

/** Neuer Kreis zufällig innerhalb des alten, möglichst im Ausschnitt und mit begehbarer Mitte, mit `goal` möglichst um diesen Ort. */
function nextCircle(rng: Rng, map: MapSpec, area: Area, old: { x: number; z: number; r: number }, step: T.StormStep, goal?: Place): { x: number; z: number; r: number } {
  const r = (step.diameter * areaSize(area)) / 2;
  const room = Math.max(0, old.r - r);
  const limitX = Math.max(0, area.w / 2 - r);
  const limitZ = Math.max(0, area.d / 2 - r);
  const tries = goal ? 1000 : 0;
  for (let i = 0; i < tries + 40; i += 1) {
    const a = rng.next() * Math.PI * 2;
    const d = Math.sqrt(rng.next()) * room;
    const x = old.x + Math.cos(a) * d;
    const z = old.z + Math.sin(a) * d;
    if (goal && i < tries && Math.hypot(goal.x - x, goal.z - z) > r) continue;
    if (Math.abs(x - area.x) <= limitX && Math.abs(z - area.z) <= limitZ && slopeAt(map, x, z).steep <= LOOT_SLOPE) return { x, z, r };
  }
  return { x: old.x, z: old.z, r };
}

/** Schrittweite, in der die Ausschnitte um einen Ort am Kartenrand liegen. */
const OUTSKIRTS_GRID = 25;

/** Ausschnitt mit einem Ort am Kartenrand samt allen Bauten, falls diese Runde einen bekommt und er neben den festen Ort passt. */
function outskirtsArea(seed: string, map: MapSpec, slots: number, mode: T.ModeId): { area: Area; goal: Place } | null {
  const rule = map.rules?.outskirts;
  if (!rule) return null;
  const rng = Rng.fromSeed(seed, 'ortsrand');
  if (rng.next() >= rule.share) return null;
  const section = sectionOf(map, mode, slots);
  // Der erste Sturmkreis bleibt im Ausschnitt; ganz in der Ecke erreichte er den Ort nicht mehr.
  const r = (T.modeTune(mode).storm[0]!.diameter * section.size) / 2;
  const beyond = (d: number): number => Math.max(0, Math.abs(d) - (section.size / 2 - r));
  const whole = areaOf(map);
  const must = map.places.find((p) => p.id === map.rules!.landmark);
  const [rx, rz] = [whole.w, whole.d].map((span) => Math.floor((span - section.size) / 2 / OUTSKIRTS_GRID)) as [number, number];
  const options = map.places.filter((p) => rule.places.includes(p.id)).map((goal) => {
    const houses = buildingsOf(map).filter((b) => b.place === goal.id);
    const areas: Area[] = [];
    for (let i = -rx; i <= rx; i += 1) {
      for (let j = -rz; j <= rz; j += 1) {
        const a = { x: i * OUTSKIRTS_GRID, z: j * OUTSKIRTS_GRID, w: section.size, d: section.size };
        if (Math.hypot(beyond(goal.x - a.x), beyond(goal.z - a.z)) > r * 0.8 || (must && !inArea(a, must, must.r)) || !houses.every((b) => inArea(a, { x: b.x0, z: b.z0 }, 1) && inArea(a, { x: b.x1, z: b.z1 }, 1))) continue;
        if (map.places.filter((p) => p === goal || inArea(a, p, p.r)).length >= section.places) areas.push(a);
      }
    }
    return { goal, areas };
  }).filter((o) => o.areas.length > 0);
  if (options.length === 0) return null;
  const { goal, areas } = options[rng.int(options.length)]!;
  return { goal, area: areas[rng.int(areas.length)]! };
}

/** Teil der Karte für diese Runde: auf großen Karten ein zufälliges Quadrat mit genug Orten (Größe nach Plätzen), sonst alles. */
export function chooseArea(seed: string, map: MapSpec, slots: number, mode: T.ModeId = 'klassisch'): Area {
  return outskirtsArea(seed, map, slots, mode)?.area ?? randomArea(seed, map, slots, mode);
}

function randomArea(seed: string, map: MapSpec, slots: number, mode: T.ModeId): Area {
  const whole = areaOf(map);
  const section = sectionOf(map, mode, slots);
  if (whole.w <= section.size && whole.d <= section.size) return whole;
  const rng = Rng.fromSeed(seed, 'ausschnitt');
  const grid = 50;
  const pick = (span: number): number => Math.round(((rng.next() - 0.5) * (span - section.size)) / grid) * grid;
  let best = whole;
  let most = -1;
  for (let i = 0; i < 300; i += 1) {
    const a = { x: pick(whole.w), z: pick(whole.d), w: section.size, d: section.size };
    const inside = map.places.filter((p) => inArea(a, p, p.r));
    if (map.rules?.landmark && !inside.some((p) => p.id === map.rules!.landmark)) continue;
    const n = inside.length;
    if (n >= section.places) return a;
    if (n > most) [best, most] = [a, n];
  }
  return best;
}

/** Flughöhe des Luftschiffs: über dem höchsten Punkt des Ausschnitts, auf flachen Karten `GLIDE_HEIGHT`. */
function shipHeight(map: MapSpec, area: Area): number {
  if (isFlat(map)) return T.GLIDE_HEIGHT;
  let top = 0;
  for (let x = -area.w / 2; x <= area.w / 2; x += 40) for (let z = -area.d / 2; z <= area.d / 2; z += 40) top = Math.max(top, heightAt(map, area.x + x, area.z + z));
  return Math.round(top + T.GLIDE_HEIGHT / 2);
}

export function createRound(options: RoundOptions): RoundState {
  // Die Arena gehört fest zu ihrer Spielart und umgekehrt: Nur ihre Karte hat Start- und Fundplätze.
  // Völkerball braucht das freie Feld, das nur die Wiese im Schneekessel hat.
  const map = options.mode === 'voelkerball' ? voelkerwiese().map : options.mode && isKessel(options.mode) && !options.map?.arena ? arena().map : (options.map ?? GRAUKARTE_1KM);
  const players = options.players ?? [];
  const slots = clamp(Math.floor(options.slots ?? T.MAX_SLOTS), 1, T.MAX_SLOTS);
  const count = options.fillWithBots === false ? Math.min(players.length, slots) : slots;
  const mode = options.mode ?? 'klassisch';
  // „Einfrieren und Auftauen“ und „Völkerball“ sind immer zwei Teams.
  const squadSize = isSeries(mode) ? frostSquadSize(slots) : options.squadSize;
  const tune = T.modeTune(mode);
  const outskirts = outskirtsArea(options.seed, map, slots, mode);
  const area = outskirts?.area ?? randomArea(options.seed, map, slots, mode);
  const size = areaSize(area);
  const k = stormTimeOf(map, mode, size);
  const s: RoundState = {
    seed: options.seed, rng: Rng.fromSeed(options.seed, 'runde').state, map, area, squadSize, mode, allies: mode === 'koop' ? Math.max(1, Math.ceil(Math.min(players.length, count) / squadSize)) : 0, botLevel: options.botLevel ?? 'mittel',
    tick: 0, phase: 'lobby', phaseT: 0, ship: { fx: 0, fz: 0, tx: 0, tz: 0, x: 0, y: shipHeight(map, area), z: 0 },
    storm: { step: 0, stage: 'wait', t: tune.storm[0]!.wait * k, x: area.x, z: area.z, r: size * T.STORM_START_SHARE, k, from: { x: 0, z: 0, r: 0 }, next: { x: 0, z: 0, r: 0 } },
    figures: Array.from({ length: count }, (_, i) => newFigure(i, players[i] ?? '', Math.floor(i / squadSize))),
    squads: Array.from({ length: Math.ceil(count / squadSize) }, (_, i) => ({ id: i, place: 0 })),
    items: [], balls: [], sleds: isKessel(mode) ? [] : placeSleds(options.seed, map, area, slots, squadSize), walls: [], clouds: [], drops: [], pings: [], says: [], bells: [], nextId: 1, winner: null, stats: { outByStorm: 0, outBySnow: 0, returns: 0 },
  };
  if (isKessel(mode)) {
    startArena(s, (x, z) => heightAt(map, x, z));
    if (isSeries(mode)) startFrost(s);
    return s;
  }
  withRng(s, (rng) => {
    let angle = rng.next() * Math.PI * 2;
    let off = (rng.next() * 2 - 1) * T.FLIGHT_OFFSET_SHARE * size;
    // Mit einem Ort am Kartenrand führt die Route so nah vorbei, dass man dort landen kann.
    const missed = (p: Vec2): boolean => Math.abs((p.z - area.z) * Math.cos(angle) - (p.x - area.x) * Math.sin(angle) - off) > glideRange(map, area) / 2;
    for (let i = 0; outskirts && i < 60 && missed(outskirts.goal); i += 1) {
      angle = rng.next() * Math.PI * 2;
      off = (rng.next() * 2 - 1) * T.FLIGHT_OFFSET_SHARE * size;
    }
    const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
    const len = T.FLIGHT_HALF_SHARE * size;
    const [cx, cz] = [area.x - dz * off, area.z + dx * off];
    s.ship = { ...s.ship, fx: cx - dx * len, fz: cz - dz * len, tx: cx + dx * len, tz: cz + dz * len, x: cx - dx * len, z: cz - dz * len };
    s.storm.next = nextCircle(rng, map, area, s.storm, tune.storm[0]!, outskirts?.goal);
    s.storm.from = { x: s.storm.x, z: s.storm.z, r: s.storm.r };
    const drops = 1 + rng.int(T.DROP_MAX);
    for (let i = 0; i < drops; i += 1) {
      const at = tune.drops[0] + rng.next() * (tune.drops[1] - tune.drops[0]);
      s.drops.push({ id: i, x: 0, z: 0, at, state: 'planned', t: 0 });
    }
  });
  placeLoot(s);
  const start = s.allies > 0 ? T.coopStart(s.allies, s.squads.length, s.figures.filter((f) => f.by).length) : { team: 0, foes: T.EVEN_FOES };
  for (const f of s.figures) {
    [f.x, f.y, f.z] = [s.ship.x, s.ship.y, s.ship.z];
    if (f.squad < s.allies) f.clothing = start.team;
    else [f.clothing, f.balls] = [start.foes.hits, start.foes.balls];
  }
  return s;
}

/* ---------- Gleitflug ---------- */

/** Zielpunkt des Gleitflugs mit Höhe: höchstens `range` weit, im Ausschnitt, nie in einem Kasten oder an einem Steilhang; Dächer und Plattformen tragen. */
function landing(s: RoundState, from: Vec2, target: Vec2, range: number): Vec2 & { y: number } {
  const want = { x: finite(target.x) ? target.x : from.x, z: finite(target.z) ? target.z : from.z };
  const d = Math.hypot(want.x - from.x, want.z - from.z);
  const k = d > range ? range / d : 1;
  let p = clampTo(s.area, { x: from.x + (want.x - from.x) * k, z: from.z + (want.z - from.z) * k });
  // In kleinen Ringen den nächsten freien Punkt suchen.
  let y = landHeight(s, p.x, p.z);
  for (let ring = 1; y === null && ring <= 40; ring += 1) {
    const a = ring * 2.4;
    p = clampTo(s.area, { x: p.x + Math.cos(a) * ring * 0.5, z: p.z + Math.sin(a) * ring * 0.5 });
    y = landHeight(s, p.x, p.z);
  }
  return { ...p, y: y ?? heightAt(s.map, p.x, p.z) };
}

function startGlide(s: RoundState, f: Figure, from: Vec2, target: Vec2, height: number, range = glideRange(s.map, s.area, height), v = T.GLIDE_SPEED): void {
  const to = landing(s, from, target, range);
  const fy = heightAt(s.map, from.x, from.z) + height;
  const ty = to.y;
  f.state = 'gliding';
  f.glide = { fx: from.x, fy, fz: from.z, tx: to.x, ty, tz: to.z, t: 0, d: Math.max(T.GLIDE_MIN_SECONDS, Math.hypot(to.x - from.x, to.z - from.z) / v), v, left: range };
  [f.x, f.y, f.z] = [from.x, fy, from.z];
}

/** Lenken im Gleitflug: neues Ziel, höchstens so weit, wie von der Gleitweite übrig ist. */
function steer(s: RoundState, f: Figure, target: Vec2): void {
  const g = f.glide;
  if (!g || !finite(target.x) || !finite(target.z) || (target.x - g.tx) ** 2 + (target.z - g.tz) ** 2 < 9) return;
  // Im Endanflug wird nicht mehr gelenkt: Sonst beginnt jeder neue Wunsch den letzten Meter von vorn, und die Figur setzt nie auf.
  if (g.d - g.t < T.GLIDE_FINAL_SECONDS) return;
  let to = landing(s, f, target, g.left);
  // Ohne Höhe keine Weite: Tief über dem Boden (hier oder am Ziel) reicht es nur noch ein kurzes Stück, statt lange flach dahinzuschweben.
  const reach = Math.max(T.GLIDE_LOW_REACH, Math.max(0, Math.min(f.y - to.y, f.y - heightAt(s.map, f.x, f.z))) * T.GLIDE_STEER_RATIO);
  if (Math.hypot(to.x - f.x, to.z - f.z) > reach) to = landing(s, f, target, Math.min(g.left, reach));
  // Zählt der Landepunkt, nicht der Wunsch: Wer weiter vorauslenkt, als die Gleitweite reicht (gehaltener Stick), bekommt jeden Tick denselben Punkt und darf den Flug nicht jedes Mal neu beginnen, sonst setzt er nie auf.
  if ((to.x - g.tx) ** 2 + (to.z - g.tz) ** 2 < 9) return;
  const ty = to.y;
  const least = Math.min(T.GLIDE_MIN_SECONDS, (T.GLIDE_MIN_SECONDS * Math.max(0, f.y - ty)) / T.GLIDE_HEIGHT);
  Object.assign(g, { fx: f.x, fy: f.y, fz: f.z, tx: to.x, ty, tz: to.z, t: 0, d: Math.max(0.3, least, Math.hypot(to.x - f.x, to.z - f.z) / g.v) });
}

function glide(s: RoundState, f: Figure): void {
  const g = f.glide!;
  g.t += T.DT;
  const [ox, oz] = [f.x, f.z];
  const k = Math.min(1, g.t / g.d);
  f.x = g.fx + (g.tx - g.fx) * k;
  f.z = g.fz + (g.tz - g.fz) * k;
  const ground = heightAt(s.map, f.x, f.z);
  const line = g.fy + (g.ty - g.fy) * k;
  g.left = Math.max(0, g.left - Math.hypot(f.x - ox, f.z - oz));
  f.yaw = Math.atan2(g.tx - g.fx, -(g.tz - g.fz));
  // Ein Hang im Weg beendet den Flug dort, wo man stehen kann; über Dächer und Felsen auf dem Weg geht es knapp hinweg.
  const land = k >= 1 ? g.ty : line <= ground ? landHeight(s, f.x, f.z) : null;
  if (land !== null) {
    f.state = 'up';
    f.glide = null;
    f.y = land;
  } else f.y = Math.max(line, ground + 1, (roofAt(s.map, f.x, f.z) ?? -Infinity) + 0.5);
}

/** Landepunkt beim Absprung mit dem Gleitschirm in Blickrichtung; `null`, wenn dort keine Kante ist. */
export function gliderLanding(map: MapSpec, x: number, z: number, yaw: number): Vec2 | null {
  const [dx, dz] = [Math.sin(yaw), -Math.cos(yaw)];
  const y0 = heightAt(map, x, z);
  const at = (d: number): number => heightAt(map, x + dx * d, z + dz * d);
  if (at(T.GLIDER_EDGE) > y0 - T.GLIDER_DROP) return null;
  let d = T.GLIDER_EDGE;
  while (d < T.GLIDER_RANGE && !offMap(map, x + dx * (d + 5), z + dz * (d + 5)) && at(d + 5) < y0 + T.GLIDER_LIFT - (d + 5) / T.GLIDER_RATIO) d += 5;
  return { x: x + dx * d, z: z + dz * d };
}

/** Landepunkt des Gleitschirms für jemanden, der hier steht; unter einem Dach öffnet er sich nicht. */
export const gliderFrom = (map: MapSpec, f: { x: number; y: number; z: number }, yaw: number): Vec2 | null => (ceilingAt(map, f.x, f.z, f.y) === Infinity ? gliderLanding(map, f.x, f.z, yaw) : null);

/* ---------- Ausscheiden ---------- */

/** Platz für etwas, das eine Figur fallen lässt: neben ihr, aber nicht durch eine Wand. */
function besides(s: RoundState, f: Figure, dx: number, dz: number): Vec2 & { y?: number } {
  const clear = firstPart(s.map, f.x, f.y + 0.7, f.z, f.x + dx, f.y + 0.7, f.z + dz) === null;
  const [x, z] = clear ? [f.x + dx, f.z + dz] : [f.x, f.z];
  return { x, z, ...levelOf(s.map, x, floorAt(s.map, x, z, f.y), z) };
}

function dropAt(s: RoundState, f: Figure, slot: Slot): void {
  const i = s.items.length % 8;
  s.items.push({ id: s.nextId++, type: slot.type, rarity: slot.rarity, count: slot.count, ...besides(s, f, Math.cos(i * 0.8) * 0.8, Math.sin(i * 0.8) * 0.8) });
}

function capItem(s: RoundState, owner: number, f: Figure): void {
  s.items.push({ id: s.nextId++, type: 'cap', rarity: 1, count: 1, ...besides(s, f, 0, 0), owner });
}

/** Scheidet eine Figur aus: Ausrüstung bleibt liegen, in den ersten Sturmschritten auch die Mütze. */
function eliminate(s: RoundState, f: Figure, cause: 'storm' | 'snow'): void {
  if (f.state === 'out') return;
  leaveSled(s, f);
  f.state = 'out';
  delete f.motion;
  delete f.duck;
  delete f.pose;
  f.thaw = null;
  f.glide = null;
  f.using = null;
  f.warmth = 0;
  for (const slot of f.bar) if (slot) dropAt(s, f, slot);
  f.bar = f.bar.map(() => null);
  f.gear = f.ammo = f.shield = -1;
  f.balls = 0;
  f.clothing = 0;
  for (const owner of f.caps) capItem(s, owner, f);
  f.caps = [];
  if (s.squadSize > 1 && s.storm.step < T.modeTune(s.mode).returnSteps) capItem(s, f.id, f);
  if (cause === 'storm') s.stats.outByStorm += 1;
  else s.stats.outBySnow += 1;
}

/** Herunter vom Schlitten, falls die Figur auf einem sitzt; er rollt ohne sie aus. */
function leaveSled(s: RoundState, f: Figure): void {
  const sled = sledOf(s.sleds, f);
  if (sled) dismount(s, sled, f);
  f.sled = -1;
}

function snowIn(s: RoundState, f: Figure): void {
  leaveSled(s, f);
  f.state = 'snowed';
  delete f.duck;
  delete f.pose;
  f.snowT = isKessel(s.mode) ? T.ARENA_BACK_SECONDS : T.SNOWED_SECONDS;
  f.thaw = null;
  f.using = null;
  f.packT = 0;
  f.catchT = 0;
  f.shield = -1;
  f.redeemT = 0;
}

/** Nimmt eine Wärmestufe (Kälte des Sturms; Kleidung hilft hier nicht). */
export function chill(s: RoundState, f: Figure): void {
  if (f.state !== 'up') return;
  f.warmth -= 1;
  if (f.warmth <= 0) snowIn(s, f);
}

/** Ein Schneeball trifft: erst fängt die Kleidung ab, dann geht Wärme verloren. */
export function hitFigure(s: RoundState, f: Figure): void {
  if (f.state !== 'up') return;
  f.using = null;
  f.packT = 0;
  f.redeemT = 0;
  // Schneeballvorrat: Ein Treffer genügt.
  if (s.mode === 'voelkerball') sendOut(s, f, true);
  else if (s.mode === 'vorrat') {
    f.warmth = 0;
    snowIn(s, f);
  } else if (f.clothing > 0) f.clothing -= 1;
  else chill(s, f);
}

/**
 * Völkerball: Die Figur wechselt zwischen eigenem Feld und Außenstreifen, an die freieste von ein paar Stellen, und ist kurz
 * geschützt. Wer hinausgeht, behält mindestens einen Ball, damit er sich zurückholen kann.
 */
function sendOut(s: RoundState, f: Figure, out: boolean): void {
  if (f.state !== 'up' || isOuter(f.squad, f.z) === out) return;
  const side = homeSide(f.squad) * (out ? -1 : 1);
  const z = side * (out ? (VB_OUT_FROM + VB_OUT_TO) / 2 : 8);
  const room = (x: number): number => Math.min(99, ...s.figures.filter((o) => o !== f && o.state === 'up').map((o) => Math.hypot(o.x - x, o.z - z)));
  const x = [-6, -3, 0, 3, 6].reduce((a, b) => (room(b) > room(a) ? b : a));
  delete f.motion;
  delete f.duck;
  delete f.pose;
  Object.assign(f, { x, z, y: heightAt(s.map, x, z), yaw: Math.atan2(-x, z), guardT: VB_GUARD_SECONDS, catchT: 0 });
  if (out) f.balls = Math.max(1, f.balls);
}

/** Völkerball: Niemand kommt über den Bach oder die Linien. */
function keepInZone(s: MoveWorld, f: Figure): void {
  if (s.mode !== 'voelkerball' || f.state !== 'up') return;
  const box = zoneOfPlayer(f.squad, f.z);
  const x = clamp(f.x, box.x0, box.x1);
  const z = clamp(f.z, box.z0, box.z1);
  if (f.motion && (x !== f.x || z !== f.z)) f.motion = { ...f.motion, vx: x === f.x ? f.motion.vx : 0, vz: z === f.z ? f.motion.vz : 0 };
  [f.x, f.z] = [x, z];
}

/**
 * Gemeinsam gegen Bots: Das Team steht und fällt zusammen. Geschafft, sobald kein Bot-Squad mehr Wärme hat und noch ein Mensch dabei
 * ist (eingeschneit zählt); vorbei, sobald kein Mensch mehr dabei ist oder im ganzen Team niemand mehr warm ist.
 */
function settleTeam(s: RoundState, stormCause: boolean): void {
  const warm = new Set(s.figures.filter(isWarm).map((f) => f.squad));
  const foes = s.squads.filter((q) => q.id >= s.allies && q.place === 0);
  const gone = foes.filter((q) => !warm.has(q.id));
  for (const q of gone) {
    for (const f of s.figures) if (f.squad === q.id && f.state === 'snowed') eliminate(s, f, stormCause && outsideZone(s, f) ? 'storm' : 'snow');
    // Der erste Platz bleibt dem Team; wer zuletzt geht, ist Zweiter.
    q.place = foes.length - gone.length + 2;
  }
  const team = s.figures.filter((f) => f.squad < s.allies);
  // Ohne Menschen (Messungen, Tests) zählen alle Figuren des Teams.
  const people = team.some((f) => f.by) ? team.filter((f) => f.by) : team;
  const here = people.some((f) => f.state !== 'out');
  const won = here && gone.length === foes.length;
  if (!won && here && team.some(isWarm)) return;
  for (const q of s.squads) if (q.id < s.allies) q.place = won ? 1 : Math.max(2, foes.length - gone.length + 1);
  if (won) s.winner = 0;
  s.phase = 'over';
  s.phaseT = 0;
}

/** Wertet ausgeschiedene Squads und das Rundenende aus. */
function settleSquads(s: RoundState, stormCause: boolean): void {
  if (s.allies > 0) return settleTeam(s, stormCause);
  const gone: number[] = [];
  let alive = 0;
  for (const squad of s.squads) {
    if (squad.place !== 0) continue;
    alive += 1;
    if (!s.figures.some((f) => f.squad === squad.id && isWarm(f))) gone.push(squad.id);
  }
  if (gone.length > 0) {
    // Gleichzeitig Ausgeschiedene: eigene Treffer und Hilfen entscheiden, sonst der Zufall. So gibt es genau ein erstes Squad.
    const score = withRng(s, (rng) => new Map(gone.map((id) => [id, s.figures.filter((f) => f.squad === id).reduce((n, f) => n + f.hits + f.thawed * 2, 0) + rng.next()])));
    gone.sort((a, b) => score.get(a)! - score.get(b)!);
    for (const id of gone) {
      for (const f of s.figures) if (f.squad === id && f.state === 'snowed') eliminate(s, f, stormCause && outsideZone(s, f) ? 'storm' : 'snow');
      s.squads[id]!.place = alive;
      alive -= 1;
    }
  }
  if (alive <= 1) {
    const last = s.squads.find((q) => q.place === 0);
    if (last) last.place = 1;
    s.winner = s.squads.find((q) => q.place === 1)?.id ?? null;
    s.phase = 'over';
    s.phaseT = 0;
  }
}

export const outsideZone = (s: RoundState, p: Vec2): boolean => !inArea(s.area, p) || dist2(p, s.storm) > s.storm.r * s.storm.r || s.storm.r <= 0;

/* ---------- Handlungen ---------- */

export function launcherOf(f: Figure): { def: LauncherDef; rarity: Rarity } {
  const slot = f.gear >= 0 ? f.bar[f.gear] : null;
  const def = slot && slot.type in LAUNCHERS ? LAUNCHERS[slot.type as keyof typeof LAUNCHERS] : null;
  return def ? { def, rarity: slot!.rarity } : { def: HAND, rarity: 1 };
}

function clearSlot(f: Figure, i: number): void {
  f.bar[i] = null;
  if (f.gear === i) f.gear = -1;
  if (f.ammo === i) f.ammo = -1;
  if (f.shield === i) f.shield = -1;
}

/** Flug der Bälle in dieser Welt: der Schneeball des Wurf-Bausteins mit flacherem Bogen. */
export const BALL: ThrowParams = { ...SNOWBALL, gravity: T.BALL_GRAVITY };

/** Der Wurf-Baustein kennt nur einen Boden bei 0; deshalb rechnet er so viel höher, und den echten Boden prüft `flyBall`. */
export const LIFT = 1000;

/** Abwurf aus der Hand einer Figur, die bei `at` steht, mit dem Ball und dem Gerät, die sie gerade hält. Runde und Bahnvorschau rechnen hiermit; `y` liegt um `LIFT` höher. */
export function launchFrom(f: Figure, at: { x: number; y: number; z: number }, aim: { yaw: number; pitch: number; power: number }): ThrowBall | null {
  const { def, rarity } = launcherOf(f);
  const factor = (1 + RARITY_BONUS * (rarity - 1)) * (f.ammo >= 0 && f.bar[f.ammo]?.type === 'ice' ? T.ICE_SPEED_FACTOR : 1);
  const flight = launchThrow(
    [at.x, at.y + (f.duck ? T.HAND_HEIGHT_DUCK : T.HAND_HEIGHT) + LIFT, at.z],
    { yaw: 0, pitch: aim.pitch, power: aim.power },
    { ...BALL, minSpeed: def.minSpeed * factor, maxSpeed: def.maxSpeed * factor, minPitch: T.THROW_PITCH_MIN },
  );
  if (!flight) return null;
  // Der Baustein begrenzt den Gierwinkel; hier wird die Bahn in die wahre Richtung gedreht.
  const flat = -flight.vz;
  flight.vx = Math.sin(aim.yaw) * flat;
  flight.vz = -Math.cos(aim.yaw) * flat;
  return flight;
}

function throwBall(s: RoundState, f: Figure, aim: { yaw: number; pitch: number; power: number }): void {
  if (noThrow(f) || f.cooldown > 0 || f.dazeT > 1e-9 || !finite(aim.yaw) || !finite(aim.pitch) || !finite(aim.power)) return;
  const { def, rarity } = launcherOf(f);
  const ammo = f.ammo >= 0 ? f.bar[f.ammo] : null;
  const kind: Ball['kind'] = ammo ? (ammo.type as Ball['kind']) : 'snow';
  if (!ammo && f.balls < def.cost) return;
  const bonus = 1 + RARITY_BONUS * (rarity - 1);
  const flight = launchFrom(f, f, aim);
  if (!flight) return;
  // Wer wirft, klappt den Regenschirm ein.
  f.shield = -1;
  if (ammo) {
    ammo.count -= 1;
    if (ammo.count <= 0) clearSlot(f, f.ammo);
  } else f.balls -= def.cost;
  f.cooldown = def.cooldown / bonus;
  f.yaw = aim.yaw;
  f.using = null;
  f.packT = 0;
  if (guarded(f)) f.guardT = 0;
  s.balls.push({
    id: s.nextId++, squad: f.squad, thrower: f.id, kind, splash: def.splash ? T.BALLOON_SPLASH : 0,
    x: flight.x, y: flight.y - LIFT, z: flight.z, vx: flight.vx, vy: flight.vy, vz: flight.vz, steps: 0,
    ...(s.mode === 'voelkerball' && isOuter(f.squad, f.z) ? { outer: true as const } : {}),
  });
}

const angleDiff = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/** Ein Ball erreicht eine Figur: fangen, Schirm oder Treffer. */
function touch(s: RoundState, ball: Ball, f: Figure): void {
  // Gerade zurückgekehrt (Arena): Der Ball zerplatzt wirkungslos.
  if (guarded(f)) return;
  // Richtung, aus der der Ball kommt, im Vergleich zum Blick.
  const off = angleDiff(Math.atan2(-ball.vx, ball.vz), f.yaw);
  if (f.catchT > 0 && off <= T.CATCH_CONE) {
    // Schneeballvorrat: Wer fängt, hat den Beutel wieder voll.
    f.balls = s.mode === 'vorrat' ? VORRAT_BALLS : Math.min(s.mode === 'voelkerball' ? VB_BALLS : T.BAG_MAX, f.balls + 1);
    f.catchT = 0;
    return;
  }
  const shield = f.shield >= 0 ? f.bar[f.shield] : null;
  if (shield && off <= T.UMBRELLA_CONE) {
    shield.count -= 1;
    if (shield.count <= 0) clearSlot(f, f.shield);
    return;
  }
  const thrower = s.figures[ball.thrower];
  if (thrower) thrower.hits += 1;
  if (ball.kind === 'slush') f.slowT = T.SLUSH_SECONDS;
  const was = f.state;
  hitFigure(s, f);
  // Völkerball: Wer von außen jemanden trifft, darf zurück ins eigene Feld.
  if (ball.outer && thrower) sendOut(s, thrower, false);
  if (thrower?.score !== undefined && was === 'up' && f.state === 'snowed') thrower.score += 1;
}

// Völkerball: Im Außenstreifen trifft einen niemand.
const targetable = (s: RoundState, f: Figure, ball: Ball): boolean => f.state === 'up' && !allied(s, f.squad, ball.squad) && !(s.mode === 'voelkerball' && isOuter(f.squad, f.z));

/** Trifft der Punkt die Kapsel der Figur (mit Zuschlag `extra`)? */
export function inCapsule(f: { x: number; y: number; z: number; duck?: boolean }, x: number, y: number, z: number, extra: number): boolean {
  const reach = T.FIGURE_RADIUS + extra;
  const dy = y - clamp(y, f.y + T.CAPSULE_LOW, f.y + (f.duck ? T.CAPSULE_HIGH_DUCK : T.CAPSULE_HIGH));
  return (x - f.x) ** 2 + (z - f.z) ** 2 + dy * dy <= reach * reach;
}

const noTargets = () => [];

/** Rechnet einen Ball einen Schritt weiter; `false`, wenn er fertig ist. */
function flyBall(s: RoundState, ball: Ball): boolean {
  const sub = Math.round(T.DT / THROW_DT);
  const speed = Math.hypot(ball.vx, ball.vz);
  const near = speed * T.DT + 2;
  const figures = s.figures.filter((f) => targetable(s, f, ball) && Math.abs(f.x - ball.x) < near && Math.abs(f.z - ball.z) < near);
  const boxes: Box[] = [];
  for (const list of [obstaclesNear(s.map, ball.x, ball.z, near), s.walls]) for (const b of list) if (insideBox(b, ball.x, ball.z, near)) boxes.push(b);
  const trees = [...treesNear(s.map, ball.x, ball.z, near)];
  const parts = partsNear(s.map, ball.x, ball.z, near);
  const flight = { ...ball, y: ball.y + LIFT, phase: 'flying' as 'flying' | 'hit' | 'landed', hitId: null };
  let done = false;
  let direct: Figure | null = null;
  for (let i = 0; i < sub && !done; i += 1) {
    stepThrow(flight, BALL, noTargets);
    const y = flight.y - LIFT;
    direct = figures.find((f) => inCapsule(f, flight.x, y, flight.z, BALL.radius)) ?? null;
    if (direct) done = true;
    else if (y <= heightAt(s.map, flight.x, flight.z) + BALL.radius || flight.steps >= BALL.maxSteps) done = true;
    else done = boxes.some((b) => insideBox(b, flight.x, flight.z, BALL.radius) && y <= footOf(s.map, b) + b.h && y >= footOf(s.map, b) - 1)
      || parts.some((p) => inPart(p, flight.x, y, flight.z, BALL.radius))
      || trees.some((t) => (t.x - flight.x) ** 2 + (t.z - flight.z) ** 2 <= (t.r + BALL.radius) ** 2 && y <= heightAt(s.map, t.x, t.z) + t.h);
  }
  Object.assign(ball, { x: flight.x, y: flight.y - LIFT, z: flight.z, vx: flight.vx, vy: flight.vy, vz: flight.vz, steps: flight.steps });
  if (!done) return true;
  if (direct) touch(s, ball, direct);
  if (ball.splash > 0) {
    for (const f of s.figures) if (f !== direct && targetable(s, f, ball) && inCapsule(f, ball.x, ball.y, ball.z, ball.splash)) touch(s, ball, f);
  }
  if (ball.kind === 'powder') s.clouds.push({ x: ball.x, z: ball.z, t: T.CLOUD_SECONDS, ...levelOf(s.map, ball.x, floorAt(s.map, ball.x, ball.z, ball.y), ball.z) });
  return false;
}

/** Nimmt den Gegenstand auf, wenn er nützt; `true`, wenn er vom Boden verschwindet. */
function take(s: RoundState, f: Figure, item: GroundItem): boolean {
  if (item.type === 'cap') {
    const owner = s.figures[item.owner!];
    if (!owner || !allied(s, owner.squad, f.squad) || owner.state !== 'out') return false;
    f.caps.push(owner.id);
    return true;
  }
  const category = ITEMS[item.type].category;
  if (category === 'clothing') {
    const hits = clothingHits(item.rarity);
    if (hits <= f.clothing) return false;
    f.clothing = hits;
    return true;
  }
  const same = f.bar.findIndex((b) => b?.type === item.type);
  if (same >= 0) {
    const have = f.bar[same]!;
    if (category === 'launcher' || item.type === 'umbrella' || item.type === 'snowshoes' || item.type === 'glider') {
      // Nur eine bessere Ausführung tauscht die alte aus; die alte bleibt liegen.
      const better = item.type === 'umbrella' ? item.count > have.count : item.rarity > have.rarity;
      if (!better) return false;
      dropAt(s, f, have);
      f.bar[same] = { type: item.type, rarity: item.rarity, count: item.count };
      return true;
    }
    // Was nicht mehr in den Stapel passt, bleibt liegen.
    const added = Math.min(item.count, T.STACK_MAX - have.count);
    if (added <= 0) return false;
    have.count += added;
    item.count -= added;
    // Neue Nummer für den Rest: Die Übergabe der Leitung merkt sich nur, welche Funde verschwunden oder dazugekommen sind.
    if (item.count > 0) item.id = s.nextId++;
    return item.count <= 0;
  }
  const free = f.bar.indexOf(null);
  if (free < 0) return false;
  f.bar[free] = { type: item.type, rarity: item.rarity, count: item.count };
  // Das erste oder bessere Wurfgerät kommt gleich in die Hand.
  if (category === 'launcher' && (f.gear < 0 || f.bar[f.gear]!.rarity < item.rarity)) f.gear = free;
  return true;
}

/** Kommt eine Figur mit den Händen an den Gegenstand: gleiches Geschoss, keine Wand dazwischen? */
export function canReach(map: MapSpec, f: { x: number; y: number; z: number }, item: { x: number; z: number; y?: number }): boolean {
  const y = itemHeight(map, item);
  return Math.abs(y - f.y) < 1.4 && firstPart(map, f.x, f.y + 1, f.z, item.x, y + 1, item.z) === null;
}

/** Gegenstände in Griffweite, die nächsten zuerst. */
function inGrasp(s: RoundState, f: Figure): GroundItem[] {
  const reach = T.PICKUP_REACH ** 2;
  return s.items
    .filter((item) => dist2(item, f) <= reach && canReach(s.map, f, item))
    .sort((a, b) => dist2(a, f) - dist2(b, f) || a.id - b.id);
}

/** Aufheben von selbst: alles in Griffweite, was Platz hat oder besser ist. Was beim Tausch herausfällt, bleibt liegen. */
function pickup(s: RoundState, f: Figure): void {
  for (const item of inGrasp(s, f)) if (item.left !== f.id && take(s, f, item)) s.items.splice(s.items.indexOf(item), 1);
  // Wer weggegangen ist, darf Abgelegtes wieder einsammeln.
  for (const item of s.items) if (item.left === f.id && dist2(item, f) > (T.PICKUP_REACH + T.DROP_CLEAR) ** 2) delete item.left;
}

/** Legt einen Platz der Leiste vor die Füße; von selbst kommt er erst zurück, wenn man einmal weggegangen ist. */
function putDown(s: RoundState, f: Figure, i: number): void {
  const slot = Number.isInteger(i) ? f.bar[i] : null;
  if (!slot) return;
  const at = besides(s, f, Math.sin(f.yaw) * T.DROP_AHEAD, -Math.cos(f.yaw) * T.DROP_AHEAD);
  s.items.push({ id: s.nextId++, type: slot.type, rarity: slot.rarity, count: slot.count, ...at, left: f.id });
  clearSlot(f, i);
  f.using = null;
}

/**
 * Voller Beutel: Welcher Platz für diesen Fund weichen würde (-1 = kein Tausch nötig oder möglich). Es weicht der
 * einfachste Gegenstand, der nicht gerade in der Hand liegt; bei Gleichstand der mit dem kleinsten Stapel.
 */
export function swapSlot(f: Pick<Figure, 'bar' | 'gear' | 'ammo' | 'shield'>, item: GroundItem): number {
  if (item.type === 'cap' || ITEMS[item.type].category === 'clothing') return -1;
  if (f.bar.some((b) => !b || b.type === item.type)) return -1;
  const held = [f.gear, f.ammo, f.shield];
  return (
    f.bar
      .map((slot, i) => ({ slot: slot!, i }))
      .filter((e) => !held.includes(e.i))
      .sort((a, b) => a.slot.rarity - b.slot.rarity || a.slot.count - b.slot.count || a.i - b.i)[0]?.i ?? -1
  );
}

/** Tauscht den nächsten Fund, für den kein Platz ist, gegen den weichenden Gegenstand. */
function swap(s: RoundState, f: Figure): void {
  const item = inGrasp(s, f).find((i) => swapSlot(f, i) >= 0);
  if (!item) return;
  const i = swapSlot(f, item);
  putDown(s, f, i);
  if (take(s, f, item)) s.items.splice(s.items.indexOf(item), 1);
}

function useSlot(s: RoundState, f: Figure, i: number): void {
  const slot = Number.isInteger(i) ? f.bar[i] : null;
  if (!slot) return;
  const category = ITEMS[slot.type].category;
  const spend = (): void => {
    slot.count -= 1;
    if (slot.count <= 0) clearSlot(f, i);
  };
  if (category === 'launcher') f.gear = f.gear === i ? -1 : i;
  else if (category === 'ball') f.ammo = f.ammo === i ? -1 : i;
  else if (category === 'warm') {
    if (f.warmth < T.MAX_WARMTH) f.using = { slot: i, t: 0 };
  } else if (slot.type === 'umbrella') f.shield = f.shield === i ? -1 : i;
  else if (slot.type === 'spring') {
    if (f.springT > 1e-9) return;
    f.springT = T.SPRING_SECONDS;
    f.using = null;
    spend();
  } else if (slot.type === 'glider') {
    const to = f.gliderT <= 1e-9 && f.springT <= 1e-9 ? gliderFrom(s.map, f, f.yaw) : null;
    if (!to) return;
    f.gliderT = T.GLIDER_COOLDOWN;
    f.using = null;
    f.packT = 0;
    f.shield = -1;
    startGlide(s, f, { x: f.x, z: f.z }, to, Math.max(0, f.y - heightAt(s.map, f.x, f.z)) + T.GLIDER_LIFT, T.GLIDER_RANGE, T.GLIDER_SPEED);
  } else if (slot.type === 'bell') {
    s.bells = s.bells.filter((b) => b.squad !== f.squad);
    s.bells.push({ squad: f.squad, ...clampTo(areaOf(s.map), { x: f.x + Math.sin(f.yaw) * T.BELL_DISTANCE, z: f.z - Math.cos(f.yaw) * T.BELL_DISTANCE }), t: T.BELL_SECONDS });
    spend();
  } else if (slot.type === 'wallkit') {
    const [dx, dz] = [Math.sin(f.yaw), -Math.cos(f.yaw)];
    const across = Math.abs(dz) >= Math.abs(dx);
    const wall: Box = { x: f.x + dx * T.WALL.distance, z: f.z + dz * T.WALL.distance, w: across ? T.WALL.width : T.WALL.depth, d: across ? T.WALL.depth : T.WALL.width, h: T.WALL.height, ...levelOf(s.map, f.x, f.y, f.z) };
    if (s.figures.some((o) => (o.state === 'up' || o.state === 'snowed') && insideBox(wall, o.x, o.z, T.FIGURE_RADIUS))) return;
    if (s.sleds.some((o) => insideBox(wall, o.x, o.z, T.SLED_RADIUS))) return;
    s.walls.push(wall);
    spend();
  }
}

/** Höhe des laufenden Sprungs über dem Boden (0 ohne Sprung). */
export const hopHeight = (springT: number): number => (springT > 1e-9 ? T.SPRING_HEIGHT * Math.sin(Math.PI * clamp(1 - springT / T.SPRING_SECONDS, 0, 1)) : 0);

/** Was die Bewegung von der Runde wissen muss; so rechnet auch ein Gast seine eigene Figur weiter (`predict.ts`). */
export type MoveWorld = Pick<RoundState, 'map' | 'walls'> & { mode?: T.ModeId };

/** Ist der Figur dort etwas im Weg? Im Sprung zählt ihre Höhe über dem Boden mit. */
const solidFor = (s: MoveWorld, f: Figure, x: number, z: number): boolean => blockedAt(s.map, s.walls, x, z, T.FIGURE_RADIUS, true, f.y);

/** Steht die Figur auf einem Bauteil statt auf dem Gelände? */
const onParts = (map: MapSpec, f: { x: number; y: number; z: number }): boolean => f.y > heightAt(map, f.x, f.z) + 0.05;

/** Wer in einem Kasten landet, rutscht zum nächsten freien Punkt. */
function unstick(s: MoveWorld, f: Figure): void {
  for (let ring = 1; solidFor(s, f, f.x, f.z) && ring <= 60; ring += 1) {
    const a = ring * 2.4;
    const x = f.x + Math.cos(a) * ring * 0.25;
    const z = f.z + Math.sin(a) * ring * 0.25;
    if (!solidFor(s, f, x, z)) [f.x, f.z] = [x, z];
  }
}

/** Geduckte Figur? Sie ist kleiner, langsamer und schlechter zu sehen. */
export const eyeOf = (f: { duck?: boolean }): number => (f.duck ? T.EYE_HEIGHT_DUCK : T.EYE_HEIGHT);

/** Boden unter den Füßen: Gelände, Bauteile und Kästen oder Schneewälle, auf die man von oben gekommen ist. */
function floorUnder(s: MoveWorld, x: number, z: number, y: number): number {
  let floor = floorAt(s.map, x, z, y);
  const stand = (b: Box): void => {
    if (!insideBox(b, x, z, T.FIGURE_RADIUS)) return;
    const top = footOf(s.map, b) + b.h;
    if (top > floor && top <= y + T.STEP_HEIGHT) floor = top;
  };
  for (const b of obstaclesNear(s.map, x, z, T.FIGURE_RADIUS)) stand(b);
  for (const b of s.walls) stand(b);
  return floor;
}

/** Liegt unter den Füßen mehr als Gelände? Dann gelten Hangneigung und Steigsperre nicht. */
const onSolid = (s: MoveWorld, f: Figure): boolean => floorUnder(s, f.x, f.z, f.y) > heightAt(s.map, f.x, f.z) + 0.05;

/** Wie weit die Figur in diesem Schritt steigt oder fällt (aus dem Bewegungskern), und ob sie gerade abgesprungen ist. */
interface Rise {
  dy: number;
  jumped: boolean;
  /** Kante oder Leiter hält die Figur: keine Schwerkraft, kein Boden, kein Hinausschieben. */
  held?: boolean;
}

/** Hängt die Figur an einer Kante oder klettert sie? Dann sind die Hände nicht frei. */
export const climbing = (f: { pose?: Figure['pose'] }): boolean => f.pose === 'hang' || f.pose === 'mantle' || f.pose === 'ladder';
/** Beim Hängen, Klettern, Hechten und Bauchrutschen wirft niemand. */
export const noThrow = (f: { pose?: Figure['pose'] }): boolean => f.pose !== undefined && f.pose !== 'roll';

/** Volle Laufwand-Zeit je Sprung. */
const WALL_BUDGET = createWallMotion().runMs;

/** Trägt die Teilzustände weiter; leere entfallen, damit ruhige Figuren nichts mitschleppen. */
function keepK(state: CharacterMotionState, slide: boolean): Kletter | undefined {
  const k: Kletter = {};
  const d = state.dive;
  if (d && (d.activeMs > 0 || d.recoverMs > 0 || d.cooldownMs > 0)) k.dive = d;
  if (state.ledge && (state.ledge.mode !== 'none' || state.ledge.cooldownMs > 0)) k.ledge = state.ledge;
  if (state.ladder && (state.ladder.active || state.ladder.cooldownMs > 0)) k.ladder = state.ladder;
  if (state.crouch) k.crouch = state.crouch;
  if (state.glide) k.glide = state.glide;
  // Laufwand-Zeit und Wandsprung-Sperre nur, solange man in der Luft an einer Wand war.
  const w = state.wall;
  if (w && !state.grounded && (w.coyoteMs > 0 || w.lockMs > 0 || w.runMs < WALL_BUDGET)) k.wall = w;
  if (slide) k.slide = true;
  return Object.keys(k).length > 0 ? k : undefined;
}

/** Haltung und Trefferfläche aus den Teilzuständen: Hecht, Rolle und Rutschen machen klein wie Ducken. */
function setPose(f: Figure, k: Kletter | undefined, ducking: boolean): void {
  const pose: Figure['pose'] = k?.ledge?.mode === 'hang' ? 'hang' : k?.ledge?.mode === 'mantle' ? 'mantle' : k?.ladder?.active ? 'ladder' : k?.dive && k.dive.activeMs > 0 ? 'dive' : (k?.crouch?.rollMs ?? 0) > 0 ? 'roll' : k?.slide ? 'slide' : k?.glide?.chute ? 'chute' : undefined;
  if (pose) f.pose = pose;
  else delete f.pose;
  if (ducking || pose === 'dive' || pose === 'roll' || pose === 'slide') f.duck = true;
  else delete f.duck;
}

/** Ein Schritt waagerecht mit den Hindernissen der Runde; an ihnen gleitet man entlang. Liefert, ob etwas bremste. */
function shift(s: MoveWorld, f: Figure, dx: number, dz: number, solid: boolean): boolean {
  if (dx === 0 && dz === 0) return false;
  const nx = f.x + dx;
  const nz = f.z + dz;
  const free = (x: number, z: number): boolean => !solidFor(s, f, x, z) && (solid || climbable(s.map, f.x, f.z, x, z));
  if (free(nx, nz)) [f.x, f.z] = [nx, nz];
  else if (slipPast(s.map, f, nx, nz, free)) return false;
  else if (free(nx, f.z)) {
    f.x = nx;
    f.motion!.vz = 0;
    return true;
  } else if (free(f.x, nz)) {
    f.z = nz;
    f.motion!.vx = 0;
    return true;
  } else {
    f.motion!.vx = f.motion!.vz = 0;
    return true;
  }
  return false;
}

/**
 * Bauchrutschen: Tempo aus dem Rennen mitnehmen, bergab schneller, bergauf und in der Ebene auslaufen; lenken geht nur wenig.
 * `null`, sobald es endet (losgelassen, zu langsam, abgehoben).
 */
function belly(s: MoveWorld, f: Figure, input: FigureInput, solid: boolean): { moved: boolean; rise: Rise } | null {
  const m = f.motion!;
  let speed = Math.hypot(m.vx, m.vz);
  if (input.duck !== true || m.air || speed < 1e-6) return null;
  let [dirX, dirZ] = [m.vx / speed, m.vz / speed];
  const v = input.move;
  if (v && finite(v.x) && finite(v.z) && Math.hypot(v.x, v.z) >= 0.05) {
    const turn = Math.atan2(dirX * v.z - dirZ * v.x, dirX * v.x + dirZ * v.z);
    const a = clamp(turn, -T.BELLY_TURN * T.DT, T.BELLY_TURN * T.DT);
    [dirX, dirZ] = [dirX * Math.cos(a) - dirZ * Math.sin(a), dirX * Math.sin(a) + dirZ * Math.cos(a)];
  }
  let slope = 0;
  if (!solid && !isFlat(s.map)) {
    const g = slopeAt(s.map, f.x, f.z);
    slope = g.gx * dirX + g.gz * dirZ;
  }
  speed = Math.min(T.BELLY_MAX_SPEED, speed + (-T.BELLY_FRICTION - T.BELLY_GRAVITY * slope) * T.DT);
  if (speed < T.BELLY_END_SPEED) return null;
  f.motion = { ...m, vx: dirX * speed, vy: 0, vz: dirZ * speed, k: { ...m.k, slide: true } };
  if (shift(s, f, dirX * speed * T.DT, dirZ * speed * T.DT, solid)) delete f.motion.k!.slide;
  setPose(f, f.motion.k, true);
  return { moved: true, rise: { dy: 0, jumped: false } };
}

/**
 * Laufen, Rennen, Ducken, Springen, Klettern, Hechten und Rutschen mit dem Bewegungskern der 3D-Welten (`stepCharacterVelocity`); die
 * Kollision stammt aus den Regeln der Runde. Liefert die senkrechte Bewegung, die `settle` anwendet, und ob die Figur sich bewegen will.
 */
function move(s: MoveWorld, f: Figure, input: FigureInput): { moved: boolean; rise: Rise } {
  const still: { moved: boolean; rise: Rise } = { moved: false, rise: { dy: 0, jumped: false } };
  const before = f.motion;
  const hop = input.hop !== undefined && input.hop !== (f.hop ?? 0);
  if (input.hop !== undefined) f.hop = input.hop;
  const dive = input.dive !== undefined && input.dive !== (f.dived ?? 0);
  if (input.dive !== undefined) f.dived = input.dive;
  if (f.dazeT > 1e-9) {
    // Wer getroffen wird, lässt los und fällt.
    if (climbing(f)) f.motion = { vx: 0, vy: 0, vz: 0, air: true };
    else if (before) {
      f.motion = { ...before, vx: 0, vz: 0 };
      delete f.motion.k;
    }
    delete f.duck;
    delete f.pose;
    return still;
  }
  const v = input.move;
  const len = v && finite(v.x) && finite(v.z) ? Math.hypot(v.x, v.z) : 0;
  const wants = len >= 0.05;
  const snowed = f.state === 'snowed';
  const held = snowed ? undefined : before?.k;
  const air = before?.air === true;
  const climb = climbing(f) && !snowed;
  const ducking = input.duck === true && !air && !snowed && !climb;
  const duckEdge = input.duck === true && !f.duck;
  const solid = onSolid(s, f);
  // Am Steilhang stößt sich niemand ab.
  const steep = !air && !solid && !isFlat(s.map) && f.springT <= 0 && slopeAt(s.map, f.x, f.z).steep > T.MAX_SLOPE;
  const jump = hop && !snowed && !steep && f.springT <= 1e-9;
  const diving = dive && !snowed && f.springT <= 1e-9;
  if (!wants && !jump && !diving && !before) {
    setPose(f, undefined, ducking);
    return still;
  }
  // Bauchrutschen beginnt, wer beim Rennen die Duck-Taste neu drückt.
  if (before && !snowed && !air && !steep && (held?.slide || (duckEdge && input.sprint === true && Math.hypot(before.vx, before.vz) >= T.BELLY_MIN_SPEED))) {
    const gone = belly(s, f, input, solid);
    if (gone) return gone;
  }

  let factor = 1;
  if (!snowed) {
    if (f.slowT > 0) factor *= T.SLUSH_FACTOR;
    if (f.springT > 0) factor *= T.SPRING_FACTOR;
    if (f.bar.some((b) => b?.type === 'snowshoes')) factor *= T.SNOWSHOE_FACTOR;
  }
  if (wants && !air && !solid && !isFlat(s.map) && f.springT <= 0) {
    const g = slopeAt(s.map, f.x, f.z);
    factor *= slopeFactor((g.gx * v!.x + g.gz * v!.z) / len) * pathFactor(s.map, f.x, f.z);
  }
  const config = {
    walkSpeed: (snowed ? T.SNOWED_SPEED : T.WALK_SPEED) * factor,
    sprintSpeed: T.SPRINT_SPEED * factor,
    crouchSpeed: T.DUCK_SPEED * factor,
  };
  // Landung aus der Luft mit gedrückter Duck-Taste rollt (Puffer des Kerns); am Boden entscheidet sonst das Ducken.
  const crouch = held?.crouch ?? (ducking ? { ducking: true, rollMs: 0, rollDir: [0, 1] as [number, number], rollBufferMs: 0 } : undefined);
  let state: CharacterMotionState = {
    pos: [f.x, f.y, f.z],
    vel: [before?.vx ?? 0, before?.vy ?? 0, before?.vz ?? 0],
    grounded: !air && !climb,
    coyoteMs: steep ? 0 : (before?.coyote ?? 0),
    jumpBufferMs: before?.buffer ?? 0,
    jumpCutApplied: before?.cut ?? false,
    checkpoint: [0, 0, 0],
    standingPlatformId: null,
    ...(held?.dive ? { dive: held.dive } : {}),
    ...(held?.ledge ? { ledge: held.ledge } : {}),
    ...(held?.ladder ? { ladder: held.ladder } : {}),
    ...(held?.wall ? { wall: held.wall } : {}),
    ...(crouch ? { crouch } : {}),
    ...(held?.glide ? { glide: held.glide } : {}),
  };
  const run: CharacterMoveInput = {
    moveX: wants ? v!.x : 0,
    moveZ: wants ? v!.z : 0,
    jumpHeld: input.jumpHeld === true,
    jumpPressed: false,
    sprintHeld: input.sprint === true && !snowed && !ducking,
    crouchHeld: input.duck === true && !snowed && !climb,
  };
  // Richtung für Kanten: die Eingabe, sonst wohin man schaut.
  const [aheadX, aheadZ] = wants ? [v!.x / len, v!.z / len] : [Math.sin(f.yaw), -Math.cos(f.yaw)];
  let [dx, dy, dz] = [0, 0, 0];
  let jumped = false;
  let onWall = climb;
  for (let i = 0; i < T.MOVE_SUBSTEPS; i += 1) {
    const [px, py, pz] = state.pos;
    const env: CharacterEnvironment = {};
    let ladder: ReturnType<typeof ladderContact> = null;
    // Nur Menschen klettern; Bots liefen sonst an jeder Leiter hinauf (Etappe 4).
    if (!snowed && f.by && f.springT <= 1e-9) {
      ladder = ladderContact(s.map, px, py, pz);
      if (ladder) env.ladder = ladder;
      const run = state.grounded ? null : wallContact(s.map, px, py, pz);
      if (run) env.wall = run;
      const n = state.ledge?.mode === 'hang' ? state.ledge.normal : null;
      if (n || (!state.grounded && state.vel[1] <= 0.5)) env.ledge = ledgeContact(s.map, s.walls, px, py, pz, n ? -n[0] : aheadX, n ? -n[2] : aheadZ);
    }
    // Notfall-Gleitschirm (wie in den 3D-Welten): In der Luft mit gehaltener Sprungtaste zählt die Höhe über dem Boden darunter.
    if (!snowed && f.springT <= 1e-9 && run.jumpHeld && !state.grounded) env.paraglider = py - floorUnder(s, px, pz, py);
    // An der Leiter heißt „hin zur Wand“ hinauf.
    const n = state.ladder?.active ? state.ladder.normal : ladder?.normal;
    const climbAxis = n && wants ? -((v!.x * n[0] + v!.z * n[2]) / Math.max(1, len)) : 0;
    const on = state.ledge?.mode === 'hang' || state.ladder?.active === true;
    const step = stepCharacterVelocity(state, { ...run, climbAxis, jumpPressed: jump && i === 0, actionPressed: i === 0 && (on ? diving || duckEdge : diving) }, T.DT / T.MOVE_SUBSTEPS, config, env);
    state = step.state;
    const [sx, sy, sz] = step.desiredDelta;
    [dx, dy, dz] = [dx + sx, dy + sy, dz + sz];
    state.pos = [px + sx, py + sy, pz + sz];
    jumped ||= step.jumped;
    onWall ||= state.ledge?.mode !== undefined && state.ledge.mode !== 'none';
    onWall ||= state.ladder?.active === true;
    onWall ||= env.wall !== undefined;
  }
  const [vx, vy, vz] = state.vel;
  const k = snowed ? undefined : keepK(state, false);
  f.motion = {
    vx, vy, vz,
    ...(state.grounded ? {} : { air: true }),
    ...(state.coyoteMs > 0 && !state.grounded ? { coyote: state.coyoteMs } : {}),
    ...(state.jumpBufferMs > 0 ? { buffer: state.jumpBufferMs } : {}),
    ...(state.jumpCutApplied ? { cut: true } : {}),
    ...(k ? { k } : {}),
  };
  setPose(f, k, ducking || state.crouch?.ducking === true);

  const attached = (state.ledge !== undefined && state.ledge.mode !== 'none') || state.ladder?.active === true;
  if (attached) {
    // Kante und Leiter führen die Figur selbst, ohne Hindernisse dazwischen.
    [f.x, f.y, f.z] = state.pos;
    f.motion.air = true;
    const n = state.ladder?.active ? state.ladder.normal : state.ledge!.normal;
    if (n[0] !== 0 || n[2] !== 0) f.yaw = Math.atan2(-n[0], n[2]) + 0;
    if (state.ladder?.active) {
      // Sachte an die Leiter rücken.
      const l = ladderContact(s.map, f.x, f.y, f.z);
      if (l) {
        const gap = T.FIGURE_RADIUS + 0.1;
        f.x += clamp(l.face.x + l.normal[0] * gap - f.x, -3 * T.DT, 3 * T.DT);
        f.z += clamp(l.face.z + l.normal[2] * gap - f.z, -3 * T.DT, 3 * T.DT);
      }
    }
    return { moved: true, rise: { dy: 0, jumped: false, held: true } };
  }
  shift(s, f, dx, dz, solid || onWall);
  // Auch wer noch in der Luft ist, hat die Hände nicht frei.
  return { moved: wants || jumped || !state.grounded, rise: { dy, jumped } };
}

/** An einem Baum gleitet man seitlich vorbei: der Schritt läuft am Stamm entlang. */
function slipPast(map: MapSpec, f: Figure, nx: number, nz: number, free: (x: number, z: number) => boolean): boolean {
  const tree = treeAt(map, nx, nz, T.FIGURE_RADIUS);
  if (!tree) return false;
  const step = Math.hypot(nx - f.x, nz - f.z);
  const d = Math.hypot(f.x - tree.x, f.z - tree.z) || 1;
  const [ox, oz] = [(f.x - tree.x) / d, (f.z - tree.z) / d];
  // Die Seite, die zur Laufrichtung passt; genau auf den Stamm zu immer dieselbe.
  const side = (nz - f.z) * ox - (nx - f.x) * oz >= 0 ? 1 : -1;
  for (const k of [side, -side]) {
    const x = f.x + (-oz * k + ox * 0.05) * step;
    const z = f.z + (ox * k + oz * 0.05) * step;
    if (free(x, z)) {
      [f.x, f.z] = [x, z];
      return true;
    }
  }
  return false;
}

/** Am Steilhang hält sich niemand: Die Figur rutscht hangabwärts, bis es flacher wird. */
function slide(s: MoveWorld, f: Figure): void {
  if (isFlat(s.map) || f.springT > 1e-9 || f.motion?.air || onSolid(s, f)) return;
  const g = slopeAt(s.map, f.x, f.z);
  if (g.steep <= T.MAX_SLOPE) return;
  const step = (T.SLIDE_SPEED * T.DT) / g.steep;
  const nx = f.x - g.gx * step;
  const nz = f.z - g.gz * step;
  if (!solidFor(s, f, nx, nz)) [f.x, f.z] = [nx, nz];
}

/** Nur die Bewegung eines Schritts für eine Figur am Boden, wie in `stepRound`: Zeiten, Laufen, Springen, Rutschen, Höhe. */
export function moveStep(s: MoveWorld, f: Figure, input: FigureInput): void {
  const down = (v: number): number => (v > 1e-9 ? v - T.DT : 0);
  const base = f.y - hopHeight(f.springT);
  f.slowT = down(f.slowT);
  f.springT = down(f.springT);
  f.dazeT = down(f.dazeT);
  const hopping = f.springT > 1e-9;
  const { rise } = move(s, f, input);
  settle(s, f, hopping, base, rise);
}

/**
 * Nach dem Laufen: am Steilhang rutschen und auf den Boden, das Bauteil darunter, in den Sprung oder freien Fall stellen (`base` = Höhe
 * des Absprungs mit der Sprungfeder). Von Kanten fällt man ohne Schaden, unter Decken endet der Sprung.
 */
function settle(s: MoveWorld, f: Figure, hopping: boolean, base: number, rise: Rise = { dy: 0, jumped: false }): void {
  if (rise.held) return;
  keepInZone(s, f);
  slide(s, f);
  const hop = hopHeight(f.springT);
  if (hopping || hop > 0) {
    const floor = floorUnder(s, f.x, f.z, f.y);
    const under = floorUnder(s, f.x, f.z, base);
    const from = under >= base - 1 ? under : base - T.FALL_SPEED * T.DT;
    f.y = Math.max(from, Math.min(Math.max(floor, from + hop), ceilingAt(s.map, f.x, f.z, from) - T.BODY_HEIGHT));
    delete f.motion;
  } else {
    fall(s, f, rise);
    bounce(s, f);
  }
  if (hopping && f.springT <= 1e-9) unstick(s, f);
  else if (hop <= 0) {
    const free = easeOut(s.map, f.x, f.z, f.y, 0.15);
    if (free) {
      // Klemmt sie zwischen zwei Bauteilen (Wand und Tisch), schöbe das eine sie jeden Schritt ins andere zurück.
      const back = T.modeTune(s.mode).unjam && solidFor(s, f, free.x, free.z) ? easeOut(s.map, free.x, free.z, f.y, 0.15) : null;
      if (back && dist2(back, f) < 1e-4) unstick(s, f);
      else [f.x, f.z] = [free.x, free.z];
    }
    // Am Hang gerät man von oben auf einen Holzstapel und dahinter in ihn hinein; dann säße man fest.
    else if (solidFor(s, f, f.x, f.z)) unstick(s, f);
  }
}

/** Wer auf eine Sprungfeder tritt oder darauf landet, fliegt hinauf; nur Menschen, Bots laufen darüber hinweg. */
function bounce(s: MoveWorld, f: Figure): void {
  if (!f.by || f.state !== 'up' || (f.motion?.air && f.motion.vy > 0)) return;
  const vy = springUnder(s.map, f.x, f.y, f.z);
  if (vy <= 0) return;
  // `cut`: Ohne gedrückte Sprungtaste soll der Abwurf nicht gekappt werden.
  f.motion = { vx: f.motion?.vx ?? 0, vy, vz: f.motion?.vz ?? 0, air: true, cut: true };
}

/** Senkrecht: stehen bleiben (auch Stufen hinauf und kleine Kanten hinab) oder mit Schwung springen und fallen. */
function fall(s: MoveWorld, f: Figure, rise: Rise): void {
  const floor = floorUnder(s, f.x, f.z, f.y);
  // Nie das alte Objekt ändern: Kopien der Figur (Vorhersage) dürfen es teilen.
  if (f.motion) f.motion = { ...f.motion };
  const m = f.motion;
  if (!rise.jumped && !m?.air && f.y - floor <= T.STEP_HEIGHT + 0.1) {
    f.y = floor;
    if (m) {
      m.vy = 0;
      if (Math.hypot(m.vx, m.vz) < 0.05 && !m.buffer && !m.k) delete f.motion;
    }
    return;
  }
  const state = (f.motion ??= { vx: 0, vy: 0, vz: 0 });
  state.air = true;
  const ceiling = ceilingAt(s.map, f.x, f.z, f.y);
  let y = f.y + (rise.dy || -T.FALL_SPEED * T.DT);
  if (y + T.BODY_HEIGHT > ceiling && y > f.y) {
    y = Math.max(f.y, ceiling - T.BODY_HEIGHT);
    state.vy = 0;
  }
  if (y <= floor && state.vy <= 0) {
    y = floor;
    delete state.air;
    delete state.coyote;
    delete state.cut;
    state.vy = 0;
    // Am Boden ist der Gleitschirm zu.
    if (state.k?.glide) {
      const { glide: _glide, ...k } = state.k;
      state.k = k;
      if (f.pose === 'chute') delete f.pose;
    }
  }
  // In den Hang hinein geht es nie.
  f.y = Math.max(y, heightAt(s.map, f.x, f.z));
}

function redeem(s: RoundState, f: Figure): void {
  if (f.caps.length === 0 || s.storm.step >= T.modeTune(s.mode).returnSteps) return;
  const fire = s.map.campfires.find((c) => dist2(c, f) <= T.REDEEM_REACH ** 2);
  if (!fire) return;
  f.redeemT += T.DT;
  if (f.redeemT < T.REDEEM_SECONDS) return;
  f.redeemT = 0;
  const back = s.figures[f.caps.shift()!]!;
  if (back.state !== 'out') return;
  back.warmth = T.RETURN_WARMTH;
  back.balls = T.START_BALLS;
  back.coldT = 0;
  back.slowT = 0;
  startGlide(s, back, fire, fire, T.RETURN_HEIGHT);
  s.stats.returns += 1;
}

/** Zeichen und feste Sätze: auch ausgeschiedene Mitglieder („Eule“) dürfen zeigen, mit derselben Ratenbegrenzung. */
function signal(s: RoundState, f: Figure, input: FigureInput): void {
  if (input.ping && f.pingT <= 0 && finite(input.ping.x) && finite(input.ping.z) && PING_KINDS.includes(input.ping.kind)) {
    const { x, z, kind } = input.ping;
    f.pingT = T.PING_COOLDOWN;
    s.pings = s.pings.filter((p) => p.by !== f.id);
    s.pings.push({ squad: f.squad, by: f.id, x, z, kind, t: T.PING_SECONDS });
  }
  const phrase = input.say;
  if (phrase !== undefined && f.pingT <= 0 && Number.isInteger(phrase) && phrase >= 0 && phrase < PHRASES.length) {
    f.pingT = T.PING_COOLDOWN;
    s.says = s.says.filter((p) => p.by !== f.id);
    s.says.push({ squad: f.squad, by: f.id, phrase, t: T.PING_SECONDS / 2 });
  }
}

/** Was der Mitfahrer auf dem Schlitten benutzen kann; alles andere braucht festen Boden unter den Füßen. */
const RIDE_ITEMS: ReadonlySet<string> = new Set<ItemType>(['sling', 'arm', 'balloon', 'ice', 'slush', 'powder', 'cocoa', 'soup', 'bottle', 'umbrella']);

/** Alle Schlitten einen Schritt weiter: fahren, sanft anstoßen, bei einem Rempler herunterfallen. */
function sledStep(s: RoundState, inputs: Inputs): void {
  for (const sled of s.sleds) {
    const driver = s.figures[driverOf(sled)];
    const move = driver ? inputs[driver.id]?.move : undefined;
    if (!move && sled.v <= 0) continue;
    const [ox, oz] = [sled.x, sled.z];
    const [oy, was] = [sled.y, { x: ox, z: oz }];
    const bump = driveStep(s, sled, move, driver !== undefined);
    // Figuren und andere Schlitten werden nie überfahren: vorher bleibt der Schlitten stehen und schiebt nur sanft.
    const ahead = <P extends { x: number; y: number; z: number }>(o: P): boolean => Math.abs(o.y - sled.y) < 1.5 && dist2(o, sled) < T.SLED_GAP ** 2 && dist2(o, sled) < dist2(o, was);
    const near = s.figures.filter((o) => (o.state === 'up' || o.state === 'snowed') && o.sled !== sled.id && ahead(o));
    if (near.length > 0 || s.sleds.some((o) => o !== sled && ahead(o))) {
      for (const o of near) {
        if (o.sled >= 0 || o.state !== 'up') continue;
        const d = Math.sqrt(dist2(o, sled)) || 1;
        const [x, z] = [o.x + ((o.x - sled.x) / d) * 0.1, o.z + ((o.z - sled.z) / d) * 0.1];
        if (!solidFor(s, o, x, z)) [o.x, o.z] = [x, z];
      }
      [sled.x, sled.y, sled.z] = [ox, oy, oz];
      sled.v = Math.min(sled.v, 1);
    }
    if (bump >= T.SLED_BUMP) for (const id of [...sled.riders]) tumble(s, sled, s.figures[id]!);
    for (const id of sled.riders) seatRider(sled, s.figures[id]!);
  }
}

function act(s: RoundState, f: Figure, input: FigureInput): Rise | undefined {
  if (finite(input.look)) f.yaw = input.look + 0; // ohne -0: die Übergabe (JSON) kennt nur 0
  signal(s, f, input);
  if (f.state === 'snowed') return move(s, f, input).rise;
  if (f.state !== 'up') return undefined;
  let riding = sledOf(s.sleds, f);
  if (input.ride) {
    if (riding) dismount(s, riding, f);
    else {
      const sled = sledInReach(s.map, s.sleds, f, (id) => (s.figures[id] && allied(s, s.figures[id].squad, f.squad) ? f.squad : undefined));
      if (sled) mount(sled, f);
    }
    riding = sledOf(s.sleds, f);
  }
  // Wer lenkt, hat die Hände voll; gefahren wird in `sledStep`.
  if (riding && isDriver(riding, f.id)) {
    f.using = null;
    f.packT = f.redeemT = 0;
    f.shield = -1;
    return undefined;
  }
  // Ein Sprung auf dem Schlitten verfällt, statt beim Absteigen nachzukommen.
  if (riding && input.hop !== undefined) f.hop = input.hop;
  if (riding) input = { ...input, move: undefined, hop: undefined, dive: undefined, duck: false, swap: false, thaw: false, use: input.use !== undefined && RIDE_ITEMS.has(f.bar[input.use]?.type ?? '') ? input.use : undefined };
  if (input.drop !== undefined && !climbing(f)) putDown(s, f, input.drop);
  if (input.use !== undefined && !climbing(f)) useSlot(s, f, input.use);
  if (input.catch && !climbing(f) && f.catchCooldown <= 0 && f.shield < 0) {
    f.catchT = T.CATCH_WINDOW;
    f.catchCooldown = T.CATCH_COOLDOWN;
    f.using = null;
  }
  const { moved, rise } = riding ? { moved: false, rise: undefined } : move(s, f, input);
  if (input.throw) throwBall(s, f, input.throw);
  // Wer auf dem Schlitten sitzt, sammelt nicht ein.
  if (!riding && !climbing(f)) {
    if (input.swap) swap(s, f);
    pickup(s, f);
  }

  if (moved) {
    f.using = null;
    f.redeemT = 0;
  }
  if (f.using) {
    const slot = f.bar[f.using.slot];
    const warm = slot && slot.type in WARM_ITEMS ? WARM_ITEMS[slot.type as keyof typeof WARM_ITEMS] : null;
    if (!slot || !warm) f.using = null;
    else if ((f.using.t += T.DT) >= warm.rest - 1e-9) {
      f.warmth = Math.min(T.MAX_WARMTH, f.warmth + warm.warmth);
      slot.count -= 1;
      if (slot.count <= 0) clearSlot(f, f.using.slot);
      f.using = null;
    }
  }

  // Schneeballvorrat: Am Haufen füllt sich der Beutel von selbst, anderswo gibt es nichts zu formen.
  const pile = s.mode === 'vorrat';
  if (pile ? f.balls < VORRAT_BALLS && !input.throw && atPile(f) && Math.abs(f.y - heightAt(s.map, f.x, f.z)) < 1 : input.pack && s.mode !== 'voelkerball' && !moved && !input.throw && f.balls < T.BAG_MAX && !f.using) {
    f.packT += T.DT;
    if (f.packT >= (pile ? VORRAT_FILL_SECONDS : T.packSeconds(s.mode)) - 1e-9) {
      f.packT = 0;
      f.balls += 1;
    }
  } else f.packT = 0;

  if (input.thaw && mayThaw(s.mode) && !moved && !f.using) {
    const mate = s.figures
      .filter((o) => allied(s, o.squad, f.squad) && o.state === 'snowed' && dist2(o, f) <= T.THAW_REACH ** 2 && Math.abs(o.y - f.y) < 1.5)
      .sort((a, b) => dist2(a, f) - dist2(b, f) || a.id - b.id)[0];
    if (mate) {
      if (!mate.thaw) mate.thaw = { by: f.id, t: 0 };
    } else redeem(s, f);
  } else f.redeemT = 0;
  return rise;
}

/** Auftauen läuft nur, solange die helfende Figur ununterbrochen dabei ist. */
function thawStep(s: RoundState, f: Figure, inputs: Inputs): void {
  const thaw = f.thaw;
  if (!thaw) return;
  const helper = s.figures[thaw.by]!;
  const input = inputs[helper.id];
  const moving = !!input?.move && Math.hypot(input.move.x, input.move.z) >= 0.05;
  if (helper.state !== 'up' || helper.sled >= 0 || !input?.thaw || moving || dist2(helper, f) > T.THAW_REACH ** 2 || Math.abs(helper.y - f.y) > 1.6) {
    f.thaw = null;
    return;
  }
  thaw.t += T.DT;
  if (thaw.t >= T.THAW_SECONDS - 1e-9) {
    f.state = 'up';
    f.warmth = T.THAW_WARMTH;
    f.thaw = null;
    f.coldT = 0;
    helper.thawed += 1;
  }
}

/* ---------- Sturm, Abwürfe ---------- */

function stormStep(s: RoundState): void {
  const st = s.storm;
  if (st.stage === 'done') return;
  const steps = T.modeTune(s.mode).storm;
  st.t -= T.DT;
  if (st.stage === 'shrink') {
    const k = 1 - Math.max(0, st.t) / (steps[st.step]!.shrink * st.k);
    st.x = st.from.x + (st.next.x - st.from.x) * k;
    st.z = st.from.z + (st.next.z - st.from.z) * k;
    st.r = st.from.r + (st.next.r - st.from.r) * k;
  }
  if (st.t > 1e-9) return;
  if (st.stage === 'wait') {
    st.stage = 'shrink';
    st.t = steps[st.step]!.shrink * st.k;
    st.from = { x: st.x, z: st.z, r: st.r };
    return;
  }
  [st.x, st.z, st.r] = [st.next.x, st.next.z, st.next.r];
  st.step += 1;
  if (st.step >= steps.length) {
    st.stage = 'done';
    st.t = 0;
    return;
  }
  st.stage = 'wait';
  st.t = steps[st.step]!.wait * st.k;
  st.next = withRng(s, (rng) => nextCircle(rng, s.map, s.area, st, steps[st.step]!));
}

function dropStep(s: RoundState): void {
  for (const d of s.drops) {
    if (d.state === 'planned' && s.phaseT >= d.at) {
      const p = withRng(s, (rng) => freePoint(rng, s.map, s.area, s.storm.next.x, s.storm.next.z, s.storm.next.r));
      Object.assign(d, { x: p.x, z: p.z, state: 'falling', t: T.DROP_FALL_SECONDS });
    } else if (d.state === 'falling' && (d.t -= T.DT) <= 0) {
      d.state = 'landed';
      d.t = 0;
      withRng(s, (rng) => {
        for (let i = 0; i < T.DROP_ITEMS; i += 1) {
          const a = (i / T.DROP_ITEMS) * Math.PI * 2;
          // Neben dem Korb; steht dort etwas, liegt der Fund genau am Landepunkt.
          const beside = { x: d.x + Math.cos(a), z: d.z + Math.sin(a) };
          const p = lootable(s.map, beside.x, beside.z) ? beside : d;
          s.items.push(randomItem(rng, rng.chance(0.4) ? 4 : 3, s.nextId++, p.x, p.z));
        }
      });
    }
  }
}

/* ---------- Ein Schritt ---------- */

function timers(f: Figure): void {
  const down = (v: number): number => (v > 1e-9 ? v - T.DT : 0);
  f.cooldown = down(f.cooldown);
  f.catchT = down(f.catchT);
  f.catchCooldown = down(f.catchCooldown);
  f.slowT = down(f.slowT);
  f.springT = down(f.springT);
  f.pingT = down(f.pingT);
  f.gliderT = down(f.gliderT);
  f.dazeT = down(f.dazeT);
}

export function stepRound(s: RoundState, inputs: Inputs = {}): void {
  if (s.phase === 'over') return;
  s.tick += 1;
  s.phaseT += T.DT;
  if (s.phase === 'lobby') {
    if (s.phaseT >= T.LOBBY_SECONDS) {
      s.phase = isKessel(s.mode) ? 'play' : 'flight';
      s.phaseT = 0;
    }
    return;
  }

  if (s.freeze && s.freeze.pause > 0) {
    frostPause(s, (x, z) => heightAt(s.map, x, z));
    return;
  }

  if (s.phase === 'flight') {
    const k = Math.min(1, s.phaseT / T.modeTune(s.mode).flight);
    s.ship.x = s.ship.fx + (s.ship.tx - s.ship.fx) * k;
    s.ship.z = s.ship.fz + (s.ship.tz - s.ship.fz) * k;
    const end = k >= 1;
    const over = inArea(s.area, s.ship);
    const above = s.ship.y - heightAt(s.map, s.ship.x, s.ship.z);
    for (const f of s.figures) {
      if (f.state !== 'ship') continue;
      f.x = s.ship.x;
      f.z = s.ship.z;
      f.y = s.ship.y;
      const jump = inputs[f.id]?.jump;
      if (jump && over) startGlide(s, f, s.ship, jump, above);
      else if (end) startGlide(s, f, s.ship, s.ship, above);
    }
    if (end) {
      s.phase = 'play';
      s.phaseT = 0;
    }
  } else {
    stormStep(s);
    dropStep(s);
  }

  // Die Reihenfolge rückt je Schritt weiter, damit beim Aufheben niemand immer zuerst dran ist.
  const n = s.figures.length;
  for (let i = 0; i < n; i += 1) {
    const f = s.figures[(i + s.tick) % n]!;
    if (f.state === 'ship') {
      // An Bord darf sich das Squad schon absprechen (Zeichen und feste Sätze).
      f.pingT = Math.max(0, f.pingT - T.DT);
      signal(s, f, inputs[f.id] ?? {});
      continue;
    }
    if (f.state === 'out') {
      f.pingT = Math.max(0, f.pingT - T.DT);
      const input = inputs[f.id];
      if (input && squadAlive(s, f.squad)) signal(s, f, input);
      continue;
    }
    const base = f.y - hopHeight(f.springT);
    timers(f);
    if (f.state === 'gliding') {
      const target = inputs[f.id]?.jump;
      if (target) steer(s, f, target);
      signal(s, f, inputs[f.id] ?? {});
      glide(s, f);
    }
    // Auch ohne Eingabe läuft Begonnenes weiter (Aufwärmen), Gehaltenes (Formen, Einlösen) endet.
    else {
      const hopping = f.springT > 1e-9;
      const rise = act(s, f, inputs[f.id] ?? {});
      // Der Gleitschirm kann die Figur gerade in die Luft gebracht haben.
      if (f.glide || f.sled >= 0) {
        delete f.motion;
        delete f.duck;
        delete f.pose;
        continue;
      }
      settle(s, f, hopping, base, rise);
    }
  }

  sledStep(s, inputs);

  let alive = 0;
  for (let i = 0; i < s.balls.length; i += 1) {
    const ball = s.balls[i]!;
    if (flyBall(s, ball)) s.balls[alive++] = ball;
  }
  s.balls.length = alive;

  const { storm } = T.modeTune(s.mode);
  const step = storm[Math.min(s.storm.step, storm.length - 1)]!;
  for (const f of s.figures) {
    const cold = s.phase === 'play' && !isKessel(s.mode) && (f.state === 'up' || f.state === 'snowed') && outsideZone(s, f);
    if (f.state === 'up') {
      if (!cold) f.coldT = 0;
      else if ((f.coldT += T.DT) >= step.cold) {
        f.coldT = 0;
        chill(s, f);
      }
    } else if (f.state === 'snowed' && mayThaw(s.mode)) {
      thawStep(s, f, inputs);
      // Bei „Einfrieren und Auftauen“ läuft keine Frist: Eingeschneite warten auf Hilfe.
      if (f.state === 'snowed' && !f.thaw && s.mode !== 'frost') {
        f.snowT -= T.DT * (cold ? T.STORM_SNOWED_FACTOR : 1);
        if (f.snowT <= 0) eliminate(s, f, cold ? 'storm' : 'snow');
      }
    }
  }

  for (const c of s.clouds) c.t -= T.DT;
  if (s.clouds.some((c) => c.t <= 0)) s.clouds = s.clouds.filter((c) => c.t > 0);
  for (const p of s.pings) p.t -= T.DT;
  if (s.pings.some((p) => p.t <= 0)) s.pings = s.pings.filter((p) => p.t > 0);
  for (const p of s.says) p.t -= T.DT;
  if (s.says.some((p) => p.t <= 0)) s.says = s.says.filter((p) => p.t > 0);
  for (const b of s.bells) b.t -= T.DT;
  if (s.bells.some((b) => b.t <= 0)) s.bells = s.bells.filter((b) => b.t > 0);

  if (isSeries(s.mode)) frostStep(s);
  else if (isKessel(s.mode)) arenaStep(s, (x, z) => heightAt(s.map, x, z));
  else settleSquads(s, s.phase === 'play');
}

/** Ergebnis: Platz je Squad und je Figur nur die eigenen Werte. */
export interface RoundResult {
  /** Sieger-Squad; `null`, wenn das Team gegen die Bots verloren hat. */
  winner: number | null;
  /** Gemeinsam gegen Bots: Hat das Team es geschafft? */
  team?: { won: boolean; hits: number; thawed: number };
  squads: { id: number; place: number }[];
  figures: { id: number; squad: number; hits: number; thawed: number; score?: number }[];
}

/** Summe der Treffer und Hilfen des Teams (gemeinsam gegen Bots); niemand wird einzeln verglichen. */
export function teamSum(s: RoundState): { hits: number; thawed: number } {
  const team = s.figures.filter((f) => f.squad < s.allies);
  return { hits: team.reduce((n, f) => n + f.hits, 0), thawed: team.reduce((n, f) => n + f.thawed, 0) };
}

export function roundResult(s: RoundState): RoundResult | null {
  if (s.phase !== 'over' || (s.winner === null && s.allies === 0)) return null;
  return {
    winner: s.winner,
    ...(s.allies > 0 ? { team: { won: s.winner !== null, ...teamSum(s) } } : {}),
    squads: s.squads.map((q) => ({ id: q.id, place: q.place })),
    figures: s.figures.map((f) => ({ id: f.id, squad: f.squad, hits: f.hits, thawed: f.thawed, ...(f.score === undefined ? {} : { score: f.score }) })),
  };
}
