/*
 * Farbige Mini-Icons, Variante A (#1910, Motivliste in #1909): gezeichnete SVGs im 32er-Raster unter `icons/farbig/`,
 * Märchenbuch-Stil mit dunkler Kontur, Lichtkante oben links und Schatten unten rechts.
 * Eigener Einstieg `@brett-und-blatt/ui/farbig`, damit nur nachgeladene Teile (HUD der Welten) die Adressen mitbringen;
 * `?no-inline` hält die Dateien aus dem JavaScript heraus (sonst würde Vite sie als data:-Adressen einbauen).
 * Neues Icon: Datei `farbig/<kennung>.svg` ablegen und hier mit deutschem Namen (für Vorlesegeräte) eintragen.
 */

/** Kennung → deutscher Name. Reihenfolge wie in der Motivliste (#1909). */
export const ITEM_ICONS = {
  // Rohstoffe
  holz: 'Holz',
  stein: 'Stein',
  erde: 'Erde',
  lehm: 'Lehm',
  sand: 'Sand',
  wasser: 'Wasser',
  eis: 'Eis',
  kristall: 'Kristall',
  erz: 'Eisenerz',
  kupfer: 'Kupfer',
  gold: 'Gold',
  kohle: 'Kohle',
  wolle: 'Wolle',
  faser: 'Fasern',
  samen: 'Samen',
  blume: 'Blume',
  blatt: 'Blatt',
  pilz: 'Pilz',
  // Lebensmittel
  brezel: 'Brezel',
  'brezel-gold': 'Goldene Brezel',
  brot: 'Brot',
  apfel: 'Apfel',
  beere: 'Beeren',
  weizen: 'Weizen',
  mehl: 'Mehl',
  milch: 'Milch',
  ei: 'Ei',
  honig: 'Honig',
  karotte: 'Karotte',
  // Baustoffe und Bauteile
  planken: 'Planken',
  backstein: 'Backstein',
  fachwerk: 'Fachwerk',
  dach: 'Dachziegel',
  glas: 'Glas',
  seil: 'Seil',
  nagel: 'Nägel',
  zahnrad: 'Zahnrad',
  barren: 'Barren',
  leiter: 'Leiter',
  foerderband: 'Förderband',
  sprungpilz: 'Sprungpilz',
  rasen: 'Rasen',
  // Werkzeuge
  hammer: 'Hammer',
  spitzhacke: 'Spitzhacke',
  schaufel: 'Schaufel',
  saege: 'Säge',
  giesskanne: 'Gießkanne',
  pinsel: 'Pinsel',
  laterne: 'Laterne',
  kompass: 'Kompass',
  // Behälter
  beutel: 'Beutel',
  korb: 'Korb',
  kiste: 'Kiste',
  truhe: 'Truhe',
  fass: 'Apfelfass',
  // Werte und Status
  muenze: 'Münze',
  herz: 'Herz',
  energie: 'Energie',
  ausdauer: 'Ausdauer',
  stern: 'Stern',
  // Befehle (Zeichen auf gemeinsamer runder Marke)
  'befehl-sammeln': 'Sammeln',
  'befehl-bringen': 'Zum Lager bringen',
  'befehl-hingehen': 'Hingehen',
  'befehl-warten': 'Warten',
  'befehl-folgen': 'Folgen',
  'befehl-bauen': 'Bauen',
  'befehl-abreissen': 'Abreißen',
  'befehl-sammelpunkt': 'Sammelpunkt',
} as const satisfies Record<string, string>;

export type ItemIconName = keyof typeof ITEM_ICONS;

/** Gruppen der Motivliste (#1909) mit der ersten Kennung je Gruppe; die Gruppe reicht bis zur nächsten. */
const GROUP_STARTS: readonly (readonly [string, ItemIconName])[] = [
  ['Rohstoffe', 'holz'],
  ['Lebensmittel', 'brezel'],
  ['Baustoffe', 'planken'],
  ['Werkzeuge', 'hammer'],
  ['Behälter', 'beutel'],
  ['Werte', 'muenze'],
  ['Befehle', 'befehl-sammeln'],
];

/** Motive nach Gruppen, in Reihenfolge der Motivliste. */
export function itemIconGroups(): { group: string; names: ItemIconName[] }[] {
  const keys = Object.keys(ITEM_ICONS) as ItemIconName[];
  return GROUP_STARTS.map(([group, start], i) => {
    const from = keys.indexOf(start);
    const next = GROUP_STARTS[i + 1];
    const to = next ? keys.indexOf(next[1]) : keys.length;
    return { group, names: keys.slice(from, to) };
  });
}

const FILES = import.meta.glob<string>('./farbig/*.svg', { eager: true, query: '?no-inline', import: 'default' });

/** Gibt es ein farbiges Mini-Icon mit dieser Kennung? */
export function hasItemIcon(name: string): name is ItemIconName {
  return Object.hasOwn(ITEM_ICONS, name);
}

/** Adresse des farbigen Mini-Icons, oder `undefined`, wenn es keines gibt. */
export function itemIconUrl(name: string): string | undefined {
  return hasItemIcon(name) ? FILES[`./farbig/${name}.svg`] : undefined;
}

/** Deutscher Name für Vorlesegeräte, oder `undefined`. */
export function itemIconLabel(name: string): string | undefined {
  return hasItemIcon(name) ? ITEM_ICONS[name] : undefined;
}
