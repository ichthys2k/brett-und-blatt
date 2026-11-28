import { CRIB_FIGURES, FESTIVALS, FEST_IDS, RESIDENTS, TREATS, festBits, type BrezelbachState } from '@brett-und-blatt/brezelbach';

/*
 * Das Album-Kapitel „Brezelbach“ (#836, #955): Bewohner, Weihnachtsgebäck, Krippenfiguren und die Fundstücke der Feste, jedes
 * Fest als eigene Gruppe. Alles in einem Kapitel, damit das Album bei den zwölf Kapiteln bleibt.
 */

/** Kennung eines Fundstücks eines Festes im Album. */
export const festAlbumId = (fest: string, item: string): string => `fest-${fest}-${item}`;

/** Wie viele Plätze das Kapitel hat. */
export const BREZELBACH_ALBUM_TOTAL = RESIDENTS.length + TREATS.length + CRIB_FIGURES.length + FEST_IDS.reduce((n, id) => n + FESTIVALS[id].items.length, 0);

/** Kennungen aller gefundenen Fundstücke der Feste. */
export function festAlbumFinds(state: BrezelbachState): string[] {
  return FEST_IDS.flatMap((id) => {
    const bits = festBits(state, id);
    return FESTIVALS[id].items.filter((_, i) => (bits & (1 << i)) !== 0).map((item) => festAlbumId(id, item.id));
  });
}

/** Die Plätze der Feste für die Albumseite, je Fest eine Gruppe. */
export const festAlbumItems = () => FEST_IDS.flatMap((id) => FESTIVALS[id].items.map((item) => ({ id: festAlbumId(id, item.id), label: item.name, icon: item.emoji, group: FESTIVALS[id].name })));
