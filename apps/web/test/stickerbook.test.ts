import { createBrezelbach as emptyBrezelbach } from '@brett-und-blatt/brezelbach';
import { emptyQuestState, emptyStoryFacts } from '@brett-und-blatt/quests';
import { describe, expect, it } from 'vitest';
import { BUILTIN_QUESTS } from '../src/lib/questCatalog';
import { STADT_QUEST } from '../src/lib/questSources';
import { emptyBook, recordGame, type PlayedGame } from '../src/lib/partiebuch';
import { games } from '../src/lib/registry';
import { CATEGORIES } from '../src/lib/rubriken';
import { allStickers, buildBook, chapterCount, earnedIds, matches, MAX_PER_SPREAD, possibleStamps, type Snapshot } from '../src/lib/stickerbook/catalog';
import { emptyStickerState, goalIds, mergeStickerStates, openBook, sameStickerState, sanitizeStickerState, setPin } from '../src/lib/stickerbook/state';
import { FIRST_IDS, firstStickers, isStarted, OPEN_SHOWN, pickStickers, splitChapters, splitSpreads } from '../src/lib/stickerbook/layout';
import { newStickers } from '../src/lib/stickerbook/announce';

const snapshot = (over: Partial<Snapshot> = {}): Snapshot => ({
  now: 1_800_000_000_000,
  games,
  book: emptyBook(),
  learnDays: [],
  trophies: [],
  album: {},
  albumTotals: { 'color-sorter': 0, drachenspiel: 0, quartett: 0, pairs: 0, 'bible-quiz': 0, brezelbach: 200, stammtisch: 20 },
  brezelbach: emptyBrezelbach(),
  story: emptyStoryFacts(),
  quests: { state: emptyQuestState(), defs: [...BUILTIN_QUESTS, STADT_QUEST] },
  homeNotes: [],
  progress: null,
  rewardsHidden: false,
  ...over,
});

const played = (gameId: string, n: number, outcome: PlayedGame['outcome'] = 'win') => {
  let book = emptyBook();
  for (let i = 0; i < n; i++) book = recordGame(book, { id: `p${gameId}${i}`, gameId, endedAt: 1000 + i, durationMs: 90_000, mode: 'bots', seats: [], outcome }, 'geraet', 'hard');
  return book;
};

const find = (s: Snapshot, id: string) => allStickers(buildBook(s)).find((x) => x.id === id);

describe('Stickerbuch: Katalog', () => {
  const chapters = buildBook(snapshot({ progress: { rated: 0, ratedGames: 0, beatMediumGames: 0, beatHardGames: 0, categoriesComplete: 0, humanRated: 0, learnDays: 0 } as never }));

  it('hat Kapitel, höchstens zwölf Plätze je Doppelseite und eindeutige Kennungen', () => {
    expect(chapters.map((c) => c.id)).toEqual(expect.arrayContaining(['stufen', ...CATEGORIES.map((c) => `spiele-${c.id}`), 'lernen', 'mutschelbach', 'abenteuer', 'gemeinsam']));
    for (const spread of chapters.flatMap((c) => c.spreads)) expect(spread.stickers.length).toBeLessThanOrEqual(MAX_PER_SPREAD);
    const ids = allStickers(chapters).map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(sanitizeStickerState({ seen: [id] }).seen).toEqual([id]);
    expect(earnedIds(chapters)).toEqual([]);
  });

  it('zeigt jedes angebotene Spiel, auch ohne Rubrik', () => {
    const pages = new Set(chapters.flatMap((c) => c.spreads.map((p) => p.id)));
    for (const game of games) expect(pages.has(game.id), game.id).toBe(true);
  });

  it('zeigt nur Stempel, die man in dem Spiel bekommen kann', () => {
    expect(possibleStamps({ id: 'solitaire', name: 'Solitaire', emoji: '', players: { min: 1, max: 1 }, modes: ['solo'] })).toEqual(['first', 'win']);
  });

  it('liest Stempel und Pokal mit Stufe und Fortschritt, ohne die Stände zu ändern', () => {
    const book = played('chess', 12);
    const before = JSON.stringify(book);
    const s = snapshot({ book });
    expect(find(s, 'g:chess:win-hard')?.got).toBe(true);
    expect(find(s, 'g:chess:online')?.got).toBe(false);
    expect(find(s, 't:chess')).toMatchObject({ got: true, tier: 'silver', badge: '× 12', progress: { have: 12, need: 25 } });
    expect(find(s, 't:go')).toMatchObject({ got: false, progress: { have: 0, need: 1 } });
    expect(find(s, 'r:board')?.progress).toEqual({ have: 1, need: CATEGORIES[0]!.gameIds.length });
    expect(JSON.stringify(book)).toBe(before);
  });

  it('behält Erfolge aus nicht angebotenen Fassungen', () => {
    expect(find(snapshot({ book: played('quiz-chess', 1) }), 't:quiz-chess')?.got).toBe(true);
  });

  it('klebt aus einer Sammlung nur Meilensteine ein', () => {
    const found = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`k${i}`, 100 + i]));
    const s = snapshot({ album: { pairs: { total: 60, found } } });
    expect(find(s, 'a:pairs:10')).toMatchObject({ got: true, at: 109 });
    expect(find(s, 'a:pairs:50')).toMatchObject({ got: false, progress: { have: 12, need: 50 } });
    expect(find(s, 'a:pairs:all')?.progress).toEqual({ have: 12, need: 60 });
    expect(allStickers(buildBook(s)).filter((x) => x.id.startsWith('a:pairs:'))).toHaveLength(3);
    // Unbekannte Größe: „Alles“ ist nie erfüllt.
    expect(find(snapshot(), 'a:pairs:all')?.got).toBe(false);
  });

  it('zählt Lerntage, Quest-Stempel und Lob', () => {
    const def = BUILTIN_QUESTS.find((d) => d.id === 'welt:kloetzchenland:gans-hallo')!;
    const state = { ...emptyQuestState(), done: { [def.id]: 5 } };
    const s = snapshot({ learnDays: [1, 2, 3], quests: { state, defs: BUILTIN_QUESTS }, homeNotes: [{ id: 'abc', text: 'Prima!', stamp: 'herz', at: 7 }] });
    expect(find(s, 'k:1')?.got).toBe(true);
    expect(find(s, 'k:5')?.progress).toEqual({ have: 3, need: 5 });
    expect(find(s, `q:${def.id}`)).toMatchObject({ got: true, at: 5 });
    expect(find(s, 'n:abc')?.got).toBe(true);
  });

  it('gibt den Stempel einer Wahl-Quest nur, wenn er gewählt wurde', () => {
    const def = BUILTIN_QUESTS.find((d) => d.id === 'welt:kloetzchenland:biber')!;
    const done = { [def.id]: 5 };
    const stamp = def.rewards!.findIndex((r) => r.kind === 'stamp');
    const at = (claimed: Record<string, number>) => find(snapshot({ quests: { state: { ...emptyQuestState(), done, claimed }, defs: BUILTIN_QUESTS } }), `q:${def.id}`)?.got;
    expect(at({})).toBe(false);
    expect(at({ [def.id]: stamp })).toBe(true);
  });

  it('lässt die Stufen weg, wenn Belohnungen nicht angezeigt werden', () => {
    const hidden = buildBook(snapshot({ progress: { rated: 99 } as never, rewardsHidden: true }));
    expect(hidden.find((c) => c.id === 'stufen')).toBeUndefined();
  });

  it('filtert und zählt', () => {
    const list = buildBook(snapshot({ book: played('chess', 1) }));
    const board = list.find((c) => c.id === 'spiele-board')!;
    const stickers = board.spreads.flatMap((p) => p.stickers);
    expect(chapterCount(board).got).toBe(stickers.filter((x) => matches(x, 'got')).length);
    expect(stickers.filter((x) => matches(x, 'got')).length + stickers.filter((x) => matches(x, 'missing')).length).toBe(stickers.length);
  });

  it('erkennt am Partieende nur das Neue', () => {
    const before = new Set(earnedIds(buildBook(snapshot({ book: played('chess', 1) }))));
    const after = allStickers(buildBook(snapshot({ book: played('chess', 10) })));
    expect(newStickers(before, after)).toEqual([]);
    expect(newStickers(new Set(), after).length).toBe(before.size);
  });
});

describe('Stickerbuch: Stand', () => {
  it('klebt beim ersten Öffnen rückwirkend ohne Animation ein, danach nur Neues', () => {
    const first = openBook(emptyStickerState(), ['g:a:first', 'g:a:win'], 100);
    expect(first).toMatchObject({ fresh: [], backfilled: 2 });
    const again = openBook(first.state, ['g:a:first', 'g:a:win', 't:a'], 200);
    expect(again).toMatchObject({ fresh: ['t:a'], backfilled: 0 });
    expect(again.state.since).toBe(100);
    expect(openBook(again.state, ['t:a'], 300).fresh).toEqual([]);
  });

  it('führt verlustfrei zusammen', () => {
    const a = { v: 1 as const, since: 50, seen: ['t:a', 't:b'], pins: { 't:x': [1, 10] as [1, number], 't:y': [1, 10] as [1, number] } };
    const b = { v: 1 as const, since: 20, seen: ['t:c'], pins: { 't:x': [0, 30] as [0, number], 't:z': [1, 5] as [1, number] } };
    const merged = mergeStickerStates(a, b);
    expect(merged).toEqual({ v: 1, since: 20, seen: ['t:a', 't:b', 't:c'], pins: { 't:x': [0, 30], 't:y': [1, 10], 't:z': [1, 5] } });
    expect(sameStickerState(merged, mergeStickerStates(b, a))).toBe(true);
    expect(sameStickerState(mergeStickerStates(merged, merged), merged)).toBe(true);
    expect(mergeStickerStates(emptyStickerState(), b).since).toBe(20);
  });

  it('verwirft Unsinn', () => {
    expect(sanitizeStickerState({ since: -1, seen: ['<x>', 3, 't:a'], pins: { 't:a': 'ja', boese: [1, 1] } })).toEqual({ v: 1, since: 0, seen: ['t:a'], pins: {} });
  });

  it('erlaubt drei offene Ziele; Geschaffte machen Platz', () => {
    const open = new Set(['t:a', 't:b', 't:c', 't:d']);
    const isOpen = (id: string) => open.has(id);
    let state = emptyStickerState();
    for (const [i, id] of ['t:a', 't:b', 't:c'].entries()) state = setPin(state, id, true, isOpen, i + 1)!;
    expect(goalIds(state, isOpen)).toEqual(['t:c', 't:b', 't:a']);
    expect(setPin(state, 't:d', true, isOpen, 9)).toBeNull();
    open.delete('t:a');
    expect(setPin(state, 't:d', true, isOpen, 9)).not.toBeNull();
    expect(goalIds(setPin(state, 't:b', false, isOpen, 10)!, isOpen)).toEqual(['t:c']);
  });
});

describe('Stickerbuch: Auswahl', () => {
  const none = new Set<string>();

  it('zeigt einem neuen Kind kein begonnenes Kapitel und höchstens zwölf erste Sticker', () => {
    const chapters = buildBook(snapshot({ progress: { rated: 0, ratedGames: 0, beatMediumGames: 0, beatHardGames: 0, categoriesComplete: 0, humanRated: 0, learnDays: 0 } as never }));
    expect(splitChapters(chapters, none).started.map((c) => c.id)).toEqual([]);
    const first = firstStickers(chapters);
    expect(first.map((x) => x.sticker.id)).toEqual(FIRST_IDS);
    expect(first.length).toBeLessThanOrEqual(12);
  });

  it('klappt ungespielte Spiele zu; ein Ziel holt die Seite nach vorn', () => {
    const chapters = buildBook(snapshot({ book: played('chess', 1) }));
    const board = chapters.find((c) => c.id === 'spiele-board')!;
    expect(splitSpreads(board, none).started.map((p) => p.id)).toEqual(['rubrik', 'chess']);
    expect(splitSpreads(board, new Set(['g:go:first'])).started.map((p) => p.id)).toEqual(['rubrik', 'chess', 'go']);
    expect(splitSpreads(board, none).started.length + splitSpreads(board, none).rest.length).toBe(board.spreads.length);
  });

  it('zeigt Verdientes, Ziele und nur die nächsten fehlenden; der Rest kommt mit „Mehr anzeigen“', () => {
    const page = buildBook(snapshot({ book: played('chess', 1) })).flatMap((c) => c.spreads).find((p) => p.id === 'chess')!;
    const got = page.stickers.filter((x) => x.got);
    const near = pickStickers(page.stickers, 'all', none);
    expect(near.shown.filter((x) => x.got)).toEqual(got);
    expect(near.shown.filter((x) => !x.got)).toHaveLength(OPEN_SHOWN);
    expect(near.hidden).toBe(page.stickers.length - near.shown.length);
    expect(pickStickers(page.stickers, 'all', new Set(['g:chess:tournament'])).shown.map((x) => x.id)).toContain('g:chess:tournament');
    expect(pickStickers(page.stickers, 'all', none, true).shown).toEqual(page.stickers);
    expect(pickStickers(page.stickers, 'got', none)).toEqual({ shown: got, hidden: 0 });
  });

  it('lässt nie einen verdienten Sticker verschwinden und ändert keine Stände', () => {
    let book = played('chess', 30);
    for (const [i, game] of games.entries()) if (i % 3 === 0) book = recordGame(book, { id: `x${i}`, gameId: game.id, endedAt: 5000 + i, durationMs: 90_000, mode: 'bots', seats: [], outcome: 'win' }, 'geraet', 'hard');
    book = recordGame(book, { id: 'quiz', gameId: 'quiz-chess', endedAt: 9000, durationMs: 90_000, mode: 'bots', seats: [], outcome: 'win' }, 'geraet', 'easy');
    const s = snapshot({ book, learnDays: [1, 2, 3, 4, 5], album: { pairs: { total: 60, found: Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`k${i}`, 100 + i])) } }, homeNotes: [{ id: 'abc', text: 'Prima!', stamp: 'herz', at: 7 }] });
    const before = JSON.stringify([s.book, s.album, s.learnDays]);
    const chapters = buildBook(s);
    const visible = new Set<string>();
    for (const chapter of splitChapters(chapters, none).started) for (const page of splitSpreads(chapter, none).started) for (const filter of ['all', 'got'] as const) for (const x of pickStickers(page.stickers, filter, none).shown) if (x.got) visible.add(x.id);
    expect([...visible].sort()).toEqual(earnedIds(chapters).sort());
    for (const page of chapters.flatMap((c) => c.spreads)) if (page.stickers.some((x) => x.got)) expect(isStarted(page, none)).toBe(true);
    expect(JSON.stringify([s.book, s.album, s.learnDays])).toBe(before);
  });
});
