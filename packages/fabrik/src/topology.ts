/**
 * Leitet aus Bahnfeldern und Gebäuden die Stränge, Anschlüsse und Kreise ab. Das Ergebnis hängt nur
 * vom Bau ab, nie von der Reihenfolge, in der gebaut wurde. Bei einem Umbau werden nur die
 * berührten Bahnen neu gebildet, jede Ware behält dabei ihr Feld.
 */
import { laneCell, laneDir, neighbour, opposite, ticksPerCell } from './grid';
import { canClimb, heightOf, reaches } from './heights';
import { isDrive } from './power';
import { JOINT_BASE, slotOf, wake } from './site';
import type { BuildingNode, Loop, Node, Site, Strand } from './site';
import { armStrand } from './step';
import { MAX_STRAND_CELLS } from './types';
import type { LaneKey } from './types';

/** Ware auf einer Spur mit ihrem Weg innerhalb des Felds in Takten. */
export interface LaneItem {
  lane: LaneKey;
  ware: number;
  offset: number;
}

// ---------------------------------------------------------------- Nachbarschaft

/** Nur was gebaut ist. Mehr braucht die Nachbarschaft nicht. */
export type Ground = Pick<Site, 'width' | 'height' | 'heights' | 'lanes' | 'owner'> & { buildings: ReadonlyMap<number, Pick<BuildingNode, 'type' | 'at'>> };

/** Spur, auf die das Ende dieser Spur zeigt, oder -1. */
function pointsTo(site: Ground, lane: LaneKey): LaneKey {
  const dir = laneDir(site.lanes[lane]!);
  const cell = neighbour(laneCell(lane), dir, site.width, site.height);
  if (cell < 0 || (site.heights && !canClimb(heightOf(site, laneCell(lane)), heightOf(site, cell)))) return -1;
  const bridge = site.lanes[cell * 2 + 1]!;
  if (bridge && laneDir(bridge) === dir) return cell * 2 + 1;
  const ground = site.lanes[cell * 2]!;
  if (!ground || laneDir(ground) === opposite(dir)) return -1;
  // Unter einer Brücke geht es nur geradeaus.
  return laneDir(ground) === dir || !bridge ? cell * 2 : -1;
}

/**
 * Womit eine Spur gespeist wird. Bahnen gehen vor Gebäuden: Eine liegende Bahn verliert ihren
 * Anschluss nie, nur weil neben ihr gebaut wird. Erst ein loser Bahnanfang nimmt vom Gebäude, an dem
 * er liegt. Von hinten geht jeweils vor, danach gilt die kleinste Richtung. `side` ist die Seite des
 * Gebäudes, an der die Bahn beginnt.
 */
export function feeder(site: Ground, lane: LaneKey): { building: number; side: number; lane: LaneKey } {
  const cell = laneCell(lane);
  const dir = laneDir(site.lanes[lane]!);
  // Eine Brücke nimmt nur von hinten.
  const sides = lane & 1 ? [dir] : [dir, ...[0, 1, 2, 3].filter((side) => side !== dir && side !== opposite(dir))];
  const behind = sides.map((side) => neighbour(cell, opposite(side), site.width, site.height));
  for (const [i, side] of sides.entries()) {
    const from = behind[i]! < 0 ? -1 : laneInto(site, behind[i]!, side, lane);
    if (from >= 0) return { building: 0, side, lane: from };
  }
  for (const [i, side] of sides.entries()) {
    const building = behind[i]! < 0 ? 0 : site.owner[behind[i]!]!;
    if (!building) continue;
    const b = site.buildings.get(building)!;
    if (b.type.kind !== 'target' && b.type.kind !== 'tip' && !isDrive(b.type.kind) && reaches(site, cell, b)) return { building, side, lane: -1 };
  }
  return { building: 0, side: 0, lane: -1 };
}

/** Spur auf `cell`, die in Richtung `dir` nach `target` führt, oder -1. */
function laneInto(site: Ground, cell: number, dir: number, target: LaneKey): LaneKey {
  for (const lane of [cell * 2 + 1, cell * 2]) {
    const value = site.lanes[lane]!;
    if (value && laneDir(value) === dir && pointsTo(site, lane) === target) return lane;
  }
  return -1;
}

export const nextLane = (site: Ground, lane: LaneKey): LaneKey => {
  const target = pointsTo(site, lane);
  return target >= 0 && feeder(site, target).lane === lane ? target : -1;
};

/** Kennung des Gebäudes, auf das die Spur zeigt und an das sie heranreicht, oder 0. Auch Rad und Welle. */
export function buildingAhead(site: Ground, lane: LaneKey): number {
  const ahead = neighbour(laneCell(lane), laneDir(site.lanes[lane]!), site.width, site.height);
  const id = ahead < 0 ? 0 : site.owner[ahead]!;
  return id && reaches(site, laneCell(lane), site.buildings.get(id)!) ? id : 0;
}

/** Anschlussstelle: Seite des Gebäudes mal 8 plus Versatz, 0 = Osten oben. */
function portOf(site: Site, b: BuildingNode, cell: number, side: number): number {
  const inside = neighbour(cell, opposite(side), site.width, site.height);
  const offset = side % 2 === 0
    ? Math.floor(inside / site.width) - Math.floor(b.at / site.width)
    : (inside % site.width) - (b.at % site.width);
  return side * 8 + offset;
}

// ---------------------------------------------------------------- Neu bilden

/**
 * Bildet alle Bahnen rund um `dirty` neu. `cleared` sind Spuren, deren Ware herunterfällt,
 * `inject` Waren, die dort neu liegen sollen. Zurück kommt, was heruntergefallen ist.
 */
export function rebuild(site: Site, dirty: Iterable<number>, cleared: ReadonlySet<LaneKey>, inject: readonly LaneItem[]): LaneItem[] {
  const old = new Set<Strand>();
  const lanes = new Set<LaneKey>();
  const todo: LaneKey[] = [];
  const reach = (lane: LaneKey): void => {
    if (lane < 0 || lanes.has(lane) || (!site.lanes[lane] && !site.laneStrand[lane])) return;
    lanes.add(lane);
    todo.push(lane);
  };
  const reachStrand = (s: Strand | undefined): void => {
    if (!s || old.has(s)) return;
    old.add(s);
    s.lanes.forEach(reach);
    if (s.from?.kind === 'joint') reachStrand(s.from.ins[0]);
    if (s.to?.kind === 'joint') reachStrand(s.to.outs[0]);
  };
  for (const cell of dirty) {
    for (let d = -1; d < 4; d++) {
      const near = d < 0 ? cell : neighbour(cell, d, site.width, site.height);
      if (near < 0) continue;
      reach(near * 2);
      reach(near * 2 + 1);
    }
  }
  const links = new Map<LaneKey, LaneKey>();
  while (todo.length > 0) {
    const lane = todo.pop()!;
    reachStrand(site.laneStrand[lane] ?? undefined);
    if (!site.lanes[lane]) continue;
    const next = nextLane(site, lane);
    links.set(lane, next);
    reach(next);
    reach(feeder(site, lane).lane);
  }

  // Waren von den alten Strängen nehmen.
  const items = new Map<LaneKey, LaneItem>();
  const dropped: LaneItem[] = [];
  const kept = new Map<LaneKey, Strand>();
  const touched = new Set(cleared);
  for (const item of inject) touched.add(item.lane);
  const seeds = new Set<Strand>();
  for (const s of old) {
    detach(site, s);
    for (const member of s.loop?.strands ?? []) seeds.add(member);
    for (const item of strandItems(site, s)) {
      if (cleared.has(item.lane)) dropped.push(item);
      else items.set(item.lane, item);
    }
    if (!s.lanes.some((lane) => touched.has(lane))) kept.set(s.first, s);
  }
  for (const item of inject) {
    // Liegt dort inzwischen etwas anderes, bleibt die Ware im Bestand.
    if (items.has(item.lane)) dropped.push(item);
    else items.set(item.lane, item);
  }

  // Neue Stränge entlang der Verbindungen schneiden.
  const hasFeeder = new Set(links.values());
  const starts = [...links.keys()].filter((lane) => !hasFeeder.has(lane)).sort((a, b) => a - b);
  const done = new Set<LaneKey>();
  const fresh: Strand[] = [];
  const run = (start: LaneKey): void => {
    let part: LaneKey[] = [];
    for (let lane = start; lane >= 0 && !done.has(lane); lane = links.get(lane)!) {
      done.add(lane);
      const value = site.lanes[lane]!;
      if (part.length === MAX_STRAND_CELLS || (part.length > 0 && ticksPerCell(site.lanes[part[0]!]!) !== ticksPerCell(value))) {
        fresh.push(makeStrand(site, part, kept, items));
        part = [];
      }
      part.push(lane);
    }
    fresh.push(makeStrand(site, part, kept, items));
  };
  starts.forEach(run);
  // Übrig bleiben reine Bahnringe. Sie beginnen am kleinsten Feld.
  for (const lane of [...links.keys()].sort((a, b) => a - b)) if (!done.has(lane)) run(lane);

  for (const s of fresh) attach(site, s, links);
  for (const s of fresh) {
    seeds.add(s);
    armStrand(site, s);
    wake(site, s.from);
    wake(site, s.to);
  }
  dropped.push(...findLoops(site, seeds));
  return dropped;
}

/** Waren eines Strangs mit Feld, von vorn nach hinten. */
export function strandItems(site: Site, s: Strand): LaneItem[] {
  const list: LaneItem[] = [];
  for (let j = 0; j < s.count; j++) {
    const slot = slotOf(s, j);
    const age = site.tick - s.entered[slot]!;
    const free = Math.floor(age / s.ticksPerCell);
    const queue = s.lanes.length - 1 - j;
    list.push({ lane: s.lanes[Math.min(free, queue)]!, ware: s.ware[slot]!, offset: free <= queue ? age % s.ticksPerCell : 0 });
  }
  return list;
}

function makeStrand(site: Site, lanes: LaneKey[], kept: Map<LaneKey, Strand>, items: Map<LaneKey, LaneItem>): Strand {
  const first = lanes[0]!;
  const speed = ticksPerCell(site.lanes[first]!);
  const same = kept.get(first);
  if (same && same.ticksPerCell === speed && same.lanes.length === lanes.length && same.lanes.every((lane, i) => lane === lanes[i])) {
    same.dead = false;
    return same;
  }
  const s: Strand = {
    first, lanes, ticksPerCell: speed, from: null, to: null, fromPort: 0, toPort: 0,
    endDir: laneDir(site.lanes[lanes[lanes.length - 1]!]!),
    ware: new Uint8Array(lanes.length), entered: new Float64Array(lanes.length),
    head: 0, count: 0, lastOut: site.tick - speed, loop: null, dead: false,
  };
  let previous = -Infinity;
  for (let k = lanes.length - 1; k >= 0; k--) {
    const item = items.get(lanes[k]!);
    if (!item) continue;
    // Abstand halten, damit zwei Waren nie auf dasselbe Feld geraten.
    previous = Math.max(site.tick - k * speed - Math.min(item.offset, speed - 1), previous + speed);
    s.ware[s.count] = item.ware;
    s.entered[s.count] = previous;
    s.count++;
  }
  return s;
}

function detach(site: Site, s: Strand): void {
  site.strands.delete(s.first);
  for (const lane of s.lanes) if (site.laneStrand[lane] === s) site.laneStrand[lane] = null;
  if (s.from) {
    s.from.outs = s.from.outs.filter((other) => other !== s);
    if (s.from.kind === 'joint') {
      s.from.dead = true;
      site.joints.delete(s.first);
    }
    wake(site, s.from);
  }
  if (s.to) {
    s.to.ins = s.to.ins.filter((other) => other !== s);
    wake(site, s.to);
  }
  s.from = null;
  s.to = null;
  s.dead = true;
}

function attach(site: Site, s: Strand, links: Map<LaneKey, LaneKey>): void {
  site.strands.set(s.first, s);
  for (const lane of s.lanes) site.laneStrand[lane] = s;
  const from = feeder(site, s.first);
  if (from.building) {
    const b = site.buildings.get(from.building)!;
    s.from = b;
    s.fromPort = portOf(site, b, laneCell(s.first), from.side);
    b.outs.push(s);
    b.outs.sort((x, y) => x.fromPort - y.fromPort);
  } else if (from.lane >= 0) {
    jointAt(site, s.first).outs.push(s);
    s.from = jointAt(site, s.first);
  }
  const last = s.lanes[s.lanes.length - 1]!;
  const next = links.get(last)!;
  if (next >= 0) {
    s.to = jointAt(site, next);
    s.to.ins.push(s);
    return;
  }
  const cell = laneCell(last);
  const b = site.buildings.get(buildingAhead(site, last));
  if (!b || isDrive(b.type.kind)) return;
  s.to = b;
  s.toPort = portOf(site, b, cell, opposite(s.endDir));
  b.ins.push(s);
  b.ins.sort((x, y) => x.toPort - y.toPort);
}

/** Stoß vor dem Strang, der auf `lane` beginnt. */
function jointAt(site: Site, lane: LaneKey): Node {
  let node = site.joints.get(lane);
  if (!node) {
    node = { key: JOINT_BASE + lane, kind: 'joint', ins: [], outs: [], queued: false, round: 0, dead: false };
    site.joints.set(lane, node);
  }
  return node;
}

// ---------------------------------------------------------------- Kreise

const passes = (node: Node | null): node is Node =>
  !!node && (node.kind === 'joint' || (node.kind === 'building' && ['router', 'sorter'].includes((node as BuildingNode).type.kind)));

/**
 * Sucht die Kreise in allem, was mit `seeds` zusammenhängt, neu (Kosaraju, ohne Rekursion).
 * Wäre ein Kreis ganz voll, fällt eine Ware herunter, damit er beweglich bleibt.
 */
function findLoops(site: Site, seeds: Iterable<Strand>): LaneItem[] {
  const part = new Set<Strand>();
  const todo: Strand[] = [];
  const reach = (s: Strand): void => {
    if (s.dead || part.has(s)) return;
    part.add(s);
    todo.push(s);
  };
  for (const s of seeds) {
    reach(s);
    if (s.dead) s.loop = null;
  }
  while (todo.length > 0) {
    const s = todo.pop()!;
    for (const node of [s.from, s.to]) {
      if (!passes(node)) continue;
      node.ins.forEach(reach);
      node.outs.forEach(reach);
    }
  }

  const after = (s: Strand): Strand[] => (passes(s.to) ? s.to.outs : []);
  const ahead = (s: Strand): Strand[] => (passes(s.from) ? s.from.ins : []);
  const order: Strand[] = [];
  const seen = new Set<Strand>();
  // Alte Kreise auflösen und ihre Eingänge wecken, sie könnten jetzt offen sein.
  const oldLoops = new Set<Loop>();
  for (const s of part) {
    if (s.loop) oldLoops.add(s.loop);
    s.loop = null;
  }
  for (const loop of oldLoops) for (const node of loop.entries) wake(site, node);
  for (const root of part) {
    if (seen.has(root)) continue;
    seen.add(root);
    const stack = [{ s: root, i: 0 }];
    while (stack.length > 0) {
      const top = stack[stack.length - 1]!;
      const next = after(top.s)[top.i++];
      if (!next) {
        order.push(top.s);
        stack.pop();
      } else if (!seen.has(next)) {
        seen.add(next);
        stack.push({ s: next, i: 0 });
      }
    }
  }

  const dropped: LaneItem[] = [];
  const assigned = new Set<Strand>();
  for (const root of order.reverse()) {
    if (assigned.has(root)) continue;
    assigned.add(root);
    const members = [root];
    for (let i = 0; i < members.length; i++) {
      for (const s of ahead(members[i]!)) {
        if (assigned.has(s)) continue;
        assigned.add(s);
        members.push(s);
      }
    }
    if (members.length === 1 && !after(root).includes(root)) continue;
    dropped.push(...makeLoop(site, members));
  }
  return dropped;
}

function makeLoop(site: Site, members: Strand[]): LaneItem[] {
  members.sort((a, b) => a.first - b.first);
  const loop: Loop = { strands: members, free: 0, entries: [] };
  const entries = new Set<Node>();
  for (const s of members) {
    s.loop = loop;
    loop.free += s.lanes.length - s.count;
  }
  for (const s of members) {
    if (s.from && s.from.ins.some((other) => other.loop !== loop)) entries.add(s.from);
  }
  loop.entries = [...entries].sort((a, b) => a.key - b.key);
  for (const node of loop.entries) wake(site, node);
  if (loop.free > 0) return [];
  const s = members[0]!;
  const item = strandItems(site, s)[s.count - 1]!;
  s.count--;
  loop.free = 1;
  wake(site, s.from);
  return [item];
}

/** Felder, die ein Gebäude belegt, oder `null`, wenn es über den Rand ragt. */
export function footprint(site: Pick<Site, 'width' | 'height'>, at: number, type: { width: number; height: number }): number[] | null {
  const x = at % site.width;
  const y = Math.floor(at / site.width);
  if (at < 0 || x + type.width > site.width || y + type.height > site.height) return null;
  const cells: number[] = [];
  for (let j = 0; j < type.height; j++) for (let i = 0; i < type.width; i++) cells.push(at + j * site.width + i);
  return cells;
}

