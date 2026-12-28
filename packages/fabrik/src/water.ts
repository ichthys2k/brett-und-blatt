/**
 * Wasser in Gräben und Rinnen. Es fließt aus einem Bach in jeden Graben daneben, der nicht höher liegt, und von dort nur noch
 * bergab, auf gleicher Höhe auch geradeaus. Gerechnet wird in ganzen Zahlen und ohne Zeit: Das Ergebnis hängt nur vom Bau, der
 * Höhe und den Bächen des Orts ab und wird nie gespeichert.
 *
 * Gräben gleicher Höhe, die sich berühren, sind ein Becken. Was in ein Becken fließt, teilt sich gleichmäßig auf alles auf, was
 * tiefer daran grenzt: tiefere Becken und oberschlächtige Räder. Ein Rad gibt sein Wasser unten weiter. Der Rest beim Teilen geht
 * an die vorderen Felder, am Ende eines Grabens versickert das Wasser. Es geht also nie mehr hinaus, als hineinkam.
 */
import { beyond, neighbour } from './grid';
import { canClimb, heightOf, levelOf } from './heights';
import type { BuildingNode, Site } from './site';
import { footprint } from './topology';
import { POND_DEPTH, POND_WATER } from './types';
import type { CellKey } from './types';

/** Bach, Becken oder oberschlächtiges Rad. */
interface Body {
  /** Kleinstes Feld. Ordnet unabhängig davon, was zuerst gebaut wurde. */
  key: CellKey;
  kind: 'stream' | 'pool' | 'wheel';
  /** Wasserspiegel. Beim Bach hat jedes Feld seinen eigenen. */
  height: number;
  cells: CellKey[];
  members: BuildingNode[];
  flow: number;
  /** Rad: Wasser mal Fallhöhe in Zentimetern. */
  work: number;
  /** Was tiefer liegt, mit der Höhe, von der das Wasser dorthin kommt. */
  out: Map<Body, number>;
}

type Link = (from: BuildingNode, to: BuildingNode, over: number) => void;

const carries = (b: BuildingNode): boolean => b.type.kind === 'channel' || b.type.kind === 'pond';
const isFallWheel = (b: BuildingNode): boolean => b.type.drive?.source === 'fall';

/** Becken, Räder und Bäche mit allen Verbindungen. `link` erfährt jede, `over` ist das überquerte Bahnfeld oder -1. */
function bodiesOf(site: Site, link: Link): { bodies: Body[]; at: Map<CellKey, Body> } {
  const bodies: Body[] = [];
  const at = new Map<CellKey, Body>();
  const add = (body: Body): void => {
    bodies.push(body);
    for (const cell of body.cells) at.set(cell, body);
  };
  const body = (kind: Body['kind'], height: number): Body => ({ key: Infinity, kind, height, cells: [], members: [], flow: 0, work: 0, out: new Map() });
  /** Wohin Wasser von `cell` auf Höhe `top` gelangen kann. Über eine Bahn hinweg nur, wenn sie nicht höher liegt. */
  const ways = (cell: CellKey, top: number): { near: CellKey; over: CellKey }[] => [0, 1, 2, 3].map((dir) => beyond(site, cell, dir))
    .filter(({ near, over }) => near >= 0 && (over < 0 || heightOf(site, over) <= top));

  for (const { cells, flow } of site.spec.streams ?? []) add({ ...body('stream', 0), cells: [...cells], flow });
  for (const b of site.buildings.values()) {
    if (at.has(b.at) || !(carries(b) || isFallWheel(b))) continue;
    const height = levelOf(site, b.at, b.type);
    const next = body(isFallWheel(b) ? 'wheel' : 'pool', height);
    const todo = [b];
    const seen = new Set(todo);
    for (const from of todo) {
      const cells = footprint(site, from.at, from.type)!;
      next.members.push(from);
      next.cells.push(...cells);
      next.key = Math.min(next.key, from.at);
      if (next.kind === 'wheel') break;
      for (const cell of cells) {
        for (const { near, over } of ways(cell, height)) {
          const to = site.buildings.get(site.owner[near]!);
          if (!to || to === from || !carries(to) || levelOf(site, to.at, to.type) !== height) continue;
          link(from, to, over);
          if (seen.has(to)) continue;
          seen.add(to);
          todo.push(to);
        }
      }
    }
    add(next);
  }
  for (const from of bodies) {
    /** Alles, was am selben Bach hängt, teilt sich sein Wasser und gehört damit zusammen. */
    let first = from.members[0];
    for (const cell of from.cells) {
      const top = from.kind === 'stream' ? heightOf(site, cell) : from.height;
      for (const { near, over } of ways(cell, top)) {
        const to = at.get(near);
        if (!to || to === from || to.kind === 'stream') continue;
        // Aus Bach und Rad fließt es auch auf gleicher Höhe weiter. Zwischen zwei Rädern liegt immer ein Graben.
        if (to.kind === 'wheel' ? from.kind === 'wheel' || to.height >= top : from.kind === 'pool' ? to.height >= top : to.height > top) continue;
        from.out.set(to, Math.max(top, from.out.get(to) ?? -Infinity));
        first ??= to.members[0]!;
        link(first, to.members[0]!, over);
      }
    }
  }
  return { bodies, at };
}

/** Ruft `link` für alles auf, was über Wasser zusammenhängt. */
export function walkWater(site: Site, link: Link): void {
  let wet = false;
  for (const b of site.buildings.values()) if (carries(b) || b.type.drive?.source === 'stream' || isFallWheel(b)) wet = true;
  if (!wet) return;
  const { at } = bodiesOf(site, link);
  for (const b of site.buildings.values()) {
    if (b.type.drive?.source !== 'stream') continue;
    for (const { body, over } of besideWater(site, b, at)) if (body.members[0]) link(b, body.members[0], over);
  }
}

/** Wasser neben einem unterschlächtigen Rad, ungefähr auf seiner Höhe. */
function besideWater(site: Site, wheel: BuildingNode, at: Map<CellKey, Body>): { body: Body; over: number }[] {
  const level = levelOf(site, wheel.at, wheel.type);
  return footprint(site, wheel.at, wheel.type)!.flatMap((cell) => [0, 1, 2, 3].flatMap((dir) => {
    const { near, over } = beyond(site, cell, dir);
    const body = near < 0 ? undefined : at.get(near);
    return body && body.kind !== 'wheel' && canClimb(heightOf(site, near), level) ? [{ body, over }] : [];
  }));
}

/** Liegt der Weiher in einer Mulde? Ringsum muss der Boden höher sein, außer wo Wasser hinein- oder hinausgeht. */
function isBasin(site: Site, pond: BuildingNode, at: Map<CellKey, Body>): boolean {
  const rim = levelOf(site, pond.at, pond.type) + POND_DEPTH;
  return footprint(site, pond.at, pond.type)!.every((cell) => [0, 1, 2, 3].every((dir) => {
    const near = neighbour(cell, dir, site.width, site.height);
    return near >= 0 && (at.has(near) || heightOf(site, near) >= rim);
  }));
}

/** Setzt für Gräben, Weiher und Räder das Wasser und für Wasserräder die Kraftpunkte. */
export function solveWater(site: Site): void {
  const { bodies, at } = bodiesOf(site, () => {});
  // Von oben nach unten; auf gleicher Höhe gibt erst das Rad sein Wasser ab.
  const rank = { stream: 0, wheel: 1, pool: 1 };
  bodies.sort((a, b) => rank[a.kind] - rank[b.kind] || b.height - a.height || Number(b.kind === 'wheel') - Number(a.kind === 'wheel') || a.key - b.key);
  for (const from of bodies) {
    if (from.kind === 'pool' && from.flow > 0) for (const b of from.members) if (b.type.kind === 'pond' && isBasin(site, b, at)) from.flow += POND_WATER;
    const outs = [...from.out].sort(([a], [b]) => a.key - b.key);
    outs.forEach(([to, top], i) => {
      const share = Math.floor(from.flow / outs.length) + (i < from.flow % outs.length ? 1 : 0);
      to.flow += share;
      const { drive } = to.members[0]!.type;
      if (drive?.source === 'fall') to.work += share * Math.min(drive.fall, top - to.height);
    });
    for (const b of from.members) {
      b.flow = from.flow;
      if (b.type.drive) b.points = Math.min(b.type.drive.points, Math.floor(from.work / 100));
    }
  }
  for (const b of site.buildings.values()) {
    const { drive } = b.type;
    if (drive?.source !== 'stream') continue;
    for (const { body } of besideWater(site, b, at)) b.flow = Math.max(b.flow, body.flow);
    b.points = Math.floor((drive.points * Math.min(drive.water, b.flow)) / drive.water);
  }
}
