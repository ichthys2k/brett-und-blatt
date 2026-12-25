import { BELL_CHAPTER, emptyStoryFacts, playStory, stepFact } from '@brett-und-blatt/quests';
import { GLOCKE_STATIONEN } from '@brett-und-blatt/world-mutschelbach';
import { describe, expect, it } from 'vitest';
import { GLOCKE_STEP_STATION, glockePlaceInfo, glockeWorldState } from '../src/lib/glockeWelt';

describe('Die Glocke in der Welt (#2452)', () => {
  it('ordnet jedem Schritt eine Stelle zu, Welt-Ereignisse passen zur Stelle', () => {
    for (const step of BELL_CHAPTER.steps) {
      expect(GLOCKE_STATIONEN, step.id).toContain(GLOCKE_STEP_STATION[step.id]);
      if (step.world) expect(step.world).toBe(`glocke:${GLOCKE_STEP_STATION[step.id]}`);
    }
  });

  it('zeigt vor dem Beginn auf die Eule, den Schuppen erst später', () => {
    expect(glockeWorldState(emptyStoryFacts(), 0)).toEqual({ ziele: ['eule'], schuppen: false, gefunden: false });
    expect(glockePlaceInfo(emptyStoryFacts(), 'igel', 0).knopf).toBeUndefined();
    const fertig = playStory(BELL_CHAPTER, { spur: 'zettel' });
    expect(glockeWorldState(fertig, Number.MAX_SAFE_INTEGER)).toMatchObject({ schuppen: true, gefunden: true });
    const bis = { version: 1 as const, facts: Object.fromEntries(Object.entries(fertig.facts).filter(([k]) => k !== stepFact('glocke', 'finale') && !k.includes(':finale:') && !k.includes('besuch'))) };
    expect(glockeWorldState(bis, 1)).toMatchObject({ ziele: ['biber'], schuppen: true, gefunden: false });
  });
});
