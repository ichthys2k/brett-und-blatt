import type { DeckSong } from './deck';
import { EDITION1_YEARS } from './edition1-years';
import { songKey } from './song-key';

/** Das recherchierte Jahr eines Lieds aus Edition 1, sonst null. */
export function editionYear(uri: string, years: Readonly<Record<string, number>> = EDITION1_YEARS): number | null {
  return years[songKey(uri)] ?? null;
}

/** Ersetzt bei bekannten Liedern das Albumjahr von Spotify durch das recherchierte Jahr. */
export function withEditionYears(songs: DeckSong[], years: Readonly<Record<string, number>> = EDITION1_YEARS): DeckSong[] {
  return songs.map((song) => {
    const year = editionYear(song.u, years);
    return year === null ? song : { ...song, y: year };
  });
}
