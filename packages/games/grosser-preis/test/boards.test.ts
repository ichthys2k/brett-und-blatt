import { publicOptions, resolveOptions } from '@brett-und-blatt/engine';
import { gameContractChecks } from '@brett-und-blatt/engine/testing';
import { describe, expect, it, test } from 'vitest';
import { BOARD_OPTION_MAX, boardProblem, boardSummary, decodeBoard, encodeBoard, emptyBoard, emptyEntry, exportBoard, gameModule, importNotes, openCell, parseBoard, sanitizeBoard, type PrizeBoard, type PrizeState } from '../src';

const entry = (points: 20 | 40 | 60 | 80 | 100, question: string, answer: string, wrong: string[] = []) => ({ ...emptyEntry(points), question, answer, wrong });

const board: PrizeBoard = {
  title: 'Tiere und Zahlen',
  tags: ['Probe'],
  categories: [
    { name: 'Tiere', entries: [entry(20, 'Wer bellt?', 'Hund', ['Katze', 'Maus']), entry(40, 'Wer miaut?', 'Katze'), { ...emptyEntry(60), joker: true }] },
    // Zwei Felder mit gleichem Wert und eine zweite Kategorie gleichen Namens: Zugtexte bleiben eindeutig.
    { name: 'Tiere', entries: [entry(100, 'Wie viele Beine hat eine Spinne?', '8'), entry(100, 'Und ein Käfer?', '6')] },
    { name: 'Zahlen', entries: [entry(80, 'Sieben mal acht?', '56')] },
  ],
};
const value = encodeBoard(board);
const start = (seats = 1, opts: Record<string, string> = {}): PrizeState => gameModule.setup(seats, resolveOptions(gameModule, { tafel: value, ...opts }), 'x');

describe('grosser-preis: eigene Tafel, allgemeine Prüfungen', () => {
  for (const check of gameContractChecks(gameModule, { seatCounts: [1, 3, 9], randomGames: 4, extraOptionSets: [{ tafel: value }, { tafel: value, mode: 'royale' }] })) test(check.name, check.run, 180_000);
});

describe('grosser-preis: eigene Tafel im Spiel', () => {
  it('Spalten, Werte, Lösungen und Joker genau wie gebaut; die Zufallsoptionen wirken nicht', () => {
    const s = start(1, { columns: '6', joker: '3' });
    expect(s.categories.map((c) => c.name)).toEqual(['Tiere', 'Tiere', 'Zahlen']);
    expect(s.categories.map((c) => c.cells.map((x) => x.value))).toEqual([[20, 40, 60], [100, 100], [80]]);
    expect(s.categories.flatMap((c) => c.cells).map((x) => x.joker)).toEqual([false, false, true, false, false, false]);
    expect(s.categories[0]!.cells[0]!.question!.answer).toBe('Hund');
    expect(s.categories[0]!.cells[0]!.question!.options!.sort()).toEqual(['Hund', 'Katze', 'Maus']);
    const labels = gameModule.legalMoves(s, 0).map((m) => gameModule.describeMove!(s, m));
    expect(new Set(labels).size).toBe(labels.length);
  });

  it('Lösungen nur für die Leitung', () => {
    let s = start(5);
    s = gameModule.applyMove(s, 0, { type: 'pick', column: 0, row: 0 }).state;
    const child = gameModule.playerView(s, 1);
    expect(openCell(child)!.question!.answer).toBe('');
    expect(JSON.stringify(child)).not.toMatch(/Hund|Sieben mal acht|"56"|Käfer/);
  });

  it('online geht an die Clients nur Titel und Größe', () => {
    const shown = publicOptions(gameModule, resolveOptions(gameModule, { tafel: value })).tafel!;
    expect(shown).not.toMatch(/Hund|bellt/);
    expect(boardSummary(shown)).toEqual({ title: 'Tiere und Zahlen', categories: 3, questions: 5 });
    expect(boardSummary(value)).toEqual(boardSummary(shown));
  });

  it('kaputte oder zu große Werte fallen auf den Standard', () => {
    for (const bad of ['{', '{"t":"x","c":[]}', '{"t":"x","c":[["A",[[20,"",""]]]]}', 'x'.repeat(BOARD_OPTION_MAX + 1)]) expect(resolveOptions(gameModule, { tafel: bad }).tafel).toBe('');
  });

  it('Battle Royale fragt nur die Fragen der Tafel', () => {
    const s = start(4, { mode: 'royale' });
    expect(s.royale!.total).toBe(5);
    expect(s.royale!.pile.map((q) => q.question)).not.toContain('');
  });

  it('Battle Royale ohne am Handy beantwortbare Frage wird zur Quizshow', () => {
    const long = { title: 'Lang', tags: [], categories: [{ name: 'Sätze', entries: [entry(20, 'Warum?', 'Weil das ein sehr langer ganzer Satz ist, den niemand am Handy genau so tippen kann.')] }] };
    expect(start(4, { tafel: encodeBoard(long), mode: 'royale' }).royale).toBeNull();
  });
});

describe('grosser-preis: Tafel prüfen', () => {
  it('nennt, was fehlt', () => {
    expect(boardProblem(emptyBoard())).toMatch(/noch kein Feld/);
    expect(boardProblem({ ...board, categories: [{ name: 'A', entries: [entry(20, 'Frage?', '')] }] })).toMatch(/Frage oder Lösung fehlt/);
    expect(boardProblem({ ...board, categories: [{ name: 'A', entries: [{ ...emptyEntry(20), joker: true }] }] })).toMatch(/mindestens eine Frage/);
    expect(boardProblem(board)).toBeNull();
  });

  it('meldet verständlich, wenn die Tafel zu groß ist', () => {
    const big = entry(20, 'ä'.repeat(200), 'b'.repeat(120), ['c'.repeat(120), 'd'.repeat(120), 'e'.repeat(120)]);
    const full = { ...board, categories: Array.from({ length: 6 }, (_, i) => ({ name: `K${i}`, entries: Array.from({ length: 8 }, () => big) })) };
    expect(boardProblem(full)).toMatch(/zu groß.*kürzen/);
    expect(() => encodeBoard(full)).toThrow(/zu groß/);
  });

  it('die größte spielbare Tafel passt in eine Raum-Nachricht, auch mit vielen Anführungszeichen', () => {
    const quoted = (n: number) => ({ ...board, categories: [0, 1, 2, 3, 4, 5].map((i) => ({ name: `K${i}`, entries: Array.from({ length: 8 }, () => entry(20, '"'.repeat(n), '\\'.repeat(20))) })) });
    let n = 1;
    while (boardProblem(quoted(n + 1)) === null) n++;
    expect(JSON.stringify({ type: 'setOption', id: 'tafel', value: encodeBoard(quoted(n)) }).length).toBeLessThan(16_000);
  });

  it('Speicherform: kürzt und säubert, behält unfertige Fragen', () => {
    const clean = sanitizeBoard({ title: ' a\u0000\u202Eb ', categories: [{ name: 'x'.repeat(99), entries: [{ points: 73, question: 'nur Frage' }, 5, null] }] })!;
    expect(clean.title).toBe('a b');
    expect(clean.categories[0]!.name).toHaveLength(40);
    expect(clean.categories[0]!.entries).toEqual([{ points: 80, question: 'nur Frage', answer: '', wrong: [], info: '' }]);
    expect(sanitizeBoard({})).toBeNull();
  });
});

describe('grosser-preis: Import', () => {
  const old = {
    title: 'Erfunden',
    tags: ['Test', 7],
    settings: { timer: 30 },
    categories: [
      {
        name: 'Wetter',
        questions: [
          { points: 100, type: 'classic', question: 'Was fällt im Winter?', answer: 'Schnee', whoCanAnswer: 'all', requireHostRelease: true },
          { points: 200, type: 'choice', question: 'Welche Farbe hat Gras?', options: ['rot', 'grün', 'blau'], correctOptionIndex: 1 },
          { points: 300, type: 'joker' },
          { points: 400, type: 'minigame', minigameId: 'memory' },
          { points: 400, type: 'classic', question: 'Was zeigt das Bild?', answer: 'Wolke', imageUrl: 'https://example.invalid/w.png' },
          { points: 500, type: 'classic', question: '', answer: 'leer' },
        ],
      },
      { name: 'Nur Spiele', isMinigameOnly: true, questions: [{ points: 100, type: 'mini_game' }, { points: 200, type: 'minigame_only' }] },
    ],
  };

  it('liest das alte Format, überspringt Minispiele und Medien und sagt, was fehlt', () => {
    const { board: read, report } = parseBoard(JSON.stringify(old));
    expect(read.tags).toEqual(['Test', '7']);
    expect(read.categories).toHaveLength(1);
    expect(read.categories[0]!.entries.map((e) => e.points)).toEqual([20, 40, 60, 80]);
    expect(read.categories[0]!.entries[1]).toMatchObject({ answer: 'grün', wrong: ['rot', 'blau'] });
    expect(read.categories[0]!.entries[2]!.joker).toBe(true);
    expect(JSON.stringify(read)).not.toContain('example.invalid');
    expect(report).toMatchObject({ minigames: 3, incomplete: 1, media: ['Wetter 80'], points: 4 });
    expect(importNotes(report).join(' ')).toContain('3 Minispiel-Fragen übersprungen');
    expect(boardProblem(read)).toBeNull();
  });

  it('die eigene Ausgabe kommt unverändert zurück', () => {
    const { board: read, report } = parseBoard(exportBoard(board));
    expect(read).toEqual(board);
    expect(importNotes(report)).toEqual([]);
  });

  it('weist Fremdes verständlich zurück und begrenzt die Größe', () => {
    expect(() => parseBoard('kein json')).toThrow(/JSON/);
    expect(() => parseBoard('[1,2]')).toThrow(/Kategorien/);
    expect(() => parseBoard('{"categories":[{"name":"x","questions":[{"type":"minigame"}]}]}')).toThrow(/1 Minispiel-Frage/);
    expect(() => parseBoard(' '.repeat(600_000))).toThrow(/zu groß/);
    const many = { categories: Array.from({ length: 9 }, (_, i) => ({ name: `K${i}`, questions: [{ points: 20, question: 'F?', answer: { a: 1 } }, { points: 40, question: 'F?', answer: 'x'.repeat(500) }] })) };
    const { board: read, report } = parseBoard(JSON.stringify(many));
    expect(read.categories).toHaveLength(6);
    expect(report).toMatchObject({ incomplete: 9, overflow: 3, shortened: 6 });
  });
});
