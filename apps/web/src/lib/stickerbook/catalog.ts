import { stampOverview, type BrezelbachState } from '@brett-und-blatt/brezelbach';
import { NOTE_STAMP_ICON, type NoteStamp } from '@brett-und-blatt/online';
import { STORY_CHAPTERS, chapterDone, chapterProgress, questView, type QuestDef, type QuestState, type StoryFacts } from '@brett-und-blatt/quests';
import { foundCount, type Album } from '../album';
import type { HomeNote } from '../mailboxCore';
import { totals, type Book } from '../partiebuch';
import type { Trophy } from '../pokale';
import { CATEGORIES } from '../rubriken';
import { categoryStamp, LEARN_STAMP_DAYS, longestStreak, STAMP_KINDS, STAMP_LABEL, stampsFor, type StampKind } from '../stamps';
import { LEVELS, levelOf, nextLevelGaps } from '../stufen';
import type { Progress } from '../unlocks';
import { paths } from '../router';

/*
 * Stickerbuch (Etappe 2): reiner Katalog. Das Buch liest die vorhandenen Stände und ändert nichts daran; je Quelle
 * übersetzt ein Adapter sie in Sticker (`Sticker`), geordnet in Kapitel und Doppelseiten mit höchstens zwölf Plätzen.
 * Keine Zufallstütchen, keine Fristen, keine Serien, keine Vergleiche mit anderen.
 */

export const MAX_PER_SPREAD = 12;
/** Siege, ab denen der Pokal-Sticker Bronze, Silber bzw. Gold ist. */
export const TROPHY_TIERS = [
  { tier: 'bronze', wins: 1, label: 'Bronze' },
  { tier: 'silver', wins: 10, label: 'Silber' },
  { tier: 'gold', wins: 25, label: 'Gold' },
] as const;
export type TrophyTier = (typeof TROPHY_TIERS)[number]['tier'];
/** Meilensteine einer Sammlung: die ersten 10, die ersten 50 und alle. */
export const ALBUM_STEPS = [10, 50] as const;

export type StickerArt =
  | { kind: 'game'; gameId: string; emoji: string }
  | { kind: 'emoji'; emoji: string; color?: StickerColor }
  | { kind: 'symbol'; name: string; color?: StickerColor; badge?: string }
  | { kind: 'trophy'; tier: TrophyTier };
export type StickerColor = 'gold' | 'red' | 'blue' | 'green' | 'violet' | 'cream';

export interface Sticker {
  /** Dauerhafte Kennung; steht im Stickerbuch-Stand (`seen`, `pins`). */
  id: string;
  name: string;
  /** Ein Satz: wie man ihn bekommt. */
  how: string;
  got: boolean;
  /** Zeitpunkt, wenn bekannt. */
  at: number | null;
  /** „2 von 3“; nur solange er fehlt (beim Pokal auch bis Gold). */
  progress?: { have: number; need: number };
  art: StickerArt;
  tier?: TrophyTier;
  /** Zusatz unter dem Bild, z. B. „× 12“. */
  badge?: string;
  /** Verdeckte Überraschung: kein Name, kein Ziel. */
  surprise?: boolean;
  /** „Dorthin“. */
  href?: string;
  /** Sammlung im Album ansehen. */
  albumChapter?: string;
  /** Spiel, dessen Siege (mit Urkunden) im Fenster stehen. */
  trophiesOf?: string;
}

export interface Spread {
  id: string;
  title: string;
  art: StickerArt;
  stickers: Sticker[];
}

export interface Chapter {
  id: string;
  title: string;
  icon: string;
  spreads: Spread[];
}

export interface CatalogGame {
  id: string;
  name: string;
  emoji: string;
  players: { min: number; max: number };
  modes: readonly string[];
}

export interface Snapshot {
  now: number;
  games: readonly CatalogGame[];
  book: Book;
  learnDays: readonly number[];
  trophies: readonly Trophy[];
  album: Album;
  /** Wie viele Einträge eine Sammlung hat, soweit bekannt (Kapitel → Zahl). */
  albumTotals: Record<string, number>;
  brezelbach: BrezelbachState;
  story: StoryFacts;
  quests: { state: QuestState; defs: readonly QuestDef[] };
  homeNotes: readonly HomeNote[];
  /** Zähler für die Stufen; `null`: Gast. */
  progress: Progress | null;
  rewardsHidden: boolean;
}

const chunk = <T>(list: readonly T[], size: number): T[][] => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

/** Seiten mit höchstens zwölf Plätzen. */
function spreads(id: string, title: string, art: StickerArt, stickers: Sticker[]): Spread[] {
  const parts = chunk(stickers, MAX_PER_SPREAD);
  return parts.map((part, i) => ({ id: parts.length > 1 ? `${id}-${i + 1}` : id, title: parts.length > 1 ? `${title} (${i + 1})` : title, art, stickers: part }));
}

// ------------------------------------------------------------------ Spielstempel, Pokale, Album je Spiel

const STAMP_ART: Readonly<Record<Exclude<StampKind, 'first'>, StickerArt>> = {
  win: { kind: 'symbol', name: 'pokal', color: 'gold' },
  'win-easy': { kind: 'symbol', name: 'stern', color: 'green', badge: '1' },
  'win-medium': { kind: 'symbol', name: 'stern', color: 'gold', badge: '2' },
  'win-hard': { kind: 'symbol', name: 'stern', color: 'red', badge: '3' },
  online: { kind: 'symbol', name: 'sprechblase', color: 'blue' },
  tournament: { kind: 'symbol', name: 'schild', color: 'violet' },
};

const STAMP_HOW: Readonly<Record<StampKind, (name: string) => string>> = {
  first: (n) => `Spiele eine Partie ${n} zu Ende.`,
  win: (n) => `Gewinne einmal bei ${n}.`,
  'win-easy': (n) => `Gewinne bei ${n} gegen einen leichten Computergegner.`,
  'win-medium': (n) => `Gewinne bei ${n} gegen einen mittleren Computergegner.`,
  'win-hard': (n) => `Gewinne bei ${n} gegen einen schweren Computergegner.`,
  online: (n) => `Spiele ${n} einmal online mit anderen.`,
  tournament: (n) => `Spiele ${n} einmal in einem Turnier.`,
};

/** Welche Stempel kann man in diesem Spiel überhaupt bekommen? Verdiente zeigt das Buch immer. */
export function possibleStamps(game: CatalogGame): StampKind[] {
  const solo = game.players.max <= 1;
  const bots = !solo && game.modes.includes('solo');
  const online = !solo && game.modes.includes('online');
  return STAMP_KINDS.filter((kind) => {
    if (kind === 'first' || kind === 'win') return true;
    if (kind === 'online' || kind === 'tournament') return online;
    return bots;
  });
}

function stampStickers(s: Snapshot, game: CatalogGame): Sticker[] {
  const possible = new Set(possibleStamps(game));
  return stampsFor(s.book, game.id)
    .filter((stamp) => stamp.earned || possible.has(stamp.kind))
    .map((stamp) => ({
      id: `g:${game.id}:${stamp.kind}`,
      name: STAMP_LABEL[stamp.kind],
      how: STAMP_HOW[stamp.kind](game.name),
      got: stamp.earned,
      at: stamp.at,
      // „Erste Partie“ trägt den Aufkleber des Spiels selbst.
      art: stamp.kind === 'first' ? { kind: 'game', gameId: game.id.replace(/^quiz-/, ''), emoji: game.emoji } : STAMP_ART[stamp.kind],
      href: stamp.kind === 'online' ? paths.online : stamp.kind === 'tournament' ? paths.tournaments : paths.setup(game.id),
    }));
}

/** Ein Pokal je Spiel mit Zähler und Stufe. */
function trophySticker(s: Snapshot, game: CatalogGame): Sticker {
  const mine = s.trophies.filter((t) => t.gameId === game.id);
  const wins = Math.max(totals(s.book, game.id).won, mine.length);
  const reached = [...TROPHY_TIERS].reverse().find((t) => wins >= t.wins);
  const next = TROPHY_TIERS.find((t) => wins < t.wins);
  return {
    id: `t:${game.id}`,
    name: reached ? `Pokal in ${reached.label}` : 'Pokal',
    how: next ? `Gewinne ${next.wins === 1 ? 'einmal' : `${next.wins}-mal`} bei ${game.name}${reached ? `, dann wird er ${next.label}` : ''}.` : `Du hast ${wins}-mal bei ${game.name} gewonnen. Mehr geht nicht!`,
    got: wins > 0,
    at: mine.length > 0 ? Math.min(...mine.map((t) => t.at)) : null,
    ...(next ? { progress: { have: wins, need: next.wins } } : {}),
    art: { kind: 'trophy', tier: reached?.tier ?? 'bronze' },
    ...(reached ? { tier: reached.tier, badge: `× ${wins}` } : {}),
    href: paths.setup(game.id),
    ...(wins > 0 ? { trophiesOf: game.id } : {}),
  };
}

/** Meilensteine einer Sammlung (10, 50, alle) – nie jedes Teil einzeln. */
export function albumStickers(s: Snapshot, chapter: string, name: string, href: string): Sticker[] {
  const found = foundCount(s.album, chapter);
  const total = Math.max(s.albumTotals[chapter] ?? 0, s.album[chapter]?.total ?? 0);
  const milestone = (key: string, need: number, title: string, how: string): Sticker => ({
    id: `a:${chapter}:${key}`,
    name: title,
    how,
    got: need > 0 && found >= need,
    at: need > 0 && found >= need ? (Object.values(s.album[chapter]?.found ?? {}).sort((a, b) => a - b)[need - 1] ?? null) : null,
    ...(need > 0 && found < need ? { progress: { have: found, need } } : {}),
    art: { kind: 'symbol', name: 'buch', color: key === 'all' ? 'gold' : key === '50' ? 'violet' : 'blue', ...(key === 'all' ? {} : { badge: key }) },
    href,
    albumChapter: chapter,
  });
  const steps = ALBUM_STEPS.filter((n) => total === 0 || n < total).map((n) => milestone(String(n), n, `${n} gesammelt`, `Sammle ${n} Stücke in der Sammlung ${name}.`));
  return [...steps, milestone('all', total, 'Alles gesammelt', `Sammle alles in der Sammlung ${name}.`)];
}

function gameSpread(s: Snapshot, game: CatalogGame): Spread {
  const stickers = [...stampStickers(s, game), trophySticker(s, game), ...(game.id in s.albumTotals || s.album[game.id] ? albumStickers(s, game.id, game.name, paths.setup(game.id)) : [])];
  return { id: game.id, title: game.name, art: { kind: 'game', gameId: game.id, emoji: game.emoji }, stickers: stickers.slice(0, MAX_PER_SPREAD) };
}

function tableChapters(s: Snapshot): Chapter[] {
  const byId = new Map(s.games.map((g) => [g.id, g]));
  const sorted = new Set<string>();
  const out: Chapter[] = CATEGORIES.map((category) => {
    const list = category.gameIds.flatMap((id) => byId.get(id) ?? []);
    for (const game of list) sorted.add(game.id);
    const banner = categoryStamp(s.book, list.map((g) => g.id));
    const all: Sticker = {
      id: `r:${category.id}`,
      name: 'Alle ausprobiert',
      how: `Spiele jedes Spiel aus „${category.title}“ einmal.`,
      got: banner.earned,
      at: banner.at,
      ...(banner.earned ? {} : { progress: { have: banner.played, need: banner.total } }),
      art: { kind: 'symbol', name: 'funkeln', color: 'gold' },
      href: paths.home,
    };
    return {
      id: `spiele-${category.id}`,
      title: category.title.replace(/ \(Kl\..*\)$/, ''),
      icon: category.icon,
      spreads: list.length > 0 ? [{ id: 'rubrik', title: 'Die ganze Rubrik', art: all.art, stickers: [all] }, ...list.map((game) => gameSpread(s, game))] : [],
    };
  }).filter((chapter) => chapter.spreads.length > 0);

  // Spiele ohne Rubrik, dazu alles Verdiente aus Spielen, die gerade nicht angeboten werden (z. B. Quiz-Fassungen).
  const rest = s.games.filter((g) => !sorted.has(g.id)).map((game) => gameSpread(s, game));
  const listed = new Set(s.games.map((g) => g.id));
  const extraIds = new Set<string>(s.trophies.map((t) => t.gameId));
  for (const games of Object.values(s.book.counts)) for (const id of Object.keys(games)) extraIds.add(id);
  for (const name of Object.keys(s.book.stamps ?? {})) extraIds.add(name.split('/')[0]!);
  for (const id of [...extraIds].filter((id) => !listed.has(id)).sort()) {
    const base = byId.get(id.replace(/^quiz-/, ''));
    const game: CatalogGame = { id, name: base ? `${base.name} mit Fragen` : id, emoji: base?.emoji ?? '🎲', players: { min: 1, max: 1 }, modes: [] };
    const spread = gameSpread(s, game);
    const got = spread.stickers.filter((x) => x.got);
    if (got.length > 0) rest.push({ ...spread, art: { kind: 'game', gameId: base?.id ?? id, emoji: game.emoji }, stickers: got });
  }
  if (rest.length > 0) out.push({ id: 'spiele-weitere', title: 'Weitere Spiele', icon: '🎲', spreads: rest });
  return out;
}

// ------------------------------------------------------------------ Stufen, Lernen

function levelChapter(s: Snapshot): Chapter[] {
  if (s.rewardsHidden || !s.progress) return [];
  const current = levelOf(s.progress).rank;
  const next = nextLevelGaps(s.progress);
  const colors: StickerColor[] = ['green', 'blue', 'violet', 'gold'];
  const stickers = LEVELS.slice(1).map((level): Sticker => {
    const got = level.rank <= current;
    const gaps = next?.level.rank === level.rank ? next.gaps : null;
    return {
      id: `l:${level.rank}`,
      name: level.title,
      how: gaps ? `Dir fehlt noch: ${gaps.filter((g) => !g.done).map((g) => g.text).join('; ')}.` : got ? `Diese Stufe hast du geschafft.` : `Kommt nach „${LEVELS[level.rank - 1]!.title}“: einfach weiterspielen.`,
      got,
      at: null,
      ...(gaps && !got ? { progress: { have: gaps.filter((g) => g.done).length, need: gaps.length } } : {}),
      art: { kind: 'symbol', name: 'stern', color: colors[level.rank - 1]!, badge: String(level.rank) },
      href: paths.home,
    };
  });
  return [{ id: 'stufen', title: 'Meine Stufen', icon: '🌟', spreads: spreads('stufen', 'Meine Stufen', { kind: 'emoji', emoji: '🌟' }, stickers) }];
}

function learnChapter(s: Snapshot): Chapter {
  const best = longestStreak(s.learnDays);
  const art: StickerArt[] = [
    { kind: 'symbol', name: 'buch', color: 'blue' },
    { kind: 'symbol', name: 'flamme', color: 'red' },
    { kind: 'symbol', name: 'urkunde', color: 'gold' },
  ];
  const stickers = LEARN_STAMP_DAYS.map((days, i): Sticker => ({
    id: `k:${days}`,
    name: days === 1 ? 'Erster Lerntag' : `${days} Lerntage in Folge`,
    how: days === 1 ? 'Lerne einen Tag lang im Karteikasten.' : `Lerne an ${days} Tagen hintereinander im Karteikasten.`,
    got: best >= days,
    at: null,
    ...(best >= days || days === 1 ? {} : { progress: { have: best, need: days } }),
    art: art[i]!,
    href: paths.learn,
  }));
  return { id: 'lernen', title: 'Lernen', icon: '📚', spreads: spreads('lerntage', 'Lerntage', { kind: 'emoji', emoji: '📚' }, stickers) };
}

// ------------------------------------------------------------------ Mutschelbach

function mutschelChapter(s: Snapshot): Chapter {
  const overview = stampOverview(s.brezelbach);
  const out: Spread[] = [];
  for (const group of overview.groups) {
    const stickers = [...group.earned.map((a) => ({ a, got: true })), ...group.open.map((a) => ({ a, got: false }))].map(
      ({ a, got }): Sticker => ({ id: `m:${a.id}`, name: a.name, how: a.text, got, at: null, art: { kind: 'emoji', emoji: a.icon, color: 'cream' }, href: paths.brezelbach }),
    );
    if (stickers.length > 0) out.push(...spreads(`m-${group.group}`, group.name, { kind: 'emoji', emoji: stickers[0]!.art.kind === 'emoji' ? stickers[0]!.art.emoji : '✴' }, stickers));
  }
  const collection = albumStickers(s, 'brezelbach', 'Mutschelland', paths.brezelbach);
  if (overview.hiddenCount > 0) {
    collection.push({ id: 'm:surprise', name: 'Überraschung', how: `Hier warten noch ${overview.hiddenCount} weitere Sticker. Sie zeigen sich, wenn du weiterbackst.`, got: false, at: null, art: { kind: 'symbol', name: 'fragezeichen' }, surprise: true, href: paths.brezelbach });
  }
  out.push(...spreads('m-album', 'Mein Mutschelland-Album', { kind: 'emoji', emoji: '✴' }, collection));
  return { id: 'mutschelbach', title: 'Mutschelbach', icon: '✴', spreads: out };
}

// ------------------------------------------------------------------ Quests und Geschichten

type StampDef = { def: QuestDef; name: string };

/** Hat die Quest einen Stempel als Belohnung? */
function stampDefs(defs: readonly QuestDef[]): StampDef[] {
  const out = new Map<string, StampDef>();
  for (const def of defs) {
    const reward = def.rewards?.find((r) => r.kind === 'stamp');
    if (reward && reward.kind === 'stamp') out.set(def.id, { def, name: reward.name });
  }
  return [...out.values()];
}

function questSticker(s: Snapshot, { def, name }: StampDef): Sticker {
  const state = s.quests.state;
  const done = state.done[def.id] !== undefined;
  // Bei „eine davon aussuchen“ gibt es den Stempel nur, wenn er gewählt wurde.
  const chosen = def.rewardChoice ? def.rewards?.[state.claimed[def.id] ?? -1]?.kind === 'stamp' : true;
  const got = done && chosen;
  const goal = questView(def, state, s.now).goals[0];
  return {
    id: `q:${def.id}`,
    name,
    how: def.rewardChoice ? `Schaffe die Quest „${def.title}“ und such dir den Stempel aus.` : `Schaffe die Quest „${def.title}“.`,
    got,
    at: got ? state.done[def.id]! : null,
    ...(!done && goal && goal.target > 1 ? { progress: { have: goal.n, need: goal.target } } : {}),
    art: { kind: 'symbol', name: 'karte', color: 'green' },
    href: paths.quests,
  };
}

/** Feste Quests ohne Zeitfenster zeigt das Buch auch, solange sie fehlen; alles mit Frist oder von anderen nur, wenn verdient. */
const isFixed = (def: QuestDef): boolean => def.source === 'builtin' && !def.window && !def.coop && !/^(tag|woche|fest|stadt):/.test(def.id);
/** Gemeinsame Quests stehen auch dann im Kapitel „Gemeinsam“, solange sie noch fehlen. */
const isShared = (def: QuestDef): boolean => !def.window && (def.coop !== undefined || def.id.startsWith('stadt:'));

function adventureChapter(s: Snapshot): Chapter {
  const stories = STORY_CHAPTERS.filter((c) => !c.testOnly).map((c): Sticker => {
    const got = chapterDone(c, s.story);
    const progress = chapterProgress(c, s.story);
    return {
      id: `s:${c.id}`,
      name: c.stamp,
      how: `Erlebe die Geschichte „${c.title}“ bis zum Ende.`,
      got,
      at: null,
      ...(!got && progress.done > 0 ? { progress: { have: progress.done, need: progress.total } } : {}),
      art: { kind: 'symbol', name: 'buecher', color: 'violet' },
      href: `${paths.quests}?seite=geschichten`,
    };
  });
  const fixed = stampDefs(s.quests.defs).filter(({ def }) => isFixed(def)).map((d) => questSticker(s, d));
  return {
    id: 'abenteuer',
    title: 'Abenteuer',
    icon: '🗺️',
    spreads: [
      ...spreads('geschichten', 'Geschichten', { kind: 'emoji', emoji: '📚' }, stories),
      ...spreads('quests', 'Quest-Stempel', { kind: 'emoji', emoji: '📜' }, fixed),
      ...spreads('stammtisch', 'Märchenstammtisch', { kind: 'emoji', emoji: '🕯️' }, albumStickers(s, 'stammtisch', 'Märchenstammtisch', paths.brezelbach)),
    ],
  };
}

function togetherChapter(s: Snapshot): Chapter {
  const praise = s.homeNotes.map(
    (n): Sticker => ({
      id: `n:${n.id}`,
      name: 'Lob von zu Hause',
      how: n.text ? `„${n.text}“` : 'Ein Stempel von zu Hause.',
      got: true,
      at: n.at,
      art: { kind: 'emoji', emoji: NOTE_STAMP_ICON[n.stamp as NoteStamp] ?? '💌', color: 'red' },
    }),
  );
  // Verdiente Stempel aus Aufgaben von anderen (Familie, eigene und zeitliche Quests) und die gemeinsame Stadt-Quest.
  const others = stampDefs(s.quests.defs)
    .filter(({ def }) => !isFixed(def))
    .map((d) => ({ d, sticker: questSticker(s, d) }))
    .filter(({ d, sticker }) => sticker.got || isShared(d.def))
    .map(({ sticker }) => sticker);
  return {
    id: 'gemeinsam',
    title: 'Gemeinsam',
    icon: '🤝',
    spreads: [...spreads('lob', 'Lob von zu Hause', { kind: 'emoji', emoji: '💌' }, praise), ...spreads('zusammen', 'Zusammen geschafft', { kind: 'emoji', emoji: '🤝' }, others)],
  };
}

/** Das ganze Buch. Leere Kapitel fallen weg. */
export function buildBook(s: Snapshot): Chapter[] {
  return [...levelChapter(s), ...tableChapters(s), learnChapter(s), mutschelChapter(s), adventureChapter(s), togetherChapter(s)].filter((chapter) => chapter.spreads.length > 0);
}

export const allStickers = (chapters: readonly Chapter[]): Sticker[] => chapters.flatMap((c) => c.spreads.flatMap((p) => p.stickers));
export const earnedIds = (chapters: readonly Chapter[]): string[] => allStickers(chapters).filter((x) => x.got).map((x) => x.id);

export function countOf(stickers: readonly Sticker[]): { got: number; total: number } {
  return { got: stickers.filter((x) => x.got).length, total: stickers.length };
}
export const chapterCount = (chapter: Chapter): { got: number; total: number } => countOf(chapter.spreads.flatMap((p) => p.stickers));

export type BookFilter = 'all' | 'got' | 'missing';
export const matches = (sticker: Sticker, filter: BookFilter): boolean => filter === 'all' || (filter === 'got' ? sticker.got : !sticker.got);
