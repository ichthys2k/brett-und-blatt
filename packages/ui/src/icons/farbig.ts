/*
 * Farbige Mini-Icons, Variante A (#1910, Motivliste in #1909): gezeichnete SVGs im 32er-Raster unter `icons/farbig/`,
 * Märchenbuch-Stil mit dunkler Kontur, Lichtkante oben links und Schatten unten rechts.
 * Eigener Einstieg `@brett-und-blatt/ui/farbig`, damit nur nachgeladene Teile (HUD der Welten) die Adressen mitbringen;
 * `?no-inline` hält die Dateien aus dem JavaScript heraus (sonst würde Vite sie als data:-Adressen einbauen).
 * Stile (Option „Symbolstil“): `farbig/` = A Gezeichnet, `farbig-aufkleber/` = A Aufkleber (gleiche Zeichnungen mit cremeweißem Rand,
 * Rezept in docs/spiele/hud-inventar.md), `farbig-comic/` = B Comic (folgt).
 * Neues Icon: Datei `farbig/<kennung>.svg` ablegen und hier mit deutschem Namen (für Vorlesegeräte) eintragen.
 */

import { useSyncExternalStore } from 'react';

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
const FILES_AUFKLEBER = import.meta.glob<string>('./farbig-aufkleber/*.svg', { eager: true, query: '?no-inline', import: 'default' });
/** Bilder von „B Comic“: folgen (Ordner `farbig-comic/` mit `<kennung>.svg` oder `.webp`); bis dahin leer. */
const FILES_COMIC = import.meta.glob<string>('./farbig-comic/*.{svg,webp}', { eager: true, query: '?no-inline', import: 'default' });

/** Symbolstile, wählbar je Gerät (Option „Symbolstil“). */
export const ICON_STYLES = ['a-gezeichnet', 'a-aufkleber', 'b-comic'] as const;
export type IconStyle = (typeof ICON_STYLES)[number];
export const DEFAULT_ICON_STYLE: IconStyle = 'a-gezeichnet';

/** Namen und kurze Beschreibungen für die Auswahl. */
export const ICON_STYLE_INFO: Record<IconStyle, { label: string; hint: string }> = {
  'a-gezeichnet': { label: 'A Gezeichnet', hint: 'Märchenbuch-Zeichnung mit dunkler Kontur' },
  'a-aufkleber': { label: 'A Aufkleber', hint: 'Dieselben Zeichnungen mit cremeweißem Aufkleber-Rand, auf dunklem Grund besser zu erkennen' },
  'b-comic': { label: 'B Comic', hint: 'Comic-Bilder – folgen' },
};

/** Welche Stile schon Bilder haben; „B Comic“ erst, wenn die Bilder da sind (dann auf `true` setzen). */
export const STYLE_AVAILABLE: Record<IconStyle, boolean> = { 'a-gezeichnet': true, 'a-aufkleber': true, 'b-comic': false };

/** Stile, die in der Auswahl angeboten werden. */
export function availableIconStyles(): IconStyle[] {
  return ICON_STYLES.filter((s) => STYLE_AVAILABLE[s]);
}

/** Ist das ein bekannter Stil? */
export function isIconStyle(value: unknown): value is IconStyle {
  return typeof value === 'string' && (ICON_STYLES as readonly string[]).includes(value);
}

function comicUrl(name: string): string | undefined {
  return FILES_COMIC[`./farbig-comic/${name}.svg`] ?? FILES_COMIC[`./farbig-comic/${name}.webp`];
}

/** Gibt es ein farbiges Mini-Icon mit dieser Kennung? */
export function hasItemIcon(name: string): name is ItemIconName {
  return Object.hasOwn(ITEM_ICONS, name);
}

/** Hat der Stil zu dieser Kennung eine eigene Datei? (Ohne Rückfall.) */
export function hasItemIconIn(name: string, style: IconStyle): boolean {
  if (!hasItemIcon(name)) return false;
  if (style === 'a-gezeichnet') return `./farbig/${name}.svg` in FILES;
  if (style === 'a-aufkleber') return `./farbig-aufkleber/${name}.svg` in FILES_AUFKLEBER;
  return comicUrl(name) !== undefined;
}

/**
 * Adresse des farbigen Mini-Icons im gewählten Stil (ohne Angabe: A Gezeichnet), oder `undefined`, wenn es keines gibt.
 * Fehlt dem Stil „B Comic“ eine Datei, fällt sie auf „A Aufkleber“ zurück.
 */
export function itemIconUrl(name: string, style: IconStyle = DEFAULT_ICON_STYLE): string | undefined {
  if (!hasItemIcon(name)) return undefined;
  if (style === 'b-comic') return comicUrl(name) ?? FILES_AUFKLEBER[`./farbig-aufkleber/${name}.svg`];
  if (style === 'a-aufkleber') return FILES_AUFKLEBER[`./farbig-aufkleber/${name}.svg`];
  return FILES[`./farbig/${name}.svg`];
}

/** Deutscher Name für Vorlesegeräte, oder `undefined`. */
export function itemIconLabel(name: string): string | undefined {
  return hasItemIcon(name) ? ITEM_ICONS[name] : undefined;
}

/* Gewählter Stil, je Gerät im Browser-Speicher (`brett-und-blatt:icon-stil`), wie die HUD-Layout-Einstellung kein Pass-Block. */

export const ICON_STYLE_KEY = 'brett-und-blatt:icon-stil';
const listeners = new Set<() => void>();

/** Liest einen gespeicherten Wert; Unbekanntes und noch nicht verfügbare Stile fallen auf den Standard zurück. */
export function parseIconStyle(raw: unknown): IconStyle {
  return isIconStyle(raw) && STYLE_AVAILABLE[raw] ? raw : DEFAULT_ICON_STYLE;
}

function load(): IconStyle {
  try {
    return parseIconStyle(globalThis.localStorage?.getItem(ICON_STYLE_KEY));
  } catch {
    return DEFAULT_ICON_STYLE;
  }
}

let chosen: IconStyle = load();

export function getIconStyle(): IconStyle {
  return chosen;
}

export function setIconStyle(next: IconStyle): void {
  chosen = parseIconStyle(next);
  try {
    globalThis.localStorage?.setItem(ICON_STYLE_KEY, chosen);
  } catch {
    // Ohne Speicher gilt die Wahl nur bis zum Neuladen.
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === ICON_STYLE_KEY) {
      chosen = load();
      listener();
    }
  };
  globalThis.addEventListener?.('storage', onStorage);
  return () => {
    listeners.delete(listener);
    globalThis.removeEventListener?.('storage', onStorage);
  };
}

/** Der gewählte Symbolstil dieses Geräts; Bausteine, die Icons zeigen, folgen Änderungen sofort. */
export function useIconStyle(): IconStyle {
  return useSyncExternalStore(subscribe, () => chosen, () => chosen);
}
