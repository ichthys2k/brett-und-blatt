/*
 * Laden der Spielfigur (#1603, Wunsch Cornelius 15.12.2026): Die Figur startet schlicht, Kleidung und Zubehör kauft
 * man mit Backzeit (Brezelbach) oder mit einer Wertmarke aus Sternen (Home Assistant). Dieses Modul ist reine Daten:
 * welche Teile zum Start gehören, welche Ehrengaben bleiben (Pokale, Stempel, Siege) und welche Preisstufe jedes
 * übrige Teil hat. Bezahlt wird vom Backzeit-Konto in `packages/brezelbach` (`backzeitAccount`), nicht mit Brezeln. Kein Zufall, kein wechselndes Angebot, kein Handel; was einmal gekauft ist, bleibt für immer.
 *
 * Teile heißen `<platz>:<form>` wie in `NEED` (`player-figure.ts`): Hut, Brille und Halsteil gelten für Kind und Tier
 * gleich (`thut` = `hut`, `tbrille` = `brille`, `thals` = `extra`), `muster` ist das Fellmuster des Tieres. Gesicht,
 * Haut, Statur, Ohren und alle Farben sind immer frei und stehen nicht hier.
 */

export type ShopTier = 'schlicht' | 'schoen' | 'selten';

/** Preise je Stufe: Backzeit in Minuten und Wertmarke in Sternen (Sterne bleiben, wie sie waren; 1 Stern entsprach 6,7 Minuten). */
export const SHOP_TIERS: Readonly<Record<ShopTier, { minutes: number; stars: number; label: string }>> = {
  schlicht: { minutes: 100, stars: 9, label: 'Schlicht' },
  schoen: { minutes: 300, stars: 27, label: 'Schön' },
  selten: { minutes: 1000, stars: 90, label: 'Selten' },
};

export const SHOP_TIER_ORDER: readonly ShopTier[] = ['schlicht', 'schoen', 'selten'];

/** Teile, die jede Figur von Anfang an hat (außer „keine“, das nie gesperrt ist). */
export const FIGURE_START: readonly string[] = ['haare:kurz', 'haare:keine', 'oben:tshirt', 'unten:hose', 'schuhe:turnschuh', 'schuhe:keine'];

/** Preisstufe je Teil. Ehrengaben (`NEED` in `player-figure.ts`) und Startteile stehen nicht hier. */
const SHOP: Readonly<Record<ShopTier, readonly string[]>> = {
  schlicht: [
    'haare:lang', 'haare:zoepfe', 'haare:igel', 'haare:stoppel', 'haare:seitlich',
    'hut:muetze', 'hut:kappe', 'hut:schleife', 'hut:blumen', 'hut:bandana',
    'brille:rund', 'brille:eckig', 'brille:sonne',
    'oben:pulli', 'oben:ringel',
    'unten:kurz', 'unten:rock', 'unten:latz',
    'schuhe:stiefel',
    'extra:schal', 'extra:rucksack', 'extra:halsband', 'extra:fliege',
  ],
  schoen: [
    'haare:locken', 'haare:dutt', 'haare:undercut', 'haare:zopf', 'haare:wuschel',
    'hut:barett', 'hut:kapuze', 'hut:narrenkappe',
    'brille:maske', 'brille:augenklappe', 'brille:monokel',
    'oben:kleid', 'oben:lederwams',
    'unten:reithose',
    'schuhe:stulpenstiefel', 'schuhe:schnabelschuhe',
    'extra:amulett', 'extra:halskrause', 'extra:marotte',
    'muster:punkte', 'muster:streifen', 'muster:bauch',
  ],
  selten: ['hut:zauberhut', 'oben:kapuzenmantel', 'oben:wappenrock', 'oben:narrenwams', 'unten:pluderhose', 'unten:narrenbeine', 'extra:laute'],
};

const TIER_OF = new Map<string, ShopTier>(SHOP_TIER_ORDER.flatMap((tier) => SHOP[tier].map((key): [string, ShopTier] => [key, tier])));

const ALIAS: Readonly<Record<string, string>> = { thut: 'hut', tbrille: 'brille', thals: 'extra' };

/** Schlüssel eines Teils: Platz (Tier-Plätze wie die des Kindes) und Form. */
export const shopKey = (slot: string, form: string): string => `${ALIAS[slot] ?? slot}:${form}`;

/** Preisstufe eines Teils; `undefined`, wenn es nicht im Laden steht (Startteil, Ehrengabe oder immer frei). */
export const shopTier = (slot: string, form: string): ShopTier | undefined => TIER_OF.get(shopKey(slot, form));

/** Alle Teile im Laden mit ihrer Stufe (für Tests und den Laden). */
export function shopItems(): readonly { key: string; tier: ShopTier }[] {
  return [...TIER_OF].map(([key, tier]) => ({ key, tier }));
}
