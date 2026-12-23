import { KENNEY_MANIFEST } from '@brett-und-blatt/kenney3d/light';
import { ZELLE } from './raster';
import type { Skala } from './types';

/*
 * Palette des Editors aus dem Kenney-Manifest. Aufgenommen sind Kits, die in einer Stadtwelt Sinn ergeben; Mini
 * Characters (braucht den Meshopt-Decoder) fehlen vorerst.
 */

export interface PaletteEintrag {
  kit: string;
  model: string;
  name: string;
  skala: Skala;
  /** Fest für Figuren (Kollision), wenn man es setzt. */
  fest: boolean;
}

export interface Kategorie {
  id: string;
  name: string;
  eintraege: PaletteEintrag[];
}

const KIT_NAMEN: Record<string, string> = {
  'fantasy-town-kit': 'Fantasy-Stadt',
  'castle-kit': 'Burg',
  'modular-buildings': 'Stadthäuser',
  'hexagon-kit': 'Hexkacheln',
  'city-kit-commercial': 'Geschäftshäuser',
  'city-kit-suburban': 'Vorstadt',
  'city-kit-roads': 'Straßen (Stadt)',
  'car-kit': 'Fahrzeuge',
  'train-kit': 'Eisenbahn',
  'watercraft-kit': 'Schiffe',
  'pirate-kit': 'Piraten',
  'platformer-kit': 'Plattformen',
  'mini-shop': 'Laden',
  'nature-kit': 'Natur',
};

const AUSGESCHLOSSEN = new Set(['mini-characters', 'cube-pets']);

/** Standardgröße je Kit (Meter je Kenney-Einheit); der Editor lässt sie später mit +/− ändern. */
export function standardSkala(kit: string): Skala {
  if (kit === 'hexagon-kit') return 40;
  if (kit === 'modular-buildings') return 3.6;
  if (kit === 'city-kit-commercial' || kit === 'city-kit-suburban') return 3;
  // Kacheln (Boden, Fluss, Zaun, Klippe) füllen eine Zelle, Pflanzen und Steine bleiben in Figurengröße.
  if (kit === 'nature-kit') return ZELLE;
  return ZELLE;
}

const FEST_TEILE = /^(wall|tower|stall|fountain|pillar|building|block|bridge|gate|door)/;
function istFest(kit: string, model: string): boolean {
  if (kit === 'hexagon-kit') return !/^(grass|dirt|sand|path|river|bridge)/.test(model) ? true : false;
  return FEST_TEILE.test(model) && !/(window|doorway|detail)/.test(model);
}

const WOERTER: Record<string, string> = {
  wall: 'Wand', walls: 'Wände', block: 'Block', half: 'halb', corner: 'Ecke', door: 'Tür', doorway: 'Durchgang', window: 'Fenster', windows: 'Fenster',
  roof: 'Dach', high: 'hoch', gable: 'Giebel', fence: 'Zaun', hedge: 'Hecke', tree: 'Baum', stall: 'Marktstand', fountain: 'Brunnen', road: 'Straße',
  stairs: 'Treppe', stone: 'Stein', wood: 'Holz', round: 'rund', square: 'eckig', large: 'groß', small: 'klein', arch: 'Bogen', top: 'oben', base: 'Sockel',
  tower: 'Turm', flag: 'Fahne', banner: 'Banner', lantern: 'Laterne', cart: 'Karren', chimney: 'Kamin', rock: 'Fels', rocks: 'Felsen', balcony: 'Balkon',
  pillar: 'Säule', planks: 'Bretter', overhang: 'Überhang', bridge: 'Brücke', gate: 'Tor', ground: 'Boden', hills: 'Hügel', hill: 'Hügel', crooked: 'schief',
  broken: 'kaputt', detail: 'Detail', slope: 'Schräge', diagonal: 'schräg', edge: 'Kante', curb: 'Bordstein', end: 'Ende', inner: 'innen', outer: 'außen',
  left: 'links', right: 'rechts', point: 'Spitze', flat: 'flach', side: 'Seite', shutters: 'Läden', glass: 'Glas', mid: 'Mitte', opening: 'Öffnung',
  curved: 'gebogen', wide: 'breit', grass: 'Wiese', dirt: 'Acker', sand: 'Sand', water: 'Wasser', river: 'Fluss', path: 'Weg', mountain: 'Berg',
  building: 'Haus', house: 'Haus', market: 'Markt', mill: 'Mühle', farm: 'Hof', castle: 'Burg', port: 'Hafen', dock: 'Steg', mine: 'Mine', cabin: 'Hütte',
  village: 'Dorf', wizard: 'Zauberer', archery: 'Bogenschießen', sheep: 'Schafe', smelter: 'Schmelze', watermill: 'Wassermühle', straight: 'gerade',
  bend: 'Kurve', crossing: 'Kreuzung', start: 'Anfang', hexagon: 'Sechseck', bench: 'Bank', stool: 'Hocker', red: 'rot', green: 'grün', blue: 'blau',
  car: 'Auto', train: 'Zug', boat: 'Boot', ship: 'Schiff', cross: 'Kreuz', horizontal: 'waagrecht', poles: 'Pfähle', wheel: 'Rad', windmill: 'Windmühle',
  blade: 'Flügel', gold: 'Gold', center: 'Mitte', full: 'voll', low: 'niedrig', long: 'lang', narrow: 'schmal', snow: 'Schnee', moving: 'beweglich',
};

function lesbar(model: string): string {
  const woerter = model.split(/[-_]/).map((w) => WOERTER[w.toLowerCase()] ?? w);
  const s = woerter.join(' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function kategorieFuer(kit: string, model: string): string {
  if (kit === 'fantasy-town-kit') {
    if (/^roof/.test(model)) return 'Dächer';
    if (/^(wall).*(door|window)/.test(model)) return 'Türen und Fenster';
    if (/^(wall|planks|pillar|overhang|balcony)/.test(model)) return 'Wände';
    if (/^road/.test(model)) return 'Straßen';
    if (/^(fence|hedge)/.test(model)) return 'Zäune und Hecken';
    if (/^(stall|cart)/.test(model)) return 'Markt';
    if (/^(fountain)/.test(model)) return 'Brunnen';
    if (/^(tree|rock)/.test(model)) return 'Bäume und Steine';
    if (/^stairs/.test(model)) return 'Treppen';
    return 'Fantasy-Stadt (Sonstiges)';
  }
  return KIT_NAMEN[kit] ?? kit;
}

let cache: Kategorie[] | null = null;

/** Alle Kategorien der Palette, stabil sortiert (Fantasy-Stadt zuerst). */
export function palette(): Kategorie[] {
  if (cache) return cache;
  const map = new Map<string, Kategorie>();
  const kits = Object.keys(KENNEY_MANIFEST.kits).filter((k) => !AUSGESCHLOSSEN.has(k));
  kits.sort((a, b) => (a === 'fantasy-town-kit' ? -1 : b === 'fantasy-town-kit' ? 1 : a.localeCompare(b)));
  for (const kit of kits) {
    for (const model of Object.keys(KENNEY_MANIFEST.kits[kit]!.models).sort()) {
      const name = kategorieFuer(kit, model);
      let k = map.get(name);
      if (!k) {
        k = { id: name, name, eintraege: [] };
        map.set(name, k);
      }
      k.eintraege.push({ kit, model, name: lesbar(model), skala: standardSkala(kit), fest: istFest(kit, model) });
    }
  }
  cache = [...map.values()];
  return cache;
}

export function sucheInPalette(text: string): PaletteEintrag[] {
  const q = text.trim().toLowerCase();
  if (!q) return [];
  const out: PaletteEintrag[] = [];
  for (const k of palette()) for (const e of k.eintraege) if (e.model.includes(q) || e.name.toLowerCase().includes(q) || k.name.toLowerCase().includes(q)) out.push(e);
  return out.slice(0, 80);
}
