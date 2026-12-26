/*
 * Frageformen in allen Quizspielen (#2216, Etappe 1): Eine Frage mit Zeichnung, Bilddatei oder Emoji muss in jedem Spiel
 * das Einrichten und die Sicht überstehen – sonst ist sie dort unlösbar.
 */
import { describe, expect, it } from 'vitest';
import {
  ANSWER_TOOLS,
  buildFormTableTask,
  checkTypedAnswer,
  clozeGapQuestion,
  fitToDisplay,
  formTableAnswer,
  formTableSubmit,
  formTableToolCode,
  isFormTableTool,
  readWordForms,
  wordFormQuestions,
  withQuiz,
  LEARN_KINDS,
  Rng,
  TYPED_MAX,
  answerToolResult,
  sentenceSolution,
  sentenceTargets,
  quizTable,
  mathToPlain,
  orderToolCode,
  parseAnswerTool,
  contentPackCollection,
  deriveItems,
  encodeLearnOption,
  isSentenceAnswer,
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
import { duelPackFromLearn } from '../packages/games/describe-duel/src/rules';
import { gameModule as estimate } from '../packages/games/estimate/src/rules';
import { gameModule as hangman } from '../packages/games/hangman/src';
import { hangmanWordsFromLearn } from '../packages/games/hangman/src/rules';
import { gameModule as timeline } from '../packages/games/timeline/src/rules';
import { whoPackFromLearn } from '../packages/games/who-am-i/src/rules';
import { gameModule as whoHas } from '../packages/games/who-has/src';
import { woodItemsFromLearn } from '../packages/games/whisper-wood/src/rules';
import { gameModule as wordSalad } from '../packages/games/word-salad/src';
import { gameModule as duck } from '../packages/games/duck-rally/src';
import { gameModule as einer } from '../packages/games/einer-gegen-alle/src';
import { gameModule as wheel } from '../packages/games/knowledge-wheel/src';
import { gameModule as ticTacToe } from '../packages/games/tic-tac-toe/src';
import { wheelPoolFromLearn } from '../packages/games/knowledge-wheel/src/rules';
import { gameModule as relay } from '../packages/games/team-relay/src';
import { gameModule as tower } from '../packages/games/tower-climb/src';
import { gameModule as ladder } from '../packages/games/treasure-ladder/src';
import { ladderQuestionsFromLearn } from '../packages/games/treasure-ladder/src/questions';
import { table as bibleTable } from '../packages/games/bible-quiz/src/tisch';
import { table as tttTable } from '../packages/games/tic-tac-toe/src/tisch';
import { inputPlan, type InputPlan } from '../apps/xr/src/scene/input-spec';
import { questionFigureOf } from '../apps/xr/src/scene/figure-of';
import { tafelLines } from '../apps/xr/src/scene/tafel-lines';
import type { GameMessage } from '../packages/online/src';
import { askedQuestion, formatQuestion } from '../apps/cli/src/format.mjs';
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
      // Erst der Startschuss nach dem Countdown gibt die Stufenwahl frei.
      state = tower.applyMove(state, 'system', { type: 'tick' }).state;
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
// Formentabellen haben lange Lösungen; ihr Werkzeug gibt eine Prüfsumme ab. Probe mit kurzer Lösung.
const FORM_ANSWER = formTableAnswer(['es', 'est', 'sum']);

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
  if (!found.has('Werkzeug formen')) {
    const tool = formTableToolCode('la', 'Präsens', [''], ['es', 'est', 'sum'].map((f) => ({ label: f, cells: [{ forms: [f] }] })), FORM_ANSWER);
    found.set('Werkzeug formen', { kind: 'choice', id: 'formen', question: 'Fülle die Tabelle aus.', correct: FORM_ANSWER, wrong: ['a, b, c', 'd, e, f', 'g, h, i'], tool });
  }
  // Reihenfolge-Fragen (#2297) entstehen aus eigenen Tafeln und Notizen; die mitgelieferten Pakete haben noch keine.
  if (!found.has('Werkzeug reihenfolge')) {
    const sorted = ['b', 'a', 'c'];
    found.set('Werkzeug reihenfolge', { kind: 'choice', id: 'reihenfolge', question: 'Ordne nach dem Alphabet.', correct: 'a → b → c', wrong: ['a → c → b', 'b → a → c', 'c → b → a'], tool: orderToolCode(sorted) });
  }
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
        // Satzantworten werden gewählt statt getippt (`tests/satzantworten.test.ts`).
        if (isSentenceAnswer(sample)) continue;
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

// ---------------------------------------------------------------- Etappe 3: Bilder in Lernstoff-Spielen, Lücken- und Tabellenfragen

const CLOCK = 'figur:uhr(3; 45)';
const rng = () => Rng.fromSeed('etappe3');

describe('Bilder bleiben beim Ableiten und in der Option `lern` erhalten', () => {
  const choices = Array.from({ length: 12 }, (_, i): ChoiceItem => ({ kind: 'choice', id: `u-${i}`, question: 'Wie spät ist es?', correct: `Antwort${'abcdefghijkl'[i]}`, wrong: [], image: CLOCK }));

  it('Paare, Begriffe, Schätzfragen und Ereignisse tragen das Bild', () => {
    expect(deriveItems(choices, 'pair', rng())[0]).toMatchObject({ a: 'Wie spät ist es?', image: CLOCK });
    expect(deriveItems(choices, 'term', rng())[0]!.image).toBe(CLOCK);
    const event: LearnItem = { kind: 'event', id: 'e', event: 'Bau', year: 1500, image: CLOCK };
    expect(deriveItems([event], 'estimate', rng())[0]!.image).toBe(CLOCK);
    expect(deriveItems([event], 'choice', rng())[0]).toMatchObject({ image: CLOCK });
    const option = encodeLearnOption({ name: 'x', kind: 'event', items: [event] });
    expect(option).toContain(CLOCK);
  });

  it('Spiele ohne Bildfläche bekommen die Frage nicht', () => {
    const event: LearnItem = { kind: 'event', id: 'e', event: 'Was ist das?', year: 1500, image: CLOCK };
    expect(fitToDisplay([event])).toEqual([]);
    expect(fitToDisplay([event], { images: true })).toHaveLength(1);
    expect(fitToDisplay(choices)).toEqual([]);
  });

  it('Wer hat …?, Schätzmeister und Zeitstrahl zeigen das Bild in der Sicht', () => {
    const pairs = deriveItems(choices, 'pair', rng());
    const who = whoHas.playerView(whoHas.setup(3, { lern: encodeLearnOption({ name: 'x', kind: 'pair', items: pairs }), perSeat: '2' }, 'b'), 0);
    expect(who.currentImage).toBe(CLOCK);
    expect(who.hand.filter((c) => c.ask).every((c) => c.askImage === CLOCK)).toBe(true);

    const questions = Array.from({ length: 5 }, (_, i): LearnItem => ({ kind: 'estimate', id: `s-${i}`, question: `Wie viel ${i}?`, value: 2.5, unit: 'cm', image: CLOCK }));
    let state = estimate.setup(2, { lern: encodeLearnOption({ name: 'x', kind: 'estimate', items: questions as never }) }, 'b');
    expect(estimate.playerView(state, 0).questions[0]).toMatchObject({ image: CLOCK, decimals: 1 });
    expect(estimate.isLegal!(state, 0, { type: 'answer', answer: 2.5 })).toBe(true);
    expect(estimate.isLegal!(state, 0, { type: 'answer', answer: 2.55 })).toBe(false);
    state = estimate.applyMove(state, 0, { type: 'answer', answer: 2.5 }).state;
    expect(state.answers[0]).toBe(2.5);

    const events = Array.from({ length: 8 }, (_, i): LearnItem => ({ kind: 'event', id: `z-${i}`, event: `Ereignis ${i}`, year: 1500 + i * 30, image: CLOCK }));
    const lern = encodeLearnOption({ name: 'x', kind: 'event', items: events as never });
    for (const modus of ['order', 'band']) {
      const view = timeline.playerView(timeline.setup(2, { lern, modus }, 'b'), 0);
      expect(view.questions[0]!.images).toContain(CLOCK);
    }
  });

  it('Galgenmännchen, Wort-Salat, Flüsterwald, Beschreibungs-Duell und Wer bin ich? behalten das Bild', () => {
    const words = ['Schmetterling', 'Sonnenblume', 'Feuerwehrauto', 'Regenschirm', 'Kirchturm', 'Apfelbaum', 'Fahrradklingel', 'Waschbecken', 'Briefkasten', 'Taschenlampe', 'Gartenzwerg', 'Haustürschlüssel', 'Kinderwagen'];
    const terms = words.map((term, i) => ({ kind: 'term' as const, id: `t-${i}`, term, explanation: `Erklärung ${i}`, taboo: [], hints: [`Hinweis ${i}`], image: CLOCK }));
    expect(hangmanWordsFromLearn(terms)[0]!.image).toBe(CLOCK);
    const lern = encodeLearnOption({ name: 'x', kind: 'term', items: terms });
    const view = hangman.playerView(hangman.setup(1, { lern }, 'b'), 0);
    expect(view.images).toEqual([CLOCK]);
    expect(wordSalad.playerView(wordSalad.setup(1, { lern }, 'b'), 0).currentImage).toBe(CLOCK);
    expect(woodItemsFromLearn(terms)[0]!.image).toBe(CLOCK);
    expect(woodItemsFromLearn([{ kind: 'pair', id: 'p', a: 'Wie spät?', b: 'Viertel vor vier', image: CLOCK }])[0]!.clueImage).toBe(CLOCK);
    expect(duelPackFromLearn(terms, 'x').pack.terms[0]!.image).toBe(CLOCK);
    expect(whoPackFromLearn(terms, 'x')!.terms[0]).toMatchObject({ emoji: '', image: CLOCK });
  });
});

describe('Lückentexte werden Lückenfragen', () => {
  const cloze: LearnItem[] = [
    { kind: 'cloze', id: 'c1', text: 'Die {{c1::Sonne}} geht im {{c2::Osten::Himmelsrichtung}} auf.', gaps: [{ n: 1, answer: 'Sonne' }, { n: 2, answer: 'Osten', hint: 'Himmelsrichtung' }] },
    { kind: 'cloze', id: 'c2', text: 'Der {{c1::Mond}} leuchtet nachts.', gaps: [{ n: 1, answer: 'Mond' }] },
  ];

  it('mit sichtbarer Lücke, dem Wort als Antwort und Wörtern anderer Lücken als Auswahl', () => {
    const items = deriveItems(cloze, 'choice', rng());
    expect(items.map((i) => i.correct)).toEqual(['Sonne', 'Osten', 'Mond']);
    expect(items[1]!.question).toBe('Die Sonne geht im _____ [Himmelsrichtung] auf.');
    expect(items[1]!.question).toBe(clozeGapQuestion(cloze[0]!.kind === 'cloze' ? cloze[0]!.text : '', 2));
    expect(items[0]!.form).toBe('das fehlende Wort');
    expect(items[0]!.wrong).toContain('Osten');
    expect(items[0]!.wrong).not.toContain('Sonne');
  });
});

describe('Formentabelle als Antwort-Werkzeug', () => {
  const source = { word: 'être', language: 'fr', paradigm: 'fest', stems: '', fixed: 'je = suis\ntu = es\nil = est\nnous = sommes\nvous = êtes\nils = sont' };
  const question = wordFormQuestions(readWordForms(source), 'x').find((q) => q.kind === 'tabelle')!;

  it('Frage ohne Lösung im Aufruf; nur die vollständig richtige Tabelle zählt', () => {
    expect(isFormTableTool(question.tool)).toBe(true);
    expect(question.tool).not.toContain('sommes');
    expect(question.wrong.length).toBeGreaterThanOrEqual(3);
    const task = buildFormTableTask(question.tool!);
    if (typeof task === 'string') throw new Error(task);
    const right = ['suis', 'es', 'est', 'sommes', 'êtes', 'Sont'];
    const good = formTableSubmit(task, right);
    expect(good.length).toBeLessThanOrEqual(TYPED_MAX);
    expect(checkTypedAnswer(good, question.correct)).toBe(true);
    // Der Akzent zählt.
    expect(checkTypedAnswer(formTableSubmit(task, ['suis', 'es', 'est', 'sommes', 'etes', 'sont']), question.correct)).toBe(false);
  });

  it('wird nicht zum Paar oder Begriff', () => {
    const item: ChoiceItem = { kind: 'choice', id: 'f', question: question.question, correct: question.correct, wrong: question.wrong, tool: question.tool };
    expect(deriveItems([item], 'pair', rng())).toEqual([]);
    expect(deriveItems([item], 'term', rng())).toEqual([]);
    expect(deriveItems([item], 'choice', rng())[0]!.tool).toBe(question.tool);
  });

  it('übersteht die Option `lern` und lässt sich in der Quiz-Hülle abgeben', () => {
    const items = Array.from({ length: 24 }, (_, i): ChoiceItem => ({ kind: 'choice', id: `f-${i}`, question: question.question, correct: question.correct, wrong: question.wrong, tool: question.tool }));
    const options: Options = { lern: encodeLearnOption({ name: 'Formen', kind: 'choice', items }), antworten: 'tippen' };
    for (const [name, game, seats] of TYPED_GAMES) {
      if (name === 'treasure-ladder' || name === 'knowledge-wheel') continue;
      const { state, seat, type } = untilTyped(game, seats, options);
      expect(collect(game.playerView(state, seat), 'tool'), name).toContain(question.tool);
      const task = buildFormTableTask(question.tool!);
      if (typeof task === 'string') throw new Error(task);
      const move = { type, text: formTableSubmit(task, ['suis', 'es', 'est', 'sommes', 'êtes', 'sont']) };
      expect(game.isLegal!(state, seat, move), name).toBe(true);
      expect(RIGHT[name]!(game.applyMove(state, seat, move).state, seat), name).toBe(true);
    }
  });
});

describe('VR und 3D-Tisch zeigen die Frage und lassen antworten (Etappe 5)', () => {
  const found = samples();
  const choice = (extra: Partial<ChoiceItem> = {}) => Array.from({ length: 30 }, (_, i): ChoiceItem => ({ kind: 'choice', id: `v-${i}`, question: `Frage ${i}?`, correct: `Richtig ${i}`, wrong: [`A ${i}`, `B ${i}`, `C ${i}`], ...extra }));
  const options = (list: ChoiceItem[], typed: boolean): Options => ({ lern: encodeLearnOption({ name: 'VR', kind: 'choice', items: list }), ...(typed ? { antworten: 'tippen' } : {}) });

  /** Die Nachricht, wie sie die VR-App vom Server bekäme. */
  function message(gameId: string, game: AnyGame, state: unknown, seat: number): GameMessage {
    return { gameId, yourSeat: seat, view: game.playerView(state, seat), legalMoves: game.legalMoves(state, seat), result: null } as unknown as GameMessage;
  }

  it('„Mit Fragen“: außer der Reihe stehen die Antworten in VR zur Wahl, der Zug ist erlaubt', () => {
    for (const typed of [false, true]) {
      const state = hull.setup(2, options(choice({ image: 'figur:uhr(3; 45)' }), typed), 'vr');
      const waiting = 1 - (hull.currentPlayers(state)[0] as number);
      expect(hull.legalMoves(state, waiting)).toEqual([]);
      const msg = message('quiz-tic-tac-toe', hull as AnyGame, state, waiting);
      const spec = inputPlan(msg)!.spec;
      expect(spec.kind).toBe(typed ? 'text' : 'choice');
      const move = spec.kind === 'choice' ? spec.options[0]!.move : spec.kind === 'text' ? spec.make('Richtig', 0) : null;
      expect(hull.isLegal!(state, waiting, move as never)).toBe(true);
      expect(questionFigureOf(msg)).toEqual({ image: 'figur:uhr(3; 45)' });
      expect(tafelLines(msg)[0]).toContain('Frage');
    }
  });

  it('jedes Antwort-Werkzeug bleibt in VR beantwortbar; Bildzonen, Satz und Formentabelle mit eigener Bedienung', () => {
    for (const [feature, item] of found) {
      if (!feature.startsWith('Werkzeug ')) continue;
      const state = hull.setup(2, options(choice({ ...item, id: undefined as never }).map((c, i) => ({ ...c, id: `w-${i}` })), true), 'vr');
      const seat = hull.currentPlayers(state)[0] as number;
      const plan: InputPlan = inputPlan(message('quiz-tic-tac-toe', hull as AnyGame, state, seat))!;
      expect(plan, feature).not.toBeNull();
      expect(hull.isLegal!(state, seat, plan.spec.giveUp as never), feature).toBe(true);
      const { spec } = plan;
      const tool = item.tool ? parseAnswerTool(item.tool) : null;
      if (tool?.kind === 'zone') expect(spec.kind === 'choice' && spec.options.map((o) => (o.move as { text: string }).text), feature).toContain(item.correct);
      if (tool?.kind === 'satz') {
        expect(spec.kind, feature).toBe('pick');
        const task = tool.task;
        const targets = task.mode === 'ordnen' ? task.tokens.map((_, i) => i) : sentenceTargets(task);
        const chosen = sentenceSolution(task, item.correct)!.filter((i) => targets.includes(i));
        const move = spec.kind === 'pick' ? (spec.make(chosen.map((i) => targets.indexOf(i))) as { text: string }) : { text: '' };
        expect(checkTypedAnswer(move.text, item.correct), feature).toBe(true);
      }
      if (tool?.kind === 'formen') expect(spec.kind, feature).toBe('cells');
    }
  });

  it('Enten-Rallye mit eigenem Stoff bietet in VR die Antworten an', () => {
    const state = duck.setup(1, options(choice(), false), 'vr');
    let now = state;
    for (let i = 0; i < 5 && !duck.legalMoves(now, 0).length; i++) now = duck.applyMove(now, 'system', duck.legalMoves(now, 'system')[0]!).state;
    const spec = inputPlan(message('duck-rally', duck as AnyGame, now, 0))!.spec;
    // Ohne Tisch in VR kommt das Bild direkt aus der Sicht.
    const pictured = duck.setup(1, options(choice({ image: 'figur:uhr(3; 45)' }), false), 'vr');
    expect(questionFigureOf(message('duck-rally', duck as AnyGame, pictured, 0))).toEqual({ image: 'figur:uhr(3; 45)' });
    expect(spec.kind).toBe('choice');
    if (spec.kind === 'choice') expect(spec.options.map((o) => o.label).join()).toContain('Richtig');
  });

  it('die Tischbeschreibung nennt Bild und Eingabe, „Mit Fragen“ das Schild ohne Verweis woandershin', () => {
    const state = bible.setup(1, options(choice({ image: 'instrument-cello.webp' }), true) as never, 'vr');
    const spec = bibleTable(bible.playerView(state, 0) as never, bible.legalMoves(state, 0) as never, 0);
    expect(spec.question).toMatchObject({ image: 'instrument-cello.webp', typed: { type: 'typed' } });
    const quiz = hull.setup(2, options(choice({ image: 'figur:uhr(3; 45)' }), false), 'vr');
    const seat = hull.currentPlayers(quiz)[0] as number;
    const sign = quizTable(tttTable as never)(hull.playerView(quiz, seat) as never, hull.legalMoves(quiz, seat) as never, seat).zones.find((z) => z.id === 'quiz-frage');
    expect(sign?.kind === 'sign' && sign.lines.join(' ')).toContain('Frage mit Bild');
  });
});

describe('Text-Client: Lernfragen ohne Spielregeln (Etappe 5)', () => {
  const view = { quiz: { typed: false, current: [{ question: 'Wie spät ist es? \\(\\frac{3}{4}\\)', image: 'figur:uhr(3; 45)', options: ['a', 'b'] }] } };

  it('zeigt Frage, Zeichnung in Worten und Antworten; getippt nennt er den Befehl', () => {
    const game = { view, yourSeat: 0, result: null, legalMoves: [], figureTexts: { 'figur:uhr(3; 45)': 'Uhr' } };
    const text = formatQuestion(game, askedQuestion(game)!);
    expect(text).toContain('3/4');
    expect(text).toContain('[Zeichnung: Uhr]');
    expect(text).toContain('A: a');
    const typed = { view: { question: { text: 'Hauptstadt?', options: [] } }, yourSeat: 0, result: null, legalMoves: [{ type: 'typed', text: '?' }] };
    expect(formatQuestion(typed, askedQuestion(typed)!)).toContain('antwort <Text>');
  });
});

describe('Formentabelle nur beim Tippen (Etappe 5)', () => {
  const tool = formTableToolCode('la', 'Präsens', [''], ['es', 'est', 'sum'].map((f) => ({ label: f, cells: [{ forms: [f] }] })), 'es, est, sum');
  const list = Array.from({ length: 30 }, (_, i): ChoiceItem => ({ kind: 'choice', id: `t-${i}`, question: 'Fülle die Tabelle aus.', correct: 'es, est, sum', wrong: ['a, b, c', 'd, e, f', 'g, h, i'], tool }));
  const lernTools: Options = { lern: encodeLearnOption({ name: 'Formen', kind: 'choice', items: list }) };

  it('„Mit Fragen“ stellt sie beim Wählen nicht', () => {
    const hull = withQuiz(ticTacToe);
    expect(hull.setup(2, lernTools, 'f').quiz.questions).toEqual([]);
    expect(hull.setup(2, { ...lernTools, antworten: 'tippen' }, 'f').quiz.questions.length).toBeGreaterThan(0);
  });
});
