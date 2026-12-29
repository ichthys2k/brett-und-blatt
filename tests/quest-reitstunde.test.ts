/*
 * „Reitstunde auf dem Gestüt“: Das Pferd meldet genau die Teile, die das Kapitel verlangt, und das Gestüt ist in der
 * erzeugten Stadt frei.
 */
import { describe, expect, it } from 'vitest';
import { RIDING_CHAPTER, chapterDone, completeStep, doStoryDeed, emptyStoryFacts, openSteps, solveStoryTask } from '../packages/quests/src';
import { auftragsBau, externerTeil } from '../packages/worlds/mutschelbach/src/auftraege';
import { PFERD_AUFTRAEGE } from '../packages/worlds/mutschelbach/src/auftragsDaten';
import { GESTUET } from '../packages/worlds/mutschelbach/src/ui/usePferd';
import { holeSpielWelt } from '../packages/worlds/mutschelbach/src/welt';

const daten = PFERD_AUFTRAEGE[0]!;

describe('Reitstunde', () => {
  it('lässt sich mit den Meldungen des Pferds durchspielen', () => {
    let state = emptyStoryFacts();
    for (let runde = 0; runde < 20 && !chapterDone(RIDING_CHAPTER, state); runde += 1) {
      const step = openSteps(RIDING_CHAPTER, state, 1)[0]!;
      if (step.deed) {
        const erledigt = new Set<string>();
        for (let i = 0; i < step.deed.parts.length; i += 1) {
          const art = step.deed.parts[i]!.replace(/-\d+$/, '');
          const r = externerTeil(daten, erledigt, { art: 'pferd', teil: art })!;
          erledigt.add(r.teil);
          state = doStoryDeed(RIDING_CHAPTER, state, step.id, r.teil, 1);
        }
      } else if (step.tasks) {
        for (const t of step.tasks) state = solveStoryTask(RIDING_CHAPTER, state, step.id, t.id, t.answer, 1).state;
      } else state = completeStep(RIDING_CHAPTER, state, step.id, 1);
    }
    expect(chapterDone(RIDING_CHAPTER, state)).toBe(true);
    expect([...daten.mechanik.art === 'extern' ? daten.mechanik.teile : []].sort()).toEqual(RIDING_CHAPTER.steps.flatMap((s) => s.deed?.parts ?? []).sort());
  });

  it('Stallmeisterin und Gestüt haben Platz in der Welt', () => {
    const bau = auftragsBau(holeSpielWelt(), daten);
    expect(bau).not.toBeNull();
    const geber = bau!.stationen.geber!;
    expect(geber.x).toBeCloseTo(daten.geber.platz[0], 0);
    expect(Math.hypot(geber.x - GESTUET[0], geber.z - GESTUET[1])).toBeGreaterThan(5);
    const welt = holeSpielWelt();
    expect(welt.kollision.blockedAt(GESTUET[0], GESTUET[1], 1.5, welt.relief.y(...GESTUET) + 0.35)).toBe(false);
  });
});
