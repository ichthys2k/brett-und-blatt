/*
 * Frageformen in allen Quizspielen (#2216, Etappe 1): Eine Frage mit Zeichnung, Bilddatei oder Emoji muss in jedem Spiel
 * das Einrichten und die Sicht überstehen – sonst ist sie dort unlösbar.
 */
import { describe, expect, it } from 'vitest';
import {
  ANSWER_TOOLS,
  withQuiz,
  LEARN_KINDS,
  Rng,
  TYPED_MAX,
  answerToolResult,
  mathToPlain,
  parseAnswerTool,
  contentPackCollection,
  deriveItems,
  encodeLearnOption,
  learnItemsOf,
  readContentPack,
  signImageLines,
  stemFromChoice,
  type ChoiceItem,
  type GameModule,
  type LearnItem,
  type Options,
} from '../packages/engine/src';
import { gameModule as bible } from '../packages/games/bible-quiz/src';
import { gameModule as button } from '../packages/games/button-quiz/src';
import { gameModule as duck } from '../packages/games/duck-rally/src';
import { gameModule as einer } from '../packages/games/einer-gegen-alle/src';
import { gameModule as wheel } from '../packages/games/knowledge-wheel/src';
import { gameModule as ticTacToe } from '../packages/games/tic-tac-toe/src';
import { wheelPoolFromLearn } from '../packages/games/knowledge-wheel/src/rules';
import { gameModule as relay } from '../packages/games/team-relay/src';
import { gameModule as tower } from '../packages/games/tower-climb/src';
import { gameModule as ladder } from '../packages/games/treasure-ladder/src';
import { ladderQuestionsFromLearn } from '../packages/games/treasure-ladder/src/questions';
import { riddlesFromLearnItems } from '../packages/worlds/gipfelhuepfer/src/riddles';

const IMAGES = ['figur:uhr(3; 45)', 'instrument-cello.webp', '🐘🌈'];

const items = (image: string): ChoiceItem[] =>
  Array.from({ length: 30 }, (_, i) => ({ kind: 'choice', id: `bild-${i}`, question: `Frage ${i}?`, correct: `Richtig ${i}`, wrong: [`A ${i}`, `B ${i}`, `C ${i}`], image }));

const lern = (image: string): Options => ({ lern: encodeLearnOption({ name: 'Bilder', kind: 'choice', items: items(image) }) });

/** Alle Werte eines Feldes irgendwo in der Sicht. */
function collect(value: unknown, key: string, out: unknown[] = []): unknown[] {
  if (Array.isArray(value)) for (const v of value) collect(v, key, out);
  else if (value && typeof value === 'object')
    for (const [k, v] of Object.entries(value)) {
      if (k === key) out.push(v);
      collect(v, key, out);
    }
  return out;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const games: [string, GameModule<any, any, any>, number][] = [
  ['button-quiz', button, 2],
  ['einer-gegen-alle', einer, 3],
  ['team-relay', relay, 3],
  ['duck-rally', duck, 1],
];

describe('Bilder überstehen Einrichten und Sicht', () => {
  for (const image of IMAGES) {
    for (const [name, game, seats] of games) {
      it(`${name}: ${image}`, () => {
        const view = game.playerView(game.setup(seats, lern(image), 'bild'), 0);
        expect(collect(view, 'image')).toContain(image);
      });
    }

    it(`bible-quiz: ${image}`, () => {
      const view = bible.playerView(bible.setup(1, lern(image), 'bild'), 0) as { currentQuestion: { image?: string; emojis: string } };
      const q = view.currentQuestion;
      expect(q.image ?? q.emojis).toBe(image);
    });

    it(`tower-climb: ${image}`, () => {
      let state = tower.setup(1, lern(image), 'bild');
      const pick = tower.legalMoves(state, 0).find((m) => m.type === 'pick')!;
      state = tower.applyMove(state, 0, pick).state;
      expect(tower.playerView(state, 0).climbers[0]!.question?.image).toBe(image);
    });

    it(`treasure-ladder, knowledge-wheel, Gipfelhüpfer: ${image}`, () => {
      const ladder = ladderQuestionsFromLearn(items(image))[0]!;
      expect(ladder.image ?? ladder.emojis).toBe(image);
      expect(wheelPoolFromLearn(items(image), 'Bilder')!.questions[0]!.image).toBe(image);
      expect(riddlesFromLearnItems(items(image))[0]!.image).toBe(image);
    });
  }

  it('der Fragenkopf behält Bild und Werkzeug; Textflächen nennen das Bild', () => {
    const [item] = items('figur:uhr(3; 45)');
    expect(stemFromChoice(item!)).toMatchObject({ id: 'bild-0', question: 'Frage 0?', image: 'figur:uhr(3; 45)' });
    expect(signImageLines('🐘')).toEqual(['🐘']);
    expect(signImageLines('figur:uhr(3; 45)')[0]).toContain('Bild');
    expect(signImageLines(undefined)).toEqual([]);
  });
});

// ---------------------------------------------------------------- Etappe 2: tippen und Antwort-Werkzeuge in allen Quizspielen

const CONTENT = Object.entries(import.meta.glob<string>('../content/**/*.txt', { eager: true, import: 'default' }));

/** Merkmale einer Frage, die jedes Spiel können muss: Lernart, Antwort-Werkzeug, Figurenfamilie. */
function featuresOf(origin: LearnItem['kind'], item: ChoiceItem): string[] {
  const stem = stemFromChoice(item);
  const tool = stem.tool ? /^([a-zäöü]+)\s*\(/i.exec(stem.tool)?.[1] : undefined;
  const figure = stem.image ? /^figur:([a-z]+)/i.exec(stem.image)?.[1] : undefined;
  return [`Lernart ${origin}`, ...(tool ? [`Werkzeug ${tool}`] : []), ...(figure ? [`Figur ${figure}`] : [])];
}

const OWN_CALLS: Record<string, string> = { betrag: 'betrag(-1; 1; 2)' };

/** Je Merkmal ein Vertreter aus den mitgelieferten Inhalten (mit möglichst drei Falschantworten). */
function samples(): Map<string, ChoiceItem> {
  const found = new Map<string, ChoiceItem>();
  for (const [path, source] of CONTENT) {
    let originals: LearnItem[];
    try {
      originals = learnItemsOf(contentPackCollection(readContentPack(source, path)));
    } catch {
      continue; // Kataloge ohne Lerneinträge (Bibelfragen, Quartett …) prüft `inhalte-anki`.
    }
    const byId = new Map(originals.map((o) => [o.id, o]));
    for (const item of deriveItems(originals, 'choice', Rng.fromSeed('frageformen'))) {
      const origin = byId.get(item.id) ?? originals.find((o) => item.id.startsWith(`${o.id}#`));
      // Eine getippte Antwort hat höchstens 40 Zeichen; längere Lösungen wählt man.
      if (!origin || mathToPlain(item.correct).length > TYPED_MAX) continue;
      for (const feature of featuresOf(origin.kind, item)) {
        const old = found.get(feature);
        if (!old || (old.wrong.length < 3 && item.wrong.length >= 3)) found.set(feature, item);
      }
    }
  }
  // Werkzeuge, die noch in keinem mitgelieferten Paket vorkommen, mit einer eigenen Probe.
  for (const [tool, call] of Object.entries(OWN_CALLS)) {
    if (!found.has(`Werkzeug ${tool}`)) found.set(`Werkzeug ${tool}`, { kind: 'choice', id: tool, question: `Aufgabe ${tool}?`, correct: answerToolResult(parseAnswerTool(call)!), wrong: ['1', '2', '3'], tool: call });
  }
  return found;
}

/** Was in den Inhalten (noch) keine Auswahlfrage ergibt, mit Grund. Alles andere muss vorkommen. */
const NO_SAMPLE: Record<string, string> = {
  'Lernart poll': 'Umfragen haben keine richtige Antwort.',
  'Lernart profile': 'Steckbriefe werden zu Schätzfragen, nicht zu Auswahlfragen.',
};

/** Schatzleiter und Wissensrad brauchen auch beim Tippen drei Falschantworten (Leiter mit vier Antworten, Joker). */
const NEEDS_FOUR = new Set(['treasure-ladder', 'knowledge-wheel']);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyGame = GameModule<any, any, any>;
const hull = withQuiz(ticTacToe);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const RIGHT: Record<string, (state: any, seat: number) => boolean> = {
  'button-quiz': (s, seat) => s.last?.seat === seat && s.last.ok === true,
  'einer-gegen-alle': (s, seat) => s.answers[seat] === s.questions[s.round].correct || s.last?.right?.includes?.(seat),
  'team-relay': (s, seat) => s.groups.some((g: { pick?: { seat: number; ok: boolean } | null }) => g.pick?.seat === seat && g.pick.ok),
  'duck-rally': (s, seat) => s.racers[seat].solvedCount === 1,
  'bible-quiz': (s, seat) => s.answers[seat]?.correct === true,
  'tower-climb': (s, seat) => s.climbers[seat].last?.ok === true,
  'treasure-ladder': (s) => s.chosen === s.question.correct,
  'knowledge-wheel': (s) => s.last?.right === true || s.last?.ok === true,
  'quiz-tic-tac-toe': (s, seat) => s.quiz.cleared[seat] === true,
};

const TYPED_GAMES: [string, AnyGame, number][] = [
  ['button-quiz', button, 2],
  ['einer-gegen-alle', einer, 3],
  ['team-relay', relay, 3],
  ['duck-rally', duck, 1],
  ['bible-quiz', bible, 1],
  ['tower-climb', tower, 1],
  ['treasure-ladder', ladder, 1],
  ['knowledge-wheel', wheel, 2],
  ['quiz-tic-tac-toe', hull, 2],
];

/** Spielt ohne zu antworten weiter, bis ein Platz tippen darf. */
function untilTyped(game: AnyGame, seats: number, options: Options) {
  let state = game.setup(seats, options, 'tippen');
  for (let step = 0; step < 40; step++) {
    for (const actor of game.currentPlayers(state)) {
      if (actor === 'system') continue;
      const typed = game.legalMoves(state, actor).find((m: { type: string }) => m.type === 'typed' || m.type === 'quizTyped');
      if (typed) return { state, seat: actor as number, type: typed.type as string };
    }
    const actor = game.currentPlayers(state).find((a) => a !== 'system') ?? 'system';
    state = game.applyMove(state, actor, game.legalMoves(state, actor)[0]).state;
  }
  throw new Error('Kein Platz darf tippen.');
}

describe('Tippen und Antwort-Werkzeuge in allen Quizspielen', () => {
  const found = samples();

  it('die Inhalte decken jede Lernart und jedes Werkzeug ab (Ausnahmen mit Grund)', () => {
    const wanted = [...LEARN_KINDS.map((k) => `Lernart ${k}`), ...ANSWER_TOOLS.map((t) => `Werkzeug ${t}`)];
    expect(wanted.filter((w) => !found.has(w) && !NO_SAMPLE[w])).toEqual([]);
    expect([...found.keys()].filter((f) => f.startsWith('Figur ')).length).toBeGreaterThan(20);
  });

  for (const [name, game, seats] of TYPED_GAMES) {
    it(`${name}: jede Frageform lässt sich tippen`, () => {
      const problems: string[] = [];
      for (const [feature, sample] of found) {
        if (NEEDS_FOUR.has(name) && new Set([sample.correct, ...sample.wrong.slice(0, 3)]).size < 4) continue;
        const pack = Array.from({ length: 24 }, (_, i): ChoiceItem => ({ ...sample, id: `probe-${i}` }));
        const options: Options = { lern: encodeLearnOption({ name: 'Probe', kind: 'choice', items: pack }), antworten: 'tippen' };
        try {
          const { state, seat, type } = untilTyped(game, seats, options);
          const view = game.playerView(state, seat);
          const stem = stemFromChoice(sample);
          if (stem.tool && !collect(view, 'tool').includes(stem.tool)) problems.push(`${feature}: Werkzeug fehlt in der Sicht`);
          // Bei der Teamstaffel sieht das Bild, wer die Frage sieht, nicht wer tippt.
          const viewers = name === 'team-relay' ? Array.from({ length: seats }, (_, s) => game.playerView(state, s)) : [view];
          if (stem.image && !viewers.some((v) => [...collect(v, 'image'), ...collect(v, 'emojis')].includes(stem.image!))) problems.push(`${feature}: Bild fehlt in der Sicht`);
          const shown = [...collect(view, 'options'), ...collect(view, 'choices'), ...collect(view, 'shuffledOptions'), ...collect(view, 'aliases')];
          if (shown.flat().some((v) => v === sample.correct)) problems.push(`${feature}: die Sicht verrät die Lösung`);
          // Getippt wird die lesbare Form, nicht der LaTeX-Quelltext.
          const move = { type, text: mathToPlain(sample.correct) };
          if (!game.isLegal!(state, seat, move)) problems.push(`${feature}: „${sample.correct}“ ist kein erlaubter Zug`);
          else if (!RIGHT[name]!(game.applyMove(state, seat, move).state, seat)) problems.push(`${feature}: „${sample.correct}“ zählt nicht als richtig`);
        } catch (error) {
          problems.push(`${feature}: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
      expect(problems).toEqual([]);
    });
  }
});
