import { LocalSession, computeBotMove, inlineBotRunner, optionsForLog, pairsPackFromText, resolveOptions, type BotLevel, type Options, type SeatId } from '@brett-und-blatt/engine';
import { gameContractChecks } from '@brett-und-blatt/engine/testing';
import { describe, expect, it, test } from 'vitest';
import { CALLER, PACKS, callOf, columnOf, drawnIds, faceOf, gameModule, missing, type BingoMove, type BingoState } from '../src';

function start(seats = 2, options: Options = {}, seed = 'test'): BingoState {
  return gameModule.setup(seats, resolveOptions(gameModule, options), seed);
}

const apply = (state: BingoState, seat: SeatId, move: BingoMove) => gameModule.applyMove(state, seat, move);

/** Legt fest, was als Nächstes gezogen wird, und zieht es. */
function drawIds(state: BingoState, ids: number[]): BingoState {
  const rest = state.order.slice(state.drawn).filter((id) => !ids.includes(id));
  let next: BingoState = { ...state, order: [...state.order.slice(0, state.drawn), ...ids, ...rest] };
  for (let i = 0; i < ids.length; i++) next = apply(next, CALLER, { type: 'draw' }).state;
  return next;
}

/** Zieht die Einträge der Felder `cells` von Platz `seat` und markiert sie dort. */
function fill(state: BingoState, seat: SeatId, cells: number[]): BingoState {
  const card = state.cards[seat]!;
  let next = drawIds(state, cells.map((i) => card[i]).filter((id): id is number => id !== null));
  for (const cell of cells) if (card[cell] !== null) next = apply(next, seat, { type: 'mark', cell }).state;
  return next;
}

describe('Karten und Ziehung', () => {
  it('Zahlenkarten: Spalten im richtigen Bereich, keine doppelten Zahlen, freies Mittelfeld', () => {
    const state = start(30);
    for (const card of state.cards) {
      expect(card).toHaveLength(25);
      expect(card[12]).toBeNull();
      const numbers = card.filter((n): n is number => n !== null);
      expect(new Set(numbers).size).toBe(24);
      card.forEach((n, i) => n !== null && expect(columnOf(n)).toBe(i % 5));
    }
    expect(new Set(state.cards.map((c) => c.join())).size).toBe(30);
  });

  it('zieht ohne Wiederholung; nach 75 Ziehungen ist alles gezogen', () => {
    let state = start(1);
    for (let i = 0; i < 75; i++) state = apply(state, CALLER, { type: 'draw' }).state;
    expect(new Set(drawnIds(state)).size).toBe(75);
    expect(gameModule.legalMoves(state, CALLER).some((m) => m.type === 'draw')).toBe(false);
  });

  it('nur die Spielleitung (Platz 1) zieht', () => {
    const state = start(3);
    expect(gameModule.legalMoves(state, 0)).toEqual([{ type: 'draw' }]);
    expect(gameModule.legalMoves(state, 1)).toEqual([]);
    expect(() => apply(state, 1, { type: 'draw' })).toThrow();
  });

  it('eine Spielleitung, die nur zieht, hat keine Karte und kann nicht gewinnen', () => {
    const state = start(3, { caller: 'leads' });
    expect(state.cards[0]).toEqual([]);
    expect(state.cards[1]).toHaveLength(25);
    // Allein muss sie mitspielen.
    expect(start(1, { caller: 'leads' }).cards[0]).toHaveLength(25);
  });

  it('Sicht verrät keine ungezogenen Einträge', () => {
    const state = drawIds(start(2), [5, 17]);
    const view = gameModule.playerView(state, 1);
    expect(view.order).toEqual([5, 17]);
    expect(gameModule.playerView(state, 'spectator').order).toEqual([5, 17]);
  });
});

describe('Markieren und Bingo', () => {
  it('markieren geht nur bei gezogenen Einträgen; am Zug ist nur, wer etwas zu tun hat', () => {
    let state = start(2);
    const card = state.cards[1]!;
    expect(gameModule.currentPlayers(state)).toEqual([0]);
    expect(() => apply(state, 1, { type: 'mark', cell: 0 })).toThrow();
    state = drawIds(state, [card[0]!]);
    expect(gameModule.currentPlayers(state)).toContain(1);
    expect(gameModule.legalMoves(state, 1)).toEqual([{ type: 'mark', cell: 0 }, { type: 'bingo' }]);
    const marked = apply(state, 1, { type: 'mark', cell: 0 });
    expect(marked.events).toEqual([{ type: 'marked', seat: 1, cell: 0 }]);
    state = marked.state;
    expect(gameModule.currentPlayers(state)).not.toContain(1);
  });

  it('eventView: Markierungen erfährt nur der jeweilige Spieler', () => {
    const event = { type: 'marked', seat: 1, cell: 4 };
    expect(gameModule.eventView!(event, 1)).toEqual(event);
    expect(gameModule.eventView!(event, 2)).toBeNull();
    expect(gameModule.eventView!(event, 'spectator')).toBeNull();
    const drawn = { type: 'drawn', id: 5, count: 1 };
    expect(gameModule.eventView!(drawn, 2)).toEqual(drawn);
  });

  it('erkennt jede Reihe: waagrecht, senkrecht und beide Diagonalen', () => {
    const lines = [
      [0, 1, 2, 3, 4],
      [10, 11, 12, 13, 14],
      [2, 7, 12, 17, 22],
      [0, 6, 12, 18, 24],
      [4, 8, 12, 16, 20],
    ];
    for (const line of lines) {
      const state = fill(start(2), 1, line);
      expect(missing(state, 1)).toBe(0);
      const after = apply(state, 1, { type: 'bingo' });
      expect(after.events[0]).toMatchObject({ type: 'bingo', valid: true, winners: [1] });
      expect(gameModule.result(after.state)).toEqual({ kind: 'win', winners: [1], reason: 'bingo' });
    }
  });

  it('zwei Reihen, vier Ecken und volle Karte', () => {
    let state = fill(start(2, { goal: 'twoLines' }), 1, [0, 1, 2, 3, 4]);
    // Die Diagonale durch das freie Mittelfeld braucht nur noch drei.
    expect(missing(state, 1)).toBe(3);
    state = fill(state, 1, [6, 18, 24]);
    expect(missing(state, 1)).toBe(0);

    state = fill(start(2, { goal: 'corners' }), 1, [0, 4, 20]);
    expect(missing(state, 1)).toBe(1);
    expect(missing(fill(state, 1, [24]), 1)).toBe(0);

    state = fill(start(2, { goal: 'full' }), 1, [0, 1, 2, 3, 4]);
    expect(missing(state, 1)).toBe(19);
  });

  it('falsches Bingo: aussetzen bis zur nächsten Ziehung', () => {
    let state = fill(start(2), 1, [0, 1]);
    state = drawIds(state, [state.cards[1]![2]!]);
    const called = apply(state, 1, { type: 'bingo' });
    expect(called.events[0]).toMatchObject({ type: 'bingo', valid: false, penalty: 'pause' });
    state = called.state;
    expect(gameModule.legalMoves(state, 1)).toEqual([{ type: 'mark', cell: 2 }]);
    state = drawIds(state, [state.cards[1]![3]!]);
    expect(gameModule.legalMoves(state, 1)).toContainEqual({ type: 'bingo' });
  });

  it('falsches Bingo: ausscheiden oder ohne Folgen', () => {
    let state = fill(start(3, { falseCall: 'out' }), 1, [0]);
    state = drawIds(state, [state.cards[1]![1]!]);
    state = apply(state, 1, { type: 'bingo' }).state;
    expect(state.out[1]).toBe(true);
    expect(gameModule.legalMoves(state, 1)).toEqual([]);

    state = start(2, { falseCall: 'none' });
    state = drawIds(state, [state.cards[1]![0]!]);
    state = apply(state, 1, { type: 'bingo' }).state;
    expect(gameModule.legalMoves(state, 1)).toContainEqual({ type: 'bingo' });
  });

  it('scheiden alle aus, gewinnt niemand', () => {
    let state = start(2, { falseCall: 'out', caller: 'leads' });
    state = drawIds(state, [state.cards[1]![0]!]);
    state = apply(state, 1, { type: 'bingo' }).state;
    expect(gameModule.result(state)).toEqual({ kind: 'loss', reason: 'out' });
  });

  it('wer zur selben Ziehung ebenfalls fertig ist, gewinnt mit – auch ohne Markierung', () => {
    let state = start(3);
    const row1 = state.cards[1]!.slice(0, 5) as number[];
    const row2 = state.cards[2]!.slice(5, 10) as number[];
    state = drawIds(state, [...row1, ...row2]);
    for (let cell = 0; cell < 5; cell++) state = apply(state, 1, { type: 'mark', cell }).state;
    const after = apply(state, 1, { type: 'bingo' });
    expect(gameModule.result(after.state)).toMatchObject({ kind: 'win', winners: [1, 2] });
  });

  it('nur markierte Felder zählen für den eigenen Ruf', () => {
    let state = start(2);
    state = drawIds(state, state.cards[1]!.slice(0, 5) as number[]);
    // Vier: Die Diagonale durch das freie Mittelfeld ist am nächsten dran.
    expect(missing(state, 1)).toBe(4);
    expect(missing(state, 1, 'drawn')).toBe(0);
    expect(apply(state, 1, { type: 'bingo' }).events[0]).toMatchObject({ valid: false });
  });

  it('automatisch markieren: Die Karte markiert sich bei jeder Ziehung selbst', () => {
    let state = start(2, { marking: 'auto' });
    state = drawIds(state, state.cards[1]!.slice(0, 4) as number[]);
    expect(state.marks[1]!.slice(0, 4)).toEqual([true, true, true, true]);
    expect(gameModule.currentPlayers(state)).toEqual([0]);
    state = drawIds(state, [state.cards[1]![4]!]);
    expect(gameModule.legalMoves(state, 1)).toEqual([{ type: 'bingo' }]);
  });
});

describe('Lern-Bingo', () => {
  const texts = import.meta.glob<string>('../../../../content/paare/*.txt', { eager: true, import: 'default' });
  const files = Object.fromEntries(Object.entries(texts).map(([path, text]) => [path, pairsPackFromText(text, path)]));
  const idOf = (path: string) => path.slice(path.lastIndexOf('/') + 1).replace('.txt', '');

  it('jede Datei in content/paare ist eingebunden und hat Lizenzangabe', () => {
    expect(Object.keys(files).map(idOf).sort()).toEqual(Object.keys(PACKS).sort());
    for (const [path, pack] of Object.entries(files)) {
      expect(pack.id).toBe(idOf(path));
      expect(pack.license).toBe('CC-BY-SA-4.0');
    }
  });

  it('die Kartenseiten jedes Pakets sind eindeutig und reichen für 5 × 5', () => {
    for (const pack of Object.values(PACKS)) {
      expect(new Set(pack.pairs.map((p) => p.a)).size, `${pack.id}: a-Seiten eindeutig`).toBe(pack.pairs.length);
      expect(new Set(pack.pairs.map((p) => p.b)).size, `${pack.id}: b-Seiten eindeutig`).toBe(pack.pairs.length);
      expect(pack.pairs.length, `${pack.id}: mindestens 24 Paare`).toBeGreaterThanOrEqual(24);
    }
  });

  it('Karten aus b-Seiten, Ansagen aus den passenden a-Seiten', () => {
    const state = start(4, { content: 'einmaleins', size: '3' });
    expect(state.size).toBe(3);
    expect(state.total).toBe(PACKS.einmaleins!.pairs.length);
    for (const card of state.cards) {
      expect(card).toHaveLength(9);
      expect(card[4]).toBeNull();
    }
    const id = state.cards[1]![0]!;
    expect(faceOf('einmaleins', id)).toBe(PACKS.einmaleins!.pairs[id]!.b);
    expect(callOf('einmaleins', id)).toBe(PACKS.einmaleins!.pairs[id]!.a);
    expect(callOf('zahlen', 7)).toBe('B 7');
    expect(callOf('zahlen', 75)).toBe('O 75');
  });

  it('4 × 4 hat kein freies Feld', () => {
    const state = start(2, { content: 'tiere', size: '4' });
    expect(state.cards[0]!.every((id) => id !== null)).toBe(true);
  });
});

describe('Bot', () => {
  const choose = (state: BingoState, seat: SeatId, level: BotLevel = 'hard') =>
    computeBotMove(gameModule, { gameId: 'bingo', botId: 'bingo', level, seat, view: gameModule.playerView(state, seat), seed: 's', timeBudgetMs: 10 }) as BingoMove;

  it('„schwer“ ruft Bingo bei der ersten gültigen Ziehung und nie falsch', () => {
    for (const level of ['easy', 'medium', 'hard'] as const) {
      let state = start(2);
      for (let step = 0; !gameModule.result(state); step++) {
        expect(step).toBeLessThan(500);
        for (const seat of gameModule.currentPlayers(state)) {
          if (gameModule.result(state)) break;
          if (typeof seat !== 'number') continue;
          const move = choose(state, seat, level);
          if (move.type === 'bingo') expect(missing(state, seat)).toBe(0);
          if (seat === 1 && move.type !== 'bingo') expect(missing(state, 1)).toBeGreaterThan(0);
          state = apply(state, seat, move).state;
        }
      }
      expect(gameModule.result(state)?.kind).toBe('win');
    }
  });

  it('als Spielleitung zieht der Bot mit Pause – nicht alle Zahlen auf einmal', async () => {
    let time = 0;
    const session = new LocalSession(
      gameModule,
      {
        gameId: 'bingo',
        seats: [
          { kind: 'bot', name: 'Ansager', level: 'hard' },
          { kind: 'human', name: 'Anna' },
        ],
        options: resolveOptions(gameModule, { caller: 'leads' }),
        seed: 'pause',
        time: { kind: 'none' },
      },
      { botRunner: inlineBotRunner([gameModule]), now: () => time },
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(session.state.drawn).toBe(0);
    const due = session.nextDeadline()!;
    expect(due).toBeGreaterThanOrEqual(6_000);
    time = due;
    session.tick();
    expect(session.state.drawn).toBe(1);
    session.dispose();
  });
});

for (const check of gameContractChecks(gameModule, { seatCounts: [1, 2, 30], randomGames: 30, maxMoves: 5_000, extraOptionSets: [{ scoring: 'shared', classGoal: '40' }, { ownWords: Array.from({ length: 12 }, (_, i) => `Wort${'abcdefghijkl'[i]}`).join('\n') }] })) test(check.name, check.run, 60_000);

describe('Eigenes Paket (#101)', () => {
  const pairs = Array.from({ length: 12 }, (_, i) => [`Aufgabe ${i}`, `L${i}`]);
  const pack = JSON.stringify({ n: 'Eigene', p: pairs });
  it('sagt `a` an und zeigt `b` auf der Karte', () => {
    const state = start(2, { pack, size: '3' });
    expect(state.content).toBe('eigen');
    expect(state.custom).toHaveLength(12);
    const id = state.order[0]!;
    expect(callOf(state.content, id, state.custom)).toBe(`Aufgabe ${id}`);
    expect(faceOf(state.content, id, state.custom)).toBe(`L${id}`);
  });
  it('wählt eine Kantenlänge, die das Paket füllen kann', () => {
    const state = start(2, { pack, size: '5' });
    expect(state.size).toBe(3);
    const big = JSON.stringify({ n: 'Groß', p: Array.from({ length: 18 }, (_, i) => [`F${i}`, `S${i}`]) });
    expect(start(2, { pack: big, size: '5' }).size).toBe(4);
    for (const card of state.cards) expect(card.filter((id) => id !== null).length).toBeLessThanOrEqual(12);
  });
  it('verwirft doppelte Lösungen', () => {
    const twice = JSON.stringify({ n: 'Doppelt', p: [...pairs, ['Noch eine', 'L0'], ['Und', 'L1']] });
    const state = start(2, { pack: twice });
    expect(state.custom).toHaveLength(12);
  });
});

/** Partie mit sechs Lösungen, gespielt mit dem Stand vor der Mindestgröße (Startwert „alt“). */
const LEGACY: { cards: (number | null)[][]; order: number[]; moves: [SeatId, BingoMove][]; result: unknown } = {
  cards: [[2, 0, 4, 5, null, 3, 1, null, null], [5, 0, 1, 3, null, 2, 4, null, null]],
  order: [1, 3, 0, 5, 4, 2],
  moves: [[0, { type: 'draw' }], [1, { type: 'mark', cell: 2 }], [0, { type: 'mark', cell: 6 }], [0, { type: 'bingo' }]],
  result: { kind: 'win', winners: [0], reason: 'bingo' },
};

describe('Mindestgröße eigener Pakete', () => {
  const packOf = (n: number) => JSON.stringify({ n: 'Klein', p: Array.from({ length: n }, (_, i) => [`Aufgabe ${i}`, `L${i}`]) });
  /** Jedes Feld außer der freien Mitte trägt einen Eintrag. */
  const filled = (state: BingoState) => state.cards.every((card) => card.every((id, i) => (state.size % 2 === 1 && i === (card.length - 1) / 2 ? id === null : typeof id === 'number')));

  it('unter 8 Lösungen gilt der gewählte Inhalt, ab 8 sind alle Felder belegt', () => {
    for (const n of [6, 7]) {
      expect(start(2, { pack: packOf(n) }).content).toBe('zahlen');
      expect(start(2, { pack: packOf(n), content: 'tiere' }).content).toBe('tiere');
    }
    for (let n = 8; n <= 18; n++)
      for (const size of ['3', '4', '5']) {
        const state = start(3, { pack: packOf(n), size });
        expect(state.content).toBe('eigen');
        expect(state.size).toBe(size !== '3' && n >= 16 ? 4 : 3);
        expect(filled(state), `${n} Lösungen, ${size}`).toBe(true);
      }
  });

  it('doppelte Lösungen zählen nur einmal', () => {
    const twice = JSON.stringify({ n: 'Doppelt', p: Array.from({ length: 10 }, (_, i) => [`Aufgabe ${i}`, `L${i % 7}`]) });
    expect(start(2, { pack: twice }).content).toBe('zahlen');
  });

  it('vorher begonnene Partien mit 6 Lösungen laufen mit ihren freien Feldern weiter', () => {
    const options = optionsForLog(gameModule, { content: 'zahlen', pack: packOf(6), size: '3', goal: 'line', marking: 'self', falseCall: 'pause', caller: 'plays' }, 5);
    expect(options.packMin).toBe('6');
    let state = gameModule.setup(2, options, 'alt');
    expect(state.content).toBe('eigen');
    // Als JSON verglichen, so wie der Stand gespeichert wird.
    expect(JSON.parse(JSON.stringify(state.cards))).toEqual(LEGACY.cards);
    expect(state.order).toEqual(LEGACY.order);
    for (const [seat, move] of LEGACY.moves) state = apply(state, seat, move).state;
    expect(gameModule.result(state)).toEqual(LEGACY.result);
  });
});

describe('Lernstand (#795)', () => {
  it('meldet gezogene Einträge der eigenen Karte: markiert Gut, übersehen Schwer', async () => {
    const { encodePairsOption } = await import('@brett-und-blatt/engine');
    const { learningReport } = await import('../src/rules');
    const pack = encodePairsOption({ name: 'Hauptstädte', rows: [{ a: 'Frankreich', b: 'Paris', id: 'n-000001' }, { a: 'Italien', b: 'Rom', id: 'n-000002' }, { a: 'Spanien', b: 'Madrid', id: 'n-000003' }, { a: 'Polen', b: 'Warschau', id: 'n-000004' }, { a: 'Ungarn', b: 'Budapest', id: 'n-000005' }, { a: 'Irland', b: 'Dublin', id: 'n-000006' }, { a: 'Schweden', b: 'Stockholm', id: 'n-000007' }, { a: 'Norwegen', b: 'Oslo', id: 'n-000008' }, { a: 'Finnland', b: 'Helsinki', id: 'n-000009' }] }, () => 0);
    let state = start(2, { pack, size: '3', autoMark: 'off' });
    expect(state.custom).toBeDefined();
    for (let i = 0; i < 9 && learningReport(state, 1).length === 0; i++) state = gameModule.applyMove(state, CALLER, { type: 'draw' }).state;
    const report = learningReport(gameModule.playerView(state, 1), 1);
    expect(report.length).toBeGreaterThan(0);
    expect(report.every((r) => /^n-0{5}\d$/.test(r.row) && r.sure === false)).toBe(true);
  });
});
