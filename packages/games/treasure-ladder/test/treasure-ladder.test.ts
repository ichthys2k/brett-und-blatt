import { bibleQuizFromText, compendiumCatalogFromTexts, computeBotMove, resolveOptions, type BotLevel, type Options } from '@brett-und-blatt/engine';
import { gameContractChecks, sampleLearnOptions } from '@brett-und-blatt/engine/testing';
import { describe, expect, it } from 'vitest';
import fragenText from '../../../../content/bibelquiz/fragen.txt';
import orteText from '../../../../content/kompendium/orte.txt';
import geschichteText from '../../../../content/kompendium/geschichte.txt';
import naturText from '../../../../content/kompendium/natur.txt';
import kunstText from '../../../../content/kompendium/kunst.txt';
import sportText from '../../../../content/kompendium/sport.txt';
import alltagText from '../../../../content/kompendium/alltag.txt';
import starTrekText from '../../../../content/kompendium/star-trek.txt';
import starWarsText from '../../../../content/kompendium/star-wars.txt';
import {
  PRIZES,
  STAGES,
  fallbackPrize,
  gameModule,
  ladderCatalog,
  levelOfStage,
  parseBiblePack,
  parseCompendiumPack,
  prizeBefore,
  setLadderCatalog,
  solutionOf,
  type LadderLevel,
  type LadderMove,
  type LadderState,
  learningReport,
} from '../src';

const fragen = bibleQuizFromText(fragenText, 'bibelquiz/fragen');
const kompendium = compendiumCatalogFromTexts([
  { path: 'kompendium/orte', text: orteText },
  { path: 'kompendium/geschichte', text: geschichteText },
  { path: 'kompendium/natur', text: naturText },
  { path: 'kompendium/kunst', text: kunstText },
  { path: 'kompendium/sport', text: sportText },
  { path: 'kompendium/alltag', text: alltagText },
]);
const starTrek = compendiumCatalogFromTexts([{ path: 'kompendium/star-trek', text: starTrekText }]);
const starWars = compendiumCatalogFromTexts([{ path: 'kompendium/star-wars', text: starWarsText }]);

setLadderCatalog([
  ...parseBiblePack(fragen),
  ...parseCompendiumPack(kompendium, 'kompendium'),
  ...parseCompendiumPack(starTrek, 'star-trek'),
  ...parseCompendiumPack(starWars, 'star-wars'),
]);

const start = (options: Options = {}, seed = 'leiter') => gameModule.setup(1, resolveOptions(gameModule, options), seed) as LadderState;
const move = (state: LadderState, m: LadderMove) => gameModule.applyMove(state, 0, m).state as LadderState;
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
    const katalog = ladderCatalog().filter((q) => q.pack === 'bibel');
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

  it('plant 15 gestufte Fragen für die Sonderkategorien Star Trek und Star Wars', () => {
    for (const pack of ['star-trek', 'star-wars'] as const) {
      const katalog = ladderCatalog().filter((q) => q.pack === pack);
      expect(katalog.length, pack).toBe(400);
      for (const level of [1, 2, 3, 4, 5]) expect(katalog.filter((q) => q.level === level).length, `${pack} Stufe ${level}`).toBe(80);
      const state = start({ pack }, `leiter-${pack}`);
      expect(state.planned).toHaveLength(STAGES);
      state.planned.forEach((id, index) => {
        const q = ladderCatalog().find((x) => x.id === id);
        expect(q?.pack, pack).toBe(pack);
        expect(q?.level, pack).toBe(levelOfStage(index + 1));
      });
    }
  });

  it('weist kaputte Pakete zurück', () => {
    expect(() => parseBiblePack([])).toThrow(/ohne Fragen/);
    expect(() => parseBiblePack([{ ...fragen[0], options: ['a', 'a', 'b', 'c'] }])).toThrow(/doppelte Antworten/);
  });

  it('parst Bilddateinamen aus dem Kompendium und zeigt sie in playerView ohne Lösung', () => {
    const original = ladderCatalog();
    try {
      const sample = parseCompendiumPack(
        Array.from({ length: STAGES }, (_, i) => ({
          id: 8000 + i,
          category: 'orte',
          level: (Math.floor(i / 3) + 1) as 1 | 2 | 3 | 4 | 5,
          question: `Was zeigt dieses Bild (${i})?`,
          options: ['Eiffelturm', 'Big Ben', 'Kolosseum', 'Taj Mahal'],
          info: 'Ein berühmtes Wahrzeichen.',
          image: i === 0 ? 'orte-eiffelturm.webp' : i === 1 ? '🗼✨' : `orte-bild-${i}.webp`,
        })),
      );
      expect(sample[0]!.image).toBe('orte-eiffelturm.webp');
      expect(sample[0]!.emojis).toBeUndefined();
      expect(sample[1]!.emojis).toBe('🗼✨');
      expect(sample[1]!.image).toBeUndefined();

      setLadderCatalog(sample.map((q) => ({ ...q, image: 'orte-eiffelturm.webp', emojis: undefined })));
      const state = start({ pack: 'kompendium' }, 'bild-leiter');
      const view = gameModule.playerView(state, 0);
      expect(view.question.image).toBe('orte-eiffelturm.webp');
      expect(view.question.correct).toBe(-1);
      expect(view.question.info).toBe('');
    } finally {
      setLadderCatalog(original);
    }
  });

  it('meldet beim Tippen Vergleichsaufgaben für eigene Tasten (#1392)', () => {
    const original = ladderCatalog();
    try {
      // Nur drei Vergleichszeichen möglich – der Katalog kommt hier ohne den Parser, der auf vier verschiedene Antworten besteht.
      setLadderCatalog(
        Array.from({ length: STAGES }, (_, i) => ({
          id: `zeichen-${i}`,
          pack: 'kompendium' as const,
          level: (Math.floor(i / 3) + 1) as LadderLevel,
          prompt: `Vergleiche: ${i} _ ${i + 1}`,
          options: ['<', '=', '>', '>'] as const,
          info: 'Kleiner als',
          category: 'Mathe',
        })),
      );
      const typed = gameModule.playerView(start({ pack: 'kompendium', antworten: 'tippen' }, 'zeichen-leiter'), 0);
      expect(typed.question.options).toEqual(['', '', '', '']);
      expect(typed.question.signs).toBe(true);
      // Ohne Tippen bleibt die Auswahl sichtbar; `signs` ist dann nicht gesetzt.
      expect(gameModule.playerView(start({ pack: 'kompendium' }, 'zeichen-leiter-2'), 0).question.signs).toBeUndefined();
    } finally {
      setLadderCatalog(original);
    }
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

describe('Paket „Allgemeinwissen“ und Klassenstufe (#1092)', () => {
  it('liest das Kompendium-Paket mit Stufen 1–5 und Klassenstufen 3–7; Bibel bleibt Standard', () => {
    const comp = ladderCatalog().filter((q) => q.pack === 'kompendium');
    expect(comp.length).toBe(kompendium.length);
    for (const q of comp) {
      expect(q.id).toMatch(/^kompendium:/);
      expect(q.grade).toBeGreaterThanOrEqual(3);
      expect(q.grade).toBeLessThanOrEqual(7);
      expect(Boolean(q.image && q.emojis)).toBe(false);
      expect(new Set(q.options).size).toBe(4);
    }
    expect(() => parseCompendiumPack([])).toThrow(/ohne Fragen/);
    expect(() => parseCompendiumPack([{ ...kompendium[0], options: ['a', 'a', 'b', 'c'] }])).toThrow(/doppelte Antworten/);

    const bibel = start({}, 'standard-bibel');
    expect(bibel.pack).toBe('bibel');
    expect(bibel.maxGrade).toBeNull();
    expect(bibel.planned.every((id) => id.startsWith('bibel:'))).toBe(true);

    const allgemein = start({ pack: 'kompendium' }, 'allgemein-alle');
    expect(allgemein.pack).toBe('kompendium');
    expect(allgemein.maxGrade).toBeNull();
    expect(allgemein.planned.every((id) => id.startsWith('kompendium:'))).toBe(true);
    allgemein.planned.forEach((id, index) => {
      expect(ladderCatalog().find((q) => q.id === id)?.level).toBe(levelOfStage(index + 1));
    });
  });

  it('filtert im Paket „Allgemeinwissen“ auf grade <= gewählt', () => {
    for (const grade of [3, 4, 5, 6, 7]) {
      const state = start({ pack: 'kompendium', klasse: String(grade) }, `komp-k${grade}`);
      expect(state.maxGrade).toBe(grade);
      expect(state.planned).toHaveLength(STAGES);
      for (const id of state.planned) {
        const raw = ladderCatalog().find((q) => q.id === id)!;
        expect(raw.pack).toBe('kompendium');
        expect(raw.grade, `Klasse ${grade}, Frage ${id}`).toBeLessThanOrEqual(grade);
      }
    }
  });

  it('füllt aus der nächsthöheren Klassenstufe auf, wenn weniger als 15 Fragen bis zur gewählten Klasse vorliegen', () => {
    const original = ladderCatalog();
    try {
      const bibel = original.filter((q) => q.pack === 'bibel');
      const comp = original.filter((q) => q.pack === 'kompendium');
      // Nur 5 Fragen aus Klasse 3 behalten, Rest ab Klasse 4.
      const k3 = comp.filter((q) => q.grade === 3).slice(0, 5);
      const rest = comp.filter((q) => (q.grade ?? 0) >= 4);
      setLadderCatalog([...bibel, ...k3, ...rest]);
      const state = start({ pack: 'kompendium', klasse: '3' }, 'komp-auffuellen');
      expect(state.planned).toHaveLength(STAGES);
      const grades = state.planned.map((id) => ladderCatalog().find((q) => q.id === id)!.grade!);
      expect(Math.max(...grades)).toBe(4);
    } finally {
      setLadderCatalog(original);
    }
  });

  it('bleibt für jede Kombination aus Klassenstufe und Variante spielbar', () => {
    for (const klasse of ['alle', '3', '4', '5', '6', '7'] as const) {
      for (const variant of ['classic', 'risk'] as const) {
        const state = climb(14, { pack: 'kompendium', klasse, variant });
        const won = move(right(state), { type: 'next' });
        expect(won.outcome).toBe('won');
        expect(won.winnings).toBe(1_000_000);
      }
    }
  });

  it('liefert bei gleichem Seed und gleicher Klassenstufe dieselbe Leiter', () => {
    const a = start({ pack: 'kompendium', klasse: '4', variant: 'risk' }, 'deterministisch');
    const b = start({ pack: 'kompendium', klasse: '4', variant: 'risk' }, 'deterministisch');
    expect(a.planned).toEqual(b.planned);
    expect(a.spares).toEqual(b.spares);
    expect(a.question).toEqual(b.question);
  });
});

for (const check of gameContractChecks(gameModule, {
  extraOptionSets: [{ pack: 'kompendium', klasse: '3' }, { pack: 'kompendium', variant: 'risk' }, sampleLearnOptions('choice', 24), { antworten: 'tippen' }, sampleLearnOptions('choice', 24, { antworten: 'tippen' })],
}))
  it(check.name, check.run);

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
    let state = start(own);
    state = right(state);
    state = move(state, { type: 'next' });
    state = wrong(state);
    const report = learningReport(gameModule.playerView(state, 0) as LadderState);
    expect(report).toHaveLength(2);
    expect(report[0]).toEqual({ row: expect.stringMatching(/^n-/), sure: true });
    expect(report[1]!.sure).toBe(false);
  });
});

describe('Hinweisstufen im eigenen Stoff (#1902)', () => {
  it('Antwortform und Hinweis wandern von der Auswahlfrage in die Frage der Leiter', async () => {
    const { ladderQuestionsFromLearn } = await import('../src/questions');
    const item = { id: 'x', kind: 'choice' as const, question: 'Wie groß ist a?', correct: '2', wrong: ['3', '4', '5'], form: 'als ganze Zahl', hint: 'Der Faktor a steht vor der Klammer.' };
    const [q] = ladderQuestionsFromLearn([item as never]);
    expect(q?.form).toBe('als ganze Zahl');
    expect(q?.hint).toBe('Der Faktor a steht vor der Klammer.');
  });
});
