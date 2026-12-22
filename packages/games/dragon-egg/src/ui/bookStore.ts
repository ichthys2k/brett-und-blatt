/**
 * Das Sammelbuch (#2184): wen man getroffen und zum Lachen gebracht hat, welche Karten und Andenken man hatte und mit
 * wem man das Ei erreicht hat. Nur Kennungen, je Pass gespeichert, reist als Pass-Block `drachenei-buch` mit.
 * Es schaltet nichts frei und ändert keine Regel.
 */
import { CARDS, HEROES, KEEPSAKES, OPPONENTS, UPGRADE_MARK, type HeroId, type OpponentId, type RunView } from '@brett-und-blatt/abenteuer';
import { registerPassBlock, requestPassSync } from '@brett-und-blatt/ui/sync';

export const BOOK_KEY = 'brett-und-blatt:dragon-egg:buch';
/** So viele gewonnene Läufe werden gezählt; mehr braucht das Buch nicht. */
const MAX_WINS = 200;

export interface Book {
  met: string[];
  cheered: string[];
  cards: string[];
  keepsakes: string[];
  /** Je Sieg `Held:Kennzeichen`, damit derselbe Lauf nur einmal zählt. */
  wins: string[];
}

export const emptyBook = (): Book => ({ met: [], cheered: [], cards: [], keepsakes: [], wins: [] });

const known = (value: unknown, allowed: (id: string) => boolean, max = 300): string[] =>
  Array.isArray(value) ? [...new Set(value.filter((v): v is string => typeof v === 'string' && v.length < 40 && allowed(v)))].sort().slice(0, max) : [];

export function sanitizeBook(value: unknown): Book {
  const book = (value ?? {}) as Partial<Record<keyof Book, unknown>>;
  const foe = (id: string) => Object.hasOwn(OPPONENTS, id);
  return {
    met: known(book.met, foe),
    cheered: known(book.cheered, foe),
    cards: known(book.cards, (id) => Object.hasOwn(CARDS, id)),
    keepsakes: known(book.keepsakes, (id) => Object.hasOwn(KEEPSAKES, id)),
    wins: known(book.wins, (id) => Object.hasOwn(HEROES, id.split(':')[0]!), MAX_WINS),
  };
}

export function mergeBooks(a: Book, b: Book): Book {
  return sanitizeBook(Object.fromEntries((Object.keys(emptyBook()) as (keyof Book)[]).map((key) => [key, [...a[key], ...b[key]]])));
}

/** Was aus einer Sicht für diese Plätze ins Buch gehört. */
export function bookOf(view: RunView, seats: readonly number[]): Book {
  const book = emptyBook();
  if (view.phase.kind === 'encounter') {
    for (const foe of view.phase.encounter.foes) {
      book.met.push(foe.id);
      if (foe.grummel <= 0) book.cheered.push(foe.id);
    }
  }
  for (const seat of seats) {
    const player = view.players[seat];
    // Vor der Heldenwahl ist der Bär nur Platzhalter.
    if (!player || (view.phase.kind === 'heroes' && !view.phase.done[seat])) continue;
    book.cards.push(...player.deck.map((id) => (id.endsWith(UPGRADE_MARK) ? id.slice(0, -UPGRADE_MARK.length) : id)));
    book.keepsakes.push(...player.keepsakes);
    if (view.outcome === 'won') book.wins.push(`${player.hero}:${view.map.flat().map((n) => n.type[0]).join('')}`.slice(0, 39));
  }
  // Wer den Wächter hinter sich hat, hat ihn zum Lachen gebracht, auch wenn die Begegnung schon vorbei ist.
  const boss: OpponentId[] = view.outcome === 'won' ? ((view.act ?? 1) > 1 ? ['yawn-dragon', 'hatchling'] : ['yawn-dragon']) : (view.act ?? 1) > 1 ? ['yawn-dragon'] : [];
  book.met.push(...boss);
  book.cheered.push(...boss);
  return sanitizeBook(book);
}

export function readBook(): Book {
  try {
    return sanitizeBook(JSON.parse(window.localStorage.getItem(BOOK_KEY) ?? 'null'));
  } catch {
    return emptyBook();
  }
}

function write(book: Book): void {
  try {
    window.localStorage.setItem(BOOK_KEY, JSON.stringify(book));
  } catch {
    // Ohne Speicher bleibt das Buch leer.
  }
}

const same = (a: Book, b: Book) => JSON.stringify(sanitizeBook(a)) === JSON.stringify(sanitizeBook(b));

export function addToBook(found: Book): void {
  const before = readBook();
  const after = mergeBooks(before, found);
  if (same(before, after)) return;
  write(after);
  // Abgleichen erst, wenn etwas Seltenes dazukommt, nicht bei jeder Karte.
  if (after.cheered.length !== before.cheered.length || after.wins.length !== before.wins.length) requestPassSync();
}

export type BookHero = { hero: HeroId; cards: string[]; found: string[]; wins: number };

export function bookByHero(book: Book): BookHero[] {
  return (Object.keys(HEROES) as HeroId[]).map((hero) => {
    const cards = Object.values(CARDS).filter((c) => c.hero === hero).map((c) => c.id);
    return { hero, cards, found: cards.filter((id) => book.cards.includes(id)), wins: book.wins.filter((w) => w.startsWith(`${hero}:`)).length };
  });
}

registerPassBlock<Book>({ name: 'drachenei-buch', read: readBook, write, sanitize: sanitizeBook, merge: mergeBooks, same });
