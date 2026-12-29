import { arenaView, guarded, type ArenaView } from './arena';
import { allied, eyeOf, isWarm, teamSum } from './sim';
import { heightAt, sightLine, type Area, type Box, type MapSpec } from './map';
import { isKessel } from './modi';
import * as T from './tuning';
import type { Ball, Cloud, Drop, Figure, FigureState, GroundItem, Phase, Ping, RoundState, Say, Sled, Storm, Vec2, Pose } from './types';

/*
 * Sicht eines Squads: eigene Mitglieder ganz, Fremde nur in Sichtweite und ohne Deckung dazwischen, Gegenstände in der
 * Nähe, Sturm, Abwürfe und Luftschiff immer. Gemeinsam gegen Bots dazu die Verbündeten überall. Kein Zufallszustand, kein Startwert, keine fremden Vorräte.
 */

/** 0 = nichts, 1 = hilft, 2 = formt Schneebälle, 3 = nach der Rückkehr noch geschützt (Arena). */
export type Busy = 0 | 1 | 2 | 3;

/** Was tut die Figur gerade mit den Händen? `helping` = Nummern der Figuren, die jemanden auftauen. */
export const busyOf = (f: Figure, helping: ReadonlySet<number>): Busy => (guarded(f) ? 3 : helping.has(f.id) || f.redeemT > 0 ? 1 : f.packT > 0 ? 2 : 0);
export const helpersOf = (figures: readonly Pick<Figure, 'thaw'>[]): Set<number> => new Set(figures.flatMap((f) => (f.thaw ? [f.thaw.by] : [])));

export interface Stranger {
  id: number;
  squad: number;
  state: FigureState;
  x: number;
  y: number;
  z: number;
  yaw: number;
  umbrella: boolean;
  duck?: boolean;
  pose?: Pose;
  /** Sichtbare Handlung: hilft (auftauen, einlösen) oder formt Schneebälle. */
  busy: Busy;
}

/** Verbündete Figur aus einem anderen Squad des Teams (gemeinsam gegen Bots); immer zu sehen, aber ohne Vorräte. */
export interface Friend extends Stranger {
  /** Kennung des Menschen oder leer (Bot). */
  by: string;
  warmth: number;
  snowT: number;
  thaw: Figure['thaw'];
}

export type SeenBall = Pick<Ball, 'id' | 'kind' | 'x' | 'y' | 'z' | 'vx' | 'vy' | 'vz'> & { own: boolean };

export interface SquadView {
  squad: number;
  squadSize: number;
  mode: T.ModeId;
  /** Gemeinsam gegen Bots: Die ersten so vielen Squads sind ein Team. Sonst 0. */
  allies: number;
  map: MapSpec;
  area: Area;
  tick: number;
  phase: Phase;
  phaseT: number;
  ship: RoundState['ship'];
  storm: Storm;
  drops: Drop[];
  own: Figure[];
  /** Verbündete aus anderen Squads, auch ausgeschiedene. */
  friends: Friend[];
  /** Teamsumme, nur gemeinsam gegen Bots. */
  team: { hits: number; thawed: number } | null;
  others: Stranger[];
  /**
   * Fremde hinter einem Baum, Gegenstand oder Geländerücken: Nur das Bild zeigt sie (die Deckung verdeckt, was sie verdeckt), damit
   * niemand verschwindet. Karte, Markierungen und Bots kennen nur `others`, also wen sie wirklich sehen.
   */
  veiled: Stranger[];
  items: GroundItem[];
  balls: SeenBall[];
  /** Schlitten im Umkreis und alle, auf denen eine sichtbare Figur sitzt; `riders` nennt nur sichtbare. */
  sleds: Sled[];
  walls: Box[];
  clouds: Cloud[];
  pings: Ping[];
  says: Say[];
  /** Geräuschmarken in Hörweite; `own` = vom eigenen Squad. */
  bells: { x: number; z: number; own: boolean }[];
  /** Eigene Platzierung, 0 = noch dabei. */
  place: number;
  squadCount: number;
  /** Squads, die noch dabei sind; gemeinsam gegen Bots nur die Bot-Squads. */
  squadsLeft: number;
  winner: number | null;
  /** Restzeit und Punktestand, nur in den Spielarten im Schneekessel. */
  arena?: ArenaView;
}

/** Sieht eines der Augen den Punkt? Kästen, Geländerücken und Pulverwolken versperren die Sicht; `y` ist die Höhe des Punkts. `'clouds'` zählt nur die Wolken. */
function visible(s: RoundState, eyes: readonly Figure[], x: number, z: number, range: number, cover: boolean | 'clouds', y?: number): boolean {
  return eyes.some((e) => {
    if ((e.x - x) ** 2 + (e.z - z) ** 2 > range * range) return false;
    if (!cover) return true;
    return !s.clouds.some((c) => cloudBetween(s.map, c, e.x, e.y + eyeOf(e), e.z, x, y ?? heightAt(s.map, x, z) + T.EYE_HEIGHT, z)) && (cover === 'clouds' || sightLine(s.map, s.walls, e.x, e.z, x, z, eyeOf(e), e.y + eyeOf(e), y));
  });
}

/** Liegt die Wolke auf der Sichtlinie? Sie reicht vom Boden, auf dem sie liegt, `CLOUD_RADIUS` hinauf und ein Stück hinunter. */
function cloudBetween(map: MapSpec, c: Cloud, ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz;
  const k = len2 > 0 ? Math.max(0, Math.min(1, ((c.x - ax) * dx + (c.z - az) * dz) / len2)) : 0;
  if ((ax + dx * k - c.x) ** 2 + (az + dz * k - c.z) ** 2 > T.CLOUD_RADIUS ** 2) return false;
  const up = ay + (by - ay) * k - (c.y ?? heightAt(map, c.x, c.z));
  return up > -T.CLOUD_BELOW && up < T.CLOUD_RADIUS + 1.5;
}

/** Kopie, damit niemand über die Sicht den Spielstand ändert. */
const copyFigure = (f: Figure): Figure => ({
  ...f,
  bar: f.bar.map((slot) => (slot ? { ...slot } : null)),
  using: f.using ? { ...f.using } : null,
  thaw: f.thaw ? { ...f.thaw } : null,
  glide: f.glide ? { ...f.glide } : null,
  ...(f.motion ? { motion: { ...f.motion } } : {}),
  caps: [...f.caps],
});

export function viewFor(s: RoundState, squad: number): SquadView {
  const own = s.figures.filter((f) => f.squad === squad);
  const eyes = own.filter((f) => f.state !== 'ship' && (isWarm(f) || f.state === 'snowed'));
  const others: Stranger[] = [];
  const veiled: Stranger[] = [];
  const friends: Friend[] = [];
  const helping = helpersOf(s.figures);
  for (const f of s.figures) {
    if (f.squad === squad) continue;
    if (allied(s, f.squad, squad)) {
      friends.push({ id: f.id, squad: f.squad, state: f.state, x: f.x, y: f.y, z: f.z, yaw: f.yaw, umbrella: f.shield >= 0, ...(f.duck ? { duck: true } : {}), ...(f.pose ? { pose: f.pose } : {}), busy: busyOf(f, helping), by: f.by, warmth: f.warmth, snowT: f.snowT, thaw: f.thaw ? { ...f.thaw } : null });
      continue;
    }
    if (f.state === 'out' || f.state === 'ship') continue;
    const seenNow = visible(s, eyes, f.x, f.z, T.SIGHT_RANGE, true, f.y + eyeOf(f));
    if (!seenNow && !visible(s, eyes, f.x, f.z, T.VEIL_RANGE, 'clouds', f.y + eyeOf(f))) continue;
    (seenNow ? others : veiled).push({ id: f.id, squad: f.squad, state: f.state, x: f.x, y: f.y, z: f.z, yaw: f.yaw, umbrella: f.shield >= 0, ...(f.duck ? { duck: true } : {}), ...(f.pose ? { pose: f.pose } : {}), busy: busyOf(f, helping) });
  }
  const items = s.items.filter((i) => {
    if (i.type === 'cap') return allied(s, s.figures[i.owner!]!.squad, squad);
    return visible(s, eyes, i.x, i.z, T.ITEM_SIGHT, false);
  });
  const balls: SeenBall[] = [];
  for (const b of s.balls) {
    const own = allied(s, b.squad, squad);
    if (!own && !visible(s, eyes, b.x, b.z, T.SIGHT_RANGE, true, b.y)) continue;
    balls.push({ id: b.id, kind: b.kind, x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, own });
  }
  const seen = new Set([...own.filter((f) => f.state !== 'out').map((f) => f.id), ...friends.filter((f) => f.state !== 'out').map((f) => f.id), ...others.map((o) => o.id), ...veiled.map((o) => o.id)]);
  const sleds = s.sleds.filter((d) => d.riders.some((id) => seen.has(id)) || visible(s, eyes, d.x, d.z, T.SLED_SIGHT, false)).map((d) => ({ ...d, riders: d.riders.map((id) => (seen.has(id) ? id : -1)) }));
  return {
    squad,
    squadSize: s.squadSize,
    mode: s.mode,
    allies: s.allies,
    // Die Karte ist unveränderlich und öffentlich, sie wird nicht mitkopiert.
    map: s.map,
    area: { ...s.area },
    tick: s.tick,
    phase: s.phase,
    phaseT: s.phaseT,
    ship: { ...s.ship },
    storm: { ...s.storm, from: { ...s.storm.from }, next: { ...s.storm.next } },
    drops: s.drops.filter((d) => d.state !== 'planned').map((d) => ({ ...d })),
    own: own.map(copyFigure),
    friends,
    team: squad < s.allies ? teamSum(s) : null,
    others,
    veiled,
    items: items.map((i) => ({ ...i })),
    balls,
    sleds,
    walls: s.walls.filter((w) => visible(s, eyes, w.x, w.z, T.SIGHT_RANGE, false)).map((w) => ({ ...w })),
    clouds: s.clouds.filter((c) => visible(s, eyes, c.x, c.z, T.SIGHT_RANGE, false)).map((c) => ({ ...c })),
    pings: s.pings.filter((p) => allied(s, p.squad, squad)).map((p) => ({ ...p })),
    says: s.says.filter((p) => p.squad === squad).map((p) => ({ ...p })),
    bells: s.bells.filter((b) => allied(s, b.squad, squad) || visible(s, eyes, b.x, b.z, T.BELL_HEAR, false)).map((b) => ({ x: b.x, z: b.z, own: allied(s, b.squad, squad) })),
    place: s.squads[squad]?.place ?? 0,
    squadCount: s.squads.length,
    squadsLeft: s.squads.filter((q) => q.place === 0 && q.id >= s.allies).length,
    winner: s.winner,
    ...(isKessel(s.mode) ? { arena: arenaView(s) } : {}),
  };
}
