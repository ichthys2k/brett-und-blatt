import { computeBotMove, resolveOptions, type BotLevel, type Options } from '@brett-und-blatt/engine';
import { gameContractChecks, sampleLearnOptions } from '@brett-und-blatt/engine/testing';
import { describe, expect, it } from 'vitest';
import fragenText from '../../../../content/bibelquiz/fragen.txt';
import {
  PRIZES,
  STAGES,
  fallbackPrize,
  gameModule,
  ladderCatalog,
  levelOfStage,
  parseBiblePack,
  prizeBefore,
  setLadderCatalog,
  solutionOf,
  type LadderMove,
  type LadderState,
} from '../src';
import { bibleQuizFromText } from '@brett-und-blatt/engine';

const fragen = bibleQuizFromText(fragenText, 'bibelquiz/fragen');

setLadderCatalog(parseBiblePack(fragen));

const start = (options: Options = {}, seed = 'leiter') => gameModule.setup(1, resolveOptions(gameModule, options), seed);
const move = (state: LadderState, m: LadderMove) => gameModule.applyMove(state, 0, m).state;
const right = (state: LadderState) => move(state, { type: 'answer', option: state.question.correct });
const wrong = (state: LadderState) => move(state, { type: 'answer', option: (state.question.correct + 1) % 4 });

/** Beantwortet die ersten `n` Stufen richtig und steht dann vor Stufe n + 1. */
function climb(n: number, options: Options = {}): LadderState {
  let state = start(options);
  for (let i = 0; i < n; i++) state = move(right(state), { type: 'next' });
  return state;
}

describe('Schatzleiter – Fragen', () => {
  it('liest das Bibel-Paket mit Klassen 1–5 und genug Fragen je Klasse', () => {
    const katalog = ladderCatalog();
    expect(katalog.length).toBe(fragen.length);
    for (const level of [1, 2, 3, 4, 5]) expect(katalog.filter((q) => q.level === level).length).toBeGreaterThanOrEqual(4);
    for (const q of katalog) {
      expect(new Set(q.options).size).toBe(4);
      expect(q.prompt.length).toBeGreaterThan(0);
    }
  });

  it('plant 15 verschiedene Fragen passend zur Klasse der Stufe', () => {
    const state = start();
    expect(state.planned).toHaveLength(STAGES);
    expect(new Set([...state.planned, ...state.spares]).size).toBe(STAGES + 5);
    state.planned.forEach((id, index) => {
      expect(ladderCatalog().find((q) => q.id === id)?.level).toBe(levelOfStage(index + 1));
    });
  });

  it('weist kaputte Pakete zurück', () => {
    expect(() => parseBiblePack([])).toThrow(/ohne Fragen/);
    expect(() => parseBiblePack([{ ...fragen[0], options: ['a', 'a', 'b', 'c'] }])).toThrow(/doppelte Antworten/);
  });
});

describe('Schatzleiter – Regeln', () => {
  it('zahlt nach Stufen aus und fällt auf die Sicherheitsstufe', () => {
    expect(prizeBefore(1)).toBe(0);
    expect(prizeBefore(6)).toBe(500);
    expect(fallbackPrize('classic', 5)).toBe(0);
    expect(fallbackPrize('classic', 6)).toBe(500);
    expect(fallbackPrize('classic', 14)).toBe(16000);
    expect(fallbackPrize('risk', 14)).toBe(500);
  });

  it('wirft bei einer falschen Antwort auf die Sicherheitsstufe zurück', () => {
    const state = wrong(climb(7));
    expect(state.phase).toBe('reveal');
    expect(state.outcome).toBe('lost');
    expect(state.winnings).toBe(500);
    const over = move(state, { type: 'next' });
    expect(over.phase).toBe('over');
    expect(gameModule.result(over)).toEqual({ kind: 'win', winners: [0], reason: 'safe' });
    expect(gameModule.result(move(wrong(start()), { type: 'next' }))).toEqual({ kind: 'loss', reason: 'lost' });
  });

  it('sichert beim Aussteigen den erreichten Betrag', () => {
    const state = move(climb(8), { type: 'quit' });
    expect(state.phase).toBe('over');
    expect(state.winnings).toBe(PRIZES[7]);
    expect(gameModule.playerView(state, 0).question.correct).toBeGreaterThanOrEqual(0);
  });

  it('gewinnt die Million nach 15 richtigen Antworten', () => {
    const state = move(right(climb(14)), { type: 'next' });
    expect(state.outcome).toBe('won');
    expect(state.winnings).toBe(1_000_000);
    expect(gameModule.result(state)).toEqual({ kind: 'win', winners: [0] });
  });

  it('Halbe-Halbe nimmt genau zwei falsche Antworten weg, jeder Joker nur einmal', () => {
    const state = move(start(), { type: 'lifeline', lifeline: 'fifty' });
    expect(state.removed).toHaveLength(2);
    expect(state.removed).not.toContain(state.question.correct);
    expect(gameModule.legalMoves(state, 0).filter((m) => m.type === 'answer')).toHaveLength(2);
    expect(gameModule.isLegal!(state, 0, { type: 'lifeline', lifeline: 'fifty' })).toBe(false);
    expect(gameModule.isLegal!(state, 0, { type: 'answer', option: state.removed[0]! })).toBe(false);
  });

  it('Publikum und Ratgeber geben Rat zu den sichtbaren Antworten', () => {
    let state = move(start(), { type: 'lifeline', lifeline: 'fifty' });
    state = move(state, { type: 'lifeline', lifeline: 'audience' });
    state = move(state, { type: 'lifeline', lifeline: 'advisor' });
    expect(state.audience!.reduce((a, b) => a + b, 0)).toBe(100);
    for (const index of state.removed) expect(state.audience![index]).toBe(0);
    expect(state.removed).not.toContain(state.advice!.option);
    expect(state.lifelines).toEqual([]);
  });

  it('das Publikum liegt bei leichten Fragen fast immer richtig', () => {
    let hits = 0;
    for (let i = 0; i < 40; i++) {
      const state = move(start({}, `publikum-${i}`), { type: 'lifeline', lifeline: 'audience' });
      const top = state.audience!.indexOf(Math.max(...state.audience!));
      if (top === state.question.correct) hits++;
    }
    expect(hits).toBeGreaterThanOrEqual(38);
  });

  it('Frage tauschen gibt es nur in der Risiko-Variante, mit einer Sicherheitsstufe', () => {
    expect(gameModule.isLegal!(start(), 0, { type: 'lifeline', lifeline: 'swap' })).toBe(false);
    const risk = start({ variant: 'risk' });
    const swapped = move(risk, { type: 'lifeline', lifeline: 'swap' });
    expect(swapped.question.id).not.toBe(risk.question.id);
    expect(swapped.question.level).toBe(1);
    expect(swapped.spares[0]).toBe('');
    expect(wrong(climb(12, { variant: 'risk' })).winnings).toBe(500);
  });

  it('verrät die Lösung erst nach dem Einloggen', () => {
    const state = start();
    const view = gameModule.playerView(state, 0);
    expect(view.question.correct).toBe(-1);
    expect(view.question.info).toBe('');
    expect(view.planned).toHaveLength(1);
    expect(view.spares.every((id) => id === '?')).toBe(true);
    expect(solutionOf(view.question).correct).toBe(state.question.correct);
    expect(gameModule.playerView(right(state), 0).question.correct).toBe(state.question.correct);
  });

  it('steigt bei abgelaufener Bedenkzeit aus', () => {
    const state = climb(3);
    expect(gameModule.timeoutMove!(state, 0)).toEqual({ type: 'quit' });
  });
});

describe('Schatzleiter – Bot', () => {
  const play = (level: BotLevel, seed: string) => {
    let state = start({}, seed);
    for (let step = 0; !gameModule.result(state); step++) {
      const m = computeBotMove(gameModule, {
        gameId: 'treasure-ladder',
        botId: 'schatzsucherin',
        level,
        seat: 0,
        view: gameModule.playerView(state, 0),
        seed: `${seed}/${step}`,
        timeBudgetMs: 50,
      }) as LadderMove;
      expect(gameModule.isLegal!(state, 0, m)).toBe(true);
      state = move(state, m);
    }
    return state.winnings;
  };

  it('kommt auf „schwer“ im Mittel weiter als auf „leicht“', () => {
    const mean = (level: BotLevel) => Array.from({ length: 30 }, (_, i) => play(level, `bot-${i}`)).reduce((a, b) => a + b, 0) / 30;
    expect(mean('hard')).toBeGreaterThan(mean('easy'));
  });
});

for (const check of gameContractChecks(gameModule, { extraOptionSets: [sampleLearnOptions('choice', 24)] })) it(check.name, check.run);

describe('Eigener Lernstoff (#793)', () => {
  const own = sampleLearnOptions('choice', 24);

  it('baut aus dem Stoff 15 Stufen, nach Stufe geordnet, und verbirgt den Stoff in der Sicht', () => {
    const state = start(own);
    expect(state.own).toBe('Probestoff');
    expect(state.custom).toHaveLength(24);
    expect(state.planned.every((id) => id.startsWith('lern:'))).toBe(true);
    const levels = state.planned.map((id) => state.custom!.find((q) => q.id === id)!.level);
    expect(levels.slice(0, 3).every((l) => l === 1)).toBe(true);
    const view = gameModule.playerView(state, 0);
    expect(view.custom).toBeUndefined();
    const text = JSON.stringify(view);
    const others = state.custom!.filter((q) => q.id !== state.question.id);
    for (const q of others) expect(text).not.toContain(`"${q.prompt}"`);
    expect(view.question.correct).toBe(-1);
  });

  it('zu wenig Stoff fällt auf das Bibel-Paket zurück', () => {
    const state = start(sampleLearnOptions('choice', 10));
    expect(state.custom).toBeUndefined();
    expect(state.planned[0]).toMatch(/^bibel:/);
  });

  it('meldet jede Antwort für den Karteikasten', async () => {
    const { learningReport } = await import('../src/rules');
    let state = start(own);
    state = right(state);
    state = move(state, { type: 'next' });
    state = wrong(state);
    const report = learningReport(gameModule.playerView(state, 0));
    expect(report).toHaveLength(2);
    expect(report[0]).toEqual({ row: expect.stringMatching(/^n-/), sure: true });
    expect(report[1]!.sure).toBe(false);
  });
});
