import { computeBotMove, type BotLevel } from '@brett-und-blatt/engine';
import { gameContractChecks } from '@brett-und-blatt/engine/testing';
import { describe, expect, it, test } from 'vitest';
import { gameModule, type TenStagesMove, type TenStagesState } from '../src';
import { JOKER_FIRST, SKIP_FIRST, cardName, penaltyOf } from '../src/cards';
import { LADDERS, randomLadder } from '../src/ladders';
import { analyzeStage, applyHit, checkStage, fits, hitEnds, stageLabel, type Requirement } from '../src/melds';
import { Rng } from '@brett-und-blatt/engine';
import { playerView, ranking } from '../src/rules';

/** id einer Zahlenkarte: Farbe 0–3, Wert 1–12, Satz 0 oder 1. */
const n = (color: number, value: number, copy = 0) => copy * 48 + color * 12 + value - 1;
const J = (i = 0) => JOKER_FIRST + i;
const S = (i = 0) => SKIP_FIRST + i;
const req = (kind: Requirement['kind'], size: number): Requirement => ({ kind, size });

describe('Karten', () => {
  it('kennt Namen und Strafpunkte', () => {
    expect(cardName(n(0, 7))).toBe('Rot 7');
    expect(cardName(n(3, 12, 1))).toBe('Blau 12');
    expect(cardName(J())).toBe('Joker');
    expect(cardName(S())).toBe('Aussetzen');
    expect([penaltyOf(n(1, 9)), penaltyOf(n(1, 10)), penaltyOf(S()), penaltyOf(J())]).toEqual([5, 10, 15, 25]);
  });
});

describe('Auslagen prüfen', () => {
  it('Sätze: gleiche Zahlen, Farbe egal, Joker ersetzen', () => {
    expect(fits(req('set', 3), [n(0, 7), n(1, 7), n(2, 7)])?.value).toBe(7);
    expect(fits(req('set', 3), [n(0, 7), n(1, 7), J()])?.value).toBe(7);
    expect(fits(req('set', 3), [n(0, 7), n(1, 8), J()])).toBeNull();
    expect(fits(req('set', 3), [n(0, 7), n(1, 7)])).toBeNull();
    expect(fits(req('set', 3), [n(0, 7), n(1, 7), n(2, 7), n(3, 7)])?.cards).toHaveLength(4);
  });

  it('jede Gruppe braucht eine echte Karte, Aussetzen nie', () => {
    expect(fits(req('set', 3), [J(0), J(1), J(2)])).toBeNull();
    expect(fits(req('set', 3), [n(0, 7), n(1, 7), S()])).toBeNull();
  });

  it('Folgen: Joker in Lücken, übrige oben, kein Umlauf', () => {
    const run = fits(req('run', 4), [n(0, 3), n(1, 4), J(), n(2, 6)])!;
    expect(run).toMatchObject({ low: 3, high: 6 });
    expect(run.cards).toEqual([n(0, 3), n(1, 4), J(), n(2, 6)]);
    const top = fits(req('run', 4), [n(0, 3), n(1, 4), J(0), J(1)])!;
    expect(top).toMatchObject({ low: 3, high: 6 });
    const capped = fits(req('run', 4), [n(0, 11), n(1, 12), J(0), J(1)])!;
    expect(capped).toMatchObject({ low: 9, high: 12 });
    expect(fits(req('run', 4), [n(0, 3), n(1, 3), n(2, 4), n(3, 5)])).toBeNull();
    expect(fits(req('run', 3), [n(0, 12), n(1, 1), n(2, 2)])).toBeNull();
    expect(fits(req('run', 4), [n(0, 1), n(1, 6), J(0), J(1)])).toBeNull();
  });

  it('Farben, Farbfolgen, gerade und ungerade', () => {
    expect(fits(req('color', 4), [n(2, 1), n(2, 5), n(2, 9), J()])?.color).toBe(2);
    expect(fits(req('color', 4), [n(2, 1), n(1, 5), n(2, 9), J()])).toBeNull();
    expect(fits(req('colorRun', 3), [n(1, 4), n(1, 5), n(1, 6)])).toMatchObject({ color: 1, low: 4 });
    expect(fits(req('colorRun', 3), [n(1, 4), n(2, 5), n(1, 6)])).toBeNull();
    expect(fits(req('even', 3), [n(0, 2), n(1, 8), J()])).not.toBeNull();
    expect(fits(req('even', 3), [n(0, 2), n(1, 7), J()])).toBeNull();
    expect(fits(req('odd', 3), [n(0, 1), n(1, 7), n(2, 11)])).not.toBeNull();
  });

  it('eine Stufe verlangt je Anforderung eine Gruppe ohne doppelte Karten', () => {
    const reqs = [req('set', 3), req('set', 3)];
    expect(checkStage(reqs, [[n(0, 2), n(1, 2), n(2, 2)], [n(0, 9), n(1, 9), J()]])).not.toBeNull();
    expect(checkStage(reqs, [[n(0, 2), n(1, 2), n(2, 2)]])).toBeNull();
    expect(checkStage(reqs, [[n(0, 2), n(1, 2), J()], [n(0, 9), n(1, 9), J()]])).toBeNull();
  });

  it('Bezeichnungen der Stufen', () => {
    expect(stageLabel(LADDERS.classic[0]!)).toBe('2 Drillinge');
    expect(stageLabel(LADDERS.classic[1]!)).toBe('Drilling + Viererfolge');
    expect(stageLabel(LADDERS.classic[7]!)).toBe('7 einer Farbe');
    expect(stageLabel(LADDERS.family[1]!)).toBe('Drilling + 2 Zwillinge');
  });
});

describe('Anlegen', () => {
  it('an Sätze, Farben und beide Enden einer Folge', () => {
    const set = fits(req('set', 3), [n(0, 7), n(1, 7), n(2, 7)])!;
    expect(hitEnds(set, n(3, 7))).toEqual([null]);
    expect(hitEnds(set, n(3, 8))).toEqual([]);
    expect(hitEnds(set, J())).toEqual([null]);
    const run = fits(req('run', 4), [n(0, 3), n(1, 4), n(2, 5), n(3, 6)])!;
    expect(hitEnds(run, n(0, 2))).toEqual(['low']);
    expect(hitEnds(run, n(0, 7))).toEqual(['high']);
    expect(hitEnds(run, n(0, 5))).toEqual([]);
    expect(hitEnds(run, J())).toEqual(['low', 'high']);
    expect(applyHit(run, n(0, 2), 'low')).toMatchObject({ low: 2, high: 6 });
    const full = fits(req('run', 12), Array.from({ length: 12 }, (_, i) => n(i % 4, i + 1)))!;
    expect(hitEnds(full, J())).toEqual([]);
    expect(hitEnds(set, S())).toEqual([]);
  });
});

describe('Suche nach der Stufe', () => {
  it('findet Auslagen mit Jokern', () => {
    const hand = [n(0, 3), n(1, 3), n(2, 3), n(0, 9), n(1, 9), J(), n(3, 1), S()];
    const a = analyzeStage(hand, LADDERS.classic[0]!);
    expect(a.missing).toBe(0);
    expect(checkStage(LADDERS.classic[0]!, a.groups!)).not.toBeNull();
  });

  it('zählt fehlende Karten', () => {
    expect(analyzeStage([n(0, 1), n(1, 2), n(2, 3)], [req('run', 7)]).missing).toBe(4);
    expect(analyzeStage([n(0, 1), n(1, 2), n(2, 3), J(0), J(1)], [req('run', 7)]).missing).toBe(2);
    // Jede Gruppe braucht eine echte Karte, Joker allein reichen nicht.
    expect(analyzeStage([n(0, 1), n(1, 1), n(2, 1), J(0), J(1), J(2)], [req('set', 3), req('set', 3)]).missing).toBe(1);
  });
});

/** Ein Spielstand mit gesetzten Händen (Platz 0 ist dran und hat noch nicht gezogen). */
function rigged(hands: number[][], options: Record<string, string> = {}, deck?: number[]): TenStagesState {
  const state = gameModule.setup(hands.length, options, 'gestellt');
  const used = new Set(hands.flat());
  const rest = Array.from({ length: 108 }, (_, i) => i).filter((id) => !used.has(id) && id < SKIP_FIRST);
  const discardTop = rest.pop()!;
  return {
    ...state,
    players: state.players.map((p, s) => ({ ...p, hand: [...hands[s]!], skip: false })),
    deck: deck ?? rest,
    discard: [discardTop],
    turn: 0,
    step: 'draw',
  };
}

const apply = (state: TenStagesState, seat: number, move: TenStagesMove) => gameModule.applyMove(state, seat, move).state;

describe('Ablauf einer Hand', () => {
  it('ausgelegt wird nur die ganze Stufe, angelegt erst danach', () => {
    const hand0 = [n(0, 3), n(1, 3), n(2, 3), n(0, 9), n(1, 9), n(2, 9), n(3, 5), n(3, 6), n(0, 12), n(1, 12)];
    const hand1 = [n(0, 1), n(1, 1), n(2, 1), n(3, 1), n(0, 2), n(1, 2), n(2, 2), n(3, 2), n(0, 4), n(1, 4)];
    let state = rigged([hand0, hand1], { ladder: 'classic' }, [n(3, 3)]);
    expect(gameModule.legalMoves(state, 0).map((m) => m.type)).toEqual(['draw', 'draw']);
    state = apply(state, 0, { type: 'draw', from: 'deck' });
    expect(gameModule.legalMoves(state, 0).some((m) => m.type === 'hit')).toBe(false);
    expect(gameModule.isLegal!(state, 0, { type: 'lay', groups: [[n(0, 3), n(1, 3), n(2, 3)]] })).toBe(false);
    state = apply(state, 0, { type: 'lay', groups: [[n(0, 3), n(1, 3), n(2, 3)], [n(0, 9), n(1, 9), n(2, 9)]] });
    expect(state.melds).toHaveLength(2);
    expect(state.players[0]!.laid).toBe(true);
    // Die gezogene Blau 3 passt an den Drilling 3.
    const hit = gameModule.legalMoves(state, 0).find((m) => m.type === 'hit');
    expect(hit).toEqual({ type: 'hit', meld: 0, card: n(3, 3) });
    state = apply(state, 0, hit!);
    expect(state.melds[0]!.cards).toHaveLength(4);
  });

  it('wer alle Karten los ist, beendet die Hand; Restkarten kosten Punkte, nur Ausleger steigen auf', () => {
    const hand0 = [n(0, 3), n(1, 3), n(2, 3), n(0, 9), n(1, 9), n(2, 9), n(3, 5)];
    const hand1 = [n(0, 1), n(1, 1), n(2, 11), J(), S()];
    let state = rigged([hand0, hand1], { ladder: 'classic' }, [n(3, 3)]);
    state = apply(state, 0, { type: 'draw', from: 'deck' });
    state = apply(state, 0, { type: 'lay', groups: [[n(0, 3), n(1, 3), n(2, 3)], [n(0, 9), n(1, 9), n(2, 9)]] });
    state = apply(state, 0, { type: 'hit', meld: 0, card: n(3, 3) });
    state = apply(state, 0, { type: 'discard', card: n(3, 5) });
    expect(state.phase).toBe('handEnd');
    expect(state.lastHand).toMatchObject({ out: 0, points: [0, 5 + 5 + 10 + 25 + 15], advanced: [true, false] });
    expect(state.players[0]!.cleared).toEqual([0]);
    expect(state.players[1]!.cleared).toEqual([]);
    state = apply(state, 0, { type: 'ready' });
    state = apply(state, 1, { type: 'ready' });
    expect(state.phase).toBe('play');
    expect(state.hand).toBe(2);
    expect(state.players.every((p) => p.hand.length === 10)).toBe(true);
    expect(state.dealer).toBe(0);
  });

  it('Aussetzen: nicht aufnehmbar, Ziel wählbar, Getroffener wird übersprungen', () => {
    const hand0 = [S(), n(0, 5), n(1, 6)];
    const hand1 = [n(0, 1), n(1, 1)];
    const hand2 = [n(0, 2), n(1, 2)];
    let state = rigged([hand0, hand1, hand2]);
    state = apply(state, 0, { type: 'draw', from: 'deck' });
    const skipMoves = gameModule.legalMoves(state, 0).filter((m) => m.type === 'discard' && m.card === S());
    expect(skipMoves).toEqual([
      { type: 'discard', card: S(), target: 1 },
      { type: 'discard', card: S(), target: 2 },
    ]);
    state = apply(state, 0, { type: 'discard', card: S(), target: 1 });
    expect(state.turn).toBe(2);
    expect(gameModule.legalMoves(state, 2)).toEqual([{ type: 'draw', from: 'deck' }]);
  });

  it('liegt ein Aussetzen als erste Ablagekarte, setzt der erste Spieler aus', () => {
    for (let s = 0; s < 400; s++) {
      const state = gameModule.setup(3, {}, `start${s}`);
      if (state.discard[0]! >= SKIP_FIRST) {
        expect(state.turn).toBe(1);
        return;
      }
    }
    throw new Error('kein Aussetzen als erste Ablagekarte gefunden');
  });

  it('Wahlstufe: erst wählen, dann ziehen; gewählt wird nur Offenes', () => {
    let state = gameModule.setup(2, { order: 'choose' }, 'wahl');
    const seat = state.turn;
    expect(gameModule.legalMoves(state, seat)).toHaveLength(10);
    state = apply(state, seat, { type: 'choose', stage: 7 });
    expect(state.step).toBe('draw');
    expect(state.players[seat]!.chosen).toBe(7);
  });

  it('Merkplatz: einmal je Hand ablegen und statt zu ziehen zurückholen', () => {
    let state = rigged([[n(0, 5), n(1, 6), n(2, 7)], [n(0, 1), n(1, 1)]], { saveSlot: 'on' });
    state = apply(state, 0, { type: 'draw', from: 'deck' });
    state = apply(state, 0, { type: 'save', card: n(0, 5) });
    expect(state.players[0]!.saved).toBe(n(0, 5));
    expect(state.turn).toBe(1);
    const view = playerView(state, 1);
    expect(view.players[0]!.saved).toBeNull();
    expect(view.players[0]!.hasSaved).toBe(true);
    state = apply(state, 1, { type: 'draw', from: 'deck' });
    state = apply(state, 1, { type: 'discard', card: n(0, 1) });
    expect(gameModule.legalMoves(state, 0)).toContainEqual({ type: 'draw', from: 'saved' });
    state = apply(state, 0, { type: 'draw', from: 'saved' });
    expect(state.players[0]!.hand).toContain(n(0, 5));
    expect(gameModule.legalMoves(state, 0).some((m) => m.type === 'save')).toBe(false);
  });

  it('zweimal leerer Stapel beendet die Hand ohne Gewinner', () => {
    let state = rigged([[n(0, 5), n(1, 6)], [n(0, 1), n(1, 1)]], {}, [n(3, 3)]);
    state = { ...state, reshuffled: true };
    state = apply(state, 0, { type: 'draw', from: 'deck' });
    state = apply(state, 0, { type: 'discard', card: n(0, 5) });
    expect(state.phase).toBe('handEnd');
    expect(state.lastHand?.out).toBeNull();
  });

  it('Rangfolge: mehr Stufen vor weniger Punkten, Gleichstand teilt', () => {
    const p = (cleared: number, score: number) => ({ cleared: Array.from({ length: cleared }, (_, i) => i), score });
    expect(ranking({ players: [p(3, 50), p(4, 90), p(4, 20), p(3, 50)] as never })).toEqual([[2], [1], [0, 3]]);
  });

  it('Zufallsleiter: zehn verschiedene Stufen', () => {
    const ladder = randomLadder(Rng.fromSeed('x'));
    expect(ladder).toHaveLength(10);
    expect(new Set(ladder.map((s) => stageLabel(s))).size).toBe(10);
  });
});

describe('Bot', () => {
  function botGame(levels: BotLevel[], seed: string, options: Record<string, string> = {}) {
    let state = gameModule.setup(levels.length, options, seed);
    for (let step = 0; !gameModule.result(state); step++) {
      if (step > 20_000) throw new Error('Partie endet nicht');
      const seat = gameModule.currentPlayers(state)[0] as number;
      const move = computeBotMove(gameModule, { gameId: 'ten-stages', botId: 'ten-stages', level: levels[seat]!, seat, view: gameModule.playerView(state, seat), seed: `${seed}/${step}`, timeBudgetMs: 50 }) as TenStagesMove;
      state = gameModule.applyMove(state, seat, move).state;
    }
    return state;
  }

  it('schwere Bots kommen in einer Partie zu zweit oben an', () => {
    const state = botGame(['hard', 'hard'], 'oben');
    expect(state.players.some((p) => p.cleared.length === 10)).toBe(true);
  });

  it('der schwere Bot schlägt meist den leichten', () => {
    let wins = 0;
    for (let g = 0; g < 6; g++) {
      const state = botGame(g % 2 ? ['hard', 'easy'] : ['easy', 'hard'], `stark${g}`, { ladder: 'short' });
      const hardSeat = g % 2 ? 0 : 1;
      if (gameModule.result(state)!.kind === 'win' && (gameModule.result(state) as { winners: number[] }).winners.includes(hardSeat)) wins++;
    }
    expect(wins).toBeGreaterThanOrEqual(4);
  });
});

describe('Vertrag für Spielmodule', () => {
  for (const check of gameContractChecks(gameModule, { randomGames: 12, maxMoves: 16_000, botMoveLimit: 600 })) test(check.name, check.run, 120_000);
});
