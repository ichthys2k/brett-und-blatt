import { encodeLearnOption, LEARN_OPTION_MAX, Rng, type ChoiceItem } from '@brett-und-blatt/engine';
import { gameContractChecks, sampleLearnOptions } from '@brett-und-blatt/engine/testing';
import { describe, expect, it, test } from 'vitest';
import { arrangeForBoard, buildColumns, gameModule, openCell, sourceFromLearn, VALUES, type PrizeMove, type PrizeState } from '../src';

describe('grosser-preis: allgemeine Prüfungen', () => {
  for (const check of gameContractChecks(gameModule, { seatCounts: [1, 2, 9], randomGames: 6, extraOptionSets: [sampleLearnOptions('choice', 40)] })) test(check.name, check.run, 180_000);
});

const start = (seats = 1, opts = {}, seed = 'x'): PrizeState => gameModule.setup(seats, opts, seed);
const apply = (s: PrizeState, move: PrizeMove): PrizeState => gameModule.applyMove(s, 0, move).state;
const field = (s: PrizeState, joker: boolean): PrizeMove => {
  for (const [column, category] of s.categories.entries()) for (const [row, cell] of category.cells.entries()) if (cell.joker === joker && !cell.done) return { type: 'pick', column, row };
  throw new Error('kein Feld');
};
const solve = (s: PrizeState): PrizeState => apply(apply(s, field(s, false)), { type: 'reveal' });

describe('grosser-preis: Tafel', () => {
  it('fünf Kategorien aus dem Kompendium mit den Werten 20 bis 100', () => {
    const s = start();
    expect(s.categories).toHaveLength(5);
    expect(new Set(s.categories.map((c) => c.name)).size).toBe(5);
    for (const category of s.categories) expect(category.cells.map((c) => c.value)).toEqual([...VALUES]);
  });

  it('zwei Joker, höchstens einer je Kategorie, ohne Frage; je nach Startwert woanders', () => {
    const places = new Set<string>();
    for (let i = 0; i < 20; i++) {
      const s = start(1, {}, `j${i}`);
      const perColumn = s.categories.map((c) => c.cells.filter((x) => x.joker).length);
      expect(perColumn.reduce((a, b) => a + b, 0)).toBe(2);
      expect(Math.max(...perColumn)).toBe(1);
      for (const cell of s.categories.flatMap((c) => c.cells)) expect(cell.question === null).toBe(cell.joker);
      places.add(JSON.stringify(s.categories.map((c) => c.cells.map((x) => x.joker))));
    }
    expect(places.size).toBeGreaterThan(1);
    expect(start(1, { joker: '0' }).categories.flatMap((c) => c.cells).some((x) => x.joker)).toBe(false);
  });

  const item = (i: number, extra: Partial<ChoiceItem> = {}): ChoiceItem => ({ kind: 'choice', id: `n-${i}`, question: `Frage ${i}?`, correct: `Antwort ${i}`, wrong: [], ...extra });

  it('Unterstapel werden Kategorien, die Stufe bestimmt den Wert', () => {
    const items = Array.from({ length: 30 }, (_, i) => item(i, { category: `Thema ${i % 3}`, level: 5 - (Math.floor(i / 3) % 5) }));
    const columns = buildColumns(sourceFromLearn(items), 5, Rng.fromSeed('s', 't'));
    expect(columns.map((c) => c.name).sort()).toEqual(['Thema 0', 'Thema 1', 'Thema 2']);
    for (const column of columns) {
      const levels = column.questions.map((q) => items.find((x) => x.id === q.id)!.level);
      expect(levels).toEqual([1, 2, 3, 4, 5]);
    }
  });

  it('ohne Kategorien und Stufen gibt es gemischte Spalten', () => {
    const columns = buildColumns(sourceFromLearn(Array.from({ length: 17 }, (_, i) => item(i))), 5, Rng.fromSeed('s', 't'));
    expect(columns.map((c) => c.name)).toEqual(['Gemischt 1', 'Gemischt 2', 'Gemischt 3']);
    expect(new Set(columns.flatMap((c) => c.questions.map((q) => q.id))).size).toBe(15);
  });

  it('eine große Kategorie und viele kleine: volle Spalte plus gemischte', () => {
    const items = [...Array.from({ length: 8 }, (_, i) => item(i, { category: 'Groß' })), ...Array.from({ length: 12 }, (_, i) => item(100 + i, { category: `Klein ${i}` }))];
    expect(buildColumns(sourceFromLearn(items), 3, Rng.fromSeed('s', 't')).map((c) => c.name)).toEqual(['Groß', 'Gemischt 1', 'Gemischt 2']);
  });

  it('Fragen, die auf Auswahlantworten zeigen, fallen weg', () => {
    const items = [...Array.from({ length: 15 }, (_, i) => item(i)), item(99, { question: 'Welches dieser Tiere fliegt?' })];
    expect(sourceFromLearn(items).map((q) => q.id)).not.toContain('n-99');
  });

  it('auch bei großem Stoff bleiben nach dem Kürzen auf die Länge der Option volle Kategorien', () => {
    const long = 'x'.repeat(150);
    const items = Array.from({ length: 200 }, (_, i) => item(i, { question: `Frage ${i} ${long}?`, category: `Thema ${i % 20}`, level: 1 + (i % 5) }));
    const lern = encodeLearnOption({ name: 'Groß', kind: 'choice', items: arrangeForBoard(items) as ChoiceItem[] });
    expect(lern.length).toBeLessThanOrEqual(LEARN_OPTION_MAX);
    const s = start(1, { lern });
    expect(s.categories).toHaveLength(5);
    expect(s.categories.every((c) => c.name.startsWith('Thema'))).toBe(true);
  });
});

describe('grosser-preis: Ablauf', () => {
  it('ein Team bekommt die Punkte, dann ist das nächste dran', () => {
    let s = solve(start(1, { teamCount: '3' }));
    const value = openCell(s)!.value;
    s = apply(s, { type: 'award', teams: [2] });
    expect(s.scores).toEqual([0, 0, value]);
    expect(s.turn).toBe(1);
    expect(s.phase).toBe('board');
    expect(s.categories.flatMap((c) => c.cells).filter((c) => c.done)).toHaveLength(1);
  });

  it('mehrere Teams teilen gleich, niemand heißt 0 Punkte', () => {
    let s = solve(start(1, { teamCount: '3' }));
    const value = openCell(s)!.value;
    s = apply(s, { type: 'award', teams: [0, 1, 2] });
    expect(s.scores).toEqual(new Array(3).fill(Math.round(value / 3)));
    const before = s.scores;
    s = apply(solve(s), { type: 'award', teams: [] });
    expect(s.scores).toEqual(before);
    expect(s.turn).toBe(2);
  });

  it('Abbrechen lässt Feld und Reihe, wie sie sind', () => {
    const s = start();
    const pick = field(s, false);
    const back = apply(apply(s, pick), { type: 'cancel' });
    expect(back).toEqual(s);
    expect(apply(solve(s), { type: 'cancel' })).toEqual(s);
  });

  it('Joker: Nur das Team an der Reihe bekommt die Punkte', () => {
    let s = start();
    s = apply(s, field(s, true));
    expect(s.phase).toBe('joker');
    expect(gameModule.legalMoves(s, 0).filter((m) => m.type === 'award')).toEqual([{ type: 'award', teams: [0] }]);
    const value = openCell(s)!.value;
    s = apply(s, { type: 'award', teams: [0] });
    expect(s.scores).toEqual([value, 0]);
  });

  it('Korrigieren: ±10 und das Team an der Reihe setzen', () => {
    let s = apply(start(), { type: 'adjust', team: 1, delta: -10 });
    s = apply(s, { type: 'turn', team: 1 });
    expect(s.scores).toEqual([0, -10]);
    expect(s.turn).toBe(1);
    expect(() => apply(s, { type: 'adjust', team: 0, delta: 1000 })).toThrow();
  });

  it('nur die Leitung handelt', () => {
    const s = start(5);
    expect(gameModule.currentPlayers(s)).toEqual([0]);
    for (const seat of [1, 4]) expect(gameModule.legalMoves(s, seat)).toEqual([]);
    expect(s.seatTeams).toEqual([null, 0, 1, 0, 1]);
  });

  it('endet, wenn alle Felder gespielt sind, oder jederzeit', () => {
    let s = start(1, { columns: '3' });
    for (let i = 0; i < 15; i++) {
      const move = gameModule.legalMoves(s, 0).find((m) => m.type === 'pick')!;
      s = apply(s, move);
      if (s.phase === 'question') s = apply(s, { type: 'reveal' });
      s = apply(s, { type: 'award', teams: [s.turn] });
    }
    expect(s.phase).toBe('finished');
    expect(gameModule.result(s)).not.toBeNull();
    expect(apply(solve(start()), { type: 'finish' }).phase).toBe('finished');
  });

  it('Ergebnis: Plätze des Siegerteams; ohne Mitspieler oder bei Gleichstand kein Sieger-Platz', () => {
    const end = (seats: number, moves: PrizeMove[]) => gameModule.result(apply(moves.reduce(apply, start(seats)), { type: 'finish' }));
    const plus: PrizeMove = { type: 'adjust', team: 1, delta: 10 };
    expect(end(5, [plus])).toMatchObject({ kind: 'win', winners: [2, 4] });
    expect(end(5, [])).toMatchObject({ kind: 'draw' });
    expect(end(1, [plus])).toMatchObject({ kind: 'draw', reason: 'Team Blau: 10 Punkte' });
  });
});

describe('grosser-preis: Sichten', () => {
  const secrets = (s: PrizeState) => s.categories.flatMap((c) => c.cells.flatMap((x) => (x.question ? [x.question] : [])));

  it('andere Plätze sehen weder Lösungen noch ungeöffnete Fragen und Joker', () => {
    let s = start(3);
    for (const viewer of [1, 2, 'spectator'] as const) {
      const view = gameModule.playerView(s, viewer);
      expect(secrets(view)).toEqual([]);
      expect(view.categories.flatMap((c) => c.cells).some((x) => x.joker)).toBe(false);
    }
    s = apply(s, field(s, false));
    const view = gameModule.playerView(s, 1);
    expect(secrets(view)).toHaveLength(1);
    expect(openCell(view)!.question!.answer).toBe('');
    expect(openCell(view)!.question!.info).toBeUndefined();
    s = apply(s, { type: 'reveal' });
    expect(openCell(gameModule.playerView(s, 1))!.question).toEqual(openCell(s)!.question);
    expect(secrets(gameModule.playerView(s, 0)).length).toBe(23);
  });
});
