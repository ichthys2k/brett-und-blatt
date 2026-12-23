import { encodeLearnOption, LEARN_OPTION_MAX, Rng, type ChoiceItem } from '@brett-und-blatt/engine';
import { gameContractChecks, sampleLearnOptions } from '@brett-und-blatt/engine/testing';
import { describe, expect, it, test } from 'vitest';
import { teamsFor } from '@brett-und-blatt/engine';
import { arrangeForBoard, askModes, buildColumns, gameModule, openCell, REVEAL_MS, royaleModeOf, ROYALE_QUESTIONS, sourceFromLearn, VALUES, type AskMode, type BoardQuestion, type PrizeMove, type PrizeState } from '../src';

describe('grosser-preis: allgemeine Prüfungen', () => {
  for (const check of gameContractChecks(gameModule, { seatCounts: [1, 3, 9], randomGames: 6, extraOptionSets: [sampleLearnOptions('choice', 40), { mode: 'royale' }] })) test(check.name, check.run, 180_000);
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

  it('ohne Antworten an den Handys handelt nur die Leitung', () => {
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

/** Partie mit Leitung und Handys; das offene Feld bekommt eine bekannte Frage. */
function asking(seats: number, mode: AskMode, question: Partial<BoardQuestion> = {}, opts = {}): PrizeState {
  let s = start(seats, opts);
  const pick = field(s, false) as { column: number; row: number; type: 'pick' };
  const cell = s.categories[pick.column]!.cells[pick.row]!;
  cell.value = 60;
  cell.question = { id: 'f', question: 'Frage?', answer: 'Berlin', options: ['Bonn', 'Berlin', 'Köln'], correct: 1, wrong: ['Bonn', 'Köln'], info: 'Geheim', ...question };
  s = apply(s, pick);
  return apply(s, { type: 'ask', mode });
}
const play = (s: PrizeState, seat: number, move: PrizeMove): PrizeState => gameModule.applyMove(s, seat, move).state;
const close = (s: PrizeState): PrizeState => gameModule.applyMove(s, 'system', { type: 'close' }).state;

describe('grosser-preis: Antworten an den Handys', () => {
  it('Auswahl: jedes Team bekommt den Anteil seiner richtigen Antworten', () => {
    // Plätze 1, 3, 5: Team Rot; 2, 4: Team Blau.
    let s = asking(6, 'choice');
    for (const [seat, option] of [[1, 1], [3, 1], [5, 0], [2, 1], [4, 2]] as const) s = play(s, seat, { type: 'choose', option });
    expect(gameModule.currentPlayers(s)).toEqual([0, 'system']);
    expect(gameModule.systemDelayMs!(s)).toBe(0);
    s = close(s);
    expect(s.ask!.points).toEqual([40, 30]);
    expect(apply(s, { type: 'apply' }).scores).toEqual([40, 30]);
  });

  it('die Leitung wertet um und ändert Punkte innerhalb von 0 und dem Feldwert', () => {
    let s = asking(3, 'typed');
    s = play(s, 1, { type: 'text', text: 'berlin' });
    s = close(play(s, 2, { type: 'text', text: 'Hamburg' }));
    expect(s.ask!.points).toEqual([60, 0]);
    s = apply(s, { type: 'mark', seat: 2 });
    expect(s.ask!.points).toEqual([60, 60]);
    s = apply(s, { type: 'points', team: 0, delta: -10 });
    expect(s.ask!.points).toEqual([50, 60]);
    expect(() => apply(s, { type: 'points', team: 1, delta: 10 })).toThrow();
    s = apply(s, { type: 'apply' });
    expect(s.scores).toEqual([50, 60]);
    expect(s.turn).toBe(1);
  });

  it('Antworten lassen sich nur einmal und nur kurz abgeben; Schätzungen müssen Zahlen sein', () => {
    let s = asking(3, 'typed');
    expect(() => play(s, 1, { type: 'text', text: ' ' })).toThrow();
    expect(() => play(s, 1, { type: 'text', text: 'x'.repeat(41) })).toThrow();
    expect(() => play(s, 0, { type: 'text', text: 'Berlin' })).toThrow();
    s = play(s, 1, { type: 'text', text: 'Berlin' });
    expect(() => play(s, 1, { type: 'text', text: 'Bonn' })).toThrow();
    expect(() => play(asking(3, 'estimate', { answer: '100' }), 1, { type: 'text', text: 'viele' })).toThrow();
    expect(askModes(start(1))).toEqual([]);
  });

  it('Schätzen: die nächste mittlere Schätzung gewinnt voll, Gleichstand alle', () => {
    let s = asking(5, 'estimate', { answer: '100' });
    for (const [seat, text] of [[1, '80'], [3, '100'], [2, '110'], [4, '130']] as const) s = play(s, seat, { type: 'text', text });
    // Rot: Mitte 90, Blau: Mitte 120.
    expect(close(s).ask!.points).toEqual([60, 0]);
    let tie = asking(3, 'estimate', { answer: '0,5' });
    tie = play(play(tie, 1, { type: 'text', text: '0,4' }), 2, { type: 'text', text: '0,6' });
    expect(close(tie).ask!.points).toEqual([60, 60]);
    expect(close(asking(3, 'estimate', { answer: '5' })).ask!.points).toEqual([0, 0]);
  });

  it('Buzzer: je Team zählt der erste Druck; falsch sperrt das Team, die anderen dürfen weiter', () => {
    let s = asking(7, 'buzz', {}, { teamCount: '3' });
    s = play(s, 2, { type: 'buzz' });
    expect(() => play(s, 5, { type: 'buzz' })).toThrow();
    s = play(s, 1, { type: 'buzz' });
    expect(s.ask!.queue).toEqual([2, 1]);
    s = apply(s, { type: 'judge', ok: false });
    expect(s.ask!.locked).toEqual([1]);
    expect(() => play(s, 5, { type: 'buzz' })).toThrow();
    s = apply(s, { type: 'judge', ok: true });
    expect(s.phase).toBe('solution');
    expect(s.ask!.points).toEqual([60, 0, 0]);
  });

  it('Buzzer: liegen alle Teams falsch, wird ohne Punkte aufgelöst', () => {
    let s = asking(3, 'buzz');
    s = apply(play(s, 1, { type: 'buzz' }), { type: 'judge', ok: false });
    s = apply(play(s, 2, { type: 'buzz' }), { type: 'judge', ok: false });
    expect(s.phase).toBe('solution');
    expect(s.ask!.points).toEqual([0, 0]);
  });

  it('die Teams aus der Lobby gelten, der Platz der Leitung zählt nicht', () => {
    expect(start(4, { teams: '0,1,1,0' }).seatTeams).toEqual([null, 1, 1, 0]);
    expect(start(4, { teams: '0,1,3,0' }).seatTeams).toEqual([null, 0, 1, 0]);
  });

  it('Antwortzeit: Tippen und Schätzen länger, ohne Frist kein Systemzug', () => {
    expect(asking(3, 'choice').ask!.ms).toBe(20_000);
    expect(asking(3, 'typed').ask!.ms).toBe(30_000);
    const open = asking(3, 'choice', {}, { seconds: '0' });
    expect(gameModule.currentPlayers(open)).toEqual([0, 1, 2]);
  });

  it('keine Lösung, fremde Antwort oder Auswahl vor der Zeit in Sichten; freigegeben nur auf Wunsch', () => {
    let s = asking(3, 'typed', { answer: 'Zugspitze', wrong: ['Watzmann'], options: ['Zugspitze', 'Watzmann'], correct: 0, aliases: ['die Zugspitze'] }, { freitext: 'an' });
    s = play(s, 1, { type: 'text', text: 'Feldberg' });
    for (const viewer of [2, 'spectator'] as const) {
      const json = JSON.stringify(gameModule.playerView(s, viewer));
      for (const secret of ['Zugspitze', 'Watzmann', 'Geheim', 'Feldberg']) expect(json).not.toContain(secret);
      expect(gameModule.playerView(s, viewer).ask!.answers[1]).toEqual({ value: null, ok: null });
    }
    expect(gameModule.playerView(s, 1).ask!.answers[1]!.value).toBe('Feldberg');
    s = close(s);
    expect(JSON.stringify(gameModule.playerView(s, 'spectator'))).not.toContain('Feldberg');
    s = apply(s, { type: 'release', seat: 1 });
    expect(gameModule.playerView(s, 'spectator').ask!.answers[1]).toEqual({ value: 'Feldberg', ok: null, released: true });
    // Auswahlantworten sehen die anderen erst, wenn an den Handys gewählt wird.
    const oral = apply(start(3), field(start(3), false));
    expect(openCell(gameModule.playerView(oral, 'spectator'))!.question!.options).toBeUndefined();
  });

  it('getippte Antworten an die Wand nur mit Freigabe, Schätzzahlen immer', () => {
    const releases = (s: PrizeState) => gameModule.legalMoves(s, 0).filter((m) => m.type === 'release').length;
    const typed = (opts = {}) => close(play(asking(3, 'typed', {}, opts), 1, { type: 'text', text: 'Bonn' }));
    expect(releases(typed())).toBe(0);
    expect(() => apply(typed(), { type: 'release', seat: 1 })).toThrow();
    expect(releases(typed({ freitext: 'an' }))).toBe(1);
    expect(releases(close(play(asking(3, 'estimate', { answer: '10' }), 1, { type: 'text', text: '9' })))).toBe(1);
  });

  it('niemand kann die Partie durch Aufgeben beenden, Abwesende vertritt kein Computer', () => {
    expect(gameModule.resignMove!(start(3), 1)).toBeNull();
    expect(gameModule.waitsForHuman!(start(3), 0)).toBe(true);
    expect(gameModule.info).toMatchObject({ hostSeat: true, noReplay: true });
  });
});

/** Battle Royale mit bekannter laufender Frage, direkt nach „Start“. */
function royale(seats: number, question: Partial<BoardQuestion> = {}, opts = {}): PrizeState {
  const s = start(seats, { mode: 'royale', ...opts });
  const q: BoardQuestion = { id: 'f', question: 'Frage?', answer: 'Berlin', options: ['Bonn', 'Berlin', 'Köln'], correct: 1, ...question };
  s.royale!.pile.unshift(q);
  return apply(s, { type: 'start' });
}
const choose = (s: PrizeState, picks: (number | null)[]): PrizeState => picks.reduce((state, option, i) => (option === null ? state : play(state, i + 1, { type: 'choose', option })), s);
const lives = (s: PrizeState) => s.royale!.lives.slice(1);
const next = (s: PrizeState): PrizeState => gameModule.applyMove(s, 'system', { type: 'next' }).state;

describe('grosser-preis: Battle Royale', () => {
  it('braucht zwei Mitspieler, sonst Quizshow; Teams gibt es dort nicht', () => {
    for (const seats of [1, 2]) expect(start(seats, { mode: 'royale' }).royale).toBeNull();
    const s = start(3, { mode: 'royale', lives: '5' });
    expect(s.phase).toBe('ready');
    expect(lives(s)).toEqual([5, 5]);
    expect(s.royale!.total).toBe(ROYALE_QUESTIONS);
    expect(s.royale!.pile.every((q) => royaleModeOf(q) !== null)).toBe(true);
    expect(gameModule.currentPlayers(s)).toEqual([0]);
    expect(teamsFor(gameModule.info, { mode: 'royale', teamCount: '3' })).toBeUndefined();
    expect(teamsFor(gameModule.info, { mode: 'show', teamCount: '3' })!.count).toBe(3);
  });

  it('Antwortart nach der Frage', () => {
    const q = (extra: Partial<BoardQuestion>): BoardQuestion => ({ id: 'q', question: 'F?', answer: 'Bonn', ...extra });
    expect(royaleModeOf(q({ options: ['Bonn', 'Köln'], correct: 0 }))).toBe('choice');
    expect(royaleModeOf(q({ answer: '1789', options: ['1789', '1791'], correct: 0 }))).toBe('estimate');
    expect(royaleModeOf(q({}))).toBe('typed');
  });

  it('falsch oder keine Antwort kostet ein Leben, dann kommt von selbst die nächste Frage', () => {
    let s = royale(4);
    expect(s.ask!.mode).toBe('choice');
    expect(gameModule.currentPlayers(s)).toEqual([0, 1, 2, 3, 'system']);
    expect(gameModule.systemDelayMs!(s)).toBe(20_000);
    s = close(choose(s, [1, 0, null]));
    expect(lives(s)).toEqual([3, 2, 2]);
    expect(s.royale!.lost).toEqual([2, 3]);
    expect(gameModule.currentPlayers(s)).toEqual([0, 'system']);
    expect(gameModule.systemDelayMs!(s)).toBe(REVEAL_MS);
    s = next(s);
    expect(s.phase).toBe('collect');
    expect(s.royale!.number).toBe(2);
    expect(s.royale!.lost).toEqual([]);
  });

  it('Ausgeschiedene schauen nur zu; der Letzte gewinnt', () => {
    let s = royale(4, {}, { lives: '1' });
    s = close(choose(s, [1, 1, 0]));
    expect(lives(s)).toEqual([1, 1, 0]);
    s = next(s);
    expect(gameModule.legalMoves(s, 3)).toEqual([]);
    expect(gameModule.currentPlayers(s)).toEqual([0, 1, 2, 'system']);
    const correct = s.royale!.question!;
    s = correct.options && s.ask!.mode === 'choice' ? play(s, 1, { type: 'choose', option: correct.correct! }) : play(s, 1, { type: 'text', text: correct.answer });
    s = close(s);
    expect(lives(s)).toEqual([1, 0, 0]);
    expect(gameModule.result(s)).toBeNull();
    expect(gameModule.describeMove!(s, { type: 'next' })).toBe('Zur Siegerehrung');
    s = next(s);
    expect(s.phase).toBe('finished');
    expect(gameModule.result(s)).toEqual({ kind: 'win', winners: [1], reason: '1 Leben übrig' });
  });

  it('verlören alle Übrigen ihr letztes Leben, verliert keiner', () => {
    const s = close(choose(royale(4, {}, { lives: '1' }), [0, 2, null]));
    expect(lives(s)).toEqual([1, 1, 1]);
    expect(s.royale!.spared).toBe(true);
    // Mit zwei Leben gilt die Ausnahme nicht.
    expect(lives(close(choose(royale(4, {}, { lives: '3' }), [0, 2, null])))).toEqual([2, 2, 2]);
  });

  it('Schätzen: nur die am weitesten Entfernten und wer nicht antwortet', () => {
    const estimate = (texts: (string | null)[]) => {
      let s = royale(texts.length + 1, { answer: '100', options: undefined, correct: undefined });
      expect(s.ask!.mode).toBe('estimate');
      texts.forEach((text, i) => {
        if (text !== null) s = play(s, i + 1, { type: 'text', text });
      });
      return lives(close(s));
    };
    expect(estimate(['90', '110', '150', '50'])).toEqual([3, 3, 2, 2]);
    expect(estimate(['100', '100'])).toEqual([3, 3]);
    expect(estimate(['90', '110'])).toEqual([3, 3]);
    expect(estimate(['90', '200', null])).toEqual([3, 2, 2]);
  });

  it('Fragen gehen aus: die meisten Leben gewinnen, Gleichstand geteilt; Beenden geht immer', () => {
    let s = royale(4);
    s.royale!.total = 1;
    s = close(choose(s, [1, 1, 0]));
    s = next(s);
    expect(gameModule.result(s)).toEqual({ kind: 'win', winners: [1, 2], reason: '3 Leben übrig' });
    expect(gameModule.result(apply(royale(3), { type: 'finish' }))).toMatchObject({ kind: 'draw' });
  });

  it('vor der Auflösung sieht kein Handy Lösung, kommende Fragen oder fremde Antworten', () => {
    let s = royale(4, { answer: 'Zugspitze', options: undefined, correct: undefined, info: 'Geheim' });
    s = play(s, 1, { type: 'text', text: 'Feldberg' });
    for (const viewer of [2, 'spectator'] as const) {
      const view = gameModule.playerView(s, viewer);
      expect(view.royale!.pile).toEqual([]);
      for (const secret of ['Zugspitze', 'Geheim', 'Feldberg']) expect(JSON.stringify(view)).not.toContain(secret);
    }
    expect(gameModule.playerView(s, 0)).toBe(s);
    const solved = gameModule.playerView(close(s), 'spectator');
    expect(solved.royale!.question!.answer).toBe('Zugspitze');
    expect(JSON.stringify(solved)).not.toContain('Feldberg');
    // Kein Freigeben an die Wand im Battle Royale.
    expect(gameModule.legalMoves(close(s), 0).map((m) => m.type)).toEqual(['next', 'finish']);
  });
});
