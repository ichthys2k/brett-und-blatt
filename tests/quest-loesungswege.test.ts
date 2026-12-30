import { describe, expect, it } from 'vitest';
import { STORY_CHAPTERS, STORY_LEVELS, TASK_WAYS, chapterAtLevel } from '../packages/quests/src';

describe('Lösungswege', () => {
  it('jede Quest-Aufgabe jeder Stufe hat einen Rechenweg', () => {
    const ohne = new Set<string>();
    for (const c of STORY_CHAPTERS) for (const l of STORY_LEVELS) for (const s of chapterAtLevel(c, l).steps) for (const t of s.tasks ?? []) if (!TASK_WAYS[t.prompt]) ohne.add(`${c.id}/${t.id}`);
    expect([...ohne]).toEqual([]);
  });
});
