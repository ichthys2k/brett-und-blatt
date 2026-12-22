import { atHome, heroDef, refreshStats } from './core';
import { SLOTS, maxRank } from './heroes';
import { ITEMS, SELL_SHARE, itemIndex, priceFor } from './items';
import type { Hero } from './types';

/* Fähigkeitspunkte verteilen und an der Bude einkaufen. */

export function spendPoint(h: Hero, slot: number): boolean {
  if (h.points <= 0 || slot < 0 || slot > 3 || h.ranks[slot]! >= maxRank(SLOTS[slot]!, h.level)) return false;
  h.ranks[slot]! += 1;
  h.points -= 1;
  return true;
}

export function spendAuto(h: Hero): void {
  while (h.points > 0) {
    const order = heroDef(h).order;
    // Der Reihe nach, was laut Empfehlung bis zu dieser Stufe noch fehlt; sonst irgendetwas Erlaubtes.
    let done = false;
    for (let i = 0; i < h.level && !done; i += 1) {
      const slot = SLOTS.indexOf(order[i]!);
      const want = order.slice(0, i + 1).filter((o) => o === order[i]).length;
      if (h.ranks[slot]! < want) done = spendPoint(h, slot);
    }
    for (let slot = 0; slot < 4 && !done; slot += 1) done = spendPoint(h, slot);
    if (!done) return;
  }
}

export function buyItem(h: Hero, index: number): boolean {
  if (!ITEMS[index] || !atHome(h)) return false;
  const { price, slot } = priceFor(h.items, index);
  if (h.cookies < price) return false;
  const into = slot >= 0 ? slot : h.items.indexOf(-1);
  if (into < 0) return false;
  h.cookies -= price;
  h.items[into] = index;
  refreshStats(h);
  return true;
}
export function sellItem(h: Hero, slot: number): boolean {
  const def = ITEMS[h.items[slot] ?? -1];
  if (!def || !atHome(h)) return false;
  h.items[slot] = -1;
  h.cookies += Math.round(def.price * SELL_SHARE);
  refreshStats(h);
  return true;
}
/** Nächstes empfohlenes Stück (Nummer) oder −1. */
export function nextBuy(h: Hero): number {
  const owned = (id: string): boolean => h.items.includes(itemIndex(id)) || ITEMS.some((i) => i.from === id && h.items.includes(itemIndex(i.id)));
  for (const id of heroDef(h).build) if (!owned(id)) return itemIndex(id);
  return -1;
}
export function buyAuto(h: Hero): void {
  for (let i = nextBuy(h); i >= 0; i = nextBuy(h)) if (!buyItem(h, i)) return;
}
