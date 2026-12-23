/*
 * „Mit Fragen“ (#2216, Etappe 4): die Hülle um jedes passende Spiel. Je Spiel laufen Zufallspartien durch die Hülle; dazu die
 * neuen Regeln (Vorrat, eine Frage je Runde am Zug, falsche Antwort, Zeitablauf, Bots) über die Spielleitung.
 */
import { describe, expect, it, test } from 'vitest';
import {
  deriveItems,
  encodeLearnOption,
  needsQuestion,
  quizLearningReport,
  quizTable,
  type ChoiceItem,
  type TableOf,
  type TaskItem,
  LocalSession,
  QUIZ_EARLY_MAX,
  QUIZ_EXCLUDED,
  Rng,
  baseGameId,
  quizEligible,
  resolveOptions,
  withQuiz,
  type AnyGameModule,
  type BotRequest,
  type BotRunner,
  type TimeControl,
} from '../packages/engine/src';
import { gameContractChecks, sampleLearnOptions, tableContractChecks } from '../packages/engine/src/testing';
import { gameModule as ticTacToe } from '../packages/games/tic-tac-toe/src';
import { table as ticTacToeTable } from '../packages/games/tic-tac-toe/src/tisch';
import { gameModule as fourInARow } from '../packages/games/four-in-a-row/src';
import { table as fourInARowTable } from '../packages/games/four-in-a-row/src/tisch';
import { gameModule as battleship } from '../packages/games/battleship/src';
import { table as battleshipTable } from '../packages/games/battleship/src/tisch';

const gameModule = withQuiz(ticTacToe);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

/** Alle fertigen, verlinkten Spiele – auch die nur für eine Person, die der Server nicht anbietet. */
const base: AnyGameModule[] = Object.values(import.meta.glob<AnyGameModule>('../packages/games/*/src/index.ts', { eager: true, import: 'gameModule' })).filter(
  (m) => !m.info.draft && !m.info.unlisted,
);
const eligible = base.filter((m) => quizEligible(m.info));
const byId = (id: string) => base.find((m) => m.info.id === id)!;

const optionsFor = (hull: AnyGameModule) => {
  const key = hull.options.some((o) => o.id === 'fragen') ? 'fragen' : 'lern';
  return resolveOptions(hull, { [key]: sampleLearnOptions('choice', 12).lern! });
};

describe('Auswahl der Spiele', () => {
  it('jedes Echtzeit-Spiel ist ausgeschlossen, jeder Ausschluss nennt ein Spiel', () => {
    expect(base.filter((m) => m.systemDelayMs && !m.clockOption && !(m.info.id in QUIZ_EXCLUDED)).map((m) => m.info.id)).toEqual([]);
    expect(Object.keys(QUIZ_EXCLUDED).filter((id) => !base.some((m) => m.info.id === id))).toEqual([]);
  });
});

describe('jedes passende Spiel läuft in der Hülle', () => {
  for (const module of eligible) {
    it(module.info.id, { timeout: 120_000 }, () => {
      const hull = withQuiz(module) as AnyGameModule;
      const options = optionsFor(hull);
      // Der Fragenstoff ist geheim: online gehen nur Name und Anzahl an die Clients (#793).
      const spec = hull.options.find((o) => o.id === 'fragen') ?? hull.options.find((o) => o.id === 'lern');
      expect(spec?.hidden).toBe(true);
      expect(spec?.redact).toBeTypeOf('function');
      expect(spec?.validate).toBeTypeOf('function');
      for (let game = 0; game < 2; game++) {
        const seats = game === 0 ? hull.info.players.min : Math.min(hull.info.players.max, hull.info.players.min + 2);
        let state: Any = hull.setup(seats, options, `huelle-${game}`);
        expect(state.quiz.own).not.toBeNull();
        const rng = Rng.fromSeed(`huelle-${game}`, module.info.id);
        let moved = 0;
        for (let step = 0; step < 400 && !hull.result(state); step++) {
          const current = hull.currentPlayers(state);
          expect(current.length, `Schritt ${step}`).toBeGreaterThan(0);
          const actor = rng.pick(current);
          let moves = hull.legalMoves(state, actor);
          // Frage offen: meist richtig antworten, manchmal falsch.
          const answer = moves.find((m: Any) => m.type === 'quizAnswer');
          if (answer && typeof actor === 'number') {
            const q = state.quiz.questions[state.quiz.asked[actor] % state.quiz.questions.length];
            const option = rng.chance(0.8) ? q.correct : (q.correct + 1) % q.options.length;
            moves = [{ type: 'quizAnswer', option }];
          }
          expect(moves.length, `Schritt ${step}, Platz ${actor}`).toBeGreaterThan(0);
          const move: Any = rng.pick(moves);
          expect(hull.isLegal!(state, actor, move), JSON.stringify(move).slice(0, 200)).toBe(true);
          state = hull.applyMove(state, actor, move).state;
          if (move.type === 'play') moved++;
          if (step % 25 === 0 && typeof actor === 'number') {
            const view: Any = hull.playerView(state, actor);
            expect(view.quiz.current.filter((q: unknown, s: number) => q !== null && s !== actor)).toEqual([]);
            expect(view.quiz.questions).toEqual([]);
            const watching: Any = hull.playerView(state, 'spectator');
            expect(watching.quiz.current.every((q: unknown) => q === null)).toBe(true);
            expect(watching.quiz.last).toBeNull();
            if (!hull.sampleHiddenApproximate && module.sampleHidden) {
              expect(hull.playerView(hull.sampleHidden!(view, actor, Rng.fromSeed('s', `${step}`)), actor)).toEqual(view);
            }
          }
        }
        expect(moved).toBeGreaterThan(0);
      }
    });
  }
});

/** Bots rechnen sofort, aber asynchron wie im Browser. */
const runner = (module: AnyGameModule): BotRunner => ({
  requestMove: async (request: BotRequest) => {
    const bot = module.bots.find((b) => b.id === request.botId)!;
    return bot.chooseMove({ module, view: request.view, seat: request.seat, level: request.level, rng: Rng.fromSeed(request.seed, 'bot'), timeBudgetMs: 20, now: () => 0 });
  },
});

const NONE: TimeControl = { kind: 'none' };
const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function session(id: string, kinds: ('human' | 'bot')[], time: TimeControl = NONE, now?: () => number) {
  const hull = withQuiz(byId(id)) as AnyGameModule;
  const s = new LocalSession(hull, { gameId: hull.info.id, seats: kinds.map((kind, i) => ({ kind, name: `P${i}` })), options: optionsFor(hull), seed: 'sitzung', time }, { botRunner: runner(hull), ...(now ? { now } : {}) });
  return { hull, s };
}

const question = (s: Any, seat: number) => s.state.quiz.questions[s.state.quiz.asked[seat] % s.state.quiz.questions.length];
const right = (s: Any, seat: number) => ({ type: 'quizAnswer', option: question(s, seat).correct });
const wrong = (s: Any, seat: number) => ({ type: 'quizAnswer', option: (question(s, seat).correct + 1) % question(s, seat).options.length });

describe('Vorrat und Runde am Zug', () => {
  it('wer nicht dran ist, antwortet im Voraus – höchstens ein Zug, die fremde Uhr läuft weiter', () => {
    let time = 1000;
    const { s } = session('tic-tac-toe', ['human', 'human'], { kind: 'perMove', moveMs: 30_000, bankMs: 0 }, () => time);
    const turn = s.currentSeats()[0]!;
    const other = 1 - turn;
    time += 10_000;
    expect(s.submit(other, right(s, other))).toBe(true);
    expect((s.state as Any).quiz.cleared[other]).toBe(true);
    expect(s.submit(other, right(s, other))).toBe(false);
    expect(s.clock(turn).leftMs).toBe(20_000);
    // Antwortet der Platz am Zug falsch, beginnt seine Zugzeit nicht neu.
    time += 5_000;
    expect(s.submit(turn, wrong(s, turn))).toBe(true);
    expect(s.clock(turn).leftMs).toBe(15_000);
    expect(s.currentSeats()).toEqual([turn]);
    expect(s.submit(turn, right(s, turn))).toBe(true);
    expect(s.submit(turn, s.legalMoves(turn)[0]!)).toBe(true);
    // Der Vorrat gilt jetzt: sofort ziehen.
    expect(s.legalMoves(other).every((m: Any) => m.type === 'play')).toBe(true);
    expect(s.submit(other, s.legalMoves(other)[0]!)).toBe(true);
    expect((s.state as Any).quiz.cleared).toEqual([false, false]);
    s.dispose();
  });

  it('eine Antwort außer der Reihe verwirft den rechnenden Bot nicht', async () => {
    let requests = 0;
    const hull = withQuiz(byId('tic-tac-toe')) as AnyGameModule;
    let release: (() => void) | null = null;
    const slow: BotRunner = {
      requestMove: (request) => {
        requests++;
        return new Promise((resolve) => {
          release = () => void runner(hull).requestMove(request).then(resolve);
        });
      },
    };
    const s = new LocalSession(hull, { gameId: hull.info.id, seats: [{ kind: 'human', name: 'A' }, { kind: 'bot', name: 'B', level: 'hard' }], options: optionsFor(hull), seed: 'sitzung', time: NONE }, { botRunner: slow });
    if (s.currentSeats()[0] === 0) {
      s.submit(0, right(s, 0));
      s.submit(0, s.legalMoves(0)[0]!);
    }
    expect(s.currentSeats()).toEqual([1]);
    const before = requests;
    expect(s.submit(0, right(s, 0))).toBe(true);
    const log = s.log.length;
    release!();
    await flush();
    await flush();
    expect(s.log.length).toBe(log + 1);
    expect(requests).toBeLessThanOrEqual(before + 1);
    s.dispose();
  });

  it('Ziehen und Ablegen kosten eine Frage', () => {
    const { s } = session('mau-mau', ['human', 'human']);
    const seat = s.currentSeats()[0]!;
    expect(s.submit(seat, right(s, seat))).toBe(true);
    const draw = s.legalMoves(seat).find((m: Any) => m.move?.type === 'draw');
    expect(draw).toBeDefined();
    expect(s.submit(seat, draw!)).toBe(true);
    // Noch dran (passen oder legen): ohne neue Frage; sonst ist der Zug verbraucht.
    const still = s.currentSeats().includes(seat);
    expect((s.state as Any).quiz.cleared[seat]).toBe(still);
    if (still) expect(s.legalMoves(seat).every((m: Any) => m.type === 'play')).toBe(true);
    s.dispose();
  });

  it('ein Zwangszug geht ohne Frage', () => {
    const hull = withQuiz(byId('reversi')) as AnyGameModule;
    const options = optionsFor(hull);
    // Irgendeine Zufallspartie führt zum Passen (genau ein erlaubter Zug).
    for (let game = 0; game < 40; game++) {
      let state: Any = hull.setup(2, options, `zwang-${game}`);
      const rng = Rng.fromSeed(`zwang-${game}`, 'x');
      while (!hull.result(state)) {
        const actor = hull.currentPlayers(state)[0] as number;
        const moves: Any[] = byId('reversi').legalMoves(state.inner, actor);
        if (moves.length === 1) {
          const open = { ...state, quiz: { ...state.quiz, cleared: [false, false] } };
          expect(hull.legalMoves(open, actor)).toContainEqual({ type: 'play', move: moves[0] });
          expect(hull.isLegal!(open, actor, { type: 'play', move: moves[0] })).toBe(true);
          return;
        }
        state = hull.applyMove({ ...state, quiz: { ...state.quiz, cleared: [true, true], used: [false, false] } }, actor, { type: 'play', move: rng.pick(moves) }).state;
      }
    }
    throw new Error('Keine Partie mit Zwangszug gefunden.');
  });

  it('nebeneinander: Im Weg zum Drachenei reicht eine Frage bis „Fertig“, im Narrenhof bis zur Vorführung', () => {
    for (const [id, end] of [['dragon-egg', 'ready'], ['color-sorter', 'play']] as const) {
      const hull = withQuiz(byId(id)) as AnyGameModule;
      let state: Any = hull.setup(2, optionsFor(hull), 'neben');
      const rng = Rng.fromSeed('neben', id);
      let free = 0;
      for (let step = 0; step < 300 && !hull.result(state); step++) {
        const actor = rng.pick(hull.currentPlayers(state)) as number;
        if (!state.quiz.cleared[actor]) {
          const q = state.quiz.questions[state.quiz.asked[actor] % state.quiz.questions.length];
          state = hull.applyMove(state, actor, { type: 'quizAnswer', option: q.correct }).state;
          continue;
        }
        const moves: Any[] = hull.legalMoves(state, actor);
        const move: Any = rng.pick(moves);
        const used = state.quiz.used[actor] || moves.length > 1;
        state = hull.applyMove(state, actor, move).state;
        if (move.move.type === end) {
          if (used) expect(state.quiz.cleared[actor], id).toBe(false);
        } else if (hull.currentPlayers(state).includes(actor)) {
          expect(state.quiz.cleared[actor], `${id} ${move.move.type}`).toBe(true);
          free++;
        }
      }
      expect(free, id).toBeGreaterThan(0);
    }
  });

  it('nach Zeitablauf geht das Spiel weiter, Menschen können die Zeit nicht selbst ablaufen lassen', async () => {
    // Mit Standardzug (Eins!) und ohne (Tic-Tac-Toe, Schach: Die Frage entfällt, der Bot zieht).
    for (const id of ['tic-tac-toe', 'uno', 'chess']) {
      let time = 1000;
      const { s } = session(id, byId(id).info.players.min === 2 ? ['human', 'human'] : ['human', 'human', 'human'], { kind: 'perMove', moveMs: 1000, bankMs: 0 }, () => time);
      const seat = s.currentSeats()[0]!;
      expect(s.submit(seat, { type: 'quizTimeout' })).toBe(false);
      expect(s.submit(seat, { type: 'quizSkip' })).toBe(false);
      const before = JSON.stringify((s.state as Any).inner);
      // Vor dem Zug des Computers gibt es einmal Extrazeit (#2212), dann entfällt erst die Frage, dann zieht der Bot.
      for (let i = 0; i < 8 && JSON.stringify((s.state as Any).inner) === before; i++) {
        time += 5000;
        s.tick();
        await flush();
      }
      expect(JSON.stringify((s.state as Any).inner), id).not.toBe(before);
      s.dispose();
    }
  });

  it('Bots beenden eine Partie, auch wenn sie falsch antworten', async () => {
    for (const id of ['tic-tac-toe', 'four-in-a-row', 'ludo', 'mau-mau']) {
      const hull = withQuiz(byId(id)) as AnyGameModule;
      let time = 1000;
      const s = new LocalSession(hull, { gameId: hull.info.id, seats: [{ kind: 'bot', name: 'A', level: 'easy' }, { kind: 'bot', name: 'B', level: 'easy' }], options: optionsFor(hull), seed: 'bots', time: NONE }, { botRunner: runner(hull), now: () => time });
      // Die Bedenkpausen der Bots mit der Uhr überspringen.
      for (let i = 0; i < 6000 && !s.result; i++) {
        await flush();
        time += 60_000;
        s.tick();
      }
      expect(s.result ?? s.log.length > 30, id).toBeTruthy();
      expect(baseGameId(hull.info.id)).toBe(id);
      s.dispose();
    }
  }, 120_000);
});

describe('quiz-tic-tac-toe: Frage vor dem Zug', () => {
  const options = resolveOptions(gameModule, sampleLearnOptions('choice', 12));

  it('ohne Stoff spielt es sich wie das Spiel selbst', () => {
    const state = gameModule.setup(2, resolveOptions(gameModule), 'ohne');
    const seat = gameModule.currentPlayers(state).find((a): a is number => typeof a === 'number')!;
    expect(needsQuestion(state.quiz, seat)).toBe(false);
    expect(gameModule.legalMoves(state, seat).every((m) => m.type === 'play')).toBe(true);
  });

  it('erst die Frage, richtig: ziehen; die Sicht verrät die Lösung nicht', () => {
    let state = gameModule.setup(2, options, 'mit');
    const seat = gameModule.currentPlayers(state).find((a): a is number => typeof a === 'number')!;
    expect(gameModule.legalMoves(state, seat).every((m) => m.type === 'quizAnswer')).toBe(true);
    const view = gameModule.playerView(state, seat);
    expect(view.quiz.questions).toEqual([]);
    expect(view.quiz.current![seat]!.correct).toBe(-1);
    const q = state.quiz.questions[state.quiz.asked[seat]!]!;
    state = gameModule.applyMove(state, seat, { type: 'quizAnswer', option: q.correct }).state;
    expect(gameModule.legalMoves(state, seat).every((m) => m.type === 'play')).toBe(true);
    expect(quizLearningReport(gameModule.playerView(state, seat), seat)).toEqual([{ row: q.id, sure: true }]);
  });

  it('falsch: ein Zufallszug, danach kommt die nächste Frage', () => {
    let state = gameModule.setup(2, options, 'falsch');
    const seat = gameModule.currentPlayers(state).find((a): a is number => typeof a === 'number')!;
    const q = state.quiz.questions[state.quiz.asked[seat]!]!;
    const result = gameModule.applyMove(state, seat, { type: 'quizAnswer', option: (q.correct + 1) % q.options.length });
    state = result.state;
    // Kein Ersatzzug: die Stellung bleibt, die Lösung wird gezeigt, eine neue Frage folgt.
    expect(result.events.map((e) => e.type)).toEqual(['quizWrong']);
    expect(gameModule.playerView(state, seat).quiz.last).toMatchObject({ seat, right: false, question: { correct: q.correct } });
    expect(gameModule.playerView(state, seat).quiz.current![seat]!.id).not.toBe(q.id);
    expect(quizLearningReport(state, seat)).toEqual([{ row: q.id, sure: false }]);
  });
});

describe('quiz-tic-tac-toe: typische Fehler (#1128)', () => {
  const addSame: TaskItem = {
    kind: 'task',
    id: 'n-1',
    prompt: '{a}/{n} + {b}/{n}',
    variables: 'a: 1..9; b: 1..9; n: 3..12',
    solution: '(a+b)/n',
    conditions: 'a + b < n',
    errors: 'nenner-addiert = (a+b)/(2*n)\nnur-zaehler = a+b',
  };
  it('die Quiz-Hülle meldet den gewählten Fehler und verbirgt die Regeln in der Sicht', () => {
    const quiz = gameModule;
    const items = deriveItems([addSame, { ...addSame, id: 'n-3' }], 'choice', Rng.fromSeed('s', 'fehler'));
    let state = quiz.setup(2, { lern: encodeLearnOption({ name: 'Brüche', kind: 'choice', items }) }, 'q');
    const q = state.quiz.questions[state.quiz.asked[0]!]!;
    expect(quiz.playerView(state, 0).quiz.current![0]!.traps).toBeUndefined();
    const wrong = q.traps!.findIndex((t) => t !== '-');
    state = quiz.applyMove(state, 0, { type: 'quizAnswer', option: wrong }).state;
    expect(quizLearningReport(quiz.playerView(state, 0), 0)).toEqual([{ row: q.id, sure: false, trap: q.traps![wrong] }]);
  });
});

describe('quiz-tic-tac-toe: Vergleichsaufgaben beim Tippen (#1392)', () => {
  const comparisons: ChoiceItem[] = (['<', '=', '>', '<'] as const).map((sign, i) => ({
    kind: 'choice',
    id: `z-${i}`,
    question: `Vergleiche: ${i} _ ${i + 1}`,
    correct: sign,
    wrong: (['<', '=', '>'] as const).filter((s) => s !== sign),
  }));

  it('meldet in der Sicht Vergleichsaufgaben, ohne die Antworten zu verraten', () => {
    const options = resolveOptions(gameModule, { lern: encodeLearnOption({ name: 'Vergleichen', kind: 'choice', items: comparisons }), antworten: 'tippen' });
    const state = gameModule.setup(2, options, 'zeichen');
    const seat = gameModule.currentPlayers(state).find((a): a is number => typeof a === 'number')!;
    const view = gameModule.playerView(state, seat);
    const question = view.quiz.current![seat]!;
    expect(question.options).toEqual([]);
    expect(question.signs).toBe(true);
  });
});

describe('quiz-tic-tac-toe: Antwortart „gemischt“', () => {
  const items: ChoiceItem[] = Array.from({ length: 8 }, (_, i) => ({ kind: 'choice', id: `g-${i}`, question: `Frage ${i}`, correct: String(i + 1), wrong: ['11', '12', '13'], ...(i % 2 === 0 ? { tool: `zahlenstrahl(einordnen; 0; 10; 1; ${i + 1})` } : {}) }));
  const options = resolveOptions(gameModule, { lern: encodeLearnOption({ name: 'Gemischt', kind: 'choice', items }), antworten: 'gemischt' });

  it('gibt Aufgaben mit Werkzeug ein und lässt die übrigen wählen', () => {
    let state = gameModule.setup(2, options, 'gemischt');
    expect(state.quiz.typed).toBeUndefined();
    expect(state.quiz.questions.filter((q) => q.typed)).toHaveLength(4);
    const seat = gameModule.currentPlayers(state).find((a): a is number => typeof a === 'number')!;
    const seen = new Set<boolean>();
    for (let i = 0; i < 8; i++) {
      const q = state.quiz.questions[state.quiz.asked[seat]! % 8]!;
      const view = gameModule.playerView(state, seat).quiz.current![seat]!;
      const moves = gameModule.legalMoves(state, seat);
      seen.add(!!q.typed);
      expect(view.options).toHaveLength(q.typed ? 0 : 4);
      expect(view.correct).toBe(-1);
      expect(moves.some((m) => m.type === 'quizTyped')).toBe(!!q.typed);
      expect(moves.some((m) => m.type === 'quizAnswer')).toBe(!q.typed);
      // Absichtlich falsch: Dann kommt gleich die nächste Frage.
      state = gameModule.applyMove(state, seat, q.typed ? { type: 'quizTyped', text: '99' } : { type: 'quizAnswer', option: (q.correct + 1) % 4 }).state;
    }
    expect([...seen].sort()).toEqual([false, true]);
  });
});

describe('Durchsicht vor der Veröffentlichung (#2216)', () => {
  const stuff = (answers: string[]) => encodeLearnOption({ name: 'Stoff', kind: 'choice', items: answers.map((correct, i): ChoiceItem => ({ kind: 'choice', id: `n-${i}`, question: `Frage ${i}`, correct, wrong: ['nein', 'nie', 'kaum'] })) });
  const long = (i: number) => `Eine Erklärung, die viel zu lang zum Eintippen ist, Nummer ${i}`;

  it('beim Tippen kommen nur Fragen, deren Lösung ins Antwortfeld passt; gibt es zu wenige, wird gewählt', () => {
    const mixed = resolveOptions(gameModule, { lern: stuff([long(1), long(2), 'eins', 'zwei', 'drei', 'vier']), antworten: 'tippen' });
    const some = gameModule.setup(2, mixed, 'q').quiz;
    expect(some.typed).toBe(true);
    expect(some.questions.map((q) => q.options[q.correct]).sort()).toEqual(['drei', 'eins', 'vier', 'zwei']);
    const none = gameModule.setup(2, resolveOptions(gameModule, { lern: stuff([1, 2, 3, 4, 5].map(long)), antworten: 'tippen' }), 'q').quiz;
    expect(none.typed).toBeUndefined();
    expect(none.questions).toHaveLength(5);
  });

  it('Ergebnisse anderer stehen erst am Ende in der Sicht; außer der Reihe ist die Zahl der Antworten begrenzt', () => {
    const { hull, s } = session('tic-tac-toe', ['human', 'human']);
    const turn = s.currentSeats()[0]!;
    const other = 1 - turn;
    for (let i = 0; i < QUIZ_EARLY_MAX; i++) expect(s.submit(other, wrong(s, other))).toBe(true);
    expect(s.submit(other, wrong(s, other))).toBe(false);
    expect((hull.playerView(s.state, turn) as Any).quiz.results).toEqual([]);
    expect((hull.playerView(s.state, 'spectator') as Any).quiz.results).toEqual([]);
    expect((hull.playerView(s.state, other) as Any).quiz.results).toHaveLength(QUIZ_EARLY_MAX);
    // Am Zug geht es weiter.
    expect(s.submit(turn, right(s, turn))).toBe(true);
    expect(s.submit(turn, s.legalMoves(turn)[0]!)).toBe(true);
    expect(s.submit(other, right(s, other))).toBe(true);
    s.dispose();
  });

  it('Poker: Wer sich neu hinsetzt, erbt weder Vorrat noch Ergebnisse', () => {
    const { s } = session('poker', ['human', 'human', 'human']);
    const seat = [0, 1, 2].find((i) => !s.currentSeats().includes(i))!;
    expect(s.submit(seat, wrong(s, seat))).toBe(true);
    expect(s.submit(seat, right(s, seat))).toBe(true);
    expect(s.leaveSeat(seat)).toBe(true);
    // Der Platz wird mit der nächsten Runde frei.
    for (let i = 0; i < 200 && !s.canJoinSeat(seat); i++) {
      const actor = s.currentSeats()[0]!;
      const fold = s.legalMoves(actor).find((m: Any) => m.type === 'play' && m.move.type === 'fold') as Any;
      expect(s.submit(actor, fold ?? (needsQuestion((s.state as Any).quiz, actor) ? right(s, actor) : s.legalMoves(actor)[0]!))).toBe(true);
    }
    expect(s.joinSeat(seat)).toBe(true);
    const { quiz } = s.state as Any;
    expect(quiz.cleared[seat]).toBe(false);
    expect(quiz.lasts[seat]).toBeNull();
    expect(quiz.results.filter((r: Any) => r.seat === seat)).toEqual([]);
    s.dispose();
  });

  it('Partien von vor der Umstellung behalten ihre Regeln: falsch heißt Zufallszug, jeder Zug kostet eine Frage', () => {
    const { quizRegeln: _new, ...options } = optionsFor(gameModule as AnyGameModule);
    const start = gameModule.setup(2, options, 'alt');
    const seat = gameModule.currentPlayers(start)[0] as number;
    const q = start.quiz.questions[start.quiz.asked[seat]!]!;
    const snapshot = {
      version: 1 as const,
      config: { gameId: 'quiz-tic-tac-toe', seats: [{ kind: 'human' as const, name: 'A' }, { kind: 'human' as const, name: 'B' }], options, seed: 'alt', time: NONE },
      log: [{ actor: seat, move: { type: 'quizAnswer', option: (q.correct + 1) % 4 }, cause: 'player' as const }],
      forfeit: null,
    };
    const s = LocalSession.restore(gameModule as AnyGameModule, snapshot, { botRunner: runner(gameModule as AnyGameModule) });
    expect(s.currentSeats()).toEqual([1 - seat]);
    expect((s.state as Any).inner.board.filter((c: unknown) => c !== null)).toHaveLength(1);
    s.dispose();
    // Neue Partien nehmen die neuen Regeln.
    expect(resolveOptions(gameModule, {}).quizRegeln).toBe('neu');
  });
});

describe('quiz-tic-tac-toe: Sprechteile der Aufgaben (#1505)', () => {
  const task: TaskItem = { kind: 'task', id: 'n-7', prompt: 'Wie viel ist {a} plus {b}?', variables: 'a: 2..9; b: 2..9', solution: 'a + b' };

  it('die Teile kommen bis in die Frage der Sicht', () => {
    const items = deriveItems([task, { ...task, id: 'n-8' }], 'choice', Rng.fromSeed('s', 'teile'));
    const state = gameModule.setup(2, { lern: encodeLearnOption({ name: 'Plus', kind: 'choice', items }) }, 'q');
    const q = state.quiz.questions[state.quiz.asked[0]!]!;
    expect(q.speech?.length).toBeGreaterThan(1);
    expect(q.speech!.join('')).toBe(q.question);
    expect(gameModule.playerView(state, 0).quiz.current![0]!.speech).toEqual(q.speech);
  });
});

/* Die drei Fassungen aus dem Lernen-Hub (früher eigene Pakete): Vertragsprüfungen und Tisch (#974) wie bisher. */
for (const [inner, innerTable] of [
  [ticTacToe, ticTacToeTable],
  [fourInARow, fourInARowTable],
  [battleship, battleshipTable],
] as [AnyGameModule, unknown][]) {
  const hull = withQuiz(inner) as AnyGameModule;
  const table = quizTable(innerTable as TableOf) as TableOf;
  const offTable = (m: unknown) => (m as { type?: string }).type === 'quizBot';
  // Getippte Antworten sind hier nicht dabei: Der Beispielzug `quizTyped` ist immer falsch, Zufallspartien endeten nie.
  describe(`${hull.info.id}: allgemeine Prüfungen (ohne und mit Lernstoff)`, () => {
    for (const check of gameContractChecks(hull, { randomGames: 12, extraOptionSets: [sampleLearnOptions('choice', 12)] })) test(check.name, check.run);
    for (const check of tableContractChecks(hull, table, { randomGames: 4, offTable })) it(`Tisch ohne Stoff: ${check.name}`, check.run);
    for (const check of tableContractChecks(hull, table, { randomGames: 4, offTable, options: sampleLearnOptions('choice', 12) })) it(`Tisch mit Stoff: ${check.name}`, check.run);
  });
}
