import { computeBotMove, encodeLearnOption, type BotLevel, type ChoiceItem, type Options } from '@brett-und-blatt/engine';
import { gameContractChecks } from '@brett-und-blatt/engine/testing';
import { describe, expect, it } from 'vitest';
import {
  LUISLE_TARGETS,
  RATIO_SCALE,
  VARIANTS,
  canMakeSum,
  gameModule,
  hasPair,
  houseNumber,
  isEntenschiss,
  paschValue,
  watchmanScore,
  watchmanText,
  type MutschelMove,
  type MutschelState,
} from '../src';

for (const check of gameContractChecks(gameModule, { randomGames: 12 })) it(check.name, check.run);

const start = (seats: number, options: Options = {}, seed = 't') => gameModule.setup(seats, { rounds: '1', ...options }, seed);

function play(state: MutschelState, move: MutschelMove) {
  return gameModule.applyMove(state, state.turn, move);
}

/** Spielt mit dem Bot bis zum Ende; gibt den Endstand zurück. */
function botGame(options: Options, seats: number, level: BotLevel, seed: string): MutschelState {
  let state = gameModule.setup(seats, options, seed);
  for (let step = 0; !gameModule.result(state); step++) {
    expect(step).toBeLessThan(5000);
    const seat = state.turn;
    const move = computeBotMove(gameModule, { gameId: 'mutscheltag', botId: 'mutscheltag', level, seat, view: gameModule.playerView(state, seat), seed: `${seed}/${step}`, timeBudgetMs: 50 }) as MutschelMove;
    state = gameModule.applyMove(state, seat, move).state;
  }
  return state;
}

describe('Wertungen', () => {
  it('Entenschiss braucht 1, 2 und 3 zugleich', () => {
    expect(isEntenschiss([3, 1, 2])).toBe(true);
    expect(isEntenschiss([1, 2, 2])).toBe(false);
    expect(isEntenschiss([1, 2, 4])).toBe(false);
  });

  it('Pasch: drei Einser zählen mehr als drei Sechser', () => {
    expect(paschValue([1, 1, 1])).toBe(19);
    expect(paschValue([6, 6, 6])).toBe(18);
    expect(paschValue([6, 6, 5])).toBe(17);
    expect(hasPair([2, 5, 2])).toBe(true);
    expect(hasPair([1, 2, 3])).toBe(false);
  });

  it('Kleine Hausnummer ordnet die Würfel zur kleinsten Zahl', () => {
    expect(houseNumber([5, 1, 3])).toBe(135);
    expect(houseNumber([6, 6, 1])).toBe(166);
  });

  it('Luisle: Teilsummen der Würfel', () => {
    expect(canMakeSum([4, 5, 6], 1)).toBe(false);
    expect(canMakeSum([1, 5, 6], 1)).toBe(true);
    expect(canMakeSum([1, 1, 6], 2)).toBe(true);
    expect(canMakeSum([4, 5, 6], 9)).toBe(true);
    expect(canMakeSum([4, 5, 6], 10)).toBe(true);
    expect(LUISLE_TARGETS).toHaveLength(20);
    expect(LUISLE_TARGETS.filter((t) => t === 10)).toHaveLength(2);
  });

  it('Wächter: drei Wertungen', () => {
    expect(watchmanScore('sum', [2, 3], 4)).toBe(9);
    expect(watchmanScore('product', [2, 3], 4)).toBe(20);
    // 4 mal 4 durch 5 = 3,2; skaliert bleibt die Zahl ganz und Vergleiche exakt
    expect(watchmanScore('ratio', [2, 3], 4)).toBe((16 * RATIO_SCALE) / 5);
    expect(watchmanText('ratio', watchmanScore('ratio', [2, 3], 4))).toBe('3,20');
    for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) for (let c = 1; c <= 6; c++) expect(Number.isInteger(watchmanScore('ratio', [a, b], c))).toBe(true);
  });
});

describe('Entenschiss', () => {
  it('endet nach höchstens so vielen Würfen je Spieler, wie eingestellt sind', () => {
    for (const tries of [1, 2, 3]) {
      let state = start(2, { variante: 'duck', wuerfe: String(tries) }, `ent${tries}`);
      let rolls = 0;
      while (!gameModule.result(state)) {
        const turn = state.turn;
        state = play(state, { type: 'roll' }).state;
        rolls++;
        expect(rolls).toBeLessThanOrEqual(2 * tries);
        if (state.dice && isEntenschiss(state.dice) && !gameModule.result(state)) expect(state.turn).not.toBe(turn);
      }
      const done = state.last!;
      for (const r of done.results) expect(done.stroked.includes(r.seat)).toBe(r.text === 'kein 1-2-3');
    }
  });
});

describe('Wächter', () => {
  it('zwei Würfel bleiben verdeckt, bis geblasen wird', () => {
    const state = play(start(3, { variante: 'watchman' }), { type: 'roll' }).state;
    expect(state.phase).toBe('blow');
    expect(state.hidden).not.toBeNull();
    expect(gameModule.playerView(state, 1).hidden).toBeNull();
    expect(gameModule.playerView(state, 'spectator').hidden).toBeNull();
    expect(gameModule.playerView(state, 0).hidden).toEqual(state.hidden);
    expect(gameModule.legalMoves(state, 0)).toEqual([{ type: 'blow' }]);
    expect(gameModule.legalMoves(state, 1)).toEqual([]);
    const blown = play(state, { type: 'blow' }).state;
    expect(blown.dice).toHaveLength(3);
    expect(blown.hidden).toBeNull();
    expect(blown.turn).toBe(1);
  });

  it('der niedrigste Wert bekommt den Strich, bei Gleichstand alle', () => {
    for (const waechter of ['sum', 'product', 'ratio']) {
      let state = start(3, { variante: 'watchman', waechter }, `w-${waechter}`);
      const seen: number[] = [];
      while (!gameModule.result(state)) {
        state = play(state, { type: 'roll' }).state;
        const hidden = state.hidden!;
        state = play(state, { type: 'blow' }).state;
        seen.push(watchmanScore(state.watchman, hidden, state.dice![2]!));
      }
      const min = Math.min(...seen);
      expect(state.strokes).toEqual(seen.map((s) => (s === min ? 1 : 0)));
    }
  });

  it('sampleHidden ergänzt die Sicht der anderen und ergibt dieselbe Sicht', () => {
    const state = play(start(2, { variante: 'watchman' }), { type: 'roll' }).state;
    const view = gameModule.playerView(state, 1);
    const sampled = gameModule.sampleHidden!(view, 1, { state: [1, 2, 3, 4], int: () => 2 } as never);
    expect(gameModule.playerView(sampled, 1)).toEqual(view);
  });
});

describe('Pasch', () => {
  it('drei Würfe je Spieler, die Summe entscheidet; niedrigste Wertung bekommt den Strich', () => {
    let state = start(3, { variante: 'pasch' }, 'pasch1');
    let rolls = 0;
    while (!gameModule.result(state)) {
      state = play(state, { type: 'roll' }).state;
      rolls++;
    }
    expect(rolls).toBe(9);
    const scores = state.last!.results.map((r) => Number.parseInt(r.text, 10));
    const min = Math.min(...scores);
    expect(state.last!.stroked).toEqual(scores.flatMap((s, i) => (s === min ? [i] : [])));
  });

  it('reihum: Ende der Runde, sobald jemand 21 erreicht', () => {
    for (let g = 0; g < 10; g++) {
      let state = start(3, { variante: 'pasch', paschArt: 'chain' }, `kette${g}`);
      while (!gameModule.result(state)) {
        expect(Math.max(...(state.scores as number[]))).toBeLessThan(21);
        state = play(state, { type: 'roll' }).state;
      }
      expect(state.last!.stroked).toHaveLength(1);
      const striker = state.last!.stroked[0]!;
      expect(Number.parseInt(state.last!.results[striker]!.text, 10)).toBeGreaterThanOrEqual(21);
    }
  });
});

describe('Kleine Hausnummer', () => {
  it('einmal werfen: die höchste Zahl bekommt den Strich', () => {
    let state = start(3, { variante: 'house' }, 'haus1');
    let rolls = 0;
    while (!gameModule.result(state)) {
      state = play(state, { type: 'roll' }).state;
      rolls++;
    }
    expect(rolls).toBe(3);
    const numbers = state.last!.results.map((r) => Number.parseInt(r.text.replace('Hausnummer ', ''), 10));
    const max = Math.max(...numbers);
    expect(state.strokes).toEqual(numbers.map((n) => (n === max ? 1 : 0)));
  });

  it('dreimal werfen: liegen gelassene Würfel bleiben liegen', () => {
    let state = start(2, { variante: 'house', hausWuerfe: '3' }, 'haus3');
    state = play(state, { type: 'roll' }).state;
    expect(gameModule.legalMoves(state, 0).map((m) => m.type)).toEqual(['roll', 'toggleHold', 'toggleHold', 'toggleHold', 'stop']);
    const before = [...state.dice!];
    state = play(state, { type: 'toggleHold', index: 1 }).state;
    expect(state.held).toEqual([false, true, false]);
    state = play(state, { type: 'roll' }).state;
    expect(state.dice![1]).toBe(before[1]);
    expect(state.throws).toBe(2);
    state = play(state, { type: 'stop' }).state;
    expect(state.turn).toBe(1);
    expect(state.throws).toBe(0);
  });
});

describe("Nacket's Luisle", () => {
  it('Ziele rücken nur bei Treffer vor, wer zuletzt fertig wird, bekommt den Strich', () => {
    const state = start(2, { variante: 'luisle' }, 'luisle1');
    let s = state;
    let guard = 0;
    while (!gameModule.result(s) && guard++ < 5000) {
      const seat = s.turn;
      const target = LUISLE_TARGETS[s.progress[seat]!]!;
      const after = play(s, { type: 'roll' }).state;
      const hit = canMakeSum(after.dice!, target);
      if (!gameModule.result(after)) expect(after.progress[seat]).toBe(s.progress[seat]! + (hit ? 1 : 0));
      expect(hit ? after.turn === seat || after.finished.includes(seat) : after.turn !== seat).toBe(true);
      s = after;
    }
    expect(gameModule.result(s)).not.toBeNull();
    expect(s.strokes.reduce((a, b) => a + b, 0)).toBe(1);
  });
});

describe('Spielende', () => {
  it('nach den Runden gewinnt, wer die wenigsten Striche hat', () => {
    for (const variante of VARIANTS) {
      const state = botGame({ variante, rounds: '3' }, 3, 'medium', `ende-${variante}`);
      expect(state.round).toBeLessThanOrEqual(3);
      const result = gameModule.result(state)!;
      const fewest = Math.min(...state.strokes);
      if (result.kind === 'win') expect(result.winners).toEqual(state.strokes.flatMap((n, i) => (n === fewest ? [i] : [])));
      else expect(new Set(state.strokes).size).toBe(1);
    }
  });

  it('jeder Bot auf jeder Stufe beendet jede Spielart', () => {
    for (const variante of VARIANTS)
      for (const level of ['easy', 'medium', 'hard'] as const) {
        const state = botGame({ variante, rounds: '2', hausWuerfe: '3' }, 4, level, `bots-${variante}-${level}`);
        expect(gameModule.result(state)).not.toBeNull();
      }
  });
});

describe('Aufgaben für einen Wurf', () => {
  const items: ChoiceItem[] = Array.from({ length: 10 }, (_, i) => ({ kind: 'choice', id: `q${i}`, question: `Frage ${i}`, correct: `richtig ${i}`, wrong: ['falsch', 'auch falsch', 'ganz falsch'] }));
  const stoff = encodeLearnOption({ name: 'Probe', kind: 'choice', items });
  const learning = (options: Options) => start(2, { aufgaben: 'an', stoff, ...options });
  const solve = (state: MutschelState): MutschelState => {
    const asked = play(state, { type: 'charge', level: 'leicht' }).state;
    const pool = asked.learn!.pools.leicht;
    return play(asked, { type: 'chargeAnswer', option: pool[asked.learn!.seats[asked.turn]!.open!.index % pool.length]!.correct }).state;
  };

  it('gibt höchstens einen zusätzlichen Wurf je Zug', () => {
    let state = learning({ variante: 'duck', wuerfe: '1' });
    const seat = state.turn;
    state = solve(state);
    expect(state.extra).toBe(1);
    expect(gameModule.isLegal!(state, seat, { type: 'charge', level: 'leicht' })).toBe(false);
    state = play(state, { type: 'roll' }).state;
    if (state.scores[seat] === null) {
      expect(state.turn).toBe(seat);
      state = play(state, { type: 'roll' }).state;
    }
    expect(state.turn).not.toBe(seat);
    expect(state.extra).toBe(0);
  });

  it('bietet beim Wächter und bei der Pasch-Kette keine Aufgabe an', () => {
    for (const options of [{ variante: 'watchman' }, { variante: 'pasch', paschArt: 'chain' }] as Options[]) {
      const state = learning(options);
      expect(gameModule.legalMoves(state, state.turn).some((m) => m.type === 'charge')).toBe(false);
    }
  });

  it('spielt mit Bots jede Fassung zu Ende', () => {
    for (const variante of VARIANTS) botGame({ variante, aufgaben: 'an', stoff }, 3, 'medium', `lern-${variante}`);
  });
});
