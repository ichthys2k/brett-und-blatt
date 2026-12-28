/** Was als Nächstes dran ist: ein Ziel nach dem anderen von der Steinaxt bis zur Eisenhacke. Texte und Reihenfolge stehen nur hier. */
import type { Bag, Gear, Station } from '@brett-und-blatt/werkort';
import { waresOf, type Need } from './recipes';
import { BUILDINGS, SMELT, smelted } from './stations';
import { UPGRADES } from './tools';

export interface Goal {
  /** Kennung des Handgriffs, z. B. `axe:wood`, `oven:make` oder `iron:stoke`. */
  step: string;
  /** Wofür und was jetzt zu tun ist. */
  title: string;
  lines: { label: string; have: number; need: number }[];
}

/** Wo man etwas herbekommt; `null` = nicht aus dem Boden oder Wald. */
const HOW: Readonly<Record<string, string>> = {
  wood: 'fälle einen Baum', limestone: 'grabe an den Felsen', clay: 'grabe an der Erzader', 'bog-iron': 'grabe an der Erzader',
};

function collect(prefix: string, name: string, needs: readonly Need[], bag: Bag, ready: string): Goal {
  const open = needs.find(({ key, count }) => waresOf(bag, key) < count);
  return { step: `${prefix}:${open ? open.key : 'make'}`, title: `${name}: ${open ? HOW[open.key]! : ready}`, lines: needs.map(({ key, name: label, count }) => ({ label, have: waresOf(bag, key), need: count })) };
}

/** Das nächste Ziel; `null` = alles gebaut. */
export function nextGoal(bag: Bag, gear: Gear, stations: readonly Station[], now: number): Goal | null {
  const upgrade = (id: string) => UPGRADES.find((u) => u.id === id)!;
  const has = (kind: Station['kind']) => stations.some((s) => s.kind === kind);
  const [axe, hoe] = [upgrade('stone-axe'), upgrade('stone-hoe')];
  if (gear.tools.axe === 0) return collect('axe', axe.name, axe.needs, bag, 'öffne „Werkstatt“');
  if (!has('bench')) return collect('bench', BUILDINGS.bench.name, BUILDINGS.bench.needs, bag, 'öffne „Werkstatt“');
  if (gear.tools.hoe === 0) return collect('hoe', hoe.name, hoe.needs, bag, 'geh zur Werkbank');
  if (gear.tools.axe === 2 && gear.tools.hoe === 2) return null;
  if (!has('oven')) return collect('oven', BUILDINGS.oven.name, BUILDINGS.oven.needs, bag, 'öffne „Werkstatt“');

  const next = UPGRADES.find((u) => u.tier === 2 && gear.tools[u.tool] < 2)!;
  const need = next.needs.find((n) => n.key === 'iron')!.count;
  const lack = need - waresOf(bag, 'iron');
  if (lack <= 0) return collect('iron', next.name, next.needs, bag, 'geh zur Werkbank');
  const ovens = stations.filter((s) => s.kind === 'oven');
  const loaded = ovens.reduce((sum, s) => sum + s.load, 0);
  const done = ovens.reduce((sum, s) => sum + smelted(s, now), 0);
  if (loaded >= lack) return { step: done >= lack ? 'iron:take' : 'iron:wait', title: `${next.name}: ${done >= lack ? 'leere den Ofen' : 'der Ofen schmilzt'}`, lines: [{ label: 'Eisen', have: Math.min(need, waresOf(bag, 'iron') + done), need }] };
  const goal = collect('iron', next.name, SMELT.needs.map((n) => ({ ...n, count: n.count * (lack - loaded) })), bag, 'fülle den Ofen');
  return goal.step === 'iron:make' ? { ...goal, step: 'iron:stoke' } : goal;
}
