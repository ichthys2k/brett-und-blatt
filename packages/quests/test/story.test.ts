import { describe, expect, it } from 'vitest';
import {
  MILL_CHAPTER as c,
  STORY_CHAPTERS,
  applyStoryWorldEvent,
  chapterDone,
  chapterProgress,
  chosenOption,
  completeStep,
  emptyStoryFacts,
  mergeStoryFacts,
  openSteps,
  playStory,
  sameStoryFacts,
  sanitizeStoryFacts,
  solveStoryTask,
  stepFact,
  stepStatus,
  storyContractChecks,
  type StoryChapter,
} from '../src';

const DAY = 86_400_000;
const open = (s: ReturnType<typeof emptyStoryFacts>, now = 0) => openSteps(c, s, now).map((x) => x.id);

describe('Geschichten (#2452)', () => {
  for (const check of storyContractChecks(STORY_CHAPTERS)) it(check.name, check.run);

  it('Reihenfolge: parallel, Zusammenführen, Verzweigung, Besuch nach sieben Tagen ohne Verfall', () => {
    let s = completeStep(c, emptyStoryFacts(), 'auftrag', 1);
    expect(open(s)).toEqual(['rad', 'pegel', 'schieber']);
    s = completeStep(c, completeStep(c, s, 'rad', 2), 'pegel', 3);
    expect(open(s)).toEqual(['schieber']);
    s = completeStep(c, s, 'schieber', 4);
    expect(solveStoryTask(c, s, 'messen', 'marke', '50', 5)).toMatchObject({ correct: false, state: s });
    s = solveStoryTask(c, s, 'messen', 'marke', '75', 5).state;
    s = solveStoryTask(c, s, 'messen', 'fehlt', '1/4 m', 6).state;
    expect(completeStep(c, s, 'plan', 7)).toBe(s); // ohne Wahl geht es nicht weiter
    s = completeStep(c, s, 'plan', 7, 'zahnraeder');
    expect(open(s)).toEqual(['zahnrad']);
    expect(stepStatus(c, s, c.steps.find((x) => x.id === 'bretter')!, 7)).toBe('skipped');
    expect(solveStoryTask(c, s, 'zahnrad', 'zaehne', '216', 8).hint).toContain('früher');
    s = solveStoryTask(c, s, 'zahnrad', 'zaehne', '36', 8).state;
    s = solveStoryTask(c, s, 'zahnrad', 'runden', '3', 9).state;
    s = solveStoryTask(c, s, 'fest', 'achtel', '2', 10).state;
    s = solveStoryTask(c, s, 'fest', 'hoehe', '3/4', 11).state;
    expect(chapterDone(c, s)).toBe(true);
    expect(chapterProgress(c, s)).toEqual({ done: 8, total: 8 });
    expect(open(s, 11 + 7 * DAY - 1)).toEqual([]);
    expect(open(s, 11 + 7 * DAY)).toEqual(['besuch']);
    expect(open(s, 11 + 3000 * DAY)).toEqual(['besuch']);
  });

  it('Zusammenführen ist kommutativ und idempotent, die frühere Wahl gilt, unbekannte Fakten bleiben', () => {
    const a = playStory(c, { weg: 'schaufeln' }, 100);
    const b = sanitizeStoryFacts({ version: 2, facts: { ...playStory(c, { weg: 'zahnraeder' }, 50).facts, 'neu:schritt:spaeter': 3, 'Kaputt!': 1, x: 'y' } });
    const m = mergeStoryFacts(a, b);
    expect(sameStoryFacts(m, mergeStoryFacts(b, a))).toBe(true);
    expect(sameStoryFacts(m, mergeStoryFacts(m, a))).toBe(true);
    expect(chosenOption(c, m, 'weg')).toBe('zahnraeder');
    expect(m.facts['neu:schritt:spaeter']).toBe(3);
    expect(Object.keys(m.facts)).not.toContain('Kaputt!');
    for (const key of Object.keys(a.facts)) expect(m.facts[key]).toBeDefined();
    expect(chapterDone(c, m)).toBe(true);
  });

  it('Welt-Ereignisse schließen nur offene Schritte ab', () => {
    expect(applyStoryWorldEvent(STORY_CHAPTERS, emptyStoryFacts(), 'muehle:rad', 1)).toEqual(emptyStoryFacts());
    let s = applyStoryWorldEvent(STORY_CHAPTERS, emptyStoryFacts(), 'muehle:biber', 1);
    s = applyStoryWorldEvent(STORY_CHAPTERS, s, 'muehle:rad', 2);
    expect(s.facts[stepFact('muehle', 'rad')]).toBe(2);
  });

  it('die Prüfungen lehnen Sackgassen und Druck ab', () => {
    const broken = (chapter: StoryChapter) => () => storyContractChecks([chapter]).forEach((check) => check.run());
    expect(broken({ ...c, steps: c.steps.map((x) => (x.id === 'fest' ? { ...x, afterAny: ['bretter'] } : x)) })).toThrow();
    expect(broken({ ...c, text: 'Beeil dich!' })).toThrow(/Druckwort/);
    expect(broken({ ...c, steps: c.steps.map((x) => (x.id === 'rad' ? { ...x, after: ['fest'] } : x)) })).toThrow();
  });
});
