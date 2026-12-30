/**
 * Kraft. Antriebe liefern Kraftpunkte, Werkstätten brauchen welche. Alles, was über Wellen und Gestänge zusammenhängt, ist ein
 * Netz mit einer Summe; reicht sie nicht, werden alle darin gleichmäßig langsamer (`durationOf` in `fold.ts`). Kraft geht von
 * Kante zu Kante und über ein einzelnes Bahnfeld hinweg, aber nicht über eine Geländestufe. Dafür gibt es die Stangenkunst.
 *
 * Wie die Bahnen wird das allein aus Bau und Höhe abgeleitet, nie gespeichert. Gespeicherte Kraft gibt es deshalb nicht.
 */
import { loadOf } from './fold';
import { beyond, neighbour } from './grid';
import { heightOf, levelOf } from './heights';
import { wake } from './site';
import type { BuildingNode, PowerNet, Site } from './site';
import { footprint } from './topology';
import { HILLTOP_RADIUS, HILLTOP_RISE, MAX_SHAFT_STEP, ROD_REACH } from './types';
import { solveWater } from './water';

/** Gibt die Kraft weiter. */
export const conducts = (kind: string): boolean => kind === 'wheel' || kind === 'shaft' || kind === 'drive' || kind === 'rod';
/** Antrieb, Welle, Gestänge oder Wasser: Hier schließt keine Bahn an. */
export const isDrive = (kind: string): boolean => conducts(kind) || kind === 'channel' || kind === 'pond' || kind === 'fence';

/** Ruft `link` für jede Verbindung von den laufenden Antrieben aus auf; `over` ist das überquerte Bahnfeld oder -1. */
export function walkPower(site: Site, link: (from: BuildingNode, to: BuildingNode, over: number) => void): void {
  const todo: BuildingNode[] = [];
  for (const b of site.buildings.values()) if (b.type.kind === 'wheel' || b.points > 0) todo.push(b);
  const seen = new Set<BuildingNode>(todo);
  const pass = (from: BuildingNode, to: BuildingNode, over: number): void => {
    link(from, to, over);
    if (!conducts(to.type.kind) || seen.has(to)) return;
    seen.add(to);
    todo.push(to);
  };
  while (todo.length > 0) {
    const from = todo.pop()!;
    const level = levelOf(site, from.at, from.type);
    for (const cell of footprint(site, from.at, from.type)!) {
      for (let dir = 0; dir < 4; dir++) {
        const { near, over } = beyond(site, cell, dir);
        const to = near < 0 ? undefined : site.buildings.get(site.owner[near]!);
        if (to && to !== from && Math.abs(levelOf(site, to.at, to.type) - level) <= MAX_SHAFT_STEP) pass(from, to, over);
      }
    }
    if (from.type.kind === 'rod') for (let dir = 0; dir < 4; dir++) {
      const to = nextRod(site, from.at, dir);
      if (to) pass(from, to, -1);
    }
  }
}

/** Der nächste Bock in gerader Linie. Das Gestänge geht über alles hinweg und jeden Hang hinauf. */
function nextRod(site: Site, at: number, dir: number): BuildingNode | null {
  let cell = at;
  for (let i = 0; i < ROD_REACH; i++) {
    cell = neighbour(cell, dir, site.width, site.height);
    if (cell < 0) return null;
    const b = site.buildings.get(site.owner[cell]!);
    if (b?.type.kind === 'rod') return b;
  }
  return null;
}

/** Weht hier genug Wind? Auf der Alb überall, sonst nur auf Kuppen, die das Land ringsum überragen. */
function isWindy(site: Site, b: BuildingNode): boolean {
  if (site.spec.windy) return true;
  if (!site.heights) return false;
  const top = levelOf(site, b.at, b.type) - HILLTOP_RISE;
  const [x, y] = [b.at % site.width, Math.floor(b.at / site.width)];
  let points = 0;
  for (const dy of [-HILLTOP_RADIUS, 0, HILLTOP_RADIUS]) {
    for (const dx of [-HILLTOP_RADIUS, 0, HILLTOP_RADIUS]) {
      const [px, py] = [x + dx, y + dy];
      if ((dx === 0 && dy === 0) || px < 0 || py < 0 || px >= site.width || py >= site.height) continue;
      if (heightOf(site, py * site.width + px) > top) return false;
      points++;
    }
  }
  // In der Ecke der Baufläche liegen noch drei der acht Punkte.
  return points >= 3;
}

/** Bestimmt Wasser, Kraftpunkte und Netze neu. */
export function updatePower(site: Site): void {
  let [any, wet] = [false, false];
  for (const b of site.buildings.values()) {
    b.powered = false;
    b.net = null;
    b.points = 0;
    b.flow = 0;
    const { kind, drive } = b.type;
    if (kind === 'wheel') any = true;
    else if (kind === 'channel' || kind === 'pond') wet = true;
    else if (drive) {
      any = true;
      if (drive.source === 'steady') b.points = drive.points;
      else if (drive.source === 'wind') b.points = isWindy(site, b) ? drive.points : 0;
      else wet = true;
    }
  }
  if (wet) solveWater(site);
  if (any) buildNets(site);
}

function buildNets(site: Site): void {
  /** Netze wachsen zusammen, sobald eines ans andere stößt. Das jeweils spätere zeigt auf das frühere. */
  const into = new Map<PowerNet, PowerNet>();
  const nets = new Map<BuildingNode, PowerNet>();
  const root = (net: PowerNet): PowerNet => {
    let r = net;
    for (let next = into.get(r); next; next = into.get(r)) r = next;
    return r;
  };
  const netOf = (b: BuildingNode): PowerNet => {
    let net = nets.get(b);
    if (!net) nets.set(b, (net = { supply: b.points, demand: 0, free: b.type.kind === 'wheel' }));
    return root(net);
  };
  walkPower(site, (from, to) => {
    const a = netOf(from);
    if (!conducts(to.type.kind)) {
      if (!to.recipe || (!to.type.load && to.recipe.inputs.length === 0)) return;
      if (!nets.has(to)) {
        to.powered = true;
        nets.set(to, a);
        a.demand += loadOf(to);
        return;
      }
    }
    const b = netOf(to);
    if (a === b) return;
    a.supply += b.supply;
    a.demand += b.demand;
    a.free ||= b.free;
    into.set(b, a);
  });
  for (const [b, net] of nets) {
    if (!b.powered) continue;
    b.net = root(net);
    // Große Geräte stehen ohne Kraft still und merken sonst nicht, dass sie wieder da ist.
    if (b.type.heavy) wake(site, b);
  }
}
