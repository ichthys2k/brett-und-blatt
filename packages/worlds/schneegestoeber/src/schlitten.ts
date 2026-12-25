import { Rng } from '@brett-und-blatt/engine';
import { areaSize, blockedAt, clampTo, firstPart, floorAt, heightAt, inArea, isFlat, pathFactor, roofAt, slopeAt, slopeFactor, woodAt, zoneAt, type Area, type Box, type MapSpec } from './map';
import { nearPath } from './relief';
import * as T from './tuning';
import type { Figure, Sled, SledKind, SquadSize, Vec2 } from './types';

/*
 * Schlitten: Fahrphysik, Auf- und Absteigen und die Verteilung auf der Karte. Rein und deterministisch. Ein Schlitten steht immer auf
 * dem Gelände, nie auf Bauteilen; in Häuser fährt er nicht. `driveStep` braucht nur Karte und Wälle, damit auch ein Gast seine
 * eigene Fahrt vorausrechnen kann (`predict.ts`).
 */

interface SledWorld {
  map: MapSpec;
  walls: readonly Box[];
}

export interface SledDef {
  name: string;
  seats: 1 | 2;
  /** Größte Drehung je Sekunde (Bogenmaß) im Stand. */
  turn: number;
  top: number;
}
export const SLED_KINDS: readonly SledKind[] = ['rodel', 'hoerner'];
export const SLEDS: Readonly<Record<SledKind, SledDef>> = {
  rodel: { name: 'Rodel', seats: 1, turn: 3, top: T.SLED_TOP },
  hoerner: { name: 'Hörnerschlitten', seats: 2, turn: 2, top: T.SLED_TOP },
};

const angle = (v: number): number => Math.atan2(Math.sin(v), Math.cos(v));
const dist = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.z - b.z);
export const headingOf = (yaw: number): Vec2 => ({ x: Math.sin(yaw), z: -Math.cos(yaw) });

export const driverOf = (sled: Sled): number => sled.riders[0] ?? -1;
export const isDriver = (sled: Sled | undefined, id: number): boolean => sled !== undefined && driverOf(sled) === id;
export const sledOf = (sleds: readonly Sled[], f: { sled: number }): Sled | undefined => (f.sled < 0 ? undefined : sleds.find((s) => s.id === f.sled));

/** Platz einer Person: allein in der Mitte, zu zweit lenkt die vordere. */
export function seatOf(sled: Sled, seat: number): Vec2 {
  const back = SLEDS[sled.kind].seats === 1 ? 0 : seat === 0 ? T.SLED_SEAT : -T.SLED_SEAT;
  const h = headingOf(sled.yaw);
  return { x: sled.x + h.x * back, z: sled.z + h.z * back };
}

/** Setzt alle Mitfahrenden auf ihren Platz. */
export function seatRider(sled: Sled, f: Figure): void {
  const seat = seatOf(sled, sled.riders.indexOf(f.id));
  [f.x, f.y, f.z] = [seat.x, sled.y, seat.z];
}

/* ---------- Fahren ---------- */

/** Tempo, das der Schlitten auf diesem Boden anstrebt; `up` ist die Steigung in Fahrtrichtung, `push` das Anschieben (0..1). */
export function sledPace(up: number, onPath: boolean, wood: number, push: number): number {
  const flat = (onPath ? T.SLED_FLAT_PATH : T.SLED_FLAT) * push;
  const v = up > 0 ? flat * Math.max(0, 1 - up / T.SLED_CLIMB) : flat - up * (onPath ? T.SLED_FALL_PATH : T.SLED_FALL);
  return Math.min(T.SLED_TOP, v) * (1 - T.SLED_WOOD * wood);
}

/** Kann der Schlitten mit der Mitte hier stehen? */
function open(s: SledWorld, sled: Sled, x: number, z: number, steep: number): boolean {
  // Um die Stufenhöhe tiefer geprüft: Ein Schlitten steigt über keine Kante.
  if (blockedAt(s.map, s.walls, x, z, T.SLED_RADIUS, true, heightAt(s.map, x, z) - T.STEP_HEIGHT)) return false;
  if (!isFlat(s.map)) {
    const there = slopeAt(s.map, x, z).steep;
    if (there > T.MAX_SLOPE && there > steep) return false;
  }
  return floorAt(s.map, x, z, sled.y) <= heightAt(s.map, x, z) + 0.05;
}

/** Liegt das Hindernis genau in der Fahrtrichtung, statt nur eine Seite zu streifen? */
function headOn(s: SledWorld, sled: Sled, h: Vec2): boolean {
  const y = sled.y - T.STEP_HEIGHT;
  return [0.4, 0.8, 1.2].some((k) => blockedAt(s.map, s.walls, sled.x + h.x * (T.SLED_NOSE + k), sled.z + h.z * (T.SLED_NOSE + k), 0.12, true, y));
}

/** Leichte Berührungen lenken um so viel (Bogenmaß) ab, statt zu stoppen. */
const GLANCE = [0, 0.25, -0.25, 0.5, -0.5] as const;

/**
 * Ein Schritt Fahrt. Der Lenker gibt eine Richtung auf der Karte vor: Der Schlitten dreht dorthin und wird angeschoben, nach hinten
 * bremst er. Ohne Lenker (`manned` falsch) rollt er aus. Gibt das Tempo zurück, mit dem er gegen etwas Festes gefahren ist, sonst 0.
 */
export function driveStep(s: SledWorld, sled: Sled, move: Vec2 | undefined, manned: boolean): number {
  const len = manned && move && Number.isFinite(move.x) && Number.isFinite(move.z) ? Math.min(1, Math.hypot(move.x, move.z)) : 0;
  if (len < 0.05 && sled.v <= 0) return 0;
  let push = 0;
  let brake = !manned;
  if (len >= 0.05) {
    const off = angle(Math.atan2(move!.x, -move!.z) - sled.yaw);
    if (Math.abs(off) > T.SLED_BRAKE_ANGLE && sled.v > 1) brake = true;
    else {
      const most = (SLEDS[sled.kind].turn / (1 + sled.v / T.SLED_TURN_FADE)) * T.DT;
      sled.yaw = angle(sled.yaw + Math.max(-most, Math.min(most, off)));
      // Quer zur Fahrt schiebt man nur wenig an, im Stand dreht man sich erst.
      push = len * Math.max(Math.abs(off) < 1.3 ? 0.35 : 0, Math.cos(off));
    }
  }
  const h = headingOf(sled.yaw);
  const g = slopeAt(s.map, sled.x, sled.z);
  const up = g.gx * h.x + g.gz * h.z;
  const wood = isFlat(s.map) ? 0 : woodAt(s.map, sled.x, sled.z, g.steep);
  const want = brake ? 0 : sledPace(up, pathFactor(s.map, sled.x, sled.z) > 1, wood, push);
  if (sled.v < want) sled.v = Math.min(want, sled.v + (T.SLED_GAIN + Math.max(0, -up) * 8) * T.DT);
  else sled.v = Math.max(want, sled.v - (brake ? T.SLED_BRAKE : T.SLED_DRAG + Math.max(0, up) * 14 + wood * 3) * T.DT);
  if (push === 0 && sled.v < 0.4) sled.v = 0;
  if (sled.v <= 0) return 0;

  const step = sled.v * T.DT;
  for (const turn of GLANCE) {
    // Schnell und mitten drauf: kein Abgleiten, das ist ein Rempler.
    if (turn !== 0 && sled.v >= T.SLED_BUMP && headOn(s, sled, h)) break;
    const d = headingOf(sled.yaw + turn);
    const [x, z] = [sled.x + d.x * step, sled.z + d.z * step];
    if (!open(s, sled, x, z, g.steep) || !open(s, sled, x + d.x * T.SLED_NOSE, z + d.z * T.SLED_NOSE, g.steep)) continue;
    [sled.x, sled.z] = [x, z];
    sled.y = heightAt(s.map, x, z);
    if (turn !== 0) {
      sled.yaw = angle(sled.yaw + turn * 0.5);
      sled.v *= 0.94;
    }
    return 0;
  }
  const speed = sled.v;
  sled.v = 0;
  return speed;
}

/** Ab diesem Tempo lohnt es sich nicht mehr zu schieben. */
const CRAWL = 1.2;

/** Lohnt die Fahrt entlang der Punkte? Gesparte Sekunden gegenüber dem Laufen und wie viele Punkte weit man dafür fährt. */
export function ridePlan(map: MapSpec, from: Vec2, points: readonly Vec2[]): { gain: number; count: number } {
  const best = { gain: 0, count: 0 };
  const start = points[0] ? zoneAt(map, points[0].x, points[0].z) : null;
  let [at, y, v, gain] = [from, heightAt(map, from.x, from.z), 0, 0];
  for (const [i, p] of points.entries()) {
    // Am Start darf noch ein Haus stehen, danach endet die Fahrt davor.
    const zone = zoneAt(map, p.x, p.z);
    if (zone && zone !== start) break;
    const d = Math.max(0.1, dist(at, p));
    const yp = heightAt(map, p.x, p.z);
    const up = (yp - y) / d;
    const mid = { x: (at.x + p.x) / 2, z: (at.z + p.z) / 2 };
    const onPath = pathFactor(map, mid.x, mid.z) > 1;
    const wood = isFlat(map) ? 0 : woodAt(map, mid.x, mid.z, slopeAt(map, mid.x, mid.z).steep);
    const pace = sledPace(up, onPath, wood, 1);
    if (pace < CRAWL && v < 5) break;
    // Anfahren oder Auslaufen, danach gleichmäßig weiter; im Wald geht es öfter um Bäume herum.
    const change = v < pace ? T.SLED_GAIN : T.SLED_DRAG + Math.max(0, up) * 14;
    const end = v < pace ? Math.min(pace, Math.sqrt(v * v + 2 * change * d)) : Math.max(pace, Math.sqrt(Math.max(1, v * v - 2 * change * d)));
    const rest = Math.max(0, d - Math.abs(end * end - v * v) / (2 * change));
    const time = Math.abs(end - v) / change + rest / Math.max(1, end);
    gain += d / (T.WALK_SPEED * slopeFactor(up) * (onPath ? T.PATH_FACTOR : 1)) - time * (1 + wood * 0.5);
    [at, y, v] = [p, yp, end];
    if (gain > best.gain) Object.assign(best, { gain, count: i + 1 });
  }
  return best;
}

/* ---------- Auf- und Absteigen ---------- */

/** Der nächste Schlitten in Reichweite mit einem Platz für diese Figur; besetzte nimmt nur das eigene Squad. */
export function sledInReach(map: MapSpec, sleds: readonly Sled[], f: Figure, squadOf: (id: number) => number | undefined): Sled | undefined {
  if (f.state !== 'up' || f.sled >= 0 || f.dazeT > 0 || f.springT > 0) return undefined;
  return sleds
    .filter((s) => s.v <= T.SLED_MOUNT_SPEED && Math.abs(s.y - f.y) < 1.2 && dist(s, f) <= T.SLED_REACH && s.riders.length < SLEDS[s.kind].seats && s.riders.every((id) => squadOf(id) === f.squad))
    .filter((s) => firstPart(map, f.x, f.y + 0.8, f.z, s.x, s.y + 0.8, s.z) === null)
    .sort((a, b) => dist(a, f) - dist(b, f) || a.id - b.id)[0];
}

export function mount(sled: Sled, f: Figure): void {
  sled.riders.push(f.id);
  f.sled = sled.id;
  f.using = null;
  f.packT = 0;
  f.redeemT = 0;
  f.catchT = 0;
  f.shield = -1;
  delete f.motion;
  delete f.duck;
  delete f.pose;
  seatRider(sled, f);
}

/** Setzt die Figur neben den Schlitten auf einen freien Platz; der Mitfahrer rückt zum Lenken nach vorn. */
export function dismount(s: SledWorld, sled: Sled, f: Figure): void {
  const side = sled.riders.indexOf(f.id) === 1 ? -1 : 1;
  sled.riders = sled.riders.filter((id) => id !== f.id);
  f.sled = -1;
  const h = headingOf(sled.yaw);
  const d = T.SLED_RADIUS + T.FIGURE_RADIUS + 0.25;
  const spots: Vec2[] = [[-h.z * side, h.x * side], [h.z * side, -h.x * side], [-h.x, -h.z], [h.x, h.z]].map(([x, z]) => ({ x: sled.x + x! * d, z: sled.z + z! * d }));
  const at = spots.find((p) => {
    const y = floorAt(s.map, p.x, p.z, sled.y);
    return !blockedAt(s.map, s.walls, p.x, p.z, T.FIGURE_RADIUS, true, y) && slopeAt(s.map, p.x, p.z).steep <= T.MAX_SLOPE && firstPart(s.map, sled.x, sled.y + 0.8, sled.z, p.x, y + 0.8, p.z) === null;
  }) ?? { x: sled.x, z: sled.z };
  [f.x, f.z] = [at.x, at.z];
  f.y = floorAt(s.map, at.x, at.z, sled.y);
}

/** Nach einem Rempler: absteigen und kurz benommen sein. Wärme kostet das nie. */
export function tumble(s: SledWorld, sled: Sled, f: Figure): void {
  dismount(s, sled, f);
  f.dazeT = T.DAZE_SECONDS;
}

/* ---------- Verteilung ---------- */

/** Steht hier ein Schlitten frei und fast eben? */
const parkable = (map: MapSpec, area: Area, x: number, z: number): boolean =>
  inArea(area, { x, z }, 20) && !blockedAt(map, [], x, z, T.SLED_RADIUS) && roofAt(map, x, z, T.SLED_RADIUS) === null && zoneAt(map, x, z) === null && slopeAt(map, x, z).steep < 0.3 && !map.campfires.some((c) => dist(c, { x, z }) < 4);

/** Schlitten einer Runde, allein aus Startwert, Karte und Ausschnitt: zuerst je Ort einer, dann entlang der Wege, möglichst oben. */
export function placeSleds(seed: string, map: MapSpec, area: Area, slots: number, squadSize: SquadSize): Sled[] {
  const rng = Rng.fromSeed(seed, 'schlitten');
  const count = Math.max(2, Math.round(slots * T.SLEDS_PER_SLOT));
  const out: Sled[] = [];
  const apart = areaSize(area) * 0.06;
  const put = (x: number, z: number): void => {
    const kind: SledKind = rng.next() < (squadSize === 1 ? 0.25 : 0.6) ? 'hoerner' : 'rodel';
    // Die Kufen zeigen bergab, auf ebenen Karten irgendwohin.
    const g = slopeAt(map, x, z);
    const yaw = g.steep > 0.02 ? Math.atan2(-g.gx, g.gz) : (rng.next() * 2 - 1) * Math.PI;
    out.push({ id: out.length, kind, x, y: heightAt(map, x, z), z, yaw, v: 0, riders: [] });
  };
  /** Bester von mehreren Versuchen: auf oder an einem Weg, sonst frei, und lieber hoch als tief. */
  const search = (near: (() => Vec2)): Vec2 | null => {
    let best: Vec2 | null = null;
    let most = -Infinity;
    for (let i = 0; i < 24; i += 1) {
      const p = near();
      const path = nearPath(map, p.x, p.z);
      const a = rng.next() * Math.PI * 2;
      const q = path ? { x: path.x + Math.cos(a) * 3, z: path.z + Math.sin(a) * 3 } : p;
      if (!parkable(map, area, q.x, q.z) || out.some((s) => dist(s, q) < apart)) continue;
      const score = heightAt(map, q.x, q.z) + (path || !map.paths ? 1000 : 0);
      if (score > most) [best, most] = [q, score];
    }
    return best;
  };
  const mixed = rng.shuffle(map.places.filter((p) => inArea(area, p)));
  const first = map.rules?.sleds;
  const places = first ? [...first.flatMap((id) => mixed.filter((p) => p.id === id)), ...mixed.filter((p) => !first.includes(p.id))] : mixed;
  for (const place of places) {
    if (out.length >= count) break;
    const spot = search(() => {
      const a = rng.next() * Math.PI * 2;
      const d = place.r * (0.4 + rng.next() * 0.9);
      return { x: place.x + Math.cos(a) * d, z: place.z + Math.sin(a) * d };
    });
    if (spot) put(spot.x, spot.z);
  }
  const paths = (map.paths ?? []).filter((p) => p.length >= 4);
  for (let tries = 0; out.length < count && tries < 60; tries += 1) {
    const spot = search(() => {
      const path = paths.length ? paths[rng.int(paths.length)]! : null;
      if (!path) return { x: area.x + (rng.next() - 0.5) * area.w, z: area.z + (rng.next() - 0.5) * area.d };
      const i = rng.int(path.length / 2) * 2;
      return clampTo(area, { x: path[i]!, z: path[i + 1]! }, 0);
    });
    if (spot) put(spot.x, spot.z);
  }
  return out;
}
