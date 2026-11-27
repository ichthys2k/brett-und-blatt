import { BUILDINGS, buildingById, type BuildingId, type GuildId } from './buildings';

/*
 * Verbesserungen (#835, Plan Abschnitt 6, Phase 2): je Gebäude drei Verbesserungen, freigeschaltet bei 1, 10 und
 * 25 Stück, jede verdoppelt den Ertrag dieser Art; dazu je Zunft eine Synergie („+2 % je …“). Eigene Namen und
 * Zahlen. Gekauft wird je Gerät als nur wachsender Zähler, damit der Abgleich (#824) nichts verliert.
 */

export type UpgradeKind = 'building' | 'synergy' | 'click';

export interface Upgrade {
  id: string;
  kind: UpgradeKind;
  name: string;
  /** Wirkung in einem Satz. */
  text: string;
  /** Welches Gebäude profitiert (bei `click` keines). */
  building?: BuildingId;
  /**
   * Ab so viel kaufbar; die Bedeutung hängt von der Art ab: `building` und `synergy` = Stück des Gebäudes,
   * `click` = geschlungene Brezeln insgesamt.
   */
  threshold: number;
  /** Preis in Brezeln. */
  cost: number;
  /** Synergie: je Stück dieses Gebäudes … */
  source?: BuildingId;
  /** … so viel Prozent mehr. */
  percent?: number;
  /** Klick-Verbesserung: Prozent der Produktion, die jeder Klick zusätzlich bringt (#880). */
  clickPercent?: number;
  /** Klick-Verbesserung: Grundwert je Klick wird mit dieser Zahl malgenommen. */
  clickBase?: number;
}

/** Klick-Verbesserungen (#880): ein Klick wächst mit dem Dorf. Die Kennungen stehen in gespeicherten Ständen. */
const CLICK_UPGRADES: readonly Upgrade[] = [
  { id: 'click-1', kind: 'click', name: 'Flinke Finger', text: 'Jede geschlungene Brezel zählt doppelt.', threshold: 25, cost: 100, clickBase: 2 },
  { id: 'click-2', kind: 'click', name: 'Bäckerdaumen', text: 'Jeder Klick bringt zusätzlich 1 % deiner Produktion.', threshold: 100, cost: 2_000, clickPercent: 1 },
  { id: 'click-3', kind: 'click', name: 'Schlingbrett aus Ahorn', text: 'Jeder Klick bringt zusätzlich 1 % deiner Produktion.', threshold: 500, cost: 50_000, clickPercent: 1 },
  { id: 'click-4', kind: 'click', name: 'Goldene Teigkarte', text: 'Jeder Klick bringt zusätzlich 2 % deiner Produktion.', threshold: 2_000, cost: 5_000_000, clickPercent: 2 },
  { id: 'click-5', kind: 'click', name: 'Meisterbrief der Bäckerzunft', text: 'Jeder Klick bringt zusätzlich 2 % deiner Produktion.', threshold: 5_000, cost: 500_000_000, clickPercent: 2 },
  { id: 'click-6', kind: 'click', name: 'Hand des Hofbäckers', text: 'Jeder Klick bringt zusätzlich 4 % deiner Produktion.', threshold: 10_000, cost: 50_000_000_000, clickPercent: 4 },
];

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
  ...CLICK_UPGRADES,
];

const BY_ID = new Map(UPGRADES.map((u) => [u.id, u]));

export function upgradeById(id: string): Upgrade | undefined {
  return BY_ID.get(id);
}

export function isUpgradeId(id: string): boolean {
  return BY_ID.has(id);
}
