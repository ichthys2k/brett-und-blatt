import { emptyAlbum, ALBUM_GAMES, ALBUM_KEY, sanitizeAlbum, type Album } from '../album';
import { BREZELBACH_ALBUM_TOTAL } from '../brezelbachAlbum';
import { loadBrezelbach } from '../brezelbachStore';
import { loadBook } from '../chronikStore';
import { loadHomeNotes } from '../homeNotes';
import { loadLearnBook } from '../learnStore';
import { passBook } from '../passes';
import { TROPHIES_KEY } from '../passRecorder';
import { sanitizeTrophies, type Trophy } from '../pokale';
import { questDefsNow, loadQuests } from '../questStore';
import { BUILTIN_QUESTS } from '../questCatalog';
import { STADT_QUEST } from '../questSources';
import { loadStory } from '../questStory';
import { games } from '../registry';
import { currentProgress, rewardsHidden } from '../rewards';
import { stammtischAlbumItems } from '../stammtischAlbum';
import { buildBook, type Chapter, type Snapshot } from './catalog';

/* Liest die vorhandenen Stände des aktiven Passes für das Stickerbuch. Nur lesen, nie schreiben. */

function parsed<T>(key: string, sanitize: (value: unknown) => T, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? sanitize(JSON.parse(raw)) : fallback;
  } catch {
    return fallback;
  }
}

export function snapshot(now = Date.now()): Snapshot {
  const state = loadQuests();
  // Feste Quests stehen auch dann im Buch, wenn ihre Quelle gerade nicht angemeldet ist; die angemeldeten ergänzen.
  const defs = new Map([...BUILTIN_QUESTS, STADT_QUEST, ...questDefsNow(now, state)].map((def) => [def.id, def]));
  const guest = passBook.activeIsGuest();
  return {
    now,
    games,
    book: loadBook(),
    learnDays: loadLearnBook().days,
    trophies: parsed<Trophy[]>(TROPHIES_KEY, sanitizeTrophies, []),
    album: parsed<Album>(ALBUM_KEY, sanitizeAlbum, emptyAlbum()),
    albumTotals: { ...Object.fromEntries(ALBUM_GAMES.map((id) => [id, 0])), brezelbach: BREZELBACH_ALBUM_TOTAL, stammtisch: stammtischAlbumItems().length },
    brezelbach: loadBrezelbach(),
    story: loadStory(),
    quests: { state, defs: [...defs.values()] },
    homeNotes: loadHomeNotes(),
    progress: guest ? null : currentProgress(),
    rewardsHidden: rewardsHidden(),
  };
}

export const currentBook = (): Chapter[] => buildBook(snapshot());
