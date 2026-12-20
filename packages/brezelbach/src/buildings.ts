/**
 * Die 16 Gebäude von Brezelbach (die letzten zwei sind das Spätspiel, #1703) (Plan `docs/spiele/brezelbach.md`, Abschnitt 4).
 *
 * Eigene Kurve, bewusst nicht die Tabelle des eigenständigen Emoji Clickers: Grundpreis der Stufe k ≈ 10 · 12^(k−1),
 * Produktion ≈ 0,1 · 7^(k−1), beides auf runde Werte gebracht. Jedes weitere Stück derselben Art kostet ×1,12.
 */

export type GuildId = 'baker' | 'miller' | 'merchant' | 'innkeeper' | 'monastery' | 'court';

export type BuildingId =
  | 'dough-bowl'
  | 'oven'
  | 'pretzel-shop'
  | 'mill'
  | 'saltworks'
  | 'beehive'
  | 'market-stall'
  | 'tavern'
  | 'monastery'
  | 'bridge'
  | 'fair'
  | 'castle-kitchen'
  | 'dragon-oven'
  | 'royal-bakery'
  | 'bake-academy'
  | 'star-tower';

export interface Building {
  id: BuildingId;
  /** Anzeigename (deutsch). */
  name: string;
  /** Platzhalter, bis die gemalten Bilder da sind (#827). */
  emoji: string;
  guild: GuildId;
  /** Preis des ersten Stücks in Brezeln. */
  baseCost: number;
  /** Brezeln je Sekunde je Stück. */
  rate: number;
}

export interface Guild {
  id: GuildId;
  name: string;
  /** Welche Spiele die Zunft fördern (Phase 2, Zunfttage). */
  patrons: string;
}

/** Preisanstieg je weiterem Stück derselben Art. */
export const PRICE_GROWTH = 1.12;

export const GUILDS: readonly Guild[] = [
  { id: 'baker', name: 'Bäcker', patrons: 'jede Partie' },
  { id: 'miller', name: 'Müller und Salzsieder', patrons: 'Strategie & Brett' },
  { id: 'merchant', name: 'Krämer', patrons: 'Mathe' },
  { id: 'innkeeper', name: 'Wirtsleute', patrons: 'Karten & Stich, Familie & Gesellschaft' },
  { id: 'monastery', name: 'Kloster', patrons: 'Bibel-Quiz, Lernpakete' },
  { id: 'court', name: 'Hof', patrons: 'Narrenhof, Drachenspiel' },
];

export const BUILDINGS: readonly Building[] = [
  { id: 'dough-bowl', name: 'Teigschüssel', emoji: '🥣', guild: 'baker', baseCost: 10, rate: 0.1 },
  { id: 'oven', name: 'Backofen', emoji: '🔥', guild: 'baker', baseCost: 120, rate: 0.8 },
  { id: 'pretzel-shop', name: 'Mutschelstube', emoji: '✴', guild: 'baker', baseCost: 1_500, rate: 5 },
  { id: 'mill', name: 'Mühle am Bach', emoji: '🌾', guild: 'miller', baseCost: 15_000, rate: 30 },
  { id: 'saltworks', name: 'Salzsiederei', emoji: '🧂', guild: 'miller', baseCost: 200_000, rate: 250 },
  { id: 'beehive', name: 'Bienenhaus', emoji: '🐝', guild: 'monastery', baseCost: 2_500_000, rate: 1_500 },
  { id: 'market-stall', name: 'Marktstand', emoji: '🛒', guild: 'merchant', baseCost: 30_000_000, rate: 12_000 },
  { id: 'tavern', name: 'Taverne „Zum Brett & Blatt“', emoji: '🎲', guild: 'innkeeper', baseCost: 400_000_000, rate: 80_000 },
  { id: 'monastery', name: 'Kloster', emoji: '⛪', guild: 'monastery', baseCost: 4e9, rate: 600_000 },
  { id: 'bridge', name: 'Brücke', emoji: '🌉', guild: 'merchant', baseCost: 5e10, rate: 4e6 },
  { id: 'fair', name: 'Jahrmarkt', emoji: '🎪', guild: 'innkeeper', baseCost: 6e11, rate: 3e7 },
  { id: 'castle-kitchen', name: 'Burgküche des Narrenhofs', emoji: '🏰', guild: 'court', baseCost: 8e12, rate: 2e8 },
  { id: 'dragon-oven', name: 'Drachenofen', emoji: '🐉', guild: 'court', baseCost: 8e13, rate: 1.5e9 },
  { id: 'royal-bakery', name: 'Königliche Hofbäckerei', emoji: '👑', guild: 'baker', baseCost: 1e15, rate: 1e10 },
  { id: 'bake-academy', name: 'Mutschelakademie', emoji: '🎓', guild: 'monastery', baseCost: 3e21, rate: 7e10 },
  { id: 'star-tower', name: 'Sternenturm der Bäcker', emoji: '🔭', guild: 'court', baseCost: 4e23, rate: 5e11 },
];

const BY_ID = new Map<string, Building>(BUILDINGS.map((b) => [b.id, b]));

export function buildingById(id: string): Building | undefined {
  return BY_ID.get(id);
}

export function isBuildingId(id: string): id is BuildingId {
  return BY_ID.has(id);
}
