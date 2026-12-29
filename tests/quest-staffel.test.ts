/* Staffelung der Aufträge (#2452): jeder hat genau eine Stufe, anfangs warten wenige, Angefangenes bleibt da. */
import { describe, expect, it } from 'vitest';
import { ERRAND_CHAPTERS, STAFFEL, completeStep, emptyStoryFacts, errandMissing } from '../packages/quests/src';

describe('Staffelung der Aufträge', () => {
  it('jeder Auftrag steht in genau einer Stufe', () => {
    expect(STAFFEL.flatMap((s) => s.ids).sort()).toEqual(ERRAND_CHAPTERS.map((c) => c.id).sort());
  });

  it('jede Stufe ist mit den früheren erreichbar', () => {
    let frueher = 0;
    for (const s of STAFFEL) {
      expect(s.ab).toBeLessThanOrEqual(frueher);
      frueher += s.ids.length;
    }
  });

  it('anfangs warten vier; ein angefangener bleibt da', () => {
    const leer = emptyStoryFacts();
    expect(ERRAND_CHAPTERS.filter((c) => errandMissing(c, leer) === 0).map((c) => c.id)).toEqual(['mehlsaecke', 'wortkisten', 'froschlaich', 'stadtpost']);
    const berg = ERRAND_CHAPTERS.find((c) => c.id === 'steinmaennchen')!;
    expect(errandMissing(berg, leer)).toBe(12);
    const begonnen = completeStep(berg, leer, berg.steps[0]!.id, 1000);
    expect(errandMissing(berg, begonnen)).toBe(0);
  });
});
