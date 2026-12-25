import { describe, expect, it } from 'vitest';
import { parseAnswerTool, answerToolResult, checkTypedAnswer, mathToPlain } from '../packages/engine/src';
import { add, div, mul, rat, sub, toNumber, type Rational } from '../packages/engine/src/math/rational';
import {
  MILL_CHAPTER,
  STORY_CHAPTERS,
  STORY_LEVELS,
  chapterAtLevel,
  chapterDone,
  chapterLevels,
  emptyStoryFacts,
  completeStep,
  solveStoryTask,
  stepStatus,
  storyContractChecks,
  stripUnit,
  type StoryFacts,
  type StoryLevel,
} from '../packages/quests/src';

/* Die Stufen der Geschichten (#2452): jede Antwort der Mühle ist hier aus den Zahlen der Aufgabe nachgerechnet. */

const match = (input: string, answer: string): boolean => checkTypedAnswer(stripUnit(input), answer);
const toolResult = (spec: string): string | null => {
  const tool = parseAnswerTool(spec);
  return tool ? answerToolResult(tool) : null;
};

const task = (level: StoryLevel, step: string, id: string) => chapterAtLevel(MILL_CHAPTER, level).steps.find((s) => s.id === step)!.tasks!.find((t) => t.id === id)!;

const floor = (r: Rational): number => Math.floor(toNumber(r));
const lcm = (a: number, b: number): number => {
  let n = a;
  while (n % b !== 0) n += a;
  return n;
};
const sum = (...values: Rational[]): Rational => values.reduce(add);

const half = rat(1, 2);
const need = rat(3, 4);
const missing = sub(need, half);
const blade = rat(3, 8);
const perBoard = (board: Rational): number => floor(div(board, blade));
const leftOver = (board: Rational): Rational => sub(board, mul(rat(perBoard(board)), blade));
const boards = (board: Rational, blades: number): number => Math.ceil(blades / perBoard(board));

/** Schritt/Aufgabe → erwarteter Wert je Stufe. */
const EXPECTED: Record<StoryLevel, Record<string, Rational>> = {
  leicht: {
    'messen/marke': mul(need, rat(4)),
    'messen/fehlt': missing,
    'bretter/je-brett': rat(perBoard(rat(1))),
    'bretter/rest': leftOver(rat(1)),
    'bretter/bretter': rat(boards(rat(1), 4)),
    'zahnrad/zaehne': rat(lcm(6, 8)),
    'zahnrad/runden': rat(lcm(6, 8) / 6),
    'fest/achtel': div(missing, rat(1, 8)),
    'fest/hoehe': mul(sum(half, rat(1, 8), rat(1, 8)), rat(8)),
    'besuch/haelfte': div(rat(1, 2), rat(2)),
  },
  normal: {
    'messen/marke': mul(need, rat(100)),
    'messen/fehlt': missing,
    'bretter/je-brett': rat(perBoard(rat(1))),
    'bretter/rest': leftOver(rat(1)),
    'bretter/bretter': rat(boards(rat(1), 8)),
    'zahnrad/zaehne': rat(lcm(12, 18)),
    'zahnrad/runden': rat(lcm(12, 18) / 12),
    'fest/achtel': div(missing, rat(1, 8)),
    'fest/hoehe': sum(half, rat(1, 8), rat(1, 8)),
    'besuch/haelfte': div(rat(3, 4), rat(2)),
  },
  knifflig: {
    'messen/marke': mul(add(rat(1), rat(1, 4)), rat(100)),
    'messen/fehlt': missing,
    'bretter/je-brett': rat(perBoard(rat(7, 4))),
    'bretter/rest': leftOver(rat(7, 4)),
    'bretter/bretter': sub(mul(rat(boards(rat(7, 4), 10)), rat(7, 4)), mul(rat(10), blade)),
    'zahnrad/zaehne': rat(lcm(18, 24)),
    'zahnrad/runden': rat(lcm(18, 24) / 18 + lcm(18, 24) / 24),
    'fest/hoehe': sum(half, rat(1, 6), rat(1, 12)),
    'besuch/haelfte': div(add(rat(2), rat(1, 4)), rat(2)),
  },
};

/** Spielt Schritte in einer Stufe, bis nichts mehr offen ist oder `until` erreicht ist. */
function play(state: StoryFacts, level: StoryLevel, until?: string): StoryFacts {
  const c = chapterAtLevel(MILL_CHAPTER, level);
  let s = state;
  for (const step of c.steps) {
    if (step.id === until) break;
    for (const t of step.tasks ?? []) s = solveStoryTask(c, s, step.id, t.id, t.answer, 1, match).state;
    if (!step.tasks?.length) s = completeStep(c, s, step.id, 1, 'schaufeln');
  }
  return s;
}

describe('Stufen der Geschichten', () => {
  for (const check of storyContractChecks(STORY_CHAPTERS, { match, toolResult })) it(check.name, check.run);

  it('die Mühle hat drei Stufen mit denselben Schritten, Aufgaben und Wahlen', () => {
    expect(chapterLevels(MILL_CHAPTER)).toEqual([...STORY_LEVELS]);
    const shape = (level: StoryLevel) => chapterAtLevel(MILL_CHAPTER, level).steps.map((s) => [s.id, s.kind, s.after, s.afterAny, s.when, s.daysAfter, s.choice?.id, s.tasks?.map((t) => t.id)]);
    for (const level of STORY_LEVELS) expect(shape(level), level).toEqual(shape('normal'));
    expect(chapterAtLevel(MILL_CHAPTER, 'normal')).toBe(MILL_CHAPTER);
  });

  for (const level of STORY_LEVELS) {
    it(`Stufe ${level}: jede Antwort ist nachgerechnet, kein Fehlerhinweis trifft die Lösung`, () => {
      const c = chapterAtLevel(MILL_CHAPTER, level);
      const ids = c.steps.flatMap((s) => (s.tasks ?? []).map((t) => `${s.id}/${t.id}`));
      for (const id of ids) {
        const [step, taskId] = id.split('/') as [string, string];
        const t = task(level, step, taskId);
        if (t.options) continue;
        const want = EXPECTED[level][id]!;
        expect(match(t.answer, want.d === 1 ? `${want.n}` : `${want.n}/${want.d}`), id).toBe(true);
        for (const wrong of Object.keys(t.wrong ?? {})) expect(match(wrong, t.answer), `${id}: ${wrong}`).toBe(false);
      }
      expect(ids.filter((id) => !(id in EXPECTED[level]))).toEqual(level === 'knifflig' ? ['fest/achtel'] : []);
    });
  }

  it('gemischte Zahlen, Dezimalzahlen und ungekürzte Brüche zählen', () => {
    for (const input of ['9/8', '1 1/8', '1,125', '1 1/8 l']) expect(match(input, task('knifflig', 'besuch', 'haelfte').answer), input).toBe(true);
    for (const input of ['3/2', '1 1/2', '1,5']) expect(match(input, task('knifflig', 'bretter', 'bretter').answer), input).toBe(true);
    expect(match('2/8', task('leicht', 'bretter', 'rest').answer)).toBe(true);
    expect(match('6/8', task('normal', 'fest', 'hoehe').answer)).toBe(true);
  });

  it('die Begründung: genau die richtige Auswahl stimmt rechnerisch', () => {
    const t = task('knifflig', 'fest', 'achtel');
    expect(sum(rat(1, 6), rat(1, 12))).toEqual(missing);
    expect(sum(rat(2, 12), rat(1, 12))).toEqual(rat(3, 12));
    expect(t.answer).toBe('genau');
    expect(mathToPlain(t.options!.find((o) => o.value === 'genau')!.label)).toContain('3/12');
    expect(Object.keys(t.wrong!).sort()).toEqual(t.options!.map((o) => o.value).filter((v) => v !== t.answer).sort());
  });

  it('ein Wechsel der Stufe verliert nichts und sperrt nichts wieder', () => {
    let s = play(emptyStoryFacts(), 'leicht', 'fest');
    s = solveStoryTask(chapterAtLevel(MILL_CHAPTER, 'knifflig'), s, 'fest', 'achtel', 'genau', 2, match).state;
    for (const level of STORY_LEVELS) {
      const c = chapterAtLevel(MILL_CHAPTER, level);
      for (const id of ['messen', 'plan', 'bretter']) expect(stepStatus(c, s, c.steps.find((x) => x.id === id)!, 3), `${level}/${id}`).toBe('done');
      expect(stepStatus(c, s, c.steps.find((x) => x.id === 'fest')!, 3)).toBe('open');
    }
    s = solveStoryTask(MILL_CHAPTER, s, 'fest', 'hoehe', '3/4', 3, match).state;
    for (const level of STORY_LEVELS) expect(chapterDone(chapterAtLevel(MILL_CHAPTER, level), s)).toBe(true);
    expect(Object.keys(s.facts).every((k) => k.startsWith('muehle:'))).toBe(true);
  });
});
