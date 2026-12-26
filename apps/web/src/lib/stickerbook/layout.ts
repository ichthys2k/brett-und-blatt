import { matches, type BookFilter, type Chapter, type Spread, type Sticker } from './catalog';

/*
 * Was das Buch vorn zeigt und was es zuklappt (rein). Der Katalog bleibt vollständig; hier wird nur ausgewählt.
 * Regeln: Verdientes ist immer sichtbar. Eine Seite ist „begonnen“, wenn auf ihr ein Sticker klebt, etwas Fortschritt
 * hat oder ein Ziel angeheftet ist; alle anderen stehen zugeklappt. Je Seite zeigt das Buch von den fehlenden
 * Stickern zuerst nur die nächsten paar, der Rest wartet hinter „Mehr anzeigen“.
 */

/** So viele fehlende Sticker zeigt eine Seite, bevor man „Mehr anzeigen“ wählt. */
export const OPEN_SHOWN = 3;

/** Kandidaten für „Deine ersten Sticker“, leicht Erreichbares zuerst; höchstens zwölf, ohne Online und Turnier. */
export const FIRST_IDS: readonly string[] = [
  'g:tic-tac-toe:first',
  'g:tic-tac-toe:win-easy',
  'g:four-in-a-row:first',
  'g:four-in-a-row:win-easy',
  'g:pairs:first',
  'g:pairs:win',
  'g:ludo:first',
  'k:1',
  'm:erste-brezel',
  'q:welt:kloetzchenland:gans-hallo',
  'g:solitaire:first',
  'a:pairs:10',
];

const hasStarted = (x: Sticker) => x.got || (x.progress?.have ?? 0) > 0;

export const isStarted = (spread: Spread, goals: ReadonlySet<string>): boolean => spread.stickers.some((x) => hasStarted(x) || goals.has(x.id));

export function splitSpreads(chapter: Chapter, goals: ReadonlySet<string>): { started: Spread[]; rest: Spread[] } {
  const started: Spread[] = [];
  const rest: Spread[] = [];
  for (const spread of chapter.spreads) (isStarted(spread, goals) ? started : rest).push(spread);
  return { started, rest };
}

export function splitChapters(chapters: readonly Chapter[], goals: ReadonlySet<string>): { started: Chapter[]; rest: Chapter[] } {
  const started: Chapter[] = [];
  const rest: Chapter[] = [];
  for (const chapter of chapters) (chapter.spreads.some((p) => isStarted(p, goals)) ? started : rest).push(chapter);
  return { started, rest };
}

/**
 * Die Sticker einer Seite in ihrer Reihenfolge: alles Verdiente, alle Ziele und die nächsten `limit` fehlenden
 * (mit Fortschritt zuerst, Überraschungen zuletzt). `hidden` zählt, was „Mehr anzeigen“ dazuholt.
 */
export function pickStickers(stickers: readonly Sticker[], filter: BookFilter, goals: ReadonlySet<string>, expanded = false, limit = OPEN_SHOWN): { shown: Sticker[]; hidden: number } {
  const list = stickers.filter((x) => matches(x, filter));
  const ratio = (x: Sticker) => (x.surprise ? -1 : x.progress && x.progress.need > 0 ? x.progress.have / x.progress.need : 0);
  const next = new Set(
    list
      .filter((x) => !x.got && !goals.has(x.id))
      .sort((a, b) => ratio(b) - ratio(a))
      .slice(0, limit),
  );
  const near = list.filter((x) => x.got || goals.has(x.id) || next.has(x));
  return { shown: expanded ? list : near, hidden: list.length - near.length };
}

/** „Deine ersten Sticker“ mit ihrer Seite. */
export function firstStickers(chapters: readonly Chapter[]): { sticker: Sticker; spread: Spread }[] {
  const byId = new Map(chapters.flatMap((c) => c.spreads.flatMap((spread) => spread.stickers.map((sticker) => [sticker.id, { sticker, spread }] as const))));
  return FIRST_IDS.flatMap((id) => byId.get(id) ?? []).slice(0, 12);
}
