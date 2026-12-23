import {
  buildReview,
  encodeLearnOption,
  inlineBotRunner,
  LocalSession,
  Rng,
  sameValue,
  withQuiz,
  type AnyGameModule,
  type LeadCommand,
  type Options,
  type ReviewMark,
} from '../packages/engine/src';
import { PROTOCOL_VERSION, Room, type GameMessage, type ServerMessage } from '../packages/online/src';
import { describe, expect, it } from 'vitest';
import { gameModule as bibleQuiz } from '../packages/games/bible-quiz/src';
import { gameModule as buttonQuiz } from '../packages/games/button-quiz/src';
import { gameModule as einer } from '../packages/games/einer-gegen-alle/src';
import { gameModule as estimate } from '../packages/games/estimate/src';
import { gameModule as majority } from '../packages/games/majority/src';
import { gameModule as teamRelay } from '../packages/games/team-relay/src';
import { gameModule as ticTacToe } from '../packages/games/tic-tac-toe/src';
import { gameModule as timeline } from '../packages/games/timeline/src';
import { gameModule as towerClimb } from '../packages/games/tower-climb/src';

/* Leitung und Nachlese (#2346, Teil 1). */

const quizTicTacToe = withQuiz(ticTacToe) as unknown as AnyGameModule;
const modules: AnyGameModule[] = [estimate, majority, timeline, einer, buttonQuiz, teamRelay, bibleQuiz, towerClimb, quizTicTacToe] as unknown as AnyGameModule[];

function start(module: AnyGameModule, options: Options = {}, seats = Math.max(2, module.info.players.min), now: () => number = () => 1000, seed = 'leitung') {
  const config = {
    gameId: module.info.id,
    seats: Array.from({ length: seats }, (_, i) => ({ kind: 'human' as const, name: `P${i + 1}` })),
    options,
    seed,
    time: { kind: 'none' as const },
  };
  const botRunner = inlineBotRunner([module], { timeBudgetMs: 1 });
  return { config, botRunner, session: new LocalSession(module, config, { botRunner, now }) };
}

/** Ohne Lernstoff stellt die Quiz-Hülle keine Fragen. */
const stuff = encodeLearnOption({
  name: 'Stoff',
  kind: 'choice',
  items: Array.from({ length: 12 }, (_, i) => ({ kind: 'choice' as const, id: `n-${i}`, question: `Frage ${i}`, correct: `ja ${i}`, wrong: ['nein', 'nie', 'kaum'] })),
});
const optionsFor = (module: AnyGameModule): Options => (module.info.id.startsWith('quiz-') ? { [module.options.some((o) => o.id === 'fragen') ? 'fragen' : 'lern']: stuff } : {});

/** Spielt zufällige Züge und lässt dabei immer wieder die Leitung eingreifen. */
function fuzz(module: AnyGameModule, seed: string, options: Options = {}) {
  let time = 1000;
  const run = start(module, options, undefined, () => time, seed);
  const { session } = run;
  const rng = Rng.fromSeed(seed, 'fuzz');
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rng.next() * list.length)]!;
  let led = 0;
  for (let step = 0; step < 600 && !session.result; step++) {
    const lead = session.leadState();
    if (lead && rng.next() < 0.2) {
      const commands: LeadCommand[] = [
        ...(lead.skip ? [{ kind: 'skip' as const }] : []),
        ...(lead.reveal ? [{ kind: 'reveal' as const }] : []),
        ...lead.answers.map((a) => ({ kind: 'judge' as const, seat: a.seat, ok: !a.ok })),
      ];
      if (commands.length) {
        expect(session.lead(pick(commands))).toBe(true);
        led++;
        continue;
      }
    }
    const seats = Array.from({ length: session.config.seats.length }, (_, i) => i).filter((s) => session.legalMoves(s).length > 0);
    if (seats.length === 0) {
      time += 120_000;
      session.tick();
      continue;
    }
    const seat = pick(seats);
    expect(session.submit(seat, pick(session.legalMoves(seat)))).toBe(true);
  }
  session.dispose();
  return { ...run, led };
}

describe('Nachlese', () => {
  it('fasst zusammen, zählt nur Menschen und lässt weg, was alle wussten', () => {
    const mark = (key: string, seat: number | null, outcome: ReviewMark['outcome']): ReviewMark => ({ key, question: `Frage ${key}`, answer: key, seat, outcome });
    const marks = [mark('a', 0, 'right'), mark('b', 0, 'wrong'), mark('b', 1, 'wrong'), mark('b', 2, 'wrong'), mark('c', null, 'skipped'), mark('d', 2, 'wrong')];
    expect(buildReview(marks, new Set([0, 1]))).toEqual([
      { question: 'Frage b', answer: 'b', wrong: 2, skipped: 0, total: 2 },
      { question: 'Frage c', answer: 'c', wrong: 0, skipped: 1, total: 1 },
    ]);
  });
});

describe('Leitung', () => {
  for (const module of modules) {
    it(`${module.info.id}: überspringen und auflösen, nachspielbar, Sichten bleiben dicht`, () => {
      let led = 0;
      let reviewed = 0;
      for (let round = 0; round < 6; round++) {
        const { session, botRunner, led: n } = fuzz(module, `leitung-${round}`, optionsFor(module));
        led += n;
        for (let seat = 0; seat < session.config.seats.length; seat++) {
          const view = session.view(seat);
          expect(JSON.stringify(view)).not.toMatch(/"(history|judgeBase|skipped)":\[/);
        }
        const copy = new LocalSession(module, session.config, { botRunner, now: () => 1000 }, [...session.log]);
        expect(copy.state).toEqual(session.state);
        const review = session.review();
        reviewed += review.length;
        for (const item of review) {
          expect(Object.keys(item).sort()).not.toContain('seat');
          expect(item.question.length + (item.image?.length ?? 0)).toBeGreaterThan(0);
          expect(item.answer.length).toBeGreaterThan(0);
        }
      }
      expect(led).toBeGreaterThan(0);
      if (module.info.id !== 'majority') expect(reviewed).toBeGreaterThan(0);
    });

    it(`${module.info.id}: Leitungszüge kann kein Platz selbst schicken`, () => {
      const { session } = start(module);
      for (const move of [{ type: 'solve' }, { type: 'skip' }, { type: 'judge', seat: 0, ok: true }, { type: 'extend' }]) {
        for (let seat = 0; seat < session.config.seats.length; seat++) {
          if (session.legalMoves(seat).some((m) => sameValue(m, move))) throw new Error(`Platz ${seat} darf ${move.type}`);
          expect(session.submit(seat, move as never)).toBe(false);
        }
      }
    });
  }

  it('hält an und läuft mit der Restzeit weiter; mehr Zeit verschiebt den Wecker', () => {
    let time = 1000;
    const { session } = start(buttonQuiz as unknown as AnyGameModule, {}, 2, () => time);
    const due = () => session.snapshot().runtime!.systemDue;
    const first = due();
    expect(first).toBeGreaterThan(time);
    time += 2000;
    expect(session.lead({ kind: 'pause' })).toBe(true);
    expect(session.leadState()?.paused).toBe(true);
    time += 60_000;
    expect(session.lead({ kind: 'more' })).toBe(true);
    expect(session.lead({ kind: 'resume' })).toBe(true);
    expect(due()).toBe(first! + 60_000 + 30_000);
    session.dispose();
  });

  it('Buzzer ohne Zeitlimit stellt keinen Wecker', () => {
    const { session } = start(buttonQuiz as unknown as AnyGameModule, { seconds: 'none' });
    expect(session.snapshot().runtime!.systemDue ?? null).toBeNull();
    expect(session.submit(0, { type: 'buzz' } as never)).toBe(true);
    expect(session.snapshot().runtime!.systemDue ?? null).toBeNull();
    session.dispose();
  });

  it('getippte Antwort gelten lassen und wieder streichen ändert die Punkte', () => {
    const { session } = start(buttonQuiz as unknown as AnyGameModule, { antworten: 'tippen' });
    const scores = () => (session.state as { scores: number[] }).scores;
    expect(session.submit(0, { type: 'buzz' } as never)).toBe(true);
    expect(session.submit(0, { type: 'typed', text: 'ganz falsch' } as never)).toBe(true);
    const wrong = scores()[0]!;
    expect(wrong).toBeLessThan(0);
    expect(session.leadState()?.answers).toMatchObject([{ seat: 0, ok: false, said: 'ganz falsch' }]);
    // Die Frage ist noch offen: Die Lösung bekommt auch die Leitung noch nicht.
    expect(session.leadState()?.answers[0]).not.toHaveProperty('solution');
    expect(JSON.stringify(session.view(1))).not.toContain('ganz falsch');
    expect(session.lead({ kind: 'judge', seat: 0, ok: true })).toBe(true);
    expect(scores()[0]).toBeGreaterThan(0);
    expect(session.lead({ kind: 'judge', seat: 0, ok: false })).toBe(true);
    expect(scores()[0]).toBe(wrong);
    session.dispose();
  });
});

describe('Leitung online', () => {
  it('nur die Raumleitung darf leiten und sieht die Leitungsangaben', () => {
    const inbox = new Map<string, ServerMessage[]>();
    const module = buttonQuiz as unknown as AnyGameModule;
    const room = new Room('🦊🍎🚀🎈', {
      now: () => 1000,
      findGame: () => module,
      botRunner: inlineBotRunner([module], { timeBudgetMs: 1 }),
      randomSeed: () => 'leitung',
      send: (connection, message) => inbox.set(connection, [...(inbox.get(connection) ?? []), JSON.parse(JSON.stringify(message)) as ServerMessage]),
      close: () => {},
    });
    const send = (who: string, message: Record<string, unknown>) => room.receive(who, JSON.stringify(message));
    for (const who of ['anna', 'ben']) {
      room.connect(who);
      send(who, { type: 'hello', protocol: PROTOCOL_VERSION, token: `token-${who}-0123456789`, name: who, avatar: '🦊' });
    }
    send('anna', { type: 'setGame', gameId: 'button-quiz' });
    // Geleitet wird nur in geschlossenen Räumen.
    expect(inbox.get('anna')!.some((m) => m.type === 'game')).toBe(false);
    send('anna', { type: 'setPublic', isPublic: false });
    send('anna', { type: 'takeSeat', index: 0 });
    send('ben', { type: 'takeSeat', index: 1 });
    send('anna', { type: 'start' });
    const game = (who: string) => [...inbox.get(who)!].reverse().find((m) => m.type === 'game') as GameMessage;
    expect(game('anna').lead).toMatchObject({ reveal: true, skip: true });
    expect(game('ben').lead).toBeUndefined();

    send('ben', { type: 'lead', command: { kind: 'pause' } });
    expect(inbox.get('ben')!.at(-1)).toMatchObject({ type: 'error', code: 'notAllowed' });
    expect(game('anna').paused).toBeUndefined();

    send('anna', { type: 'lead', command: { kind: 'pause' } });
    expect(game('ben').paused).toBe(true);
    expect(game('ben').legalMoves).toEqual([]);
    send('anna', { type: 'lead', command: { kind: 'resume' } });
    expect(game('ben').paused).toBeUndefined();
    send('anna', { type: 'lead', command: { kind: 'reveal' } });
    expect((game('ben').view as { phase: string }).phase).toBe('reveal');
  });
});
