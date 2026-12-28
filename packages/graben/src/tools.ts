/**
 * Werkzeugleiter Hand, Stein, Eisen: was ein Werkzeug kann, was es kostet, und was als Nächstes dran ist. Man wechselt nie von
 * Hand: Am Baum gilt die Axt, sonst die Hacke, immer die beste. Werkzeuge nutzen sich nicht ab.
 */
import { MATERIALS, UNITS_PER_WARE } from '@brett-und-blatt/gelaende';
import { amountOf, changeMaterial, changeWare, type Bag, type Gear, type Tier, type ToolId } from '@brett-und-blatt/werkort';
import { WARES } from '@brett-und-blatt/fabrik';

/** Kraft je Stich bzw. Schlag. Startwerte, mit Kindern nicht erprobt. Von Hand fällt eine Fichte in gut zwei Sekunden. */
export const TOOL_POWER: Readonly<Record<ToolId, readonly [hand: number, stone: number, iron: number]>> = {
  hoe: [10, 20, 40],
  axe: [4, 10, 20],
};

/** `key` ist der Schlüssel einer Ware oder eines Stoffs. */
export interface Need {
  key: string;
  name: string;
  count: number;
}

export interface Upgrade {
  /** Zugleich Kennung des fertigen Werkzeugs in der Anzeige. */
  id: `${'stone' | 'iron'}-${ToolId}`;
  name: string;
  tool: ToolId;
  tier: Exclude<Tier, 0>;
  /** Wozu es gut ist, für Kinder. */
  text: string;
  needs: readonly Need[];
}

const wood = (count: number): Need => ({ key: 'wood', name: 'Holz', count });
const stone = (count: number): Need => ({ key: 'limestone', name: 'Kalkstein', count });
const iron = (count: number): Need => ({ key: 'iron', name: 'Eisen', count });

/** In der Reihenfolge, in der man sie bauen kann. Eisen entsteht erst am Ofen (D3). */
export const UPGRADES: readonly Upgrade[] = [
  { id: 'stone-axe', name: 'Steinaxt', tool: 'axe', tier: 1, text: 'Bäume fallen mehr als doppelt so schnell.', needs: [wood(2), stone(2)] },
  { id: 'stone-hoe', name: 'Steinhacke', tool: 'hoe', tier: 1, text: 'Du gräbst doppelt so schnell.', needs: [wood(3), stone(2)] },
  { id: 'iron-axe', name: 'Eisenaxt', tool: 'axe', tier: 2, text: 'Doppelt so schnell wie die Steinaxt.', needs: [wood(2), iron(2)] },
  { id: 'iron-hoe', name: 'Eisenhacke', tool: 'hoe', tier: 2, text: 'Doppelt so schnell wie die Steinhacke.', needs: [wood(3), iron(2)] },
];

const materialId = (key: string): number | null => MATERIALS.find((m) => m.key === key)?.id ?? null;
const wareId = (key: string): number | null => WARES.find((w) => w.key === key)?.id ?? null;

/** Ganze Waren im Beutel, gleich ob gegrabener Stoff oder Ware. */
export function waresOf(bag: Bag, key: string): number {
  const material = materialId(key);
  const ware = wareId(key);
  return (material === null ? 0 : Math.floor(amountOf(bag.materials, material) / UNITS_PER_WARE)) + (ware === null ? 0 : amountOf(bag.wares, ware));
}

function take(bag: Bag, { key, count }: Need): Bag {
  const material = materialId(key);
  const dug = material === null ? 0 : Math.min(count, Math.floor(amountOf(bag.materials, material) / UNITS_PER_WARE));
  const rest = dug > 0 ? changeMaterial(bag, material!, -dug * UNITS_PER_WARE) : bag;
  return count > dug ? changeWare(rest, wareId(key)!, dug - count) : rest;
}

/** `owned`: schon da, auch wenn man inzwischen ein besseres hat. `before`: Erst kommt die Stufe davor. */
export type UpgradeState = 'ready' | 'missing' | 'before' | 'owned';

export function upgradeState(upgrade: Upgrade, bag: Bag, gear: Gear): UpgradeState {
  const have = gear.tools[upgrade.tool];
  if (have >= upgrade.tier) return 'owned';
  if (have < upgrade.tier - 1) return 'before';
  return upgrade.needs.every(({ key, count }) => waresOf(bag, key) >= count) ? 'ready' : 'missing';
}

/** Der Beutel ohne das, was der Bau verbraucht; nur bei `ready`. */
export const payFor = (upgrade: Upgrade, bag: Bag): Bag => upgrade.needs.reduce(take, bag);

/** Das nächste Werkzeug, das man ohne Ofen bauen kann; `null` = alle da. */
export const nextUpgrade = (gear: Gear): Upgrade | null => UPGRADES.find((u) => u.tier === 1 && gear.tools[u.tool] === 0) ?? null;
