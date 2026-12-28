/**
 * Halteplätze: Lager, deren Träger die Werkstätten in der Nähe bedienen. Alle `period` Takte legt er eine Ware um, entweder als
 * Zutat in eine Werkstatt oder von ihrem Ausgang ins Lager, reihum über die Nachbarn. Er trägt nichts mit sich: Die Ware ist
 * sofort am neuen Platz. Ohne Sortierung füllt er das Lager mit jeder Ware höchstens zur Hälfte, damit eine zweite noch passt.
 */
import { inputLimit } from './fold';
import { schedule, wake } from './site';
import type { BuildingNode, Site } from './site';

/** Freie Felder zwischen zwei Gebäuden, waagerecht und senkrecht der größere Abstand. */
function between(site: Site, a: BuildingNode, b: BuildingNode): number {
  const gap = (from: number, size: number, other: number, width: number): number => Math.max(other - (from + size), from - (other + width), 0);
  const [ax, ay, bx, by] = [a.at % site.width, Math.floor(a.at / site.width), b.at % site.width, Math.floor(b.at / site.width)];
  return Math.max(gap(ax, a.type.width, bx, b.type.width), gap(ay, a.type.height, by, b.type.height));
}

/**
 * Leitet ab, welche Werkstätten jeder Halteplatz bedient. Die Träger gehen im Verkehrsknoten, also erst wenn in der Runde alle
 * Gebäude dran waren: Was eine Bahn abholen kann, nimmt sie zuerst.
 */
export function linkStops(site: Site): void {
  site.stops = [];
  for (const b of site.buildings.values()) {
    b.near = [];
    if (b.type.reach !== undefined) site.stops.push(b);
  }
  if (site.stops.length === 0) return;
  const machines = [...site.buildings.values()].filter((b) => b.type.kind === 'machine').sort((a, b) => a.id - b.id);
  for (const stop of site.stops.sort((a, b) => a.id - b.id)) {
    for (const machine of machines) {
      if (between(site, stop, machine) > stop.type.reach!) continue;
      stop.near.push(machine);
      machine.near.push(stop);
    }
  }
  wake(site, site.traffic);
}

/** Bis hierher füllt der Träger das Lager mit einer Ware. */
export const carryLimit = (stop: BuildingNode): number => (stop.filter >= 0 ? stop.type.capacity! : stop.type.capacity! >> 1);

interface Job { machine: BuildingNode; ware: number; slot: number; deliver: boolean }

/** Nächste Arbeit des Trägers, ab der Werkstatt nach der zuletzt bedienten. */
function findJob(stop: BuildingNode): Job | null {
  const { near, input } = stop;
  if (near.length === 0) return null;
  const content = input.reduce((sum, n) => sum + n, 0);
  let start = near.findIndex((m) => m.id > stop.step);
  if (start < 0) start = 0;
  for (let k = 0; k < near.length; k++) {
    const machine = near[(start + k) % near.length]!;
    const recipe = machine.recipe!;
    for (let slot = 0; slot < recipe.inputs.length; slot++) {
      const ware = recipe.inputs[slot]![0];
      if (input[ware]! > 0 && machine.input[slot]! < inputLimit(machine, slot)) return { machine, ware, slot, deliver: true };
    }
    if (content >= stop.type.capacity!) continue;
    for (let slot = 0; slot < recipe.outputs.length; slot++) {
      const ware = recipe.outputs[slot]![0];
      if (machine.output[slot]! > 0 && (stop.filter < 0 || stop.filter === ware) && input[ware]! < carryLimit(stop)) {
        return { machine, ware, slot, deliver: false };
      }
    }
  }
  return null;
}

/** Trägergang im Takt des Halteplatzes. `true`, wenn eine Ware umgelegt wurde. */
export function carry(site: Site, stop: BuildingNode): boolean {
  if (stop.went === site.tick) return false;
  const job = findJob(stop);
  if (!job) return false;
  const period = stop.type.period!;
  const later = (): void => {
    const next = (Math.floor(site.tick / period) + 1) * period;
    if (stop.alarm === next) return;
    stop.alarm = next;
    schedule(site, site.traffic, next);
  };
  if (site.tick % period !== 0) {
    later();
    return false;
  }
  const { machine, ware, slot, deliver } = job;
  if (deliver) {
    stop.input[ware]!--;
    machine.input[slot]!++;
  } else {
    machine.output[slot]!--;
    stop.input[ware]!++;
  }
  stop.went = site.tick;
  stop.step = machine.id;
  wake(site, machine);
  wake(site, stop);
  later();
  return true;
}
