/** Woraus man etwas baut, und wie der Beutel dafür bezahlt. */
import { WARES } from '@brett-und-blatt/fabrik';
import { MATERIALS, UNITS_PER_WARE } from '@brett-und-blatt/gelaende';
import { amountOf, changeMaterial, changeWare, type Bag } from '@brett-und-blatt/werkort';

/** `key` ist der Schlüssel einer Ware oder eines Stoffs. */
export interface Need {
  key: string;
  name: string;
  count: number;
}

export interface Recipe {
  name: string;
  /** Wozu es gut ist, für Kinder. */
  text: string;
  needs: readonly Need[];
}

export const wood = (count: number): Need => ({ key: 'wood', name: 'Holz', count });
export const stone = (count: number): Need => ({ key: 'limestone', name: 'Kalkstein', count });
export const clay = (count: number): Need => ({ key: 'clay', name: 'Lehm', count });
export const iron = (count: number): Need => ({ key: 'iron', name: 'Eisen', count });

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

export const canPay = (needs: readonly Need[], bag: Bag): boolean => needs.every(({ key, count }) => waresOf(bag, key) >= count);
/** Nur, wenn `canPay`. */
export const pay = (needs: readonly Need[], bag: Bag): Bag => needs.reduce(take, bag);
/** Legt Waren in den Beutel, Stoffe wieder als Stoff, damit man sie ausschütten kann. */
export const give = (needs: readonly Need[], bag: Bag): Bag =>
  needs.reduce((now, { key, count }) => {
    const material = materialId(key);
    return material === null ? changeWare(now, wareId(key)!, count) : changeMaterial(now, material, count * UNITS_PER_WARE);
  }, bag);
export const sizeOf = (needs: readonly Need[]): number => needs.reduce((sum, { count }) => sum + count, 0) * UNITS_PER_WARE;

const list = (parts: readonly string[]): string => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} und ${parts.at(-1)!}` : parts.join(''));
export const needsText = (needs: readonly Need[]): string => list(needs.map(({ name, count }) => `${count} ${name}`));

/** Was noch fehlt, in Worten; `null` = alles da. */
export function lackText(needs: readonly Need[], bag: Bag): string | null {
  const lacking = needs.map((n) => ({ ...n, count: n.count - waresOf(bag, n.key) })).filter(({ count }) => count > 0);
  return lacking.length === 0 ? null : `Es ${lacking.length === 1 && lacking[0]!.count === 1 ? 'fehlt' : 'fehlen'} ${needsText(lacking)}.`;
}
