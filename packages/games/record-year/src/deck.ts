/**
 * Ein Lied im Deck. Die Kurznamen halten die verborgene Option `deck` klein: Eine Playlist mit
 * 100 Liedern bleibt so unter 15 KB. `u` ist die Spotify-URI; im Probedeck fehlt sie.
 */
export interface DeckSong {
  /** Spotify-URI (`spotify:track:…`), leer im Probedeck. */
  u: string;
  /** Titel */
  t: string;
  /** Interpret */
  a: string;
  /** Jahr */
  y: number;
}

export const MIN_YEAR = 1900;
export const MAX_YEAR = 2100;
export const DECK_MAX_LENGTH = 400_000;
const URI = /^(spotify:track:[A-Za-z0-9]{22})?$/;

/**
 * Probedeck ohne Musik: bekannte Lieder mit dem Jahr ihrer Veröffentlichung (Titel, Interpret und
 * Jahr sind Tatsachen, keine Musik). Damit lassen sich Regeln, Bots und Tests ohne Spotify prüfen;
 * gespielt wird es nur, wenn keine Playlist gewählt ist – dann steht der Titel offen da.
 */
export const DEMO_DECK: DeckSong[] = [
  { u: '', t: 'Johnny B. Goode', a: 'Chuck Berry', y: 1958 },
  { u: '', t: 'Yesterday', a: 'The Beatles', y: 1965 },
  { u: '', t: 'Respect', a: 'Aretha Franklin', y: 1967 },
  { u: '', t: 'Hey Jude', a: 'The Beatles', y: 1968 },
  { u: '', t: 'Imagine', a: 'John Lennon', y: 1971 },
  { u: '', t: 'Bohemian Rhapsody', a: 'Queen', y: 1975 },
  { u: '', t: 'Dancing Queen', a: 'ABBA', y: 1976 },
  { u: '', t: 'Da Da Da', a: 'Trio', y: 1982 },
  { u: '', t: '99 Luftballons', a: 'Nena', y: 1983 },
  { u: '', t: 'Billie Jean', a: 'Michael Jackson', y: 1983 },
  { u: '', t: 'Like a Prayer', a: 'Madonna', y: 1989 },
  { u: '', t: 'Smells Like Teen Spirit', a: 'Nirvana', y: 1991 },
  { u: '', t: 'Wonderwall', a: 'Oasis', y: 1995 },
  { u: '', t: 'Crazy in Love', a: 'Beyoncé', y: 2003 },
  { u: '', t: "Hips Don't Lie", a: 'Shakira', y: 2006 },
  { u: '', t: 'Rolling in the Deep', a: 'Adele', y: 2010 },
  { u: '', t: 'Atemlos durch die Nacht', a: 'Helene Fischer', y: 2013 },
  { u: '', t: 'Shape of You', a: 'Ed Sheeran', y: 2017 },
  { u: '', t: 'Bad Guy', a: 'Billie Eilish', y: 2019 },
  { u: '', t: 'Blinding Lights', a: 'The Weeknd', y: 2019 },
];

const isSong = (value: unknown): value is DeckSong => {
  if (!value || typeof value !== 'object') return false;
  const song = value as Record<string, unknown>;
  return (
    typeof song.u === 'string' &&
    URI.test(song.u) &&
    typeof song.t === 'string' &&
    song.t.length > 0 &&
    song.t.length <= 200 &&
    typeof song.a === 'string' &&
    song.a.length <= 200 &&
    Number.isInteger(song.y) &&
    (song.y as number) >= MIN_YEAR &&
    (song.y as number) <= MAX_YEAR
  );
};

/** Liest die Option `deck`; ohne gültige Playlist (mindestens zwei Lieder) gilt das Probedeck. */
export function parseDeck(raw: string | undefined): DeckSong[] {
  if (!raw || raw === 'probe') return DEMO_DECK;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEMO_DECK;
    const songs = parsed.filter(isSong).map((song) => ({ u: song.u, t: song.t, a: song.a, y: song.y }));
    return songs.length >= 2 ? songs : DEMO_DECK;
  } catch {
    return DEMO_DECK;
  }
}

export const serializeDeck = (songs: DeckSong[]): string => JSON.stringify(songs.map(({ u, t, a, y }) => ({ u, t, a, y })));

/** „Song 2 - 2012 Remaster“, „Titel (feat. X)“ → „song 2“, „titel“; Umlaute bleiben vergleichbar. */
export function normalizeTitle(text: string): string {
  return text
    .toLowerCase()
    .replace(/\s+[-–]\s+.*$/, '')
    .replace(/[([].*?[)\]]/g, '')
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&/g, 'and')
    .replace(/^the\s+/, '')
    .replace(/[^a-z0-9]+/g, '');
}

function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0]!;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const current = row[j]!;
      row[j] = Math.min(row[j]! + 1, row[j - 1]! + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
      previous = current;
    }
  }
  return row[b.length]!;
}

/** Stimmt die Ansage mit Titel oder einem der Interpreten überein? Kleine Tippfehler sind erlaubt. */
export function guessMatches(guess: string, song: Pick<DeckSong, 't' | 'a'>): boolean {
  const said = normalizeTitle(guess);
  if (said.length < 2) return false;
  const targets = [song.t, song.a, ...song.a.split(/,|&|\bfeat\.?|\bund\b|\band\b/i)].map(normalizeTitle).filter((target) => target.length >= 2);
  return targets.some((target) => {
    const allowed = target.length <= 4 ? 0 : target.length <= 8 ? 1 : 2;
    return distance(said, target) <= allowed;
  });
}
