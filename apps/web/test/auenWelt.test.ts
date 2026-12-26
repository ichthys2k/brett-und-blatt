import { MEADOW_CHAPTER, emptyStoryFacts, playStory, stepFact } from '@brett-und-blatt/quests';
import { FROSCH_STATIONEN } from '@brett-und-blatt/world-mutschelbach';
import { describe, expect, it } from 'vitest';
import { AUEN_STEP_STATION, auenPlaceInfo, auenWorldState } from '../src/lib/auenWelt';

describe('Die Echaz-Auen in der Welt (#2452)', () => {
  it('ordnet jedem Schritt eine Stelle zu, Welt-Ereignisse passen zur Stelle', () => {
    expect(Object.keys(AUEN_STEP_STATION).sort()).toEqual(MEADOW_CHAPTER.steps.map((s) => s.id).sort());
    for (const step of MEADOW_CHAPTER.steps) {
      expect(FROSCH_STATIONEN, step.id).toContain(AUEN_STEP_STATION[step.id]);
      if (step.world) expect(step.world).toBe(`auen:${AUEN_STEP_STATION[step.id]}`);
    }
  });

  it('zeigt vor dem Beginn auf Herrn Igel und vor dem Finale auf Biber', () => {
    expect(auenWorldState(emptyStoryFacts(), 0)).toEqual({ ziele: ['igel'] });
    expect(auenPlaceInfo(emptyStoryFacts(), 'biber', 0).knopf).toBeUndefined();
    const fertig = playStory(MEADOW_CHAPTER, { blick: 'wiese' });
    const bis = { version: 1 as const, facts: Object.fromEntries(Object.entries(fertig.facts).filter(([k]) => k !== stepFact('auen', 'finale') && !k.includes(':finale:') && !k.includes('besuch'))) };
    expect(auenWorldState(bis, 1).ziele).toEqual(['biber']);
  });
});
