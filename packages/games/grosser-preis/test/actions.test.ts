import { publicOptions, resolveOptions, Rng, type TableOf } from '@brett-und-blatt/engine';
import { gameContractChecks, tableContractChecks } from '@brett-und-blatt/engine/testing';
import { describe, expect, it, test } from 'vitest';
import { ACTIONS, actionCount, actionInfo, boardSummary, decodeBoard, emptyEntry, encodeBoard, exportBoard, gameModule, importNotes, MATH_TASKS, mathTasks, openCell, parseBoard, questionCount, WATCH_MAX_MS, type PrizeBoard, type PrizeMove, type PrizeState } from '../src';
import { ACTION_WORDS } from '../src/actionWords';
import { table } from '../src/tisch';

const board: PrizeBoard = {
  title: 'Spiele',
  tags: [],
  categories: [
    {
      name: 'Aktion',
      entries: [
        { ...emptyEntry(20), action: 2 },
        { ...emptyEntry(40), action: 7 },
        { ...emptyEntry(60), action: { title: 'Balancieren', text: 'Auf einem Bein stehen.', seconds: 0 } },
      ],
    },
    { name: 'Wissen', entries: [{ ...emptyEntry(80), question: 'Wer bellt?', answer: 'Hund' }] },
  ],
};
const value = encodeBoard(board);
const start = (seats = 1, opts: Record<string, string> = {}): PrizeState => gameModule.setup(seats, resolveOptions(gameModule, { tafel: value, ...opts }), 'x');
const apply = (s: PrizeState, move: PrizeMove, actor = 0): PrizeState => gameModule.applyMove(s, actor, move).state;
const pick = (row: number, seats = 1): PrizeState => apply(start(seats), { type: 'pick', column: 0, row });

describe('grosser-preis: Aktionsfelder, allgemeine Prüfungen', () => {
  for (const check of gameContractChecks(gameModule, { seatCounts: [1, 3], randomGames: 4, extraOptionSets: [{ tafel: value }, { actions: '3' }] })) test(check.name, check.run, 180_000);
  for (const check of tableContractChecks(gameModule, table as TableOf, { seatCounts: [1, 3], options: { actions: '3', joker: '0' }, offTable: (move) => ['text', 'skip', 'mark', 'release', 'clock', 'timeUp', 'time', 'task'].includes((move as { type: string }).type) })) test(check.name, check.run, 180_000);
});

describe('grosser-preis: Aktionsfelder', () => {
  it('Liste: eindeutige Nummern, Texte und Zeiten; Begriffe nur zu vorhandenen Aktionen', () => {
    expect(new Set(ACTIONS.map((a) => a.id)).size).toBe(ACTIONS.length);
    for (const a of ACTIONS) expect(a.title && a.material && a.text && a.seconds > 0, a.title).toBeTruthy();
    for (const [id, entry] of Object.entries(ACTION_WORDS)) {
      expect(ACTIONS.some((a) => a.id === Number(id))).toBe(true);
      expect(entry.words.length).toBeGreaterThanOrEqual(10);
    }
    expect(Object.values(ACTION_WORDS).flatMap((e) => e.words).join(' ')).not.toMatch(/Minecraft|Harry Potter|Pikachu|Mario|Fortnite|Roblox|TikTok/);
  });

  it('Kopfrechnen: je Stufe Aufgaben mit Lösung', () => {
    const tasks = mathTasks(Rng.fromSeed('m', 't'));
    expect(tasks).toHaveLength(3);
    for (const level of tasks) {
      expect(level).toHaveLength(MATH_TASKS);
      for (const t of level) expect(t.answer).toMatch(/^\d+$/);
    }
  });

  it('Countdown, Strichliste und Punkte; die Begriffe stehen nie im Stand', () => {
    let s = pick(0);
    expect(s.phase).toBe('action');
    expect(s.activity!.clock).toEqual({ running: false, ms: 180_000 });
    s = apply(s, { type: 'clock', act: 'start' });
    expect(s.activity!.clock.running).toBe(true);
    s = apply(s, { type: 'clock', act: 'pause', ms: 90_500 });
    expect(s.activity!.clock).toEqual({ running: false, ms: 90_500 });
    for (const bad of [-1, 180_001, 1.5]) expect(gameModule.isLegal!(apply(s, { type: 'clock', act: 'start' }), 0, { type: 'clock', act: 'pause', ms: bad })).toBe(false);
    s = apply(apply(s, { type: 'clock', act: 'start' }), { type: 'timeUp' });
    expect(s.activity!.clock).toEqual({ running: false, ms: 0 });
    expect(gameModule.legalMoves(s, 0)).not.toContainEqual({ type: 'clock', act: 'start' });
    s = apply(s, { type: 'clock', act: 'reset' });
    s = apply(apply(s, { type: 'tally', team: 1, delta: 1 }), { type: 'tally', team: 1, delta: 1 });
    expect(s.activity!.tally).toEqual([0, 2]);
    expect(gameModule.isLegal!(s, 0, { type: 'tally', team: 0, delta: -1 })).toBe(false);
    expect(JSON.stringify(s)).not.toContain(ACTION_WORDS[2]!.words[0]);
    s = apply(s, { type: 'award', teams: [0, 1] });
    expect(s).toMatchObject({ scores: [10, 10], turn: 1, phase: 'board', activity: null });
    expect(s.categories[0]!.cells[0]!.done).toBe(true);
  });

  it('Stoppuhr je Team bei einer eigenen Aktion', () => {
    let s = apply(apply(pick(2), { type: 'clock', act: 'start' }), { type: 'time', team: 1, ms: 4200 });
    expect(s.activity!.times).toEqual([null, 4200]);
    expect(gameModule.isLegal!(s, 0, { type: 'time', team: 0, ms: WATCH_MAX_MS + 1 })).toBe(false);
    expect(gameModule.legalMoves(s, 0)).not.toContainEqual({ type: 'timeUp' });
    s = apply(s, { type: 'clock', act: 'reset' });
    expect(s.activity!.times).toEqual([null, null]);
  });

  it('Kinder sehen weder kommende Aktionen noch Rechenlösungen', () => {
    const before = gameModule.playerView(start(5), 1);
    expect(before.categories.flatMap((c) => c.cells).some((c) => c.action !== undefined || c.tasks)).toBe(false);
    const s = pick(1, 5);
    const view = gameModule.playerView(s, 1);
    const cell = openCell(view)!;
    expect(cell.action).toBe(7);
    expect(cell.tasks![0]![0]!.prompt).toBe(openCell(s)!.tasks![0]![0]!.prompt);
    expect(cell.tasks!.flat().filter((t) => t.prompt)).toHaveLength(1);
    expect(cell.tasks!.flat().every((t) => t.answer === '')).toBe(true);
    for (const move of [{ type: 'clock', act: 'start' }, { type: 'award', teams: [] }] as PrizeMove[]) expect(gameModule.isLegal!(s, 1, move)).toBe(false);
  });

  it('zufällige Tafeln: standardmäßig keine, sonst höchstens eine je Kategorie und kein Joker-Feld', () => {
    const plain = gameModule.setup(1, resolveOptions(gameModule, {}), 'z');
    expect(plain.categories.flatMap((c) => c.cells).some((c) => c.action !== undefined)).toBe(false);
    for (let i = 0; i < 10; i++) {
      const s = gameModule.setup(1, resolveOptions(gameModule, { actions: '3', joker: '3' }), `a${i}`);
      const perColumn = s.categories.map((c) => c.cells.filter((x) => x.action !== undefined).length);
      expect(perColumn.reduce((a, b) => a + b, 0)).toBe(3);
      expect(Math.max(...perColumn)).toBe(1);
      for (const cell of s.categories.flatMap((c) => c.cells)) if (cell.action !== undefined) expect(cell.joker || cell.question !== null).toBe(false);
      expect(s.categories.flatMap((c) => c.cells).filter((c) => c.joker)).toHaveLength(3);
    }
  });

  it('Battle Royale lässt Aktionsfelder weg', () => {
    const s = start(4, { mode: 'royale' });
    expect(s.royale!.total).toBe(1);
    expect(gameModule.setup(4, resolveOptions(gameModule, { mode: 'royale', actions: '3' }), 'r').categories).toEqual([]);
  });

  it('Option, Kurzform und Datei erhalten die Aktionen', () => {
    expect(decodeBoard(value)).toEqual(board);
    expect([questionCount(board), actionCount(board)]).toEqual([1, 3]);
    expect(boardSummary(publicOptions(gameModule, resolveOptions(gameModule, { tafel: value })).tafel)).toEqual({ title: 'Spiele', categories: 2, questions: 1, actions: 3 });
    const { board: read, report } = parseBoard(exportBoard(board));
    expect(read).toEqual(board);
    expect(importNotes(report)).toEqual([]);
    expect(actionInfo(read.categories[0]!.entries[2]!.action!).title).toBe('Balancieren');
  });

  it('alte Kataloge: bekannte Minispiele werden Aktionen, unbekannte gemeldet', () => {
    const old = {
      title: 'Alt',
      categories: [
        { name: 'Spiele', isMinigameOnly: true, questions: [1, 5, 17, 14, 18, 101].map((minigameId) => ({ points: 100, type: 'minigame', minigameId })) },
        { name: 'Gemischt', questions: [{ points: 100, type: 'classic', minigameId: '2', question: '', answer: '' }] },
      ],
    };
    const { board: read, report } = parseBoard(JSON.stringify(old));
    expect(read.categories.map((c) => c.entries.map((e) => e.action))).toEqual([[1, 5, 17], [2]]);
    expect(report).toMatchObject({ minigames: 3, minigameIds: ['14', '18', '101'] });
    expect(importNotes(report).join(' ')).toContain('Minispiel 14, 18, 101');
  });
});
