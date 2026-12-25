/**
 * Spielregal der VR-App: welche Spiele in welchem Reiter stehen (Rubriken wie in der Web-App),
 * Filter nach Spielerzahl, Blättern, Favoriten und „zuletzt gespielt“ (im Gerät gespeichert) und die
 * Lage der Felder auf der Regal-Leinwand samt Treffertest. Ohne three.js, Test `tests/xr-regal.test.ts`.
 */
import { baseGameId, isQuizHullId } from '@brett-und-blatt/engine';
import { PLAYER_COUNTS } from '../../web/src/lib/gameCatalog';
import { categoryOf } from '../../web/src/lib/rubriken';

export type ShelfTab = 'all' | 'favorites' | 'recent' | 'board' | 'cards' | 'family' | 'math' | 'quiz';

export const SHELF_TABS: readonly { id: ShelfTab; label: string }[] = [
  { id: 'all', label: '🎲 Alle' },
  { id: 'favorites', label: '★ Favoriten' },
  { id: 'recent', label: '⏱ Zuletzt' },
  { id: 'quiz', label: '❓ Mit Fragen' },
  { id: 'board', label: '♟️ Brett' },
  { id: 'cards', label: '🃏 Karten' },
  { id: 'family', label: '🧩 Familie' },
  { id: 'math', label: '📐 Mathe' },
];

export interface ShelfGame {
  id: string;
  name: string;
  /** Hat einen eigenen 3D-Tisch. */
  board: boolean;
}

export interface PlayerRange {
  min: number;
  max: number;
}

export interface ShelfFilter {
  tab: ShelfTab;
  /** `null` = beliebig viele. */
  players: number | null;
  favorites: readonly string[];
  recent: readonly string[];
}

/** Die Spiele eines Reiters. Die Fassungen „Mit Fragen“ stehen nur dort, bei den Favoriten und unter „Zuletzt“. */
export function shelfGames(all: readonly ShelfGame[], filter: ShelfFilter, ranges: Readonly<Record<string, PlayerRange>>): ShelfGame[] {
  const fits = (game: ShelfGame) => {
    const range = ranges[baseGameId(game.id)];
    return filter.players === null || !range || (range.min <= filter.players && filter.players <= range.max);
  };
  const byId = new Map(all.map((g) => [g.id, g]));
  const sorted = [...all].sort((a, b) => a.name.localeCompare(b.name, 'de'));
  const picked = (ids: readonly string[]) => ids.flatMap((id) => byId.get(id) ?? []);
  switch (filter.tab) {
    case 'favorites':
      return picked(filter.favorites).filter(fits);
    case 'recent':
      return picked(filter.recent).filter(fits);
    case 'quiz':
      return sorted.filter((g) => isQuizHullId(g.id) && fits(g));
    case 'all':
      return sorted.filter((g) => !isQuizHullId(g.id) && fits(g));
    default:
      return sorted.filter((g) => !isQuizHullId(g.id) && categoryOf(g.id) === filter.tab && fits(g));
  }
}

export function nextPlayerCount(current: number | null): number | null {
  if (current === null) return PLAYER_COUNTS[0]!;
  return PLAYER_COUNTS[PLAYER_COUNTS.indexOf(current) + 1] ?? null;
}

export const COLUMNS = 5;
export const ROWS = 3;
export const PAGE_SIZE = COLUMNS * ROWS;

export function shelfPage<T>(games: readonly T[], page: number): { items: T[]; page: number; pages: number } {
  const pages = Math.max(1, Math.ceil(games.length / PAGE_SIZE));
  const current = Math.min(Math.max(0, page), pages - 1);
  return { items: games.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE), page: current, pages };
}

const FAVORITES = 'brett-und-blatt-xr-favoriten';
const RECENT = 'brett-und-blatt-xr-zuletzt';
const MAX_FAVORITES = 60;

function load(key: string): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(value) ? [...new Set(value.filter((id): id is string => typeof id === 'string' && /^[a-z0-9-]{1,40}$/.test(id)))] : [];
  } catch {
    return [];
  }
}

// Ohne Speicher gelten die Listen bis zum Neuladen.
let favorites = load(FAVORITES);
let recent = load(RECENT);

function save(key: string, list: string[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // nur bis zum Neuladen
  }
}

export const loadFavorites = (): readonly string[] => favorites;
export const loadRecent = (): readonly string[] => recent;

export function toggleFavorite(id: string): void {
  favorites = favorites.includes(id) ? favorites.filter((x) => x !== id) : [id, ...favorites].slice(0, MAX_FAVORITES);
  save(FAVORITES, favorites);
}

/** Gerade gespielt: kommt nach vorn. */
export function addRecent(id: string): void {
  recent = [id, ...recent.filter((x) => x !== id)].slice(0, PAGE_SIZE);
  save(RECENT, recent);
}

// ---------- Lage auf der Leinwand (Pixel) ----------

export const SHELF_W = 1280;
export const SHELF_H = 1000;

export type ShelfHit =
  | { kind: 'tab'; tab: ShelfTab }
  | { kind: 'players' }
  | { kind: 'close' }
  | { kind: 'prev' }
  | { kind: 'next' }
  | { kind: 'game'; index: number }
  | { kind: 'star'; index: number };

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const MARGIN = 16;
const GAP = 10;
const cell = (column: number, columns: number, y: number, h: number): Rect => {
  const w = (SHELF_W - 2 * MARGIN - (columns - 1) * GAP) / columns;
  return { x: MARGIN + column * (w + GAP), y, w, h };
};

export const playersRect: Rect = { x: 620, y: 16, w: 360, h: 72 };
export const closeRect: Rect = { x: 1000, y: 16, w: 264, h: 72 };
export const tabRect = (index: number): Rect => cell(index % 4, 4, 104 + Math.floor(index / 4) * 74, 64);
export const tileRect = (index: number): Rect => cell(index % COLUMNS, COLUMNS, 262 + Math.floor(index / COLUMNS) * 208, 198);
/** Der Stern sitzt oben rechts auf der Kachel. */
export const starRect = (index: number): Rect => {
  const t = tileRect(index);
  return { x: t.x + t.w - 76, y: t.y, w: 76, h: 70 };
};
export const prevRect: Rect = { x: MARGIN, y: 894, w: 380, h: 90 };
export const nextRect: Rect = { x: SHELF_W - MARGIN - 380, y: 894, w: 380, h: 90 };

const inside = (r: Rect, x: number, y: number) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

/** Was liegt unter dem Punkt? `tiles` = Zahl der Kacheln auf dieser Seite. */
export function shelfHit(x: number, y: number, tiles: number): ShelfHit | null {
  if (inside(closeRect, x, y)) return { kind: 'close' };
  if (inside(playersRect, x, y)) return { kind: 'players' };
  for (const [i, tab] of SHELF_TABS.entries()) if (inside(tabRect(i), x, y)) return { kind: 'tab', tab: tab.id };
  for (let i = 0; i < tiles; i++) {
    if (inside(starRect(i), x, y)) return { kind: 'star', index: i };
    if (inside(tileRect(i), x, y)) return { kind: 'game', index: i };
  }
  if (inside(prevRect, x, y)) return { kind: 'prev' };
  if (inside(nextRect, x, y)) return { kind: 'next' };
  return null;
}

/** Das Feld zu einem Treffer (für den Leuchtrahmen). */
export function hitRect(hit: ShelfHit): Rect {
  switch (hit.kind) {
    case 'tab':
      return tabRect(SHELF_TABS.findIndex((t) => t.id === hit.tab));
    case 'players':
      return playersRect;
    case 'close':
      return closeRect;
    case 'prev':
      return prevRect;
    case 'next':
      return nextRect;
    case 'game':
      return tileRect(hit.index);
    case 'star':
      return starRect(hit.index);
  }
}
