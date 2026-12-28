/**
 * Werkzeugleiter Hand, Stein, Eisen: was ein Werkzeug kann, was es kostet, und was als Nächstes dran ist. Man wechselt nie von
 * Hand: Am Baum gilt die Axt, sonst die Hacke, immer die beste. Werkzeuge nutzen sich nicht ab.
 */
import type { Bag, Gear, Tier, ToolId } from '@brett-und-blatt/werkort';
import { canPay, iron, pay, stone, wood, type Recipe } from './recipes';

/** Kraft je Stich bzw. Schlag. Startwerte, mit Kindern nicht erprobt. Von Hand fällt eine Fichte in gut zwei Sekunden. */
export const TOOL_POWER: Readonly<Record<ToolId, readonly [hand: number, stone: number, iron: number]>> = {
  hoe: [10, 20, 40],
  axe: [4, 10, 20],
};

export interface Upgrade extends Recipe {
  id: `${'stone' | 'iron'}-${ToolId}`;
  tool: ToolId;
  tier: Exclude<Tier, 0>;
  /** Nur an der Werkbank. Die Steinaxt geht ohne: Sonst käme man nie zum Holz für die Bank. */
  bench: boolean;
}

/** In der Reihenfolge, in der man sie bauen kann. Eisen kommt aus dem Lehmofen. */
export const UPGRADES: readonly Upgrade[] = [
  { id: 'stone-axe', name: 'Steinaxt', tool: 'axe', tier: 1, bench: false, text: 'Bäume fallen mehr als doppelt so schnell.', needs: [wood(2), stone(2)] },
  { id: 'stone-hoe', name: 'Steinhacke', tool: 'hoe', tier: 1, bench: true, text: 'Du gräbst doppelt so schnell, auch Bohnerz.', needs: [wood(3), stone(2)] },
  { id: 'iron-axe', name: 'Eisenaxt', tool: 'axe', tier: 2, bench: true, text: 'Doppelt so schnell wie die Steinaxt.', needs: [wood(2), iron(2)] },
  { id: 'iron-hoe', name: 'Eisenhacke', tool: 'hoe', tier: 2, bench: true, text: 'Doppelt so schnell wie die Steinhacke.', needs: [wood(3), iron(2)] },
];

/** `owned`: schon da, auch wenn man inzwischen ein besseres hat. `before`: Erst kommt die Stufe davor. `bench`: Man steht nicht an der Werkbank. */
export type UpgradeState = 'ready' | 'missing' | 'before' | 'bench' | 'owned';

export function upgradeState(upgrade: Upgrade, bag: Bag, gear: Gear, atBench: boolean): UpgradeState {
  const have = gear.tools[upgrade.tool];
  if (have >= upgrade.tier) return 'owned';
  if (have < upgrade.tier - 1) return 'before';
  if (!canPay(upgrade.needs, bag)) return 'missing';
  return upgrade.bench && !atBench ? 'bench' : 'ready';
}

/** Der Beutel ohne das, was der Bau verbraucht; nur bei `ready`. */
export const payFor = (upgrade: Upgrade, bag: Bag): Bag => pay(upgrade.needs, bag);

/** Ohne Steinhacke ist Bohnerz zu hart. */
export const ORE_TIER: Tier = 1;
