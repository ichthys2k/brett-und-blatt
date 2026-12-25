import { computeBotMove, resolveOptions, type BotLevel, type Options } from '@brett-und-blatt/engine';
import { gameContractChecks, sampleLearnOptions } from '@brett-und-blatt/engine/testing';
import { describe, expect, it, test } from 'vitest';
import { endSum, FRACTION_POOL, fitsHalf, gameModule, halfLabel, learnStoneTable, learningReport, learnText, STONES, TERM_POOL, type DominoMove, type DominoState, type StoneId } from '../src';

const id = (a: number, b: number): StoneId => STONES.findIndex(([x, y]) => x === Math.min(a, b) && y === Math.max(a, b));
const start = (options: Options = {}, seats = 2, seed = 'test') => gameModule.setup(seats, resolveOptions(gameModule, options), seed);

function custom(hands: StoneId[][], options: Options = {}, chain: DominoState['chain'] = [], boneyard: StoneId[] = []): DominoState {
  return { ...start(options, hands.length), hands, chain, boneyard, turn: 0, opening: null, passes: 0, lacks: hands.map(() => []) };
}

describe('Regeln', () => {
  it('der höchste Pasch beginnt und muss zuerst gelegt werden', () => {
    const s = start();
    const opening = s.opening!;
    expect(s.hands[s.turn]).toContain(opening);
    expect(gameModule.legalMoves(s, s.turn)).toEqual([{ type: 'play', stone: opening, end: 'right' }]);
    expect(s.hands.every((h) => h.length === 7)).toBe(true);
    expect(start({}, 4).hands.every((h) => h.length === 5)).toBe(true);
    expect(start({ variant: 'block' }, 4).hands.every((h) => h.length === 7)).toBe(true);
  });

  it('anlegen dreht den Stein passend, nur passende Steine sind erlaubt', () => {
    const s = custom([[id(2, 5), id(1, 1)], [id(0, 0)]], {}, [{ stone: id(3, 5), left: 3, right: 5 }]);
    expect(gameModule.legalMoves(s, 0)).toEqual([{ type: 'play', stone: id(2, 5), end: 'right' }]);
    const next = gameModule.applyMove(s, 0, { type: 'play', stone: id(2, 5), end: 'right' }).state;
    expect(next.chain.at(-1)).toEqual({ stone: id(2, 5), left: 5, right: 2 });
  });

  it('ziehen, wenn nichts passt; beim Block passen', () => {
    const draw = custom([[id(1, 1)], [id(0, 0)]], {}, [{ stone: id(3, 5), left: 3, right: 5 }], [id(2, 2)]);
    expect(gameModule.legalMoves(draw, 0)).toEqual([{ type: 'draw' }]);
    const drawn = gameModule.applyMove(draw, 0, { type: 'draw' }).state;
    expect(drawn.hands[0]).toContain(id(2, 2));
    expect(drawn.lacks[0]).toEqual([3, 5]);
    const block = custom([[id(1, 1)], [id(0, 0)]], { variant: 'block' }, [{ stone: id(3, 5), left: 3, right: 5 }], [id(2, 2)]);
    expect(gameModule.legalMoves(block, 0)).toEqual([{ type: 'pass' }]);
  });

  it('wer zuerst leer ist, bekommt die Augen der anderen; dann neue Runde', () => {
    const s = custom([[id(5, 6)], [id(2, 3), id(4, 4)]], {}, [{ stone: id(3, 5), left: 3, right: 5 }]);
    const { state, events } = gameModule.applyMove(s, 0, { type: 'play', stone: id(5, 6), end: 'right' });
    expect(state.scores[0]).toBe(13);
    expect(state.round).toBe(2);
    expect(state.lastRound).toMatchObject({ winner: 0, points: 13, blocked: false });
    expect(events.some((e) => e.type === 'roundOver')).toBe(true);
  });

  it('gesperrt: die wenigsten Augen gewinnen', () => {
    let s = custom([[id(1, 1)], [id(6, 6)]], { variant: 'block' }, [{ stone: id(3, 5), left: 3, right: 5 }]);
    s = gameModule.applyMove(s, 0, { type: 'pass' }).state;
    s = gameModule.applyMove(s, 1, { type: 'pass' }).state;
    expect(s.lastRound).toMatchObject({ winner: 0, points: 12, blocked: true });
  });

  it('Fünfer-Domino: Vielfache von 5 an den Enden zählen sofort, Pasch doppelt', () => {
    expect(endSum([{ stone: id(5, 5), left: 5, right: 5 }])).toBe(10);
    expect(endSum([{ stone: id(2, 3), left: 2, right: 3 }, { stone: id(3, 3), left: 3, right: 3 }])).toBe(8);
    const s = custom([[id(5, 3), id(0, 0)], [id(1, 2)]], { variant: 'fives' }, [{ stone: id(5, 5), left: 5, right: 5 }]);
    // [5|5] … [5|3]: Pasch-Ende 10 + 3 = 13 – nichts. Gegenprobe mit [5|0]: 10 + 0 = 10.
    expect(gameModule.applyMove(s, 0, { type: 'play', stone: id(5, 3), end: 'left' }).state.scores[0]).toBe(0);
    const t = custom([[id(5, 0), id(0, 0)], [id(1, 2)]], { variant: 'fives' }, [{ stone: id(5, 5), left: 5, right: 5 }]);
    expect(gameModule.applyMove(t, 0, { type: 'play', stone: id(5, 0), end: 'left' }).state.scores[0]).toBe(10);
  });

  it('Spinner: erster Pasch wird zum Spinner und öffnet bis zu vier Enden', () => {
    // Kette mit Pasch in der Mitte [5|5] und [3|5] links, [5|2] rechts
    const s: DominoState = {
      ...start({ variant: 'fives', spinner: 'yes' }),
      chain: [
        { stone: id(3, 5), left: 3, right: 5 },
        { stone: id(5, 5), left: 5, right: 5 },
        { stone: id(5, 2), left: 5, right: 2 },
      ],
      spinnerIndex: 1,
      upBranch: [],
      downBranch: [],
      hands: [[id(5, 0), id(1, 2)], [id(1, 1)]],
      turn: 0,
      opening: null,
      passes: 0,
      lacks: [[], []],
    };

    // Beide Linienenden sind belegt: Anlegen an 'up' und 'down' muss für [5|0] erlaubt sein!
    const moves = gameModule.legalMoves(s, 0);
    expect(moves).toContainEqual({ type: 'play', stone: id(5, 0), end: 'up' });
    expect(moves).toContainEqual({ type: 'play', stone: id(5, 0), end: 'down' });

    // Wenn an 'up' angelegt wird:
    // Linkes Ende: 3, rechtes Ende: 2.
    // Unten ist noch frei (zählt Paschwert 5).
    // Oben liegt nun [5|0] (äußeres Ende 0).
    // Summe der offenen Enden: 3 + 2 + 5 + 0 = 10 Punkte (Vielfaches von 5)!
    const next = gameModule.applyMove(s, 0, { type: 'play', stone: id(5, 0), end: 'up' }).state;
    expect(next.upBranch).toHaveLength(1);
    expect(next.upBranch[0]).toEqual({ stone: id(5, 0), left: 5, right: 0 });
    expect(next.scores[0]).toBe(10);
  });

  it('Sicht: fremde Hände, Vorrat und Zufall bleiben verborgen', () => {
    const s = start({}, 3);
    const view = gameModule.playerView(s, 1);
    expect(view.hands[0]!.every((x) => x === null)).toBe(true);
    expect(view.boneyard.every((x) => x === null)).toBe(true);
    expect(view.rng).toEqual([0, 0, 0, 0]);
  });

  it('Mathe-Darstellungen (Terme & Brüche) liefern deterministische Beschriftungen für Werte 0..6', () => {
    const sTerms = start({ display: 'terms' });
    expect(sTerms.display).toBe('terms');
    const sFractions = start({ display: 'fractions' });
    expect(sFractions.display).toBe('fractions');

    for (let pip = 0 as const; pip <= 6; pip++) {
      const p = pip as 0 | 1 | 2 | 3 | 4 | 5 | 6;
      expect(TERM_POOL[p].length).toBeGreaterThanOrEqual(4);
      expect(FRACTION_POOL[p].length).toBeGreaterThanOrEqual(4);
      expect(halfLabel(p, 'pips', 0, 0)).toBe(String(p));
      expect(TERM_POOL[p]).toContain(halfLabel(p, 'terms', 3, 1));
      expect(FRACTION_POOL[p]).toContain(halfLabel(p, 'fractions', 5, 0));
    }
  });

  it('Mannschaften zu viert (2 gegen 2): Partner teilen Punkte und gewinnen gemeinsam', () => {
    // Sitz 0 und 2 sind ein Team, Sitz 1 und 3 sind das gegnerische Team
    const s = {
      ...custom(
        [[id(5, 6)], [id(2, 3)], [id(4, 4)], [id(1, 6)]],
        { variant: 'draw', teams: 'yes', target: '50' },
        [{ stone: id(3, 5), left: 3, right: 5 }],
      ),
      scores: [40, 10, 40, 10],
    };
    expect(s.teams).toBe(true);
    // Sitz 0 legt seinen letzten Stein [5|6]. Partner (Sitz 2) hat [4|4] (8 Augen), Gegner (Sitz 1 & 3) haben 5 + 7 = 12 Augen.
    // Im Team-Modus zählen nur die Restaugen des gegnerischen Teams (+12 Punkte -> 52 >= 50)!
    const { state } = gameModule.applyMove(s, 0, { type: 'play', stone: id(5, 6), end: 'right' });
    expect(state.scores[0]).toBe(52);
    expect(state.scores[2]).toBe(52);
    expect(state.scores[1]).toBe(10);
    expect(state.scores[3]).toBe(10);
    expect(state.over).toBe(true);
    expect(gameModule.result(state)).toEqual({ kind: 'win', winners: [0, 2] });
  });

  describe('Mexican Train: Sperre', () => {
    /** Bahnhof [6|6], niemand hält eine 6, auch im Vorrat liegt keine. */
    const stuck = (options: Options = {}): DominoState => ({
      ...start({ variant: 'mexican', setSize: '6', ...options }, 2, 'mex-sperre'),
      engineValue: 6,
      chain: [{ stone: id(6, 6), left: 6, right: 6 }],
      playerTrains: [[], []],
      mexicanTrain: [],
      trainOpen: [false, false],
      drewThisTurn: false,
      hands: [[id(1, 2)], [id(2, 3)]],
      boneyard: [id(0, 1), id(0, 2), id(0, 3)],
      turn: 0,
      opening: null,
      passes: 0,
    });
    /** Wer nicht legen kann, zieht einen Stein und passt. */
    const drawAndPass = (state: DominoState): DominoState => {
      const seat = state.turn;
      let next = state;
      if (gameModule.isLegal!(next, seat, { type: 'draw' })) next = gameModule.applyMove(next, seat, { type: 'draw' }).state;
      return gameModule.applyMove(next, seat, { type: 'pass' }).state;
    };

    it('passen reihum alle, geht die Runde weiter, solange im Vorrat Steine liegen', () => {
      let s = drawAndPass(drawAndPass(stuck()));
      expect(s.round).toBe(1);
      expect(s.lastRound).toBeNull();
      expect(s.boneyard).toHaveLength(1);
      // Der letzte Stein ist gezogen und passt nicht: Jetzt ist der Vorrat leer und die Runde gesperrt.
      s = drawAndPass(s);
      expect(s.lastRound).toMatchObject({ blocked: true });
    });

    it('vorher begonnene Partien (ohne die verborgene Option) enden wie bisher, wenn reihum alle passen', () => {
      const saved = resolveOptions(gameModule, { ...gameModule.savedOptions, variant: 'mexican', setSize: '6' });
      const s = drawAndPass(drawAndPass(stuck(saved)));
      expect(s.lastRound).toMatchObject({ blocked: true });
    });
  });

  it('Mexican Train: Bahnhof, eigene Züge, Öffnen bei Passen und Pasch-Zusatzzug', () => {
    const s0 = start({ variant: 'mexican', setSize: '9' }, 3, 'mex-seed');
    expect(s0.variant).toBe('mexican');
    expect(s0.setSize).toBe(9);
    expect(s0.engineValue).toBe(9);
    expect(s0.chain).toEqual([{ stone: id(9, 9), left: 9, right: 9 }]);
    expect(s0.playerTrains).toHaveLength(3);
    expect(s0.trainOpen).toEqual([false, false, false]);

    // Künstlicher Zustand: Bahnhof [6|6], Spieler 0 am Zug
    const mState: DominoState = {
      ...start({ variant: 'mexican', setSize: '6' }, 2, 'mex-2'),
      engineValue: 6,
      chain: [{ stone: id(6, 6), left: 6, right: 6 }],
      playerTrains: [[], []],
      mexicanTrain: [],
      trainOpen: [false, false],
      drewThisTurn: false,
      hands: [[id(6, 4), id(4, 4), id(4, 1)], [id(1, 2), id(2, 3)]],
      boneyard: [id(0, 1)],
      turn: 0,
    };

    // Spieler 0 kann an seinen eigenen Zug ('seat-0') oder den 'mexican'-Zug anlegen, aber nicht an 'seat-1' (geschlossen)
    const moves0 = gameModule.legalMoves(mState, 0);
    expect(moves0).toContainEqual({ type: 'play', stone: id(6, 4), end: 'seat-0' });
    expect(moves0).toContainEqual({ type: 'play', stone: id(6, 4), end: 'mexican' });
    expect(moves0).not.toContainEqual({ type: 'play', stone: id(6, 4), end: 'seat-1' });

    // Spieler 0 legt [6|4] auf seinen Zug 'seat-0' -> Ende ist nun 4, Spieler 1 ist dran
    const after1 = gameModule.applyMove(mState, 0, { type: 'play', stone: id(6, 4), end: 'seat-0' }).state;
    expect(after1.playerTrains![0]).toEqual([{ stone: id(6, 4), left: 6, right: 4 }]);
    expect(after1.turn).toBe(1);

    // Spieler 1 hat keine 6 (für seinen Zug oder Mexican Train) -> muss erst 1 Stein ziehen
    expect(gameModule.legalMoves(after1, 1)).toEqual([{ type: 'draw' }]);
    const afterDraw = gameModule.applyMove(after1, 1, { type: 'draw' }).state;
    expect(afterDraw.drewThisTurn).toBe(true);
    // Der gezogene Stein [0|1] passt auch nicht -> jetzt muss Spieler 1 passen und sein Zug wird öffentlich!
    expect(gameModule.legalMoves(afterDraw, 1)).toEqual([{ type: 'pass' }]);
    const afterPass = gameModule.applyMove(afterDraw, 1, { type: 'pass' }).state;
    expect(afterPass.trainOpen![1]).toBe(true);
    expect(afterPass.turn).toBe(0);

    // Spieler 0 legt Pasch [4|4] auf seinen Zug 'seat-0' -> bekommt sofort einen Zusatzzug!
    const afterDouble = gameModule.applyMove(afterPass, 0, { type: 'play', stone: id(4, 4), end: 'seat-0' }).state;
    expect(afterDouble.turn).toBe(0);
  });
});

describe('Bot', () => {
  it('nimmt Fünferpunkte mit', () => {
    const s = custom([[id(5, 0), id(1, 2), id(6, 4)], [id(3, 4), id(1, 1)]], { variant: 'fives' }, [{ stone: id(5, 5), left: 5, right: 5 }]);
    const move = computeBotMove(gameModule, { gameId: 'dominoes', botId: 'dominoes', level: 'medium', seat: 0, view: gameModule.playerView(s, 0), seed: 'x', timeBudgetMs: 100 });
    expect(move).toEqual({ type: 'play', stone: id(5, 0), end: 'left' });
  });

  it('der schwere Bot schlägt den leichten meistens', () => {
    let wins = 0;
    const games = 10;
    for (let g = 0; g < games; g++) {
      let s = start({ variant: g % 2 ? 'fives' : 'draw', target: '50' }, 2, `duell/${g}`);
      const strong = g % 2;
      for (let step = 0; !gameModule.result(s); step++) {
        const seat = s.turn;
        const level: BotLevel = seat === strong ? 'hard' : 'easy';
        const move = computeBotMove(gameModule, { gameId: 'dominoes', botId: 'dominoes', level, seat, view: gameModule.playerView(s, seat), seed: `${g}/${step}`, timeBudgetMs: 50 }) as DominoMove;
        s = gameModule.applyMove(s, seat, move).state;
      }
      const r = gameModule.result(s);
      if (r?.kind === 'win' && r.winners.includes(strong)) wins++;
    }
    expect(wins).toBeGreaterThanOrEqual(7);
  }, 60_000);
});

describe('Lern-Domino (#1139)', () => {
  const learn = (count = 8, extra: Options = {}) => start({ ...sampleLearnOptions('pair', count), ...extra });

  it('die Satztabelle ist vollständig und ausgewogen: A- und B-Hälften gleich oft', () => {
    for (const n of [7, 10, 13]) {
      const table = learnStoneTable(n);
      expect(table.length).toBe((n * (n + 1)) / 2);
      const faces = new Map<number, number>();
      for (const [a, b] of table) for (const h of [a, b]) faces.set(h, (faces.get(h) ?? 0) + 1);
      expect(faces.size).toBe(2 * n);
      // Jede Hälfte kommt (n + 1) / 2-mal vor; bei geraden Sätzen (10) höchstens um eine daneben.
      for (const [, c] of faces) expect(Math.abs(c - (n + 1) / 2)).toBeLessThanOrEqual(n % 2 ? 0 : 0.5);
    }
  });

  it('Stoff wird übernommen, Mexican Train und Fünfer werden zu Ziehen, zu kleiner Stoff gilt nicht', () => {
    const s = learn(8, { variant: 'mexican' });
    expect(s.learn?.pairs.length).toBe(7);
    expect(s.variant).toBe('draw');
    expect(s.display).toBe('learn');
    expect(learn(8, { variant: 'block' }).variant).toBe('block');
    expect(start(sampleLearnOptions('pair', 6)).learn).toBeUndefined();
    // Genug Paare für Doppel-9 und Doppel-12, sonst schrumpft der Satz.
    expect(learn(11, { setSize: '12' }).learn?.pairs.length).toBe(10);
    expect(learn(13, { setSize: '12' }).learn?.pairs.length).toBe(13);
    expect(learn(30, { setSize: '9' }).hands.flat().length + learn(30, { setSize: '9' }).boneyard.length).toBe(55);
  });

  it('angelegt wird nur, was zusammengehört: dasselbe Paar, andere Seite', () => {
    let s = learn(7);
    const opening = gameModule.legalMoves(s, s.turn)[0] as Extract<DominoMove, { type: 'play' }>;
    const [a, b] = learnStoneTable(7)[opening.stone]!;
    expect(a >> 1).toBe(b >> 1); // der Pasch eröffnet: A|B desselben Paares
    s = gameModule.applyMove(s, s.turn, opening).state;
    const end = s.chain[0]!.right;
    for (const seat of [0, 1]) {
      s = { ...s, turn: seat };
      for (const m of gameModule.legalMoves(s, seat)) {
        if (m.type !== 'play') continue;
        const halves = learnStoneTable(7)[m.stone]!;
        const touching = halves.filter((h) => fitsHalf(s, h, m.end === 'left' ? s.chain[0]!.left : s.chain.at(-1)!.right));
        expect(touching.length).toBeGreaterThan(0);
        expect(touching.every((h) => h >> 1 === end >> 1 || m.end === 'left')).toBe(true);
      }
    }
  });

  it('ein Anlegen setzt die passende Hälfte an das Ende und meldet das Paar an den Karteikasten', () => {
    const s0 = learn(7, { variant: 'block' });
    const table = learnStoneTable(7);
    // Kette: Pasch [A0|B0] liegt; Spieler 0 hält [B0|…], also an dessen A-Ende legen.
    const stone = table.findIndex(([x, y]) => (x === 1 && y >> 1 !== 0) || (y === 1 && x >> 1 !== 0));
    const chain = [{ stone: 0, left: 0, right: 1 }];
    const s = { ...s0, hands: [[stone, table.length - 1], [table.length - 2, table.length - 3]], chain, boneyard: [], turn: 0, opening: null, passes: 0, lacks: [[], []] } as DominoState;
    const play = gameModule.legalMoves(s, 0).find((m) => m.type === 'play' && m.end === 'left') as DominoMove;
    expect(play).toBeDefined();
    const next = gameModule.applyMove(s, 0, play).state;
    expect(next.chain[0]!.right).toBe(1);
    expect(learningReport(next, 0)).toEqual([{ row: s.learn!.pairs[0]!.row, sure: true }]);
    expect(learningReport(next, 1)).toEqual([]);
    expect(learnText(s.learn!, 0)).toBe(s.learn!.pairs[0]!.a);
  });

  it('in der Kette stoßen immer A und B desselben Paares aneinander', () => {
    for (const setSize of ['6', '9']) {
      let s = learn(10, { setSize, variant: 'block', target: '150' });
      for (let step = 0; !gameModule.result(s) && step < 3000; step++) {
        const seat = s.turn;
        const move = computeBotMove(gameModule, { gameId: 'dominoes', botId: 'dominoes', level: 'easy', seat, view: gameModule.playerView(s, seat), seed: `k/${step}`, timeBudgetMs: 20 }) as DominoMove;
        s = gameModule.applyMove(s, seat, move).state;
        for (let i = 0; i + 1 < s.chain.length; i++) expect(s.chain[i]!.right ^ 1).toBe(s.chain[i + 1]!.left);
        for (const c of s.chain) expect(c.stone).toBeGreaterThanOrEqual(0);
      }
    }
  }, 60_000);

  it('Bots spielen Partien zu Ende, in allen Stufen', () => {
    for (const level of ['easy', 'medium', 'hard'] as BotLevel[]) {
      let s = learn(10, { target: '50' });
      for (let step = 0; !gameModule.result(s) && step < 4000; step++) {
        const seat = s.turn;
        const move = computeBotMove(gameModule, { gameId: 'dominoes', botId: 'dominoes', level, seat, view: gameModule.playerView(s, seat), seed: `l/${level}/${step}`, timeBudgetMs: 50 }) as DominoMove;
        s = gameModule.applyMove(s, seat, move).state;
      }
      expect(gameModule.result(s)).not.toBeNull();
    }
  }, 60_000);
});

describe('Vertrag', () => {
  for (const check of gameContractChecks(gameModule, { randomGames: 12, extraOptionSets: [sampleLearnOptions('pair', 8), sampleLearnOptions('pair', 14, { variant: 'block', setSize: '9' }), sampleLearnOptions('pair', 40, { setSize: '12' })] })) test(check.name, check.run, 120_000);
});
