import type { CollectionData, CollectionEntry, HudIcon } from '@brett-und-blatt/hud/light';
import { BREZEL3D_CATALOG, CATEGORY_LABELS, type VillageCategory } from './catalog';

/*
 * Sammelbuch von Brezelbach 3D (G5 #1970): Bauwerke aus dem Katalog – gebaut oder noch nicht. Reine Daten ohne three, React und
 * DOM. „Gebaut“ heißt: steht gerade im Dorf oder wurde einmal gesetzt (Merkliste dieses Geräts, nur Kennungen). Nichts kostet
 * etwas, nichts wird verglichen.
 */

export const SAMMELBUCH_WORLD = 'brezelbach-3d';
export const SAMMELBUCH_BAUWERKE = 'bauwerke';

/** Art des Bauwerks → farbiges Mini-Icon (`packages/ui/src/icons/farbig`). */
export const BAUWERK_ICONS: Readonly<Record<VillageCategory, string>> = {
  haus: 'fachwerk',
  markt: 'korb',
  natur: 'blume',
  deko: 'laterne',
  weg: 'rasen',
};

const ORDER: readonly VillageCategory[] = ['haus', 'markt', 'natur', 'deko', 'weg'];

export interface BauwerkeStand {
  /** Kennungen der Bauwerke, die gerade im Dorf stehen (aus dem Weltdokument). */
  steht: ReadonlySet<string>;
  /** Kennungen, die dieses Gerät sich als schon einmal gebaut gemerkt hat. */
  gemerkt: ReadonlySet<string>;
}

export function brezelSammelbuch(stand: BauwerkeStand): CollectionData {
  const sections = ORDER.map((category) => ({
    id: category,
    title: CATEGORY_LABELS[category],
    noun: CATEGORY_LABELS[category],
    entries: BREZEL3D_CATALOG.filter((spec) => spec.category === category).map((spec): CollectionEntry => {
      const icon: HudIcon = { kind: 'item', name: BAUWERK_ICONS[category] };
      return {
        id: spec.id,
        name: spec.name,
        found: stand.steht.has(spec.id) || stand.gemerkt.has(spec.id),
        icon,
        text: `${spec.gridSize[0]}×${spec.gridSize[1]} Felder`,
      };
    }),
  }));
  return { title: 'Sammelbuch: Bauwerke', sections };
}
