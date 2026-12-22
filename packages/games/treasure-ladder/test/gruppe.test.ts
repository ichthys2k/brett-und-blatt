import { computeBotMove, resolveOptions, type BotLevel, type Options } from '@brett-und-blatt/engine';
import { gameContractChecks, sampleLearnOptions } from '@brett-und-blatt/engine/testing';
import { describe, expect, it } from 'vitest';
import altstand from './altstand.json';
import {
  PRIZES,
  gameModule,
  groupLearningReport,
  isDeciding,
  isGroup,
  laneIndexOf,
  speakerOf,
  type LadderGroupState,
  type LadderGroupView,
  type LadderMove,
  type LadderState,
} from '../src';

const resolved = (options: Options) => resolveOptions(gameModule, options);
const group = (seats: number, options: Options = {}, seed = 'gruppe'): LadderGroupState => {
  const state = gameModule.setup(seats, resolved(options), seed);
  if (!isGroup(state)) throw new Error('kein Gruppenspiel');
  return state;
};
const play = (state: LadderGroupState, seat: number, move: LadderMove): LadderGroupState => {
  expect(gameModule.isLegal!(state, seat, move), `Platz ${seat}: ${JSON.stringify(move)}`).toBe(true);
  return gameModule.applyMove(state, seat, move).state as LadderGroupState;
};
const view = (state: LadderGroupState, seat: number | 'spectator') => gameModule.playerView(state, seat) as LadderGroupView;
const right = (state: LadderGroupState): LadderMove => ({ type: 'answer', option: state.question.correct });
const wrong = (state: LadderGroupState): LadderMove => ({ type: 'answer', option: (state.question.correct + 1) % 4 });
const lane = (state: LadderGroupState, seat: number) => state.lanes[laneIndexOf(state, seat)]!;

describe('Schatzleiter – Spielarten nach Platzzahl und Option', () => {
  it('ein Platz bleibt das Einzelspiel, ab zwei Plätzen ein Team, dazu Duell und Klasse', () => {
    expect('mode' in gameModule.setup(1, resolved({ mode: 'class' }), 'x')).toBe(false);
    expect(group(3).mode).toBe('team');
    expect(group(3).lanes).toHaveLength(1);
    expect(group(6, { mode: 'duel' }).mode).toBe('duel');
    expect(group(6, { mode: 'duel' }).lanes.map((l) => l.seats)).toEqual([[0, 2, 4], [1, 3, 5]]);
    expect(group(6, { mode: 'duel', teams: '0,1,2,3,0,1' }).lanes.map((l) => l.seats)).toEqual([[0, 4], [1, 5], [2], [3]]);
    expect(group(30, { mode: 'class' }).lanes).toHaveLength(30);
  });

  it('Frage tauschen gibt es nur im Team (Risiko), nicht im Duell und nicht in der Klasse', () => {
    expect(group(2, { variant: 'risk' }).lanes[0]!.help.lifelines).toContain('swap');
    expect(group(4, { mode: 'duel', variant: 'risk' }).lanes[0]!.help.lifelines).not.toContain('swap');
    expect(group(4, { mode: 'class', variant: 'risk' }).shared!.lifelines).not.toContain('swap');
  });

  it('alle Teams und Plätze sehen dieselbe Frage', () => {
    const state = group(6, { mode: 'duel' });
    const ids = [0, 1, 2].map((seat) => view(state, seat).question.id);
    expect(new Set(ids).size).toBe(1);
  });
});

describe('Schatzleiter – Tippen im Team: laufende Partien von vorher (#2216)', () => {
  const stored: Options = { antworten: 'tippen' };
  /** Wie die Spielleitung beim Wiederherstellen: Fehlendes kommt bei begonnenen Partien aus `savedOptions`. */
  const optionsForLog = (_module: unknown, options: Options, moves: number) => resolved(moves > 0 ? { ...gameModule.savedOptions, ...options } : options);

  it('eine begonnene Teampartie ohne die neue Option wählt weiter aus A–D, mit denselben Zügen', () => {
    let state = gameModule.setup(3, optionsForLog(gameModule, stored, 1), 'alt') as LadderGroupState;
    expect(state.typed).toBeUndefined();
    expect(state.lanes[0]!.help.lifelines.length).toBeGreaterThan(0);
    for (const seat of [0, 1, 2]) state = play(state, seat, right(state));
    expect(state.phase).toBe('reveal');
  });

  it('neue Teampartien tippen, auch nach dem Wiederherstellen', () => {
    const fresh = optionsForLog(gameModule, stored, 0);
    expect((gameModule.setup(3, fresh, 'neu') as LadderGroupState).typed).toBe(true);
    expect((gameModule.setup(3, optionsForLog(gameModule, fresh, 5), 'neu') as LadderGroupState).typed).toBe(true);
  });

  it('das Einzelspiel tippt wie bisher', () => {
    expect((gameModule.setup(1, optionsForLog(gameModule, stored, 4), 'solo') as LadderState).typed).toBe(true);
  });
});

describe('Schatzleiter – Team auf einer Leiter (#766)', () => {
  it('Mehrheit: alle schlagen vor, die meisten Stimmen loggen ein', () => {
    let state = group(3);
    const a = state.question.correct;
    state = play(state, 0, { type: 'answer', option: a });
    state = play(state, 1, { type: 'answer', option: (a + 1) % 4 });
    expect(lane(state, 0).locked).toBe(false);
    expect(gameModule.currentPlayers(state)).toEqual([2]);
    state = play(state, 2, { type: 'answer', option: a });
    expect(state.phase).toBe('reveal');
    expect(lane(state, 0).chosen).toBe(a);
    expect(lane(state, 0).outcome).toBeNull();
  });

  it('Gleichstand entscheidet der Sprecher: mit eigenem Vorschlag sofort, sonst unter den gleich starken', () => {
    // Vier Plätze, Sprecher (Platz 0) ist unter den Gleichauf-Vorschlägen: sein Vorschlag gilt.
    let state = group(4);
    const [a, b] = [state.question.correct, (state.question.correct + 1) % 4];
    state = play(state, 0, { type: 'answer', option: b });
    state = play(state, 1, { type: 'answer', option: a });
    state = play(state, 2, { type: 'answer', option: a });
    state = play(state, 3, { type: 'answer', option: b });
    expect(lane(state, 0).chosen).toBe(b);

    // Fünf Plätze, der Sprecher hat etwas anderes vorgeschlagen: Er wählt unter den beiden gleich starken.
    let five = group(5, {}, 'gleichstand');
    const c = five.question.correct;
    const [x, y, z] = [c, (c + 1) % 4, (c + 2) % 4];
    five = play(five, 0, { type: 'answer', option: z });
    five = play(five, 1, { type: 'answer', option: x });
    five = play(five, 2, { type: 'answer', option: x });
    five = play(five, 3, { type: 'answer', option: y });
    five = play(five, 4, { type: 'answer', option: y });
    expect(lane(five, 0).tie).toHaveLength(2);
    expect(five.phase).toBe('question');
    expect(gameModule.currentPlayers(five)).toEqual([0]);
    expect(gameModule.legalMoves(five, 0)).toEqual([{ type: 'answer', option: x }, { type: 'answer', option: y }]);
    expect(gameModule.isLegal!(five, 0, { type: 'answer', option: z })).toBe(false);
    five = play(five, 0, { type: 'answer', option: x });
    expect(five.phase).toBe('reveal');
    expect(lane(five, 0).chosen).toBe(x);
  });

  it('Sprecher: die anderen schlagen vor, der Sprecher loggt zuletzt allein ein; er wechselt mit der Stufe', () => {
    let state = group(3, { teamDecide: 'speaker' });
    expect(speakerOf(lane(state, 0), 1)).toBe(0);
    expect(gameModule.legalMoves(state, 0)).toEqual([]);
    expect(gameModule.currentPlayers(state)).toEqual([1, 2]);
    state = play(state, 1, { type: 'answer', option: 3 });
    state = play(state, 2, { type: 'pass' });
    expect(gameModule.currentPlayers(state)).toEqual([0]);
    expect(isDeciding(view(state, 0), 0)).toBe(true);
    expect(gameModule.legalMoves(state, 0).some((m) => m.type === 'pass')).toBe(false);
    state = play(state, 0, right(state));
    expect(state.phase).toBe('reveal');
    state = play(state, 0, { type: 'next' });
    expect(speakerOf(lane(state, 0), state.stage)).toBe(1);
    expect(gameModule.currentPlayers(state)).toEqual([0, 2]);
  });

  it('Abstimmung über Joker und Aussteigen', () => {
    let state = group(3);
    state = play(state, 0, { type: 'lifeline', lifeline: 'fifty' });
    state = play(state, 1, { type: 'lifeline', lifeline: 'fifty' });
    state = play(state, 2, { type: 'answer', option: 0 });
    expect(lane(state, 0).help.lifelines).not.toContain('fifty');
    expect(lane(state, 0).help.removed).toHaveLength(2);
    expect(lane(state, 0).ballots).toEqual([null, null, null]);
    expect(state.phase).toBe('question');
    const visible = [0, 1, 2, 3].filter((i) => !lane(state, 0).help.removed.includes(i));
    expect(gameModule.isLegal!(state, 0, { type: 'answer', option: lane(state, 0).help.removed[0]! })).toBe(false);
    expect(visible).toContain(state.question.correct);
    // Zwei von drei steigen aus.
    state = play(state, 0, { type: 'quit' });
    state = play(state, 1, { type: 'answer', option: visible[0]! });
    state = play(state, 2, { type: 'quit' });
    expect(lane(state, 0).outcome).toBe('quit');
    expect(state.phase).toBe('over');
    expect(gameModule.result(state)).toEqual({ kind: 'loss', reason: 'quit' });
  });

  it('wer nichts vorschlägt, enthält sich; haben alle abgesehen, steigt das Team aus', () => {
    let state = group(2);
    state = play(state, 0, { type: 'pass' });
    state = play(state, 1, { type: 'pass' });
    expect(lane(state, 0).outcome).toBe('quit');
    expect(state.phase).toBe('over');
  });

  it('richtig bis zur Million: das Team gewinnt gemeinsam; falsch fällt auf die Sicherheitsstufe', () => {
    const climb = (to: number) => {
      let state = group(2, {}, 'million');
      while (state.stage < to) {
        state = play(state, 0, right(state));
        state = play(state, 1, right(state));
        state = play(state, 0, { type: 'next' });
      }
      return state;
    };
    const fell = climb(8);
    const lost = play(play(fell, 0, wrong(fell)), 1, wrong(fell));
    expect(lane(lost, 0).outcome).toBe('lost');
    expect(lane(lost, 0).winnings).toBe(500);
    expect(gameModule.result(play(lost, 0, { type: 'next' }))).toEqual({ kind: 'win', winners: [0, 1], reason: 'safe' });
    const top = climb(15);
    const won = play(play(top, 0, right(top)), 1, right(top));
    expect(lane(won, 0).winnings).toBe(1_000_000);
    expect(gameModule.result(play(won, 0, { type: 'next' }))).toEqual({ kind: 'win', winners: [0, 1] });
  });

  it('das Team sieht alle Vorschläge, andere sehen keine', () => {
    let state = group(4, { mode: 'duel' });
    state = play(state, 0, { type: 'answer', option: 2 });
    expect(view(state, 0).lanes[0]!.ballots[0]).toEqual({ type: 'answer', option: 2 });
    expect(view(state, 2).lanes[0]!.ballots[0]).toEqual({ type: 'answer', option: 2 });
    expect(view(state, 1).lanes[0]!.ballots).toEqual([null, null]);
    expect(view(state, 'spectator').lanes[0]!.ballots).toEqual([null, null]);
  });

  it('Zeitablauf: Enthalten, Sprecher folgt der Mehrheit, sonst Aussteigen', () => {
    let state = group(3);
    expect(gameModule.timeoutMove!(state, 1)).toEqual({ type: 'pass' });
    state = play(state, 1, { type: 'answer', option: 1 });
    state = play(state, 2, { type: 'answer', option: 1 });
    const speaker = group(3, { teamDecide: 'speaker' });
    expect(gameModule.timeoutMove!(speaker, 1)).toEqual({ type: 'pass' });
    let s2 = play(speaker, 1, { type: 'answer', option: 3 });
    s2 = play(s2, 2, { type: 'answer', option: 3 });
    expect(gameModule.timeoutMove!(s2, 0)).toEqual({ type: 'answer', option: 3 });
    let s3 = play(speaker, 1, { type: 'pass' });
    s3 = play(s3, 2, { type: 'pass' });
    expect(gameModule.timeoutMove!(s3, 0)).toEqual({ type: 'quit' });
  });
});

describe('Schatzleiter – Team gegen Team (#766)', () => {
  const duel = (seed = 'duell'): LadderGroupState => group(4, { mode: 'duel', teamDecide: 'speaker' }, seed);

  it('jedes Team loggt für sich ein, aufgelöst wird erst, wenn alle da sind', () => {
    let state = duel();
    // Team 0: Plätze 0 und 2; Team 1: Plätze 1 und 3. Sprecher entscheiden.
    state = play(state, 2, { type: 'answer', option: 0 });
    state = play(state, 0, right(state));
    expect(lane(state, 0).locked).toBe(true);
    expect(state.phase).toBe('question');
    expect(view(state, 1).lanes[0]!.locked).toBe(true);
    expect(view(state, 1).lanes[0]!.chosen).toBeNull();
    state = play(state, 3, { type: 'pass' });
    state = play(state, 1, wrong(state));
    expect(state.phase).toBe('reveal');
    expect(view(state, 1).lanes[0]!.chosen).toBe(state.question.correct);
    expect(lane(state, 1).outcome).toBe('lost');
    expect(lane(state, 0).outcome).toBeNull();
  });

  it('fremde Joker-Ergebnisse bleiben verborgen, die Zahl der übrigen Joker nicht', () => {
    let state = duel();
    state = play(state, 2, { type: 'lifeline', lifeline: 'fifty' });
    state = play(state, 0, { type: 'lifeline', lifeline: 'fifty' });
    const mine = view(state, 0).lanes[0]!.help;
    const theirs = view(state, 1).lanes[0]!.help;
    expect(mine.removed).toHaveLength(2);
    expect(theirs.removed).toEqual([]);
    expect(theirs.lifelines).toEqual(['audience', 'advisor']);
    expect(view(state, 1).lanes[1]!.help.lifelines).toEqual(['fifty', 'audience', 'advisor']);
    expect(view(state, 'spectator').lanes[0]!.help.audience).toBeNull();
  });

  it('jedes Team steigt für sich aus und schaut dann zu', () => {
    let state = duel();
    state = play(state, 3, { type: 'pass' });
    state = play(state, 1, { type: 'quit' });
    expect(lane(state, 1).outcome).toBe('quit');
    expect(lane(state, 1).winnings).toBe(0);
    expect(state.phase).toBe('question');
    expect(gameModule.legalMoves(state, 1)).toEqual([]);
    expect(gameModule.currentPlayers(state)).toEqual([2]);
    // Das andere Team spielt allein weiter, bis es fällt, aussteigt oder gewinnt.
    state = play(state, 2, { type: 'pass' });
    state = play(state, 0, right(state));
    expect(state.phase).toBe('reveal');
    state = play(state, 0, { type: 'next' });
    expect(state.stage).toBe(2);
    // Auf Stufe 2 spricht Platz 2 für sein Team und wartet auf Platz 0.
    expect(gameModule.currentPlayers(state)).toEqual([0]);
    state = play(state, 0, { type: 'pass' });
    expect(gameModule.currentPlayers(state)).toEqual([2]);
  });

  it('Sieg: meiste gesicherte Taler; Gleichstand: weniger Joker, dann öfter zuerst', () => {
    const finish = (state: LadderGroupState) => gameModule.result(state);
    let state = duel('sieg');
    // Beide steigen auf Stufe 1 aus (0 Taler): Unentschieden.
    for (const [seat, other] of [[0, 2], [1, 3]] as const) {
      state = play(state, other, { type: 'pass' });
      state = play(state, seat, { type: 'quit' });
    }
    expect(finish(state)).toEqual({ kind: 'draw', reason: 'empty' });

    // Team 0 kommt eine Stufe weiter und steigt aus, Team 1 fällt auf Stufe 1: Team 0 gewinnt.
    state = duel('sieg2');
    state = play(state, 2, { type: 'pass' });
    state = play(state, 0, right(state));
    state = play(state, 3, { type: 'pass' });
    state = play(state, 1, right(state));
    state = play(state, 0, { type: 'next' });
    state = play(state, 0, { type: 'pass' });
    state = play(state, 2, { type: 'quit' });
    state = play(state, 1, { type: 'pass' });
    state = play(state, 3, { type: 'quit' });
    expect(lane(state, 0).winnings).toBe(PRIZES[0]);
    expect(lane(state, 1).winnings).toBe(PRIZES[0]);
    expect(finish(state)).toEqual({ kind: 'win', winners: [0, 2], reason: 'best' });
  });

  it('bei gleichen Talern gewinnt, wer weniger Joker brauchte', () => {
    let state = duel('joker');
    // Team 1 nimmt einen Joker, Team 0 nicht; beide steigen auf Stufe 2 mit 50 Talern aus.
    state = play(state, 3, { type: 'lifeline', lifeline: 'audience' });
    state = play(state, 1, { type: 'lifeline', lifeline: 'audience' });
    for (const [seat, other] of [[0, 2], [1, 3]] as const) {
      state = play(state, other, { type: 'pass' });
      state = play(state, seat, right(state));
    }
    state = play(state, 0, { type: 'next' });
    // Auf Stufe 2 sprechen die Plätze 2 und 3.
    for (const [seat, other] of [[2, 0], [3, 1]] as const) {
      state = play(state, other, { type: 'pass' });
      state = play(state, seat, { type: 'quit' });
    }
    expect(lane(state, 0).winnings).toBe(lane(state, 1).winnings);
    expect(gameModule.result(state)).toEqual({ kind: 'win', winners: [0, 2], reason: 'best' });
  });
});

describe('Schatzleiter – Klassenmodus bis 30 Plätze (#767)', () => {
  const klasse = (seats = 30, options: Options = {}): LadderGroupState => group(seats, { mode: 'class', ...options }, 'klasse');

  it('jeder Platz hat seine eigene Leiter, alle antworten gleichzeitig', () => {
    const state = klasse();
    expect(state.lanes).toHaveLength(30);
    expect(gameModule.currentPlayers(state)).toHaveLength(30);
    expect(gameModule.legalMoves(state, 7).filter((m) => m.type === 'answer')).toHaveLength(4);
    expect(gameModule.legalMoves(state, 7).some((m) => m.type === 'pass')).toBe(false);
  });

  it('nur die Leitung löst die gemeinsamen Joker aus, alle sehen das Ergebnis', () => {
    let state = klasse(8);
    expect(gameModule.legalMoves(state, 3).some((m) => m.type === 'lifeline')).toBe(false);
    expect(gameModule.isLegal!(state, 3, { type: 'lifeline', lifeline: 'fifty' })).toBe(false);
    state = play(state, 0, { type: 'lifeline', lifeline: 'fifty' });
    expect(view(state, 5).shared!.removed).toHaveLength(2);
    expect(gameModule.legalMoves(state, 5).filter((m) => m.type === 'answer')).toHaveLength(2);
    state = play(state, 0, { type: 'lifeline', lifeline: 'audience' });
    expect(view(state, 5).shared!.audience).not.toBeNull();
  });

  it('die Tafel zeigt die Verteilung ohne Namen; wer falsch liegt, fällt auf seine Sicherheitsstufe', () => {
    let state = klasse(6);
    for (let seat = 0; seat < 6; seat++) state = play(state, seat, seat < 4 ? right(state) : wrong(state));
    expect(state.phase).toBe('reveal');
    expect(state.tally![state.question.correct]).toBe(4);
    expect(state.tally!.reduce((a, b) => a + b, 0)).toBe(6);
    const v = view(state, 2);
    expect(v.tally).toEqual(state.tally);
    // Nur die eigene Antwort ist sichtbar, keine fremde.
    expect(v.lanes[2]!.chosen).toBe(state.question.correct);
    expect(v.lanes.filter((l) => l.chosen !== null)).toHaveLength(1);
    expect(view(state, 'spectator').lanes.every((l) => l.chosen === null)).toBe(true);
    expect(state.lanes.filter((l) => l.outcome === 'lost')).toHaveLength(2);
    // Die Leitung schaltet weiter, nur Platz 1.
    expect(gameModule.legalMoves(state, 3)).toEqual([]);
    expect(gameModule.currentPlayers(state)).toEqual([0]);
    state = play(state, 0, { type: 'next' });
    expect(state.stage).toBe(2);
    expect(gameModule.currentPlayers(state)).toEqual([0, 1, 2, 3]);
    expect(state.tally).toBeNull();
  });

  it('wer aussteigt, sichert seinen Stand und die Klasse spielt ohne ihn weiter', () => {
    let state = klasse(3);
    state = play(state, 1, { type: 'quit' });
    state = play(state, 0, right(state));
    state = play(state, 2, right(state));
    state = play(state, 0, { type: 'next' });
    expect(lane(state, 1).outcome).toBe('quit');
    expect(gameModule.currentPlayers(state)).toEqual([0, 2]);
  });

  it('am Ende gewinnt, wer die meisten Taler gesichert hat; Gleichstände teilen sich den Sieg', () => {
    let state = klasse(4);
    // Alle richtig auf Stufe 1, dann steigen 0 und 1 aus, 2 und 3 antworten falsch.
    for (let seat = 0; seat < 4; seat++) state = play(state, seat, right(state));
    state = play(state, 0, { type: 'next' });
    state = play(state, 0, { type: 'quit' });
    state = play(state, 1, { type: 'quit' });
    state = play(state, 2, wrong(state));
    state = play(state, 3, wrong(state));
    state = play(state, 0, { type: 'next' });
    expect(state.phase).toBe('over');
    expect(state.lanes.map((l) => l.winnings)).toEqual([PRIZES[0], PRIZES[0], 0, 0]);
    expect(gameModule.result(state)).toEqual({ kind: 'win', winners: [0, 1], reason: 'shared' });
  });

  it('dreißig Plätze kommen durch eine ganze Partie, die Sicht bleibt klein', () => {
    let state = klasse();
    let guard = 0;
    while (!gameModule.result(state) && guard++ < 1000) {
      for (const seat of gameModule.currentPlayers(state) as number[]) {
        if (state.phase !== 'question') break;
        const moves = gameModule.legalMoves(state, seat);
        if (moves.length === 0) continue;
        state = play(state, seat, seat % 3 === 0 ? right(state) : (moves.find((m) => m.type === 'quit' && state.stage > 6) ?? right(state)));
      }
      if (state.phase === 'reveal') state = play(state, 0, { type: 'next' });
    }
    expect(gameModule.result(state)).not.toBeNull();
    expect(JSON.stringify(view(state, 5)).length).toBeLessThan(40_000);
  });
});

describe('Schatzleiter – Sichten und Eigener Stoff', () => {
  it('die Lösung ist erst nach der Auflösung zu sehen, auch für ausgestiegene Teams und Zuschauer', () => {
    let state = group(4, { mode: 'duel', teamDecide: 'speaker' });
    state = play(state, 3, { type: 'pass' });
    state = play(state, 1, { type: 'quit' });
    for (const viewer of [0, 1, 2, 3, 'spectator'] as const) {
      expect(view(state, viewer).question.correct).toBe(-1);
      expect(view(state, viewer).question.info).toBe('');
    }
    state = play(state, 2, { type: 'pass' });
    state = play(state, 0, right(state));
    expect(view(state, 'spectator').question.correct).toBe(state.question.correct);
  });

  it('eigener Stoff: die Lernmeldung gilt je Platz, fremde Antworten bleiben unsichtbar', () => {
    const own = resolved({ mode: 'class', ...sampleLearnOptions('choice', 20) });
    let state = gameModule.setup(3, own, 'lernen') as LadderGroupState;
    expect(state.custom).toBeDefined();
    state = play(state, 0, right(state));
    state = play(state, 1, wrong(state));
    state = play(state, 2, right(state));
    expect(groupLearningReport(view(state, 0), 0)).toEqual([{ row: expect.stringMatching(/^n-/), sure: true }]);
    expect(groupLearningReport(view(state, 1), 1)).toEqual([{ row: expect.stringMatching(/^n-/), sure: false }]);
    expect(groupLearningReport(view(state, 0), 1)).toEqual([]);
    expect(view(state, 0).custom).toBeUndefined();
  });
});

describe('Schatzleiter – Bots als Mitspieler', () => {
  const playWithBots = (seats: number, options: Options, level: BotLevel, seed: string) => {
    let state = group(seats, options, seed);
    for (let step = 0; !gameModule.result(state); step++) {
      expect(step, 'Partie bleibt hängen').toBeLessThan(5000);
      const actors = gameModule.currentPlayers(state) as number[];
      expect(actors.length).toBeGreaterThan(0);
      const seat = actors[step % actors.length]!;
      const move = computeBotMove(gameModule, {
        gameId: 'treasure-ladder',
        botId: 'schatzsucherin',
        level,
        seat,
        view: gameModule.playerView(state, seat),
        seed: `${seed}/${step}`,
        timeBudgetMs: 50,
      }) as LadderMove;
      expect(gameModule.isLegal!(state, seat, move), `Bot Platz ${seat}: ${JSON.stringify(move)}`).toBe(true);
      state = gameModule.applyMove(state, seat, move).state as LadderGroupState;
    }
    return state;
  };

  for (const options of [{}, { teamDecide: 'speaker' }, { mode: 'duel' }, { mode: 'duel', teamDecide: 'speaker' }, { mode: 'class' }] as Options[]) {
    it(`spielt ${JSON.stringify(options)} zu Ende`, () => {
      for (const level of ['easy', 'hard'] as const) for (let i = 0; i < 3; i++) expect(playWithBots(i === 0 ? 2 : 5, options, level, `bot-${i}`).phase).toBe('over');
    });
  }

  it('ein großes Team kommt mit „schwer“ im Mittel weiter als mit „leicht“', () => {
    const mean = (level: BotLevel) => Array.from({ length: 12 }, (_, i) => Math.max(...playWithBots(4, {}, level, `team-${i}`).lanes.map((l) => l.winnings))).reduce((a, b) => a + b, 0) / 12;
    expect(mean('hard')).toBeGreaterThan(mean('easy'));
  });
});

describe('Schatzleiter – Einzelspiel bleibt, wie es war', () => {
  it('ein früher gespeicherter Spielstand lässt sich wiederholen und weiterspielen', () => {
    const { setup, log, state } = altstand as unknown as { setup: { seats: number; options: Options; seed: string }; log: LadderMove[]; state: LadderState };
    let replay = gameModule.setup(setup.seats, setup.options, setup.seed) as LadderState;
    for (const move of log) replay = gameModule.applyMove(replay, 0, move).state as LadderState;
    expect(replay).toEqual(state);
    expect('mode' in state).toBe(false);
    // Mit den heutigen Optionen (neue Felder mode/teamDecide) bleibt der Spielstand derselbe.
    const again = gameModule.setup(1, resolved(setup.options), setup.seed) as LadderState;
    expect(again.planned).toEqual(state.planned);
    const next = gameModule.applyMove(state, 0, { type: 'answer', option: state.question.correct }).state as LadderState;
    expect(next.phase).toBe('reveal');
    expect(gameModule.isLegal!(state, 0, { type: 'pass' })).toBe(false);
  });
});

for (const check of gameContractChecks(gameModule, {
  seatCounts: [1, 2, 3, 7, 30],
  randomGames: 30,
  extraOptionSets: [
    { mode: 'duel', teams: '0,1,2,3,0,1,2' },
    { mode: 'duel', teamDecide: 'speaker' },
    { teamDecide: 'speaker', variant: 'risk' },
    { mode: 'class', variant: 'risk' },
    { mode: 'class', ...sampleLearnOptions('choice', 24) },
    { mode: 'duel', ...sampleLearnOptions('choice', 24) },
  ],
}))
  it(`Vertrag (Gruppe): ${check.name}`, check.run);
