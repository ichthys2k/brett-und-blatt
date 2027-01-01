/*
 * Gebäudeinfos als Daten (Plan `docs/plaene/fabrik/oberflaeche.md`, P1): was ein Haus tut, braucht, herstellt und kostet, dazu ein
 * Satz je Werkzeug. Alle Zahlen kommen aus dem Katalog und den Geländepreisen; nur die Sätze sind von Hand geschrieben.
 */
import { BUILDING, BUILDINGS, RECIPES, defaultRecipe, loadOf, type BuildingKey, type WareId } from '@brett-und-blatt/fabrik';
import { NEW_EDGE_BANDS } from '@brett-und-blatt/fabrik-gelaende/edgeBands';
import { priceOf, type Price } from '@brett-und-blatt/fabrik-gelaende/shared/cost';
import { HOUSE_GROUPS, houseName } from './BuildBar';

/** Takte je Minute. */
const MINUTE = 1200;

const SENTENCES: Partial<Record<BuildingKey, string>> = {
  quarry: 'Bricht Steine aus dem Berg. Er muss am Kalkstein stehen.',
  'clay-pit': 'Holt Lehm aus dem Boden.',
  'gravel-bank': 'Holt feinen Sand vom Fluss.',
  'sand-pit': 'Holt Quarzsand. Daraus wird später Glas.',
  'ore-mine': 'Holt Erz aus dem Berg.',
  'shale-quarry': 'Bricht Ölschiefer. Daraus wird später Öl.',
  'salt-spring': 'Holt Salz aus einer Quelle.',
  'trading-post': 'Holt Waren aus fernen Ländern. Dafür will er Mutscheln.',
  woodlot: 'Hier holst du Holz.',
  field: 'Hier wächst Korn.',
  well: 'Holt Wasser aus der Erde.',

  stonemason: 'Haut aus Kalkstein gerade Quader.',
  crusher: 'Macht Kalkstein klein. Das gibt Schotter.',
  sawmill: 'Sägt Holz zu Brettern.',
  mill: 'Mahlt Korn zu Mehl.',
  'kneading-room': 'Knetet aus Mehl den Teig.',
  oven: 'Backt aus Teig leckere Mutscheln.',
  carpentry: 'Baut aus Holz und Nägeln starke Balken.',
  'sleeper-works': 'Macht Schwellen. Auf ihnen liegen später die Schienen.',
  wheelwright: 'Macht aus Brettern Zahnräder.',

  'charcoal-pile': 'Macht aus Holz Holzkohle. Die brennt sehr heiß.',
  brickworks: 'Brennt aus Lehm Ziegel.',
  'lime-kiln': 'Brennt Kalkstein zu Branntkalk.',
  'mortar-hut': 'Mischt Mörtel. Der hält Steine zusammen.',
  pottery: 'Formt aus Lehm rohe Krüge.',
  kiln: 'Brennt rohe Krüge, bis sie hart sind.',
  'ash-house': 'Verbrennt Holz und macht aus der Asche Pottasche.',
  glassworks: 'Schmilzt Sand und macht daraus Glas.',
  'copper-works': 'Schmilzt aus Erz das Kupfer.',
  foundry: 'Gießt aus Kupfer eine Glocke. Das dauert lange.',
  furnace: 'Schmilzt aus Erz das Eisen. Er wird sehr heiß.',
  'nail-forge': 'Schmiedet aus Eisen viele Nägel.',
  smithy: 'Schmiedet aus Eisen und Holz Werkzeug.',
  'gear-forge': 'Schmiedet Zahnräder aus Eisen.',
  'rolling-mill': 'Walzt Eisen zu langen Schienen.',

  'rag-collector': 'Sammelt alte Stoffreste, die Lumpen.',
  'paper-mill': 'Macht aus Lumpen und Wasser Papier.',
  'print-shop': 'Druckt Flugblätter auf Papier.',
  retort: 'Holt aus Ölschiefer Öl heraus.',
  'ink-kitchen': 'Kocht aus Öl und Harz Tinte.',
  tannery: 'Macht aus Häuten weiches Leder.',
  'book-press': 'Druckt Bücher und bindet sie in Leder.',
  'flax-field': 'Hier wächst Flachs. Daraus macht man Seile.',
  ropery: 'Dreht aus Flachs starke Seile.',
  'scaffold-works': 'Baut Gerüste aus Bambus und Seil.',
  pasture: 'Hier fressen Schafe Gras und geben Wolle.',
  'spinning-room': 'Spinnt aus Wolle Garn.',
  loom: 'Webt aus Garn Tuch.',
  'belt-maker': 'Macht Riemen aus Kautschuk und Tuch.',
  'dye-works': 'Färbt Tuch schön rot.',
  joinery: 'Macht aus Brettern Spielbretter.',
  lathe: 'Macht aus Brettern Spielfiguren.',
  'sewing-room': 'Näht aus Tuch Beutel.',
  'game-packer': 'Packt alles für ein Spiel in eine Kiste.',

  'farm-field': 'Erntet die Ackerstücke, die an ihm hängen: je mehr, desto schneller.',
  'field-plot': 'Acker zum Hinziehen. Leg ihn an einen bestellten Acker.',
  'hen-run': 'Zieh mit Zäunen ein Gehege daran. Je größer, desto mehr Hühner ziehen ein.',
  'sheep-pen': 'Zieh mit Zäunen ein Gehege daran. Je größer, desto mehr Schafe ziehen ein.',
  'goat-pen': 'Zieh mit Zäunen ein Gehege daran. Je größer, desto mehr Ziegen ziehen ein.',
  'cow-pen': 'Zieh mit Zäunen ein Gehege daran. Je größer, desto mehr Kühe ziehen ein.',
  ranch: 'Gibt Häute. Mit Gehege und Rezept „Fleisch“ auch Fleisch.',
  fence: 'Zaun zum Hinziehen. Ein Gehege muss ringsum zu sein.',

  'stack-yard': 'Hier warten die Waren. Ein Träger bringt sie zu den Häusern daneben.',
  warehouse: 'Ein großes Lager mit Träger.',
  store: 'Eine einfache Kiste für Waren.',
  landing: 'Ein Steg am Fluss. Von Anleger zu Anleger fährt ein Kahn.',
  'griffin-roost': 'Ein Greif fliegt Waren zu einem Horst auf einem anderen Bauplatz.',

  'undershot-wheel': 'Dreht sich im Wasser und macht Häuser schneller.',
  shaft: 'Bringt die Drehung vom Wasserrad weiter.',

  target: 'Hier werden fertige Waren abgegeben. Sie versorgen die Siedlung.',
  sorter: 'Schickt eine Ware geradeaus und den Rest zur Seite.',
  tip: 'Kippt die Erde auf die Halde.',
  'earth-loader': 'Lädt die Erde von der Halde auf eine Bahn.',
};

/** Ein Satz je Werkzeug; die Schlüssel sind die Namen in `data-knopf`. */
export const TOOL_HELP = {
  schauen: 'Tippe etwas an und lies, was dort ist.',
  haus: 'Such ein Haus aus und setz es auf ein freies Feld.',
  bahn: `Verbinde Häuser mit einer Bahn. ${NEW_EDGE_BANDS ? 'Sie geht auch hinüber zum Platz nebenan.' : 'Darauf fahren die Waren.'}`,
  ebnen: 'Macht am Hang einen flachen Platz.',
  abreissen: 'Nimmt Häuser und Bahnen weg. Du bekommst zurück, was sie kosten.',
  linien: 'Eine Linie bringt Waren von einem Bauplatz zum anderen.',
  graben: 'Gräbt Wasser bis zu der Stelle, die du antippst.',
  halde: 'Steckt eine Fläche ab. Dort kann die Erde hin.',
  siedlung: 'Zeigt, was die Siedlung braucht, damit sie wächst.',
  projekt: 'Ein großer Bau. Bring Waren hin, dann wächst er Stück für Stück.',
  zurueck: 'Nimmt deinen letzten Bau-Schritt zurück.',
  platz: 'Wechselt zu einem anderen Bauplatz.',
} as const;

export interface Flow { ware: WareId; perMinute: number }

export interface BuildingInfo {
  name: string;
  sentence: string;
  inputs: Flow[];
  outputs: Flow[];
  /** Nur bei Höfen: Die Mengen gelten je Tier bzw. je Ackerfeld. */
  per: 'Tier' | 'Feld' | null;
  cost: Price;
  /** Kraftpunkte, die das Haus braucht bzw. als Antrieb gibt. */
  power: { use: number; give: number };
  size: { width: number; height: number };
  /** Häuser der Bauleiste, die etwas davon brauchen. */
  usedBy: number[];
  /** Häuser der Bauleiste, die eine der Zutaten herstellen. */
  madeBy: number[];
}

/** Albweide und Krappgarten haben Rezepte, stehen aber nicht in der Bauleiste und haben darum keine Karte. */
const LISTED: readonly number[] = HOUSE_GROUPS.flatMap((g) => g.houses.map((key) => BUILDING[key]));

const housesWith = (side: 'inputs' | 'outputs', wares: readonly (readonly [WareId, number])[]): number[] =>
  LISTED.filter((type) => RECIPES.some((r) => r.building === type && !r.retired && r[side].some(([ware]) => wares.some(([w]) => w === ware))));

export function infoFor(type: number, recipe?: number): BuildingInfo {
  const building = BUILDINGS[type]!;
  const chosen = RECIPES[recipe ?? defaultRecipe(type)] ?? null;
  const inputs = chosen?.inputs ?? [];
  const outputs = chosen?.outputs ?? [];
  const rate = (n: number): number => (n * MINUTE) / chosen!.ticks;
  return {
    name: houseName(type),
    sentence: SENTENCES[building.key as BuildingKey] ?? '',
    inputs: inputs.map(([ware, n]) => ({ ware, perMinute: rate(n) })),
    // Abraum, das zweite Erzeugnis, fällt nur bei jedem vierten Arbeitsgang an.
    outputs: outputs.map(([ware, n], i) => ({ ware, perMinute: rate(n) / (i === 1 ? chosen!.spoil ?? 1 : 1) })),
    per: chosen?.herd ? (building.key === 'farm-field' ? 'Feld' : 'Tier') : null,
    cost: priceOf(type),
    power: { use: loadOf({ type: building, recipe: chosen, fold: null }), give: building.drive?.points ?? 0 },
    size: { width: building.width, height: building.height },
    usedBy: housesWith('inputs', outputs),
    madeBy: housesWith('outputs', inputs),
  };
}
