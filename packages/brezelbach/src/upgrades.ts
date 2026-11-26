import { BUILDINGS, buildingById, type BuildingId, type GuildId } from './buildings';

/*
 * Verbesserungen (#835, Plan Abschnitt 6, Phase 2): je Gebäude drei Verbesserungen, freigeschaltet bei 1, 10 und
 * 25 Stück, jede verdoppelt den Ertrag dieser Art; dazu je Zunft eine Synergie („+2 % je …“). Eigene Namen und
 * Zahlen. Gekauft wird je Gerät als nur wachsender Zähler, damit der Abgleich (#824) nichts verliert.
 */

export type UpgradeKind = 'building' | 'synergy';

export interface Upgrade {
  id: string;
  kind: UpgradeKind;
  name: string;
  /** Wirkung in einem Satz. */
  text: string;
  /** Welches Gebäude profitiert. */
  building: BuildingId;
  /** Ab so vielen Stück des Gebäudes kaufbar. */
  threshold: number;
  /** Preis in Brezeln. */
  cost: number;
  /** Synergie: je Stück dieses Gebäudes … */
  source?: BuildingId;
  /** … so viel Prozent mehr. */
  percent?: number;
}

/** Schwellen und Preisfaktoren der drei Verbesserungen je Gebäude. */
export const UPGRADE_TIERS: readonly { threshold: number; costFactor: number }[] = [
  { threshold: 1, costFactor: 5 },
  { threshold: 10, costFactor: 50 },
  { threshold: 25, costFactor: 500 },
];

const NAMES: Record<BuildingId, readonly [string, string, string]> = {
  'dough-bowl': ['Holzlöffel', 'Knetbrett', 'Sauerteig-Ansatz'],
  oven: ['Steinofen', 'Schamottplatten', 'Ofenschieber aus Buche'],
  'pretzel-shop': ['Schlingtisch', 'Laugenbecken', 'Brezelfenster'],
  mill: ['Wasserrad', 'Mahlsteine aus Basalt', 'Feine Mehlsiebe'],
  saltworks: ['Siedepfanne', 'Gradierwerk', 'Salzträger'],
  beehive: ['Bienenkörbe', 'Blumenwiese', 'Honigschleuder'],
  'market-stall': ['Messingwaage', 'Sonnensegel', 'Marktglocke'],
  tavern: ['Spieltische', 'Kakaokessel', 'Kachelofen'],
  monastery: ['Klostergarten', 'Schreibstube', 'Glockenturm'],
  bridge: ['Zollhäuschen', 'Laternen', 'Steinbögen'],
  fair: ['Karussell', 'Lebkuchenstand', 'Gauklerbühne'],
  'castle-kitchen': ['Kupferkessel', 'Hofkonditor', 'Königliche Speisekammer'],
  'dragon-oven': ['Drachenschuppen-Ofen', 'Glutnest', 'Funkenfang'],
  'royal-bakery': ['Goldene Backbleche', 'Kronenbrezel', 'Hoflieferant'],
};

/** Je Zunft eine Synergie: das Zielgebäude backt mehr je Stück des Quellgebäudes. */
const SYNERGIES: readonly { guild: GuildId; name: string; building: BuildingId; source: BuildingId; percent: number }[] = [
  { guild: 'baker', name: 'Grobes Salz', building: 'pretzel-shop', source: 'saltworks', percent: 2 },
  { guild: 'miller', name: 'Mehlkundschaft', building: 'mill', source: 'pretzel-shop', percent: 2 },
  { guild: 'monastery', name: 'Blüten aus dem Klostergarten', building: 'beehive', source: 'monastery', percent: 2 },
  { guild: 'merchant', name: 'Honig auf dem Markt', building: 'market-stall', source: 'beehive', percent: 2 },
  { guild: 'innkeeper', name: 'Gäste vom Markt', building: 'tavern', source: 'market-stall', percent: 2 },
  { guild: 'court', name: 'Gaukler zu Gast', building: 'castle-kitchen', source: 'fair', percent: 2 },
];

/** Ab so vielen Stück des Zielgebäudes ist eine Synergie kaufbar; Preis = Grundpreis × Faktor. */
export const SYNERGY_THRESHOLD = 10;
export const SYNERGY_COST_FACTOR = 200;

export const UPGRADES: readonly Upgrade[] = [
  ...BUILDINGS.flatMap((b) =>
    UPGRADE_TIERS.map((tier, i) => ({
      id: `${b.id}-${i + 1}`,
      kind: 'building' as const,
      name: NAMES[b.id][i]!,
      text: `${b.name} ×2`,
      building: b.id,
      threshold: tier.threshold,
      cost: b.baseCost * tier.costFactor,
    })),
  ),
  ...SYNERGIES.map((s) => ({
    id: `synergy-${s.guild}`,
    kind: 'synergy' as const,
    name: s.name,
    text: `${buildingById(s.building)!.name} +${s.percent} % je ${buildingById(s.source)!.name}`,
    building: s.building,
    threshold: SYNERGY_THRESHOLD,
    cost: buildingById(s.building)!.baseCost * SYNERGY_COST_FACTOR,
    source: s.source,
    percent: s.percent,
  })),
];

const BY_ID = new Map(UPGRADES.map((u) => [u.id, u]));

export function upgradeById(id: string): Upgrade | undefined {
  return BY_ID.get(id);
}

export function isUpgradeId(id: string): boolean {
  return BY_ID.has(id);
}
