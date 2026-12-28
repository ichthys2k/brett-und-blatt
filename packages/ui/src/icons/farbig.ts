import { isStickerLook } from './stickerLook';
import { useSyncExternalStore } from 'react';

/*
 * Farbige Mini-Icons (#1909): zwei Symbolsätze, die der Spieler in den Optionen wählt (Aussehen → Symbole).
 *  - `a-aufkleber` (Standard, #1910): gezeichnete SVGs im 32er-Raster unter `icons/farbig/`, Märchenbuch-Stil, Lichtkante
 *    oben links, cremeweißer Aufkleber-Rand ohne Schatten und ohne dunklen Rahmen.
 *  - `b-comic` (#1911): lokal gerenderte Bilder (FLUX.2 klein + Stil-LoRA) im Comic-Look unter `icons/farbig-b/`, mit dem
 *    gleichen cremeweißen Rand; je Größenstufe einzeln gerechnet (16, 32 und 96 px), damit sie bei jeder Größe lesbar bleiben.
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
  brezel: 'Mutschel',
  'brezel-gold': 'Goldene Mutschel',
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
  axt: 'Axt',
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
const FILES_B = import.meta.glob<string>('./farbig-b/*/*.webp', { eager: true, query: '?no-inline', import: 'default' });

/** Im Aussehen „Sticker“ ersetzen diese den gezeichneten Satz A; wer Satz B wählt, behält ihn. */
const STICKERS = import.meta.glob<string>('./sticker/farbig/*.svg', { eager: true, query: '?no-inline', import: 'default' });

/** Die wählbaren Symbolsätze (Kennung → Anzeigename). */
export const ITEM_ICON_SETS = {
  'a-aufkleber': 'A · Gezeichnet (Aufkleber)',
  'b-comic': 'B · Gemalt (Comic)',
} as const satisfies Record<string, string>;

export type ItemIconSet = keyof typeof ITEM_ICON_SETS;
export const DEFAULT_ITEM_ICON_SET: ItemIconSet = 'a-aufkleber';
/** Schlüssel im Browser-Speicher (je Gerät, kein Pass-Block). */
export const ITEM_ICON_SET_KEY = 'brett-und-blatt:icon-satz';
const SET_EVENT = 'bub-icon-satz';

export function isItemIconSet(value: unknown): value is ItemIconSet {
  return typeof value === 'string' && Object.hasOwn(ITEM_ICON_SETS, value);
}

/** Gespeicherter Satz dieses Geräts; Unbekanntes und fehlender Speicher fallen auf den Standard zurück. */
export function getItemIconSet(): ItemIconSet {
  if (typeof window === 'undefined') return DEFAULT_ITEM_ICON_SET;
  try {
    const raw = window.localStorage.getItem(ITEM_ICON_SET_KEY);
    return isItemIconSet(raw) ? raw : DEFAULT_ITEM_ICON_SET;
  } catch {
    return DEFAULT_ITEM_ICON_SET;
  }
}

/** Speichert den Satz und meldet die Änderung allen offenen Symbolen. */
export function setItemIconSet(set: ItemIconSet): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ITEM_ICON_SET_KEY, set);
  } catch {
    // Speicher voll oder gesperrt: gilt dann nur bis zum Neuladen.
  }
  window.dispatchEvent(new CustomEvent(SET_EVENT));
}

function subscribeItemIconSet(onChange: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === ITEM_ICON_SET_KEY) onChange();
  };
  window.addEventListener(SET_EVENT, onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(SET_EVENT, onChange);
    window.removeEventListener('storage', onStorage);
  };
}

/** Der gewählte Satz und ein Setzer; folgt Änderungen aus anderen Bausteinen und anderen Tabs. */
export function useItemIconSet(): [ItemIconSet, (set: ItemIconSet) => void] {
  const set = useSyncExternalStore(subscribeItemIconSet, getItemIconSet, () => DEFAULT_ITEM_ICON_SET);
  return [set, setItemIconSet];
}

/** Größenstufe der gerenderten Bilder (Satz B): bis 20 px, bis 40 px, darüber. */
export type ItemIconTier = 'k16' | 'k32' | 'k96';
export function itemIconTier(size: number | undefined): ItemIconTier {
  if (size === undefined) return 'k96';
  return size <= 20 ? 'k16' : size <= 40 ? 'k32' : 'k96';
}

export { stickerFrom, useStickerLook } from './stickerLook';

/** Gibt es ein farbiges Mini-Icon mit dieser Kennung? */
export function hasItemIcon(name: string): name is ItemIconName {
  return Object.hasOwn(ITEM_ICONS, name);
}

/**
 * Adresse des farbigen Mini-Icons, oder `undefined`, wenn es keines gibt. `size` ist die Anzeigegröße in px (wählt bei
 * Satz B die passende Stufe), `set` der Satz (ohne Angabe der aktuell gewählte des Geräts).
 */
export function itemIconUrl(name: string, size?: number, set: ItemIconSet = getItemIconSet()): string | undefined {
  if (!hasItemIcon(name)) return undefined;
  if (set === 'b-comic') return FILES_B[`./farbig-b/${itemIconTier(size)}/${name}.webp`] ?? FILES[`./farbig/${name}.svg`];
  const sticker = isStickerLook() ? STICKERS[`./sticker/farbig/${name}.svg`] : undefined;
  return sticker ?? FILES[`./farbig/${name}.svg`];
}

/** Deutscher Name für Vorlesegeräte, oder `undefined`. */
export function itemIconLabel(name: string): string | undefined {
  return hasItemIcon(name) ? ITEM_ICONS[name] : undefined;
}
