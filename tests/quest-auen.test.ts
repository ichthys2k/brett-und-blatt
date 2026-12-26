import { describe, expect, it } from 'vitest';
import { MEADOW_CHAPTER as c, chapterDone, chapterProgress, completeStep, emptyStoryFacts, playStory, solveStoryTask, visibleLines } from '../packages/quests/src';

// Echaz-Auen (#2452): die Vertragsprüfungen laufen über alle Kapitel in quest-geschichten.test.ts.
const step = (id: string) => c.steps.find((s) => s.id === id)!;
const column = (id: string, i: number) => step(id).table!.rows.map((r) => Number(r[i]));
const answer = (s: string, t: string) => step(s).tasks!.find((x) => x.id === t)!.answer;

describe('Die Echaz-Auen', () => {
  it('die getippten Lösungen folgen aus den Tabellen', () => {
    const tuempel = column('zaehlung', 1);
    expect(answer('zaehlung', 'weniger')).toBe(String(tuempel[0]! - tuempel[2]!));
    expect(answer('zaehlung', 'weibchen')).toBe(String(tuempel[2]));
    expect(answer('wasser', 'grad')).toBe(String(column('wasser', 1)[2]! - column('wasser', 2)[2]!));
    expect(answer('wiese', 'summe')).toBe(String(column('wiese', 2).reduce((a, b) => a + b)));
  });

  it('hat auf beiden Wegen 15 Aufgaben bis zum Finale und eine beim Besuch', () => {
    for (const blick of ['wasser', 'wiese']) {
      const s = playStory(c, { blick });
      const solved = Object.keys(s.facts).filter((k) => k.startsWith('auen:aufgabe:'));
      expect(solved.filter((k) => !k.includes(':besuch:'))).toHaveLength(15);
      expect(solved).toHaveLength(16);
      expect(chapterDone(c, s)).toBe(true);
      const { done, total } = chapterProgress(c, s);
      expect(done).toBe(total);
    }
  });

  it('typische Fehler bekommen eigene Hinweise, ohne die Lösung zu nennen', () => {
    let s = completeStep(c, emptyStoryFacts(), 'auftrag', 1);
    const summe = solveStoryTask(c, s, 'zaehlung', 'weniger', '16', 1);
    expect(summe).toMatchObject({ correct: false, state: s });
    expect(summe.hint).toContain('Summe');
    expect(solveStoryTask(c, s, 'zaehlung', 'weniger', '4', 1).hint).not.toContain('8');
    s = solveStoryTask(c, s, 'zaehlung', 'weniger', ' 8 ', 1).state;
    expect(solveStoryTask(c, s, 'zaehlung', 'vergleich', 'tuempel', 1).correct).toBe(true);
  });

  it('erzählt im Finale, was der andere Zweig ergab', () => {
    const text = (blick: string) => visibleLines(c, playStory(c, { blick }), step('finale').lines).map((l) => l.text).join(' ');
    expect(text('wasser')).toContain('in der Wiese gezählt');
    expect(text('wiese')).toContain('gemessen');
  });
});
