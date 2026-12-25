import { MARKET_CHAPTER, emptyStoryFacts, playStory } from '@brett-und-blatt/quests';
import { MARKT_STATIONEN } from '@brett-und-blatt/world-mutschelbach';
import { describe, expect, it } from 'vitest';
import { MARKT_STEP_STATION, marktPlaceInfo, marktWorldState } from '../src/lib/marktWelt';

describe('Der Markttag in der Welt (#2452)', () => {
  it('ordnet jedem Schritt eine Stelle zu, Welt-Ereignisse passen zur Stelle', () => {
    for (const step of MARKET_CHAPTER.steps) {
      expect(MARKT_STATIONEN, step.id).toContain(MARKT_STEP_STATION[step.id]);
      if (step.world) expect(step.world).toBe(`markt:${MARKT_STEP_STATION[step.id]}`);
    }
  });

  it('zeigt vor dem Beginn auf Gans und nach einer Woche wieder', () => {
    const DAY = 86_400_000;
    expect(marktWorldState(emptyStoryFacts(), 0)).toEqual({ ziele: ['gans'] });
    expect(marktPlaceInfo(emptyStoryFacts(), 'igel', 0).knopf).toBeUndefined();
    const fertig = playStory(MARKET_CHAPTER, { hilfe: 'kasse' });
    const kurz = { version: 1 as const, facts: Object.fromEntries(Object.entries(fertig.facts).filter(([k]) => !k.includes('besuch'))) };
    const ende = Math.max(...Object.values(kurz.facts));
    expect(marktWorldState(kurz, ende + DAY).ziele).toEqual([]);
    expect(marktPlaceInfo(kurz, 'gans', ende + DAY).text).toContain('Woche');
    expect(marktWorldState(kurz, ende + 8 * DAY).ziele).toEqual(['gans']);
  });
});
