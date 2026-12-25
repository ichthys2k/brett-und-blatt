import { describe, expect, it } from 'vitest';
import { BELL_CHAPTER as c, chapterDone, chapterProgress, emptyStoryFacts, playStory, solveStoryTask, completeStep, visibleLines } from '../packages/quests/src';

// Glocke (#2452): Leseaufgaben mit Auswahl; die Vertragsprüfungen laufen über alle Kapitel in quest-geschichten.test.ts.
const tasks = c.steps.flatMap((s) => (s.tasks ?? []).map((t) => ({ key: `${s.id}/${t.id}`, task: t })));

describe('Wer hat die Glocke versteckt?', () => {
  it('jede Lösung steht in ihrer Auswahl, Fehlerhinweise gehören zu falschen Antworten', () => {
    for (const { key, task } of tasks) {
      const values = task.options!.map((o) => o.value);
      expect(values.length, key).toBeGreaterThanOrEqual(3);
      expect(values, key).toContain(task.answer);
      for (const wrong of Object.keys(task.wrong ?? {})) expect(values.filter((v) => v !== task.answer), key).toContain(wrong);
    }
  });

  it('hat auf beiden Wegen 14 Aufgaben bis zum Finale und eine beim Besuch', () => {
    for (const spur of ['raeder', 'zettel']) {
      const s = playStory(c, { spur });
      const solved = Object.keys(s.facts).filter((k) => k.startsWith('glocke:aufgabe:'));
      expect(solved.filter((k) => !k.includes(':besuch:'))).toHaveLength(14);
      expect(solved).toHaveLength(15);
      expect(chapterDone(c, s)).toBe(true);
      const { done, total } = chapterProgress(c, s);
      expect(done).toBe(total);
    }
  });

  it('eine falsche Wahl gibt einen Hinweis und sperrt nichts', () => {
    let s = completeStep(c, completeStep(c, emptyStoryFacts(), 'auftrag', 1), 'turm', 1);
    const falsch = solveStoryTask(c, s, 'zeit', 'wann', 'davor', 1);
    expect(falsch).toMatchObject({ correct: false, state: s });
    expect(falsch.hint).toBeTruthy();
    // Auswahlen werden genau verglichen, nicht wie Getipptes (Einheiten, Leerzeichen).
    expect(solveStoryTask(c, s, 'zeit', 'wann', 'nacht m', 1).correct).toBe(false);
    s = solveStoryTask(c, s, 'zeit', 'wann', 'nacht', 1).state;
    expect(solveStoryTask(c, s, 'zeit', 'gesehen', 'spuren', 1).correct).toBe(true);
  });

  it('nennt im Finale beim Zettel-Weg die Unterschrift „B.“', () => {
    const finale = c.steps.find((s) => s.id === 'finale')!;
    const text = (spur: string) => visibleLines(c, playStory(c, { spur }), finale.lines).map((l) => l.text).join(' ');
    expect(text('zettel')).toContain('„B.“');
    expect(text('raeder')).not.toContain('„B.“');
  });
});
