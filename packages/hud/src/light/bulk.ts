import { freeSpaceFor } from './containers';
import type { HudIntent } from './intents';
import type { Container, ItemDef } from './items';

/*
 * Sammelknöpfe im Kistenfenster (Plan „Inventar und Crafting“, Etappe 4): „Alles nehmen“, „Passendes ablegen“, „Sortieren“.
 * Reine Rechnung: Es entstehen nur gewöhnliche Zugvorschläge (`quick`, `sort`), die denselben Weg gehen wie die Bedienung von
 * Hand (Prüfung, Raumleitung, Ratenbremse). Die Vorschläge gehen nacheinander hinaus, darum vom letzten Platz zum ersten:
 * Verschwindet ein Stapel aus einem Zählbeutel, rücken nur die Plätze dahinter nach, und die sind dann schon erledigt.
 */

export type BulkAction = 'takeAll' | 'deposit' | 'sort';

export const BULK_LABELS: Readonly<Record<BulkAction, string>> = { takeAll: 'Alles nehmen', deposit: 'Passendes ablegen', sort: 'Sortieren' };

/**
 * Zugvorschläge eines Sammelknopfs. `deposit` legt aus dem Beutel nur Arten ab, die schon in der Kiste liegen und noch
 * hineinpassen. `takeAll` nimmt je Art nur so viel, wie der Beutel fasst; der Rest bleibt in der Kiste (die Raumleitung
 * kennt den Beutel eines Gasts nicht, zu viel Genommenes ginge sonst verloren). `limit` kürzt auf so viele Vorschläge (Kisten, die nur wenige Schritte auf einmal annehmen).
 */
export function bulkIntents(action: BulkAction, bag: Container, chest: Container, defs: readonly ItemDef[], limit = Number.POSITIVE_INFINITY): HudIntent[] {
  if (action === 'sort') return chest.slots.some((s) => s !== null) ? [{ type: 'sort', container: chest.id }] : [];
  const source = action === 'takeAll' ? chest : bag;
  const kinds = new Set(chest.slots.flatMap((s) => (s ? [s.item] : [])));
  const out: HudIntent[] = [];
  const room = new Map<string, number>();
  for (let index = source.slots.length - 1; index >= 0 && out.length < limit; index -= 1) {
    const stack = source.slots[index];
    if (!stack) continue;
    if (action === 'deposit' && (!kinds.has(stack.item) || freeSpaceFor(chest, defs, stack.item, stack.state) <= 0)) continue;
    const from = { container: source.id, index };
    if (action === 'deposit') {
      out.push({ type: 'quick', from });
      continue;
    }
    const free = room.get(stack.item) ?? freeSpaceFor(bag, defs, stack.item, stack.state);
    const count = Math.min(stack.count, free);
    if (count <= 0) continue;
    room.set(stack.item, free - count);
    out.push(count < stack.count ? { type: 'quick', from, count } : { type: 'quick', from });
  }
  return out;
}
