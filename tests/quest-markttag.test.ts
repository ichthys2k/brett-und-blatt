import { describe, expect, it } from 'vitest';
import { answerToolResult, checkTypedAnswer, mathToPlain, parseAnswerTool } from '../packages/engine/src';
import {
  MARKET_CHAPTER as c,
  STORY_LEVELS,
  chapterAtLevel,
  chapterDone,
  chapterLevels,
  chapterProgress,
  completeStep,
  emptyStoryFacts,
  openSteps,
  playStory,
  solveStoryTask,
  stripUnit,
  type StoryLevel,
  type StoryMatch,
} from '../packages/quests/src';

// Markttag (#2452): jede Lösung in ganzen Cent bzw. Gramm nachgerechnet, dazu Komma-Schreibweisen und beide Wege.
const match: StoryMatch = (input, answer) => checkTypedAnswer(stripUnit(input), answer);
const euro = (cent: number): string => (cent / 100).toFixed(2).replace('.', ',');

const RECHNUNG: Record<string, string> = {
  'waegen/schwer': String(Math.max(400, 350, 395) / 1000).replace('.', ','),
  'waegen/marke': String(245),
  'kasse/klein': euro(2 * 180),
  'kasse/summe': euro(2 * 180 + 245 + 85),
  'kasse/wechsel': euro(1000 - 690),
  'kasse/saft': String(Math.floor(310 / 85)),
  'koerbe/korb': euro(6 * 180),
  'koerbe/teig': String(2400 / 6 / 1000).replace('.', ','),
  'koerbe/drei': euro(3 * 6 * 180),
  'koerbe/honig': euro(750 / 3),
  'bon/ueberschlag': String([490, 295, 105].reduce((s, p) => s + Math.round(p / 100), 0)),
  'bon/genau': euro(490 + 295 + 105),
  'bon/rueck': euro(1000 - (490 + 295 + 105)),
  'fest/zehn': euro((240 * 10) / 100),
  'fest/viertel': euro((240 * 25) / 100),
  'fest/neu': euro(240 - (240 * 25) / 100),
  'fest/halb': euro((180 * 50) / 100),
  'besuch/sparen': euro(3 * 180 - 450),
};

const tasks = c.steps.flatMap((s) => (s.tasks ?? []).map((t) => ({ key: `${s.id}/${t.id}`, task: t })));

describe('Markttag in Mutschelbach', () => {
  it('jede Lösung stimmt mit der Rechnung überein', () => {
    expect(tasks.map((t) => t.key).sort()).toEqual(Object.keys(RECHNUNG).sort());
    for (const { key, task } of tasks) expect(task.answer, key).toBe(RECHNUNG[key]);
  });

  it('nimmt deutsches Komma mit und ohne Schlussnull und Einheit, aber nichts Falsches', () => {
    for (const [ok, answer] of [['2,5', '2,50'], ['2,50', '2,50'], ['2,50 €', '2,50'], ['3,6 Euro', '3,60'], ['0,40 kg', '0,4'], ['10,8', '10,80']]) expect(match(ok!, answer!), ok).toBe(true);
    expect(match('2,05', '2,50')).toBe(false);
    expect(match('36', '3,60')).toBe(false);
    for (const { key, task } of tasks) for (const wrong of Object.keys(task.wrong ?? {})) expect(match(wrong, task.answer), `${key}: ${wrong}`).toBe(false);
  });

  it('hat auf beiden Wegen 13 Aufgaben bis zum Finale und eine beim Besuch', () => {
    for (const hilfe of ['kasse', 'koerbe']) {
      const s = playStory(c, { hilfe }, 0, match);
      const solved = Object.keys(s.facts).filter((k) => k.startsWith('markttag:aufgabe:'));
      expect(solved.filter((k) => !k.includes(':besuch:'))).toHaveLength(13);
      expect(solved).toHaveLength(14);
      expect(chapterDone(c, s)).toBe(true);
      expect(chapterProgress(c, s)).toEqual({ done: 8, total: 8 });
    }
  });

  it('ist ohne die Mühle spielbar, der andere Weg bleibt liegen', () => {
    let s = completeStep(c, emptyStoryFacts(), 'auftrag', 1);
    expect(openSteps(c, s, 1).map((x) => x.id)).toEqual(['tafel', 'emmi']);
    s = completeStep(c, completeStep(c, s, 'tafel', 1), 'emmi', 1);
    for (const [task, answer] of [['schwer', '0,4'], ['marke', '245']]) s = solveStoryTask(c, s, 'waegen', task!, answer!, 1, match).state;
    s = completeStep(c, s, 'plan', 1, 'koerbe');
    expect(openSteps(c, s, 1).map((x) => x.id)).toEqual(['koerbe']);
    expect(solveStoryTask(c, s, 'koerbe', 'korb', '10,08', 1, match).correct).toBe(false);
  });
});

/* Die Stufen (#2452): alles in ganzen Cent bzw. Gramm, aus den Zahlen der jeweiligen Stufe. */

interface Zahlen {
  /** Preise in Cent. */
  klein: number;
  gross: number;
  mandel: number;
  saft: number;
}

const PREISE: Record<StoryLevel, Zahlen> = {
  leicht: { klein: 120, gross: 200, mandel: 230, saft: 90 },
  normal: { klein: 180, gross: 240, mandel: 245, saft: 85 },
  knifflig: { klein: 185, gross: 360, mandel: 275, saft: 95 },
};

/** Gramm als Kilogramm mit Komma, ohne Schlussnullen. */
const kg = (gramm: number): string => String(gramm / 1000).replace('.', ',');
/** Ein Anteil in ganzen Cent; bricht ab, wenn das Ergebnis kein ganzer Cent wäre. */
const anteil = (cent: number, prozent: number): number => {
  const n = cent * prozent;
  expect(n % 100, `${prozent} % von ${cent}`).toBe(0);
  return n / 100;
};
const ganz = (value: number): number => {
  expect(Number.isInteger(value), String(value)).toBe(true);
  return value;
};
const summe = (values: number[]): number => values.reduce((a, b) => a + b, 0);
const ueberschlag = (preise: number[]): number => summe(preise.map((p) => Math.round(p / 100)));
const ohneCent = (preise: number[]): number => summe(preise.map((p) => Math.floor(p / 100)));

/** Schritt/Aufgabe → [Lösung, typische Fehler in der Reihenfolge des Kapitels]. */
function rechnungen(level: StoryLevel): Record<string, [string, string[]]> {
  const p = PREISE[level];
  const korb = 6 * p.klein;
  const stueck = level === 'knifflig' ? 3 : 2;
  const einkauf = [stueck * p.klein, p.mandel, p.saft];
  const rest = 1000 - summe(einkauf);
  const bon = { leicht: [390, 280, 110], normal: [490, 295, 105], knifflig: [495, 495, 285, 135] }[level];
  const schein = level === 'knifflig' ? 2000 : 1000;
  const bonFalsch = summe(bon) + 400;
  const honig = { leicht: 660, normal: 750, knifflig: 825 }[level];
  const teig = { leicht: 1800, normal: 2400, knifflig: 2250 }[level];
  const tuete = { leicht: 300, normal: 450, knifflig: 495 }[level];
  const ohneRabatt = (prozent: number) => p.gross - anteil(p.gross, prozent);

  const gemeinsam: Record<string, [string, string[]]> = {
    'kasse/summe': [euro(summe(einkauf)), []],
    'kasse/wechsel': [euro(rest), []],
    'koerbe/teig': [kg(ganz(teig / 6)), []],
    'bon/genau': [euro(summe(bon)), []],
    'bon/rueck': [euro(schein - summe(bon)), []],
  };

  if (level === 'knifflig') {
    const klumpen = [705, 750, 570];
    return {
      ...gemeinsam,
      'waegen/schwer': [kg(Math.max(...klumpen) - Math.min(...klumpen)), [kg(Math.max(...klumpen)), kg(705 - Math.min(...klumpen))]],
      'waegen/marke': [String(ganz((p.klein + p.mandel) / 2)), []],
      'kasse/klein': [euro(3 * p.klein), [euro(p.klein), euro(2 * p.klein)]],
      'kasse/saft': [euro(2 * p.saft - rest), [euro(2 * p.saft), euro(p.saft - rest)]],
      'koerbe/korb': [euro(korb), []],
      'koerbe/teig': [kg(ganz(teig / 6)), [String(teig / 6), kg(teig * 6)]],
      'koerbe/drei': [euro(4000 - 3 * korb), [euro(3 * korb), euro(4000 - korb)]],
      'koerbe/honig': [euro(ganz(honig / 3) * 5), [euro(honig / 3), euro(honig * 5)]],
      'bon/ueberschlag': [String(ueberschlag(bon)), [euro(summe(bon)), String(ueberschlag(bon.slice(1))), String(ohneCent(bon)), euro(bonFalsch)]],
      'fest/zehn': [euro(anteil(p.gross, 20)), [euro(anteil(p.gross, 10)), euro(p.gross - 20)]],
      'fest/viertel': [euro(anteil(p.gross, 75)), [euro(anteil(p.gross, 25)), euro(p.gross - 75)]],
      'fest/neu': [euro(ohneRabatt(15)), [euro(anteil(p.gross, 15)), euro(p.gross - 15)]],
      'fest/halb': [euro(anteil(4 * p.klein, 50)), [euro(4 * p.klein), euro(4 * p.klein - 50)]],
      'besuch/sparen': [euro(9 * p.klein - 3 * tuete), [euro(3 * p.klein - tuete), euro(3 * tuete)]],
    };
  }

  const klumpen = level === 'leicht' ? [500, 450, 300] : [400, 350, 395];
  const flaschen = Math.floor(rest / p.saft);
  const schwer = kg(Math.max(...klumpen));
  return {
    ...gemeinsam,
    'waegen/schwer': [schwer, level === 'leicht' ? [kg(450), kg(300)] : [kg(395), kg(350)]],
    'waegen/marke': [String(p.mandel), []],
    'kasse/klein': [euro(2 * p.klein), [euro(p.klein), String((2 * p.klein) / 10)]],
    'kasse/saft': [String(flaschen), [String(flaschen + 1)]],
    'koerbe/korb': [euro(korb), level === 'leicht' ? [euro(p.klein)] : []],
    'koerbe/teig': [kg(ganz(teig / 6)), [String((teig / 6) / 100), kg(teig * 6)]],
    'koerbe/drei': [euro(3 * korb), [euro(3 * (korb - (korb % 100)) + (korb % 100))]],
    'koerbe/honig': [euro(ganz(honig / 3)), [euro(3 * honig)]],
    'bon/ueberschlag': [String(ueberschlag(bon)), [euro(summe(bon)), String(ohneCent(bon)), euro(bonFalsch)]],
    'fest/zehn': [euro(anteil(p.gross, 10)), [String(anteil(p.gross, 10)), euro(p.gross - 10)]],
    'fest/viertel': [euro(anteil(p.gross, 25)), [euro(25), euro(anteil(p.gross, 50))]],
    'fest/neu': [euro(ohneRabatt(25)), [euro(anteil(p.gross, 25)), euro(p.gross - 25)]],
    'fest/halb': [euro(anteil(p.klein, 50)), [euro(p.klein - 50)]],
    'besuch/sparen': [euro(3 * p.klein - tuete), [euro(3 * p.klein), euro(tuete - p.klein)]],
  };
}

const toolResult = (spec: string): string | null => {
  const tool = parseAnswerTool(spec);
  return tool ? answerToolResult(tool) : null;
};

describe('Stufen des Markttags', () => {
  it('drei Stufen mit denselben Schritten, Aufgaben und Wahlen', () => {
    expect(chapterLevels(c)).toEqual([...STORY_LEVELS]);
    const shape = (level: StoryLevel) => chapterAtLevel(c, level).steps.map((s) => [s.id, s.kind, s.after, s.afterAny, s.when, s.daysAfter, s.choice?.id, s.tasks?.map((t) => t.id)]);
    for (const level of STORY_LEVELS) expect(shape(level), level).toEqual(shape('normal'));
    expect(chapterAtLevel(c, 'normal')).toBe(c);
  });

  for (const level of STORY_LEVELS) {
    it(`Stufe ${level}: Lösungen, typische Fehler und Werkzeuge sind nachgerechnet`, () => {
      const chapter = chapterAtLevel(c, level);
      const list = chapter.steps.flatMap((s) => (s.tasks ?? []).map((t) => ({ key: `${s.id}/${t.id}`, task: t })));
      const soll = rechnungen(level);
      expect(list.map((t) => t.key).sort()).toEqual(Object.keys(soll).sort());
      for (const { key, task } of list) {
        const [answer, wrong] = soll[key]!;
        expect(match(task.answer, answer), `${key}: ${task.answer} statt ${answer}`).toBe(true);
        expect(Object.keys(task.wrong ?? {}).sort(), key).toEqual([...wrong].sort());
        for (const value of Object.keys(task.wrong ?? {})) expect(match(value, task.answer), `${key}: ${value}`).toBe(false);
        if (task.tool) expect(toolResult(task.tool), key).toBe(task.answer);
      }
    });

    it(`Stufe ${level}: Tafel, Bon und Dreiertüte nennen die Preise der Stufe`, () => {
      const chapter = chapterAtLevel(c, level);
      const text = (id: string) => mathToPlain(chapter.steps.find((s) => s.id === id)!.lines.map((l) => l.text).join(' '));
      const p = PREISE[level];
      for (const cent of [p.klein, p.gross, p.mandel, p.saft]) expect(text('tafel')).toContain(`${euro(cent)} €`);
      const soll = rechnungen(level);
      // Der Bon steht um genau 4 € zu hoch, so wie es Herr Igel am Ende sagt.
      expect(text('bon')).toContain(`${euro(Math.round(Number(soll['bon/genau']![0].replace(',', '.')) * 100) + 400)} €`);
      expect(text('besuch')).toContain(`jede ${euro(p.klein)} €`);
      expect(chapter.steps.find((s) => s.id === 'besuch')!.outro![0]!.text).toContain(`${soll['besuch/sparen']![0]} € gespart`);
    });
  }

  it('ein Wechsel der Stufe verliert nichts und sperrt nichts wieder', () => {
    const s = playStory(chapterAtLevel(c, 'leicht'), { hilfe: 'kasse' }, 0, match);
    for (const level of STORY_LEVELS) {
      expect(chapterDone(chapterAtLevel(c, level), s), level).toBe(true);
      expect(chapterProgress(chapterAtLevel(c, level), s)).toEqual({ done: 8, total: 8 });
    }
  });
});
