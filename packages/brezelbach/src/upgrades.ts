import { BUILDINGS, buildingById, type BuildingId, type GuildId } from './buildings';
import { HINZE_STEPS } from './hinze';

/*
 * Verbesserungen (#835, Plan Abschnitt 6, Phase 2): je Gebäude drei Verbesserungen, freigeschaltet bei 1, 10 und
 * 25 Stück, jede verdoppelt den Ertrag dieser Art; dazu je Zunft eine Synergie („+2 % je …“). Eigene Namen und
 * Zahlen. Gekauft wird je Gerät als nur wachsender Zähler, damit der Abgleich (#824) nichts verliert.
 */

export type UpgradeKind = 'building' | 'synergy' | 'click' | 'village' | 'hinze';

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
   * `click` = geschlungene Brezeln insgesamt, `village` = im aktuellen Abschnitt gebackene Brezeln,
   * `hinze` = Striche im Stempelbuch (#939).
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
  /** Dorfweite Verbesserung (#878): alle Gebäude backen so viel Prozent mehr. */
  villagePercent?: number;
  /** Klick-Verbesserung: Grundwert je Klick wird mit dieser Zahl malgenommen. */
  clickBase?: number;
}

/** Klick-Verbesserungen (#880): ein Klick wächst mit dem Dorf. Die Kennungen stehen in gespeicherten Ständen. */
const CLICK_UPGRADES: readonly Upgrade[] = [
  { id: 'click-1', kind: 'click', name: 'Flinke Finger', text: 'Jede geschlungene Mutschel zählt doppelt.', threshold: 25, cost: 100, clickBase: 2 },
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
  { threshold: 50, costFactor: 5_000 },
  { threshold: 100, costFactor: 100_000 },
  { threshold: 150, costFactor: 2_000_000 },
  { threshold: 200, costFactor: 5e7 },
  { threshold: 250, costFactor: 1e9 },
];

type Names = readonly [string, string, string, string, string, string, string, string];
const NAMES: Record<BuildingId, Names> = {
  'dough-bowl': ['Holzlöffel', 'Knetbrett', 'Sauerteig-Ansatz', 'Teigwaage', 'Gärkörbe aus Weide', 'Mutschelteig nach Großmutters Art', 'Teigmeisterin', 'Teig für ganz Mutschelland'],
  oven: ['Steinofen', 'Schamottplatten', 'Ofenschieber aus Buche', 'Doppelter Rauchabzug', 'Backsteingewölbe', 'Ewige Glut', 'Glutkammer', 'Ofenhalle'],
  'pretzel-shop': ['Schlingtisch', 'Laugenbecken', 'Mutschelfenster', 'Zweites Schaufenster', 'Schlinglehrlinge', 'Stammkundschaft', 'Mutschelallee', 'Mutschelhaus mit Turm'],
  mill: ['Wasserrad', 'Mahlsteine aus Basalt', 'Feine Mehlsiebe', 'Zweiter Mahlgang', 'Mühlbach-Wehr', 'Windmühle am Hang', 'Mühlenviertel', 'Mehlspeicher'],
  saltworks: ['Siedepfanne', 'Gradierwerk', 'Salzträger', 'Solebrunnen', 'Salzspeicher', 'Siedehaus am Fluss', 'Salzstraße', 'Salzkontor'],
  beehive: ['Bienenkörbe', 'Blumenwiese', 'Honigschleuder', 'Wanderimkerei', 'Lindenallee', 'Wabenpresse aus Kupfer', 'Honigtau', 'Imkerzunft'],
  'market-stall': ['Messingwaage', 'Sonnensegel', 'Marktglocke', 'Wochenmarkt', 'Händlerkarren', 'Marktrecht des Königs', 'Marktgasse', 'Marktplatz mit Brunnen'],
  tavern: ['Spieltische', 'Kakaokessel', 'Kachelofen', 'Spieleabend am Freitag', 'Gästezimmer', 'Kakao mit Sahnehaube', 'Stammtisch der Stadt', 'Festsaal'],
  monastery: ['Klostergarten', 'Schreibstube', 'Glockenturm', 'Klosterbäckerei', 'Bibliothek', 'Pilgerherberge', 'Skriptorium', 'Klosterschule'],
  bridge: ['Zollhäuschen', 'Laternen', 'Steinbögen', 'Zweite Fahrspur', 'Brückenmarkt', 'Zugbrücke', 'Steinerne Doppelbrücke', 'Hafen am Bach'],
  fair: ['Karussell', 'Lebkuchenstand', 'Gauklerbühne', 'Riesenrad', 'Puppentheater', 'Lichterfest', 'Jahrmarktsstraße', 'Fest der Feste'],
  'castle-kitchen': ['Kupferkessel', 'Hofkonditor', 'Königliche Speisekammer', 'Bratenspieß', 'Zuckerbäcker des Königs', 'Festtafel', 'Zweite Schlossküche', 'Bankett des Königs'],
  'dragon-oven': ['Drachenschuppen-Ofen', 'Glutnest', 'Funkenfang', 'Drachenei', 'Glutzunge', 'Schatz des Drachen', 'Drachenhort', 'Feuerspeier-Ofen'],
  'bake-academy': ['Lehrstuhl für Teigkunde', 'Mutschelbibliothek', 'Meisterprüfung', 'Gastdozenten aus dem Reich', 'Backhochschule', 'Doktor der Mutschelkunde', 'Akademie der Akademien', 'Weisheit der Jahrhunderte'],
  'star-tower': ['Fernrohr aus Kristall', 'Sternkarten', 'Himmelsuhr', 'Kuppel aus Glas', 'Mutschelstern am Himmel', 'Sternenbäckerei', 'Milchstraßen-Ofen', 'Krone des Nachthimmels'],
  'royal-bakery': ['Goldene Backbleche', 'Kronenmutschel', 'Hoflieferant', 'Hofsiegel', 'Kronenglasur', 'Königliche Ehrenmutschel', 'Krone der Bäcker', 'Königliche Backakademie'],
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

/** Dorfweite Verbesserungen (#878): Schwelle = im aktuellen Abschnitt gebackene Brezeln. */
const VILLAGE_UPGRADES: readonly Upgrade[] = [
  { id: 'village-1', kind: 'village', name: 'Dorfbrunnen', text: 'Alle Gebäude backen 5 % mehr.', threshold: 10_000, cost: 50_000, villagePercent: 5 },
  { id: 'village-2', kind: 'village', name: 'Gepflasterte Gassen', text: 'Alle Gebäude backen 5 % mehr.', threshold: 1e6, cost: 5e6, villagePercent: 5 },
  { id: 'village-3', kind: 'village', name: 'Laternen am Markt', text: 'Alle Gebäude backen 10 % mehr.', threshold: 1e8, cost: 5e8, villagePercent: 10 },
  { id: 'village-4', kind: 'village', name: 'Zunfthaus', text: 'Alle Gebäude backen 10 % mehr.', threshold: 1e10, cost: 5e10, villagePercent: 10 },
  { id: 'village-5', kind: 'village', name: 'Stadtschreiber', text: 'Alle Gebäude backen 15 % mehr.', threshold: 1e12, cost: 5e12, villagePercent: 15 },
  { id: 'village-6', kind: 'village', name: 'Glockenspiel im Rathaus', text: 'Alle Gebäude backen 15 % mehr.', threshold: 1e14, cost: 5e14, villagePercent: 15 },
  { id: 'village-7', kind: 'village', name: 'Stadtpark mit Mutschelbrunnen', text: 'Alle Gebäude backen 20 % mehr.', threshold: 1e16, cost: 5e16, villagePercent: 20 },
  { id: 'village-8', kind: 'village', name: 'Königlicher Festplatz', text: 'Alle Gebäude backen 20 % mehr.', threshold: 1e18, cost: 5e18, villagePercent: 20 },
];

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
  ...VILLAGE_UPGRADES,
  ...HINZE_STEPS.map((h) => ({ id: h.id, kind: 'hinze' as const, name: h.name, text: h.text, threshold: h.threshold, cost: h.cost })),
];

const BY_ID = new Map(UPGRADES.map((u) => [u.id, u]));

export function upgradeById(id: string): Upgrade | undefined {
  return BY_ID.get(id);
}

export function isUpgradeId(id: string): boolean {
  return BY_ID.has(id);
}
