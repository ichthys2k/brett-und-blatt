/* Ausrüstung als Daten. Namen sind Anzeigetexte; die Wirkung steht in `sim.ts`. */

export type ItemCategory = 'launcher' | 'ball' | 'warm' | 'clothing' | 'move' | 'trick';
export type Rarity = 1 | 2 | 3 | 4;
export const RARITY_NAMES: Readonly<Record<Rarity, string>> = { 1: 'Einfach', 2: 'Gut', 3: 'Selten', 4: 'Besonders' };

export type ItemType =
  | 'sling' | 'arm' | 'balloon'
  | 'ice' | 'slush' | 'powder'
  | 'cocoa' | 'soup' | 'bottle'
  | 'scarf' | 'beanie' | 'jacket'
  | 'spring' | 'snowshoes' | 'glider'
  | 'umbrella' | 'wallkit' | 'bell';

export interface ItemDef {
  name: string;
  category: ItemCategory;
  /** Häufigkeit beim Verteilen. */
  weight: number;
}

export const ITEMS: Readonly<Record<ItemType, ItemDef>> = {
  sling: { name: 'Schleuder', category: 'launcher', weight: 8 },
  arm: { name: 'Wurfarm', category: 'launcher', weight: 6 },
  balloon: { name: 'Ballonschleuder', category: 'launcher', weight: 3 },
  ice: { name: 'Eisbälle', category: 'ball', weight: 5 },
  slush: { name: 'Matschbälle', category: 'ball', weight: 5 },
  powder: { name: 'Pulverbälle', category: 'ball', weight: 3 },
  cocoa: { name: 'Kakao', category: 'warm', weight: 9 },
  soup: { name: 'Suppe', category: 'warm', weight: 5 },
  bottle: { name: 'Wärmflasche', category: 'warm', weight: 2 },
  scarf: { name: 'Schal', category: 'clothing', weight: 7 },
  beanie: { name: 'Mütze', category: 'clothing', weight: 7 },
  jacket: { name: 'Jacke', category: 'clothing', weight: 6 },
  spring: { name: 'Sprungfeder', category: 'move', weight: 3 },
  snowshoes: { name: 'Schneeschuhe', category: 'move', weight: 3 },
  glider: { name: 'Gleitschirm', category: 'move', weight: 3 },
  umbrella: { name: 'Regenschirm', category: 'trick', weight: 5 },
  wallkit: { name: 'Schneewall-Bausatz', category: 'trick', weight: 3 },
  bell: { name: 'Glöckchen', category: 'trick', weight: 1 },
};
export const ITEM_TYPES = Object.keys(ITEMS) as ItemType[];

export interface LauncherDef {
  minSpeed: number;
  maxSpeed: number;
  cooldown: number;
  cost: number;
  splash: boolean;
}
export const HAND: LauncherDef = { minSpeed: 6, maxSpeed: 17, cooldown: 1, cost: 1, splash: false };
export const LAUNCHERS: Readonly<Record<'sling' | 'arm' | 'balloon', LauncherDef>> = {
  sling: { minSpeed: 8, maxSpeed: 23, cooldown: 1.1, cost: 1, splash: false },
  arm: { minSpeed: 8, maxSpeed: 27, cooldown: 0.95, cost: 1, splash: false },
  balloon: { minSpeed: 6, maxSpeed: 17, cooldown: 2, cost: 2, splash: true },
};
/** Jede Seltenheitsstufe über der ersten verkürzt die Pause und erhöht das Tempo um diesen Anteil. */
export const RARITY_BONUS = 0.06;

export const WARM_ITEMS: Readonly<Record<'cocoa' | 'soup' | 'bottle', { rest: number; warmth: number }>> = {
  cocoa: { rest: 3, warmth: 1 },
  soup: { rest: 4.5, warmth: 2 },
  bottle: { rest: 6, warmth: 3 },
};

/** Treffer, die Kleidung abfängt (höchstens 3). */
export const clothingHits = (rarity: Rarity): number => Math.min(3, rarity);
/** Stückzahl beim Fund. */
export function foundCount(type: ItemType, rarity: Rarity): number {
  if (type === 'umbrella') return 1 + rarity;
  if (ITEMS[type].category === 'ball') return 2 + rarity;
  if (ITEMS[type].category === 'warm') return rarity >= 3 ? 2 : 1;
  return 1;
}
