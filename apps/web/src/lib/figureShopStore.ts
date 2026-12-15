import { FIGURE_PART_SLOTS, SHOP_TIER_ORDER, SHOP_TIERS, figureValue, shopKey, shopTier, type FigureSpec, type ShopTier } from '@brett-und-blatt/engine';
import { buyShop, canBuyShop, grantShop, shopCost, shopOwned, tick, type BrezelbachState } from '@brett-und-blatt/brezelbach';
import { deviceCounterId } from './deviceCounter';
import { updateBrezelbach, useBrezelbach } from './brezelbachStore';
import { passSyncSoon } from './playerPass';
import { spendToken } from './vouchers';
import { onClassFlags, shopAllowed } from './classFlags';
import { useSyncExternalStore } from 'react';

/*
 * Laden der Spielfigur (#1603): Besitz und Bezahlung liegen im Brezelbach-Kassenbuch dieses Passes (`shop` je Gerät,
 * beim Abgleich vereinigt; `spent` für die Brezeln im selben Zug), nicht in einem eigenen Speicher. So kann ein Kauf
 * nie die Brezeln buchen und das Teil vergessen, und der Besitz reist mit dem Pass. Die Preise stehen als Daten in der
 * Engine (`player-figure-shop.ts`); der Brezelpreis rechnet das Dorf (`shopCost`).
 */

/** Besitz und Vorrat für die Anzeige; zeichnet neu, sobald sich das Dorf ändert. */
export function useFigureShop(): { state: BrezelbachState; owned: ReadonlySet<string> } {
  const state = useBrezelbach();
  return { state, owned: shopOwned(state) };
}

/** Darf der Laden benutzt werden? Nein, sobald eine Klasse des Passes ihn abgeschaltet hat (#1603). */
export function useShopAllowed(): boolean {
  return useSyncExternalStore(onClassFlags, shopAllowed, () => true);
}

/** Preis in Brezeln für eine Stufe, nach dem Stand des Dorfes. */
export const pretzelPrice = (state: BrezelbachState, tier: ShopTier): number => shopCost(state, SHOP_TIERS[tier].minutes);

/** Kann man die Stufe jetzt mit Backzeit bezahlen? */
export const canPayWithBackzeit = (state: BrezelbachState, tier: ShopTier): boolean => canBuyShop(state, SHOP_TIERS[tier].minutes);

/** Kauft ein Teil mit Backzeit auf diesem Gerät; `true`, wenn es danach dem Pass gehört. */
export function buyFigurePart(slot: string, form: string): boolean {
  const tier = shopTier(slot, form);
  if (!tier || !shopAllowed()) return false;
  const key = shopKey(slot, form);
  const device = deviceCounterId();
  const next = updateBrezelbach((state) => buyShop(tick(state, device, Date.now()).state, device, key, SHOP_TIERS[tier].minutes));
  if (!shopOwned(next).has(key)) return false;
  passSyncSoon(2000);
  return true;
}

/** Stufennummer der Wertmarke (1 schlicht, 2 schön, 3 selten). */
export const tokenTier = (tier: ShopTier): 1 | 2 | 3 => (SHOP_TIER_ORDER.indexOf(tier) + 1) as 1 | 2 | 3;

/** Bezahlt ein Teil mit einer Wertmarke der passenden Stufe (der Server löst sie einmal ein); `true`, wenn es danach gehört. */
export async function buyFigurePartWithToken(slot: string, form: string): Promise<boolean> {
  const tier = shopTier(slot, form);
  if (!tier || !shopAllowed()) return false;
  if (!(await spendToken(tokenTier(tier)))) return false;
  const device = deviceCounterId();
  updateBrezelbach((state) => grantShop(state, device, shopKey(slot, form)));
  passSyncSoon(2000);
  return true;
}

/**
 * Teile, die die gespeicherte Figur schon trägt, gehören ihr: Wer die Figur vor dem Laden gebaut hat, verliert nichts.
 * Ungekauftes wird nie gespeichert (der Baukasten wirft es raus), deshalb ist das gefahrlos und braucht keine Marke.
 */
export function grantWornParts(spec: FigureSpec): void {
  const device = deviceCounterId();
  const keys = [...FIGURE_PART_SLOTS.map((slot) => slot.key), 'muster']
    .map((slot) => [slot, figureValue(spec, slot).form] as const)
    .filter(([slot, form]) => shopTier(slot, form));
  if (keys.length === 0) return;
  const owned = shopOwned(updateBrezelbach((state) => state));
  const missing = keys.filter(([slot, form]) => !owned.has(shopKey(slot, form)));
  if (missing.length === 0) return;
  updateBrezelbach((state) => missing.reduce((current, [slot, form]) => grantShop(current, device, shopKey(slot, form)), state));
  passSyncSoon(2000);
}
