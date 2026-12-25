import { MILL_CHAPTER, applyStoryWorldEvent, emptyStoryFacts, playStory, solveStoryTask, completeStep, stepStatus } from '@brett-und-blatt/quests';
import { MUEHLE_STATIONEN } from '@brett-und-blatt/world-mutschelbach';
import { describe, expect, it } from 'vitest';
import { STEP_STATION, millPlaceInfo, millWorldState, stepAt } from '../src/lib/muehleWelt';

describe('Die Mühle in der Welt (#2452)', () => {
  it('ordnet jedem Schritt eine Stelle zu, Welt-Ereignisse passen zur Stelle', () => {
    for (const step of MILL_CHAPTER.steps) {
      expect(MUEHLE_STATIONEN, step.id).toContain(STEP_STATION[step.id]);
      if (step.world) expect(step.world).toBe(`muehle:${STEP_STATION[step.id]}`);
    }
  });

  it('zeigt vor dem Beginn auf Biber und lässt das Rad stehen', () => {
    const leer = emptyStoryFacts();
    expect(millWorldState(leer, 0)).toEqual({ offen: false, gans: false, ziele: ['biber'] });
    expect(millPlaceInfo(leer, 'biber', 0).knopf).toBe('Reden');
    expect(millPlaceInfo(leer, 'rad', 0).knopf).toBeUndefined();
    const nachher = applyStoryWorldEvent([MILL_CHAPTER], leer, 'muehle:biber', 1);
    expect(millWorldState(nachher, 1).ziele).toEqual(['rad', 'pegel', 'schieber']);
    expect(millWorldState(nachher, 1).hinweis).toBe('Mühle: zum Rad (1 von 8)');
  });

  it('dreht nach dem Finale das Rad und holt die Bäckerin, mit Besuch eine Woche später', () => {
    const DAY = 86_400_000;
    let s = emptyStoryFacts();
    for (const e of ['biber', 'rad', 'pegel', 'schieber']) s = applyStoryWorldEvent([MILL_CHAPTER], s, `muehle:${e}`, 1);
    for (const task of MILL_CHAPTER.steps.find((x) => x.id === 'messen')!.tasks!) s = solveStoryTask(MILL_CHAPTER, s, 'messen', task.id, task.answer, 1).state;
    expect(stepAt(s, 'biber', 1)?.id).toBe('plan');
    s = completeStep(MILL_CHAPTER, s, 'plan', 1, 'schaufeln');
    expect(millWorldState(s, 1).ziele).toEqual(['rad']);
    for (const step of ['bretter', 'fest']) for (const task of MILL_CHAPTER.steps.find((x) => x.id === step)!.tasks!) s = solveStoryTask(MILL_CHAPTER, s, step, task.id, task.answer, 1).state;
    expect(millWorldState(s, 1)).toEqual({ offen: true, gans: true, ziele: [] });
    expect(millPlaceInfo(s, 'gans', 1).text).toContain('Woche');
    expect(millWorldState(s, 8 * DAY).ziele).toEqual(['gans']);
    const fertig = playStory(MILL_CHAPTER, { weg: 'zahnraeder' });
    expect(stepStatus(MILL_CHAPTER, fertig, MILL_CHAPTER.steps.at(-1)!, 1e12)).toBe('done');
    expect(millWorldState(fertig, 1e12).offen).toBe(true);
  });
});
