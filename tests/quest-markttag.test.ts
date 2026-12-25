import { describe, expect, it } from 'vitest';
import { checkTypedAnswer } from '../packages/engine/src';
import { MARKET_CHAPTER as c, chapterDone, chapterProgress, completeStep, emptyStoryFacts, openSteps, playStory, solveStoryTask, stripUnit, type StoryMatch } from '../packages/quests/src';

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
