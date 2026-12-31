/**
 * Rechenregeln. In einem Takt werden Knoten in Runden besucht, je Runde nach Kennung aufsteigend.
 * Weckt ein Knoten einen anderen mit höherer Kennung, ist der noch in derselben Runde dran, sonst in
 * der nächsten. Das entspricht genau dem schlichten Vorgehen „alle Knoten der Reihe nach besuchen, bis
 * sich nichts mehr ändert“ (`testing/oracle.ts`), denn ein Besuch ohne Anlass ändert nie etwas.
 * Jede Bahn nimmt je Takt höchstens eine Ware auf und gibt höchstens eine ab, deshalb endet jeder Takt.
 */
import { dig, pile, unpile } from './deposits';
import { durationOf, foldSteps, inputLimit, needOf, outputLimit, yieldOf } from './fold';
import { pop, push, schedule, slotOf, wake } from './site';
import type { BuildingNode, Loop, MachineStatus, Node, Site, Strand } from './site';
import { WARE } from './catalog';
import type { Tick } from './types';
import { usedByLine } from './lines';
import { visitTraffic } from './traffic';

/** Bei jeder Änderung der Rechenregeln erhöhen. */
export const KERNEL_VERSION = 11;

/** Rechnet den Ort allein bis einschließlich `to`. Ankünfte bis dahin müssen schon im `inbox` liegen. */
export function advanceSite(site: Site, to: Tick): void {
  for (;;) {
    const tick = site.clock.next(site.tick, to);
    if (tick > to) break;
    site.tick = tick;
    runTick(site);
  }
  if (to > site.tick) site.tick = to;
}

function runTick(site: Site): void {
  const { queue } = site;
  for (const node of site.clock.take(site.tick)) {
    if (node.dead || node.queued) continue;
    node.queued = true;
    node.round = 0;
    push(queue, node);
  }
  site.running = true;
  while (queue.length > 0) {
    const node = pop(queue);
    node.queued = false;
    if (node.dead) continue;
    site.currentKey = node.key;
    site.currentRound = node.round;
    site.visits++;
    if (node.kind === 'joint') visitPass(site, node, null);
    else if (node.kind === 'traffic') visitTraffic(site);
    else visitBuilding(site, node as BuildingNode);
  }
  site.running = false;
}

function visitBuilding(site: Site, b: BuildingNode): void {
  switch (b.type.kind) {
    case 'machine': return visitMachine(site, b);
    case 'router':
    case 'sorter': return visitPass(site, b, b);
    case 'store': return visitStore(site, b);
    case 'yard': return visitYard(site, b);
    case 'target': return visitTarget(site, b);
    case 'tip': return visitTip(site, b);
    case 'scoop': return visitScoop(site, b);
    // Antriebe und Wasser tun nichts im Takt, sie bestimmen nur das Tempo der Werkstätten.
    default: return;
  }
}

// ---------------------------------------------------------------- Bahnen

/** Takt, ab dem die vorderste Ware abgegeben werden darf. */
const readyAt = (s: Strand): Tick =>
  Math.max(s.entered[s.head]! + s.lanes.length * s.ticksPerCell, s.lastOut + s.ticksPerCell);
const ready = (site: Site, s: Strand): boolean => s.count > 0 && site.tick >= readyAt(s);
/** Takt, ab dem der Platz am Anfang wieder frei ist. */
const entryAt = (s: Strand): Tick => (s.count === 0 ? 0 : s.entered[slotOf(s, s.count - 1)]! + s.ticksPerCell);
const canEnter = (site: Site, s: Strand): boolean => s.count < s.lanes.length && site.tick >= entryAt(s);

/** Stellt den Wecker für die vorderste Ware. */
export function armStrand(site: Site, s: Strand): void {
  if (s.count > 0 && s.to) schedule(site, s.to, readyAt(s));
}

function enter(site: Site, s: Strand, ware: number): void {
  const slot = slotOf(s, s.count);
  s.ware[slot] = ware;
  s.entered[slot] = site.tick;
  s.count++;
  if (s.loop) s.loop.free--;
  if (s.count === 1) armStrand(site, s);
}

function leave(site: Site, s: Strand): void {
  const wasFull = s.count === s.lanes.length;
  s.head = slotOf(s, 1);
  s.count--;
  s.lastOut = site.tick;
  if (s.loop) s.loop.free++;
  armStrand(site, s);
  if (wasFull) wake(site, s.from);
}

/** Im Kreis ist wieder Platz für eine Ware von außen. */
function wakeEntries(site: Site, loop: Loop | null, freeBefore: number): void {
  if (loop && freeBefore < 2 && loop.free >= 2) for (const node of loop.entries) wake(site, node);
}

/** Nimmt die vorderste Ware von der Bahn in ein Gebäude. */
function take(site: Site, s: Strand): number {
  const ware = s.ware[s.head]!;
  const free = s.loop ? s.loop.free : 0;
  leave(site, s);
  wakeEntries(site, s.loop, free);
  return ware;
}

/** Stellt den Wecker für Ausgänge, die nur noch auf den Abstand zur vorigen Ware warten. */
function scheduleOuts(site: Site, node: Node): void {
  for (const s of node.outs) {
    if (s.count < s.lanes.length && entryAt(s) > site.tick) schedule(site, node, entryAt(s));
  }
}

/** Erster Platz in der nach Anschlussstellen geordneten Liste, ab dem reihum gesucht wird. */
function startOf(list: Strand[], port: 'fromPort' | 'toPort', turn: number): number {
  for (let i = 0; i < list.length; i++) if (list[i]![port] >= turn) return i;
  return 0;
}

// ---------------------------------------------------------------- Weichen und Stöße

/** Weiche, Zusammenführung, Sortierweiche und der Stoß zweier Stränge reichen Waren sofort weiter. */
function visitPass(site: Site, node: Node, b: BuildingNode | null): void {
  while (passOne(site, node, b));
  if (node.ins.some((s) => ready(site, s))) scheduleOuts(site, node);
}

function passOne(site: Site, node: Node, b: BuildingNode | null): boolean {
  const { ins, outs } = node;
  const firstIn = b ? startOf(ins, 'toPort', b.turnIn) : 0;
  const firstOut = b ? startOf(outs, 'fromPort', b.turnOut) : 0;
  for (let i = 0; i < ins.length; i++) {
    const from = ins[(firstIn + i) % ins.length]!;
    if (!ready(site, from)) continue;
    const ware = from.ware[from.head]!;
    for (let o = 0; o < outs.length; o++) {
      const to = outs[(firstOut + o) % outs.length]!;
      if (b && b.type.kind === 'sorter' && b.filter >= 0 && (to.fromPort >> 3 === from.endDir) !== (ware === b.filter)) continue;
      if (!canEnter(site, to)) continue;
      if (to.loop && to.loop !== from.loop && to.loop.free < 2) continue;
      const free = from.loop ? from.loop.free : 0;
      enter(site, to, ware);
      leave(site, from);
      wakeEntries(site, from.loop, free);
      if (b) {
        b.turnIn = from.toPort + 1;
        b.turnOut = to.fromPort + 1;
      }
      return true;
    }
  }
  return false;
}

// ---------------------------------------------------------------- Gebäude mit Bestand

/** Geht einmal reihum über alle Eingänge. */
function takeRound(site: Site, b: BuildingNode, accept: (ware: number) => boolean): boolean {
  const start = startOf(b.ins, 'toPort', b.turnIn);
  let moved = false;
  for (let i = 0; i < b.ins.length; i++) {
    const s = b.ins[(start + i) % b.ins.length]!;
    if (!ready(site, s) || !accept(s.ware[s.head]!)) continue;
    take(site, s);
    b.turnIn = s.toPort + 1;
    moved = true;
  }
  return moved;
}

/** Geht einmal reihum über alle Ausgänge. `next` liefert die nächste Ware oder -1. */
function giveRound(site: Site, b: BuildingNode, next: () => number): boolean {
  const start = startOf(b.outs, 'fromPort', b.turnOut);
  let moved = false;
  for (let i = 0; i < b.outs.length; i++) {
    const s = b.outs[(start + i) % b.outs.length]!;
    if (!canEnter(site, s)) continue;
    const ware = next();
    if (ware < 0) break;
    enter(site, s, ware);
    b.turnOut = s.fromPort + 1;
    moved = true;
  }
  return moved;
}

/** Was die Werkstatt gerade tut. Hängt nur vom Zustand ab. */
export function machineStatus(b: BuildingNode): MachineStatus {
  if (b.busyUntil >= 0) return 'worked';
  if (b.recipe!.herd && b.herd === 0) return 'starved';
  // Hat eine Quelle mit Vorkommen Platz und arbeitet trotzdem nicht, fehlt ihr der Rohstoff.
  if (b.mines) return hasRoom(b) ? 'starved' : 'blocked';
  return b.recipe!.inputs.every((_, i) => b.input[i]! >= needOf(b, i)) ? 'blocked' : 'starved';
}

/** Schreibt die Zeit im bisherigen Zustand gut und wechselt in den aktuellen. */
export function updateStatus(site: Site, b: BuildingNode): void {
  const status = machineStatus(b);
  if (status === b.status) return;
  b[b.status] += site.tick - b.since;
  b.since = site.tick;
  b.status = status;
}

function visitMachine(site: Site, b: BuildingNode): void {
  const recipe = b.recipe!;
  if (b.busyUntil >= 0 && b.busyUntil <= site.tick) {
    b.busyUntil = -1;
    recipe.outputs.forEach(([ware], i) => {
      const n = yieldOf(b, i);
      b.output[i]! += n;
      b.total += n;
      site.produced[ware]! += n;
    });
    if (b.fold) b.step = (b.step + 1) % foldSteps(recipe);
    else if (recipe.spoil) b.step = (b.step + 1) % recipe.spoil;
  }
  const accept = (ware: number): boolean => {
    const i = recipe.inputs.findIndex(([w]) => w === ware);
    if (i < 0 || b.input[i]! >= inputLimit(b, i)) return false;
    b.input[i]!++;
    return true;
  };
  const next = (): number => {
    const i = b.output.findIndex((n) => n > 0);
    if (i < 0) return -1;
    b.output[i]!--;
    return recipe.outputs[i]![0];
  };
  for (;;) {
    let moved = takeRound(site, b, accept);
    if (b.busyUntil < 0 && canStart(b) && dig(site, b)) {
      recipe.inputs.forEach(([ware], i) => {
        const n = needOf(b, i);
        b.input[i]! -= n;
        site.consumed[ware]! += n;
      });
      b.busyUntil = site.tick + durationOf(b);
      schedule(site, b, b.busyUntil);
      moved = true;
    }
    if (giveRound(site, b, next)) moved = true;
    if (!moved) break;
  }
  updateStatus(site, b);
  if (b.output.some((n) => n > 0)) scheduleOuts(site, b);
  // Ein Halteplatz in der Nähe hat vielleicht etwas zu tragen.
  if (b.near.length > 0) wake(site, site.traffic);
}

function canStart(b: BuildingNode): boolean {
  if (b.type.heavy && !b.powered) return false;
  if (b.recipe!.herd && b.herd === 0) return false;
  return b.recipe!.inputs.every((_, i) => b.input[i]! >= needOf(b, i)) && hasRoom(b);
}

const hasRoom = (b: BuildingNode): boolean => b.recipe!.outputs.every((_, i) => b.output[i]! + yieldOf(b, i) <= outputLimit(b, i));

function visitStore(site: Site, b: BuildingNode): void {
  let content = b.input.reduce((sum, n) => sum + n, 0);
  const accept = (ware: number): boolean => {
    if (content >= b.type.capacity! || (b.filter >= 0 && ware !== b.filter)) return false;
    content++;
    b.input[ware]!++;
    return true;
  };
  const next = (): number => {
    const ware = b.input.findIndex((n) => n > 0);
    if (ware < 0) return -1;
    content--;
    b.input[ware]!--;
    return ware;
  };
  for (;;) {
    const taken = takeRound(site, b, accept);
    if (!giveRound(site, b, next) && !taken) break;
  }
  if (content > 0) scheduleOuts(site, b);
  if (b.type.reach !== undefined || usedByLine(site, b.id)) wake(site, site.traffic);
}

/**
 * Holt Waren von außen aus einem Lager, etwa mit dem Marktwagen der Tüftelwerkstatt. Kein Teil der
 * Rechenregeln: ein Eingriff zwischen zwei Takten, wie ein Befehl. Gibt die Zahl der geholten Waren.
 */
export function takeFromStore(site: Site, id: number, ware: number, n: number): number {
  const store = site.buildings.get(id);
  if (!store || store.type.kind !== 'store') return 0;
  const taken = Math.min(n, store.input[ware] ?? 0);
  if (taken <= 0) return 0;
  store.input[ware]! -= taken;
  site.delivered[ware]! += taken;
  wake(site, store);
  return taken;
}

/** So viele Waren dieser Art passen noch von Hand in das Lager: eingestellte Lagerware und Größe wie bei der Bahn. */
export function storeRoom(site: Site, id: number, ware: number): number {
  const store = site.buildings.get(id);
  if (!store || store.type.kind !== 'store' || (store.filter >= 0 && ware !== store.filter)) return 0;
  return Math.max(0, store.type.capacity! - store.input.reduce((sum, n) => sum + n, 0));
}

/** Legt Waren von Hand in ein Lager, höchstens so viele, wie passen. Ein Eingriff zwischen zwei Takten. Gibt die angenommene Zahl. */
export function putInStore(site: Site, id: number, ware: number, n: number): number {
  const given = Math.min(n, storeRoom(site, id, ware));
  if (given <= 0) return 0;
  const store = site.buildings.get(id)!;
  store.input[ware]! += given;
  wake(site, store);
  return given;
}

/** Nimmt Waren von Hand aus einem Lager. Anders als `takeFromStore` zählt das nicht als geliefert: Es ist nur Umräumen. */
export function takeOutStore(site: Site, id: number, ware: number, n: number): number {
  const store = site.buildings.get(id);
  if (!store || store.type.kind !== 'store') return 0;
  const taken = Math.min(n, store.input[ware] ?? 0);
  if (taken <= 0) return 0;
  store.input[ware]! -= taken;
  wake(site, store);
  return taken;
}

/**
 * Tragen von Hand (Echazwerk, erste Stufe): nimmt bis zu `n` fertige Waren aus einer Quelle oder Werkstatt.
 * Wie `takeFromStore` ein Eingriff zwischen zwei Takten, keine Rechenregel.
 */
export function takeFromMachine(site: Site, id: number, n: number, ware = -1): { ware: number; n: number } | null {
  const b = site.buildings.get(id);
  if (!b || b.type.kind !== 'machine') return null;
  const i = b.output.findIndex((have, k) => have > 0 && (ware < 0 || b.recipe!.outputs[k]![0] === ware));
  const taken = i < 0 ? 0 : Math.min(n, b.output[i]!);
  if (taken <= 0) return null;
  b.output[i]! -= taken;
  updateStatus(site, b);
  wake(site, b);
  return { ware: b.recipe!.outputs[i]![0], n: taken };
}

/** Legt getragene Zutaten in eine Werkstatt, höchstens zwei Rezeptmengen wie von der Bahn. Gibt die angenommene Zahl. */
export function giveToMachine(site: Site, id: number, ware: number, n: number): number {
  const b = site.buildings.get(id);
  if (!b || b.type.kind !== 'machine') return 0;
  const i = b.recipe!.inputs.findIndex(([w]) => w === ware);
  if (i < 0) return 0;
  const given = Math.max(0, Math.min(n, inputLimit(b, i) - b.input[i]!));
  if (given === 0) return 0;
  b.input[i]! += given;
  updateStatus(site, b);
  wake(site, b);
  return given;
}

/** Ändert den Bestand des Orts und weckt alle, die auf genau diese Änderung warten. */
export function changeStock(site: Site, ware: number, by: number): void {
  const old = site.stock[ware]!;
  const now = old + by;
  site.stock[ware] = now;
  const { stockLimit } = site.spec;
  if ((old <= 0 && now > 0) || (old >= stockLimit && now < stockLimit)) for (const yard of site.yards) wake(site, yard);
  if (site.waiting.length > 0 || site.routes.size > 0) wake(site, site.traffic);
}

function visitYard(site: Site, b: BuildingNode): void {
  const accept = (ware: number): boolean => {
    if (site.stock[ware]! >= site.spec.stockLimit) return false;
    changeStock(site, ware, 1);
    return true;
  };
  const next = (): number => {
    if (b.filter < 0 || site.stock[b.filter]! <= 0) return -1;
    changeStock(site, b.filter, -1);
    return b.filter;
  };
  for (;;) {
    const taken = takeRound(site, b, accept);
    if (!giveRound(site, b, next) && !taken) break;
  }
  if (b.filter >= 0 && site.stock[b.filter]! > 0) scheduleOuts(site, b);
}

function visitTarget(site: Site, b: BuildingNode): void {
  takeRound(site, b, (ware) => {
    if (b.filter >= 0 && ware !== b.filter) return false;
    b.total++;
    site.delivered[ware]!++;
    return true;
  });
}

/** Die Kippe nimmt nur Erde, und nur, solange die Halde Platz hat. Sonst staut die Bahn. */
function visitTip(site: Site, b: BuildingNode): void {
  takeRound(site, b, (ware) => {
    if (ware !== WARE.soil || !pile(site, b)) return false;
    b.total++;
    return true;
  });
}

/** Der Erdlader legt Erde von der Halde auf seine Bahnen, so schnell sie sie nehmen. Ist die Halde leer, ruht er. */
function visitScoop(site: Site, b: BuildingNode): void {
  giveRound(site, b, () => {
    if (!unpile(site, b)) return -1;
    b.total++;
    return WARE.soil;
  });
  if (b.deposit && b.deposit.amount > 0) scheduleOuts(site, b);
}
