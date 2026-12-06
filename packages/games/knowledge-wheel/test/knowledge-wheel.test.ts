import { computeBotMove, resolveOptions, type Options } from '@brett-und-blatt/engine';
import { gameContractChecks } from '@brett-und-blatt/engine/testing';
import { sampleLearnOptions } from '@brett-und-blatt/engine/testing';
import { describe, expect, it, test } from 'vitest';
import orteText from '../../../../content/kompendium/orte.txt';
import geschichteText from '../../../../content/kompendium/geschichte.txt';
import naturText from '../../../../content/kompendium/natur.txt';
import kunstText from '../../../../content/kompendium/kunst.txt';
import sportText from '../../../../content/kompendium/sport.txt';
import alltagText from '../../../../content/kompendium/alltag.txt';
import {
  BOARD,
  CATEGORIES,
  FIELD_COUNT,
  HUB,
  cornerField,
  gameModule,
  parseQuestionCatalog,
  questionCatalog,
  reachable,
  ringField,
  setQuestionCatalog,
  solutionOf,
  spokeField,
  type KnowledgeWheelMove,
  type KnowledgeWheelState,
} from '../src';
import { compendiumCatalogFromTexts } from '@brett-und-blatt/engine';

const fragen = compendiumCatalogFromTexts([
  { path: 'kompendium/orte', text: orteText },
  { path: 'kompendium/geschichte', text: geschichteText },
  { path: 'kompendium/natur', text: naturText },
  { path: 'kompendium/kunst', text: kunstText },
  { path: 'kompendium/sport', text: sportText },
  { path: 'kompendium/alltag', text: alltagText },
]);

// Im Betrieb lädt `prepare` den Katalog; hier setzen ihn die Tests selbst.
setQuestionCatalog(parseQuestionCatalog(fragen));

const start = (options: Options = {}, seats = 2, seed = 'test') => gameModule.setup(seats, resolveOptions(gameModule, options), seed);
const apply = (state: KnowledgeWheelState, move: KnowledgeWheelMove, actor = state.turn) => gameModule.applyMove(state, actor, move).state;
/** Stellt einen Platz direkt auf ein Feld und lässt ihn mit `die` ziehen. */
const at = (state: KnowledgeWheelState, field: number, die: number): KnowledgeWheelState => ({
  ...state,
  positions: state.positions.map((p, i) => (i === state.turn ? field : p)),
  phase: 'move',
  die,
});

describe('Katalog', () => {
  it('hat Fragen in allen sechs Kategorien, je vier verschiedene Antworten und eine Erklärung', () => {
    const katalog = questionCatalog();
    for (const category of CATEGORIES) expect(katalog.filter((q) => q.category === category.id).length).toBeGreaterThanOrEqual(20);
    for (const q of katalog) {
      expect(new Set(q.options).size).toBe(4);
      expect(q.info.length).toBeGreaterThan(10);
    }
    expect(new Set(katalog.map((q) => q.question)).size).toBe(katalog.length);
  });

  it('weist kaputte Daten mit klarer Meldung zurück', () => {
    expect(() => parseQuestionCatalog([])).toThrow(/keine Fragen/);
    expect(() => parseQuestionCatalog([{ ...fragen[0], options: ['a', 'a', 'b', 'c'] }])).toThrow(/doppelte Antwort/);
    expect(() => parseQuestionCatalog([fragen[0], fragen[0]])).toThrow(/doppelte Frage-ids|keine Fragen für/);
    expect(() => parseQuestionCatalog([{ ...fragen[0], category: 'quatsch' }])).toThrow(/Kategorie/);
    expect(() => parseQuestionCatalog([{ ...fragen[0], image: 123 }])).toThrow(/ungültiges Bild/);
  });

  it('reicht das Bild-Feld bis in die Spielersicht durch, ohne die Lösung zu verraten', () => {
    const original = questionCatalog();
    try {
      const sample = parseQuestionCatalog(
        CATEGORIES.map((c, i) => ({
          id: 9000 + i,
          category: c.id,
          difficulty: 1,
          question: `Welches Bauwerk zeigt das Bild ${i}?`,
          options: ['Eiffelturm', 'Big Ben', 'Kolosseum', 'Sagrada Família'],
          info: 'Ein berühmtes Wahrzeichen Europas.',
          image: `orte-bild-${i}.webp`,
        })),
      );
      expect(sample[0]!.image).toBe('orte-bild-0.webp');
      setQuestionCatalog(sample);
      let s = start({}, 2, 'bildfrage');
      s = apply(at(s, HUB, 1), { type: 'move', to: spokeField(0, 1) });
      expect(s.phase).toBe('question');
      const view = gameModule.playerView(s, 0);
      expect(view.question?.image).toBe(`orte-bild-${s.question!.category}.webp`);
      expect(view.question?.correct).toBe(-1);
    } finally {
      setQuestionCatalog(original);
    }
  });

  it('meldet beim Tippen Vergleichsaufgaben für eigene Tasten (#1392)', () => {
    const original = questionCatalog();
    try {
      // Nur drei Vergleichszeichen möglich – `setQuestionCatalog` prüft (anders als `parseQuestionCatalog`) keine Dubletten.
      const sample = CATEGORIES.map((c, i) => ({ id: 9100 + i, category: c.id, difficulty: 1 as const, question: `Vergleiche: ${i} _ ${i + 1}`, options: ['<', '=', '>', '>'] as const, info: 'Kleiner als' }));
      setQuestionCatalog(sample);
      let s = start({ antworten: 'tippen' }, 2, 'zeichenfrage');
      s = apply(at(s, HUB, 1), { type: 'move', to: spokeField(0, 1) });
      expect(s.phase).toBe('question');
      const view = gameModule.playerView(s, 0);
      expect(view.question?.options).toEqual(['', '', '', '']);
      expect(view.question?.signs).toBe(true);
    } finally {
      setQuestionCatalog(original);
    }
  });
});

describe('Rad', () => {
  it('hat 73 Felder, sechs Ecken mit je einer Kategorie und zwölf Nochmal-Felder', () => {
    expect(FIELD_COUNT).toBe(73);
    expect(BOARD).toHaveLength(73);
    const corners = BOARD.filter((f) => f.kind === 'corner');
    expect(corners.map((f) => f.category).sort()).toEqual([0, 1, 2, 3, 4, 5]);
    expect(BOARD.filter((f) => f.kind === 'again')).toHaveLength(12);
    expect(BOARD[HUB]!.neighbors).toHaveLength(6);
    for (const corner of corners) expect(corner.neighbors).toHaveLength(3);
  });

  it('jede Speiche zeigt die fünf anderen Kategorien', () => {
    for (let s = 0; s < 6; s++) {
      const cats = [1, 2, 3, 4, 5].map((k) => BOARD[spokeField(s, k)]!.category);
      expect(new Set(cats).size).toBe(5);
      expect(cats).not.toContain(s);
    }
  });

  it('zieht genau so weit, ohne umzukehren, und biegt an Nabe und Ecken ab', () => {
    // Von der Nabe aus mit 5: die äußersten Speichenfelder, mit 6: die Ecken.
    expect(reachable(HUB, 6)).toEqual([0, 1, 2, 3, 4, 5].map(cornerField).sort((a, b) => a - b));
    // Ein Schritt vom Speichenfeld 1 aus: Nabe oder Feld 2 – nicht zurück, wenn man schon unterwegs ist.
    expect(reachable(spokeField(0, 1), 1)).toEqual([HUB, spokeField(0, 2)].sort((a, b) => a - b));
    // Von der Ecke aus mit 2: zwei Ringfelder und das vierte Speichenfeld.
    expect(reachable(cornerField(0), 2)).toEqual([ringField(-2), ringField(2), spokeField(0, 4)].sort((a, b) => a - b));
    // Über die Nabe auf andere Speichen: vom Speichenfeld 2 mit 3 Schritten auf die ersten Felder der anderen Speichen.
    const across = reachable(spokeField(0, 2), 3);
    for (let s = 1; s < 6; s++) expect(across).toContain(spokeField(s, 1));
    expect(across).toContain(spokeField(0, 5));
  });
});

describe('Regeln', () => {
  it('würfeln, ziehen, Frage – richtig heißt nochmal, falsch der Nächste', () => {
    let s = start({}, 2, 'ablauf');
    s = apply(s, { type: 'roll' });
    expect(s.phase).toBe('move');
    expect(s.die).toBeGreaterThanOrEqual(1);
    // Auf ein normales Feld der Speiche 0 ziehen.
    s = apply(at(s, HUB, 1), { type: 'move', to: spokeField(0, 1) });
    expect(s.phase).toBe('question');
    expect(s.question!.category).toBe(BOARD[spokeField(0, 1)]!.category);
    const right = apply(s, { type: 'answer', option: s.question!.correct });
    expect(right.turn).toBe(0);
    expect(right.phase).toBe('roll');
    expect(right.last?.right).toBe(true);
    const wrong = apply(s, { type: 'answer', option: (s.question!.correct + 1) % 4 });
    expect(wrong.turn).toBe(1);
    expect(wrong.last?.right).toBe(false);
  });

  it('richtig auf einer Ecke bringt das Stück, aber jedes nur einmal', () => {
    let s = start({}, 2, 'ecke');
    s = apply(at(s, spokeField(2, 5), 1), { type: 'move', to: cornerField(2) });
    expect(s.question!.category).toBe(2);
    s = apply(s, { type: 'answer', option: s.question!.correct });
    expect(s.wedges[0]).toEqual([2]);
    expect(s.last?.wedge).toBe(2);
    s = apply(at(s, ringField(13), 1), { type: 'move', to: cornerField(2) });
    s = apply(s, { type: 'answer', option: s.question!.correct });
    expect(s.wedges[0]).toEqual([2]);
    expect(s.last?.wedge).toBeNull();
  });

  it('Nochmal-Felder stellen keine Frage', () => {
    const again = BOARD.find((f) => f.kind === 'again')!;
    const from = again.neighbors[0]!;
    const s = apply(at(start({}, 2, 'nochmal'), from, 1), { type: 'move', to: again.id });
    expect(s.phase).toBe('roll');
    expect(s.turn).toBe(0);
    expect(s.question).toBeNull();
  });

  it('in der Nabe ohne alle Stücke wählt man die Kategorie selbst', () => {
    let s = apply(at(start({}, 2, 'nabe'), spokeField(3, 1), 1), { type: 'move', to: HUB });
    expect(s.phase).toBe('pick');
    s = apply(s, { type: 'pick', category: 4 });
    expect(s.question!.category).toBe(4);
  });

  it('Schlussfrage: die anderen stimmen ab, richtig gewinnt, falsch geht es weiter', () => {
    let s = start({ wedges: '3' }, 3, 'finale');
    s = { ...s, wedges: [[0, 1, 2], [], []] };
    s = apply(at(s, spokeField(1, 1), 1), { type: 'move', to: HUB });
    expect(s.phase).toBe('vote');
    expect(gameModule.currentPlayers(s)).toEqual([1, 2]);
    s = apply(s, { type: 'vote', category: 5 }, 1);
    s = apply(s, { type: 'vote', category: 5 }, 2);
    expect(s.phase).toBe('question');
    expect(s.question).toMatchObject({ category: 5, finale: true });
    const won = apply(s, { type: 'answer', option: s.question!.correct });
    expect(gameModule.result(won)).toEqual({ kind: 'win', winners: [0] });
    const missed = apply(s, { type: 'answer', option: (s.question!.correct + 1) % 4 });
    expect(gameModule.result(missed)).toBeNull();
    expect(missed.turn).toBe(1);
    expect(missed.positions[0]).toBe(HUB);
  });

  it('ohne Schlussfrage genügt es, die Nabe mit allen Stücken zu erreichen', () => {
    let s = start({ wedges: '3', finale: 'off' }, 2, 'ohne');
    s = { ...s, wedges: [[0, 1, 2], []] };
    s = apply(at(s, spokeField(1, 1), 1), { type: 'move', to: HUB });
    expect(gameModule.result(s)).toEqual({ kind: 'win', winners: [0] });
  });

  it('nach dem Rundenlimit gewinnt, wer die meisten Stücke hat', () => {
    let s = start({ rounds: '15' }, 2, 'limit');
    s = { ...s, round: 15, turn: 1, wedges: [[0], [1, 2]] };
    s = apply(at(s, HUB, 1), { type: 'move', to: spokeField(0, 1) });
    s = apply(s, { type: 'answer', option: -1 });
    expect(gameModule.result(s)).toEqual({ kind: 'win', winners: [1], reason: 'Rundenlimit erreicht' });
  });

  it('stellt keine Frage doppelt, solange es noch neue gibt', () => {
    let s = start({}, 1, 'neu');
    const seen = new Set<number>();
    for (let i = 0; i < 20; i++) {
      s = apply({ ...at(s, spokeField(5, 1), 1), phase: 'move' }, { type: 'move', to: HUB });
      s = apply(s, { type: 'pick', category: 3 });
      expect(seen.has(s.question!.id)).toBe(false);
      seen.add(s.question!.id);
      s = apply(s, { type: 'answer', option: s.question!.correct });
    }
  });

  it('die Sicht verbirgt die Lösung, der Bot kennt sie aus dem Katalog', () => {
    const s = apply(at(start({}, 2, 'sicht'), HUB, 1), { type: 'move', to: spokeField(0, 1) });
    const view = gameModule.playerView(s, 1);
    expect(view.question!.correct).toBe(-1);
    expect(solutionOf(view.question!)).toBe(s.question!.correct);
  });
});

describe('Bot', () => {
  it('der schwere Bot gewinnt meist gegen den leichten', () => {
    let hardWins = 0;
    for (let g = 0; g < 12; g++) {
      let state = start({ wedges: '3' }, 2, `bot${g}`);
      for (let step = 0; !gameModule.result(state); step++) {
        expect(step).toBeLessThan(3000);
        const actor = gameModule.currentPlayers(state)[0] as number;
        const move = computeBotMove(gameModule, {
          gameId: 'knowledge-wheel',
          botId: 'knowledge-wheel',
          level: actor === 0 ? 'hard' : 'easy',
          seat: actor,
          view: gameModule.playerView(state, actor),
          seed: `bot${g}/${step}`,
          timeBudgetMs: 10,
        }) as KnowledgeWheelMove;
        state = gameModule.applyMove(state, actor, move).state;
      }
      const result = gameModule.result(state);
      if (result?.kind === 'win' && result.winners.length === 1 && result.winners[0] === 0) hardWins++;
    }
    expect(hardWins).toBeGreaterThanOrEqual(8);
  });
});

describe('Klassenstufe (#1092)', () => {
  const drawInCategory = (state: KnowledgeWheelState, category: number) => {
    const atHub = apply({ ...at(state, spokeField(5, 1), 1), phase: 'move' }, { type: 'move', to: HUB });
    return apply(atHub, { type: 'pick', category });
  };

  it('übernimmt die Klassenstufe aus dem Kompendium und filtert streng auf grade <= gewählt', () => {
    for (const q of questionCatalog()) {
      expect(q.grade).toBeGreaterThanOrEqual(3);
      expect(q.grade).toBeLessThanOrEqual(7);
    }
    for (const grade of [3, 4, 5, 6, 7]) {
      let s = start({ klasse: String(grade) }, 1, `klasse-${grade}`);
      expect(s.maxGrade).toBe(grade);
      for (let c = 0; c < CATEGORIES.length; c++) {
        s = drawInCategory(s, c);
        const raw = questionCatalog().find((q) => q.id === s.question!.id)!;
        expect(raw.grade, `Kategorie ${CATEGORIES[c]!.id}, Klasse ${grade}`).toBeLessThanOrEqual(grade);
        s = apply(s, { type: 'answer', option: s.question!.correct });
      }
    }
  });

  it('füllt aus der nächsthöheren Klassenstufe auf, wenn eine Kategorie keine Frage bis zur gewählten Klasse hat', () => {
    const original = questionCatalog();
    try {
      const reduced = original.filter((q) => !(q.category === 'geschichte' && (q.grade ?? 0) <= 3));
      setQuestionCatalog(reduced);
      let s = start({ klasse: '3' }, 1, 'auffuellen');
      s = drawInCategory(s, 1); // geschichte
      const raw = reduced.find((q) => q.id === s.question!.id)!;
      expect(raw.category).toBe('geschichte');
      expect(raw.grade).toBe(4);
    } finally {
      setQuestionCatalog(original);
    }
  });

  it('bleibt für jede Kombination aus Klassenstufe und Schwierigkeit spielbar', () => {
    const grades = ['alle', '3', '4', '5', '6', '7'] as const;
    const difficulties = ['mixed', 'easy', 'hard', 'rising'] as const;
    for (const klasse of grades) {
      for (const difficulty of difficulties) {
        let s = start({ klasse, difficulty }, 1, `kombi-${klasse}-${difficulty}`);
        for (let c = 0; c < CATEGORIES.length; c++) {
          s = drawInCategory(s, c);
          expect(s.question).not.toBeNull();
          expect(s.question!.options).toHaveLength(4);
          s = apply(s, { type: 'answer', option: s.question!.correct });
        }
      }
    }
  });

  it('zieht bei gleichem Seed und gleicher Klassenstufe dieselben Fragen', () => {
    const run = () => {
      let s = start({ klasse: '4', difficulty: 'mixed' }, 1, 'seed-gleich');
      const ids: number[] = [];
      for (let i = 0; i < 6; i++) {
        s = drawInCategory(s, i);
        ids.push(s.question!.id);
        s = apply(s, { type: 'answer', option: s.question!.correct });
      }
      return ids;
    };
    expect(run()).toEqual(run());
  });

  it('Bots spielen auch mit Klassenfilter (Klasse 3) plausibel', () => {
    let hardWins = 0;
    for (let g = 0; g < 10; g++) {
      let state = start({ wedges: '3', klasse: '3' }, 2, `bot-k3-${g}`);
      for (let step = 0; !gameModule.result(state); step++) {
        expect(step).toBeLessThan(3000);
        const actor = gameModule.currentPlayers(state)[0] as number;
        const move = computeBotMove(gameModule, {
          gameId: 'knowledge-wheel',
          botId: 'knowledge-wheel',
          level: actor === 0 ? 'hard' : 'easy',
          seat: actor,
          view: gameModule.playerView(state, actor),
          seed: `bot-k3-${g}/${step}`,
          timeBudgetMs: 10,
        }) as KnowledgeWheelMove;
        state = gameModule.applyMove(state, actor, move).state;
      }
      const res = gameModule.result(state);
      if (res?.kind === 'win' && res.winners.length === 1 && res.winners[0] === 0) hardWins++;
    }
    expect(hardWins).toBeGreaterThanOrEqual(6);
  });
});

describe('Vertrag für Spielmodule', () => {
  for (const check of gameContractChecks(gameModule, { seatCounts: [1, 2, 6], extraOptionSets: [{ klasse: '3' }, sampleLearnOptions('choice', 24), { antworten: 'tippen' }, sampleLearnOptions('choice', 24, { antworten: 'tippen' })] })) test(check.name, check.run);
});

describe('Eigener Lernstoff (#793)', () => {
  it('bildet die sechs Kategorien aus dem Stoff und verbirgt die Fragen in der Sicht', async () => {
    const { wheelPoolFromLearn } = await import('../src/rules');
    const state = gameModule.setup(2, resolveOptions(gameModule, sampleLearnOptions('choice', 24)), 'eigen');
    expect(state.ownCategories).toEqual(['Thema 0', 'Thema 1', 'Thema 2', 'Thema 3', 'Thema 4', 'Thema 5']);
    expect(state.custom).toHaveLength(24);
    expect(gameModule.playerView(state, 0).custom).toBeUndefined();
    // Ohne sechs Kategorien wird reihum verteilt.
    const pool = wheelPoolFromLearn(Array.from({ length: 12 }, (_, i) => ({ kind: 'choice' as const, id: `x${i}`, question: `F${i}?`, correct: `R${i}`, wrong: ['a', 'b', 'c'] })), 'Stoff');
    expect(pool!.labels).toEqual(['Stoff 1', 'Stoff 2', 'Stoff 3', 'Stoff 4', 'Stoff 5', 'Stoff 6']);
  });
});
