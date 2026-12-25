import { beforeEach, describe, expect, it, vi } from 'vitest';
import { answerToolResult, parseAnswerTool } from '../packages/engine/src';

// Geschichten (#2452): Kapitel gegen die Engine prüfen, Speicher je Pass und eigener Pass-Block.
const data = new Map<string, string>();
vi.stubGlobal('window', {
  localStorage: {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    key: (i: number) => [...data.keys()][i] ?? null,
    get length() {
      return data.size;
    },
  },
  addEventListener() {},
  removeEventListener() {},
});
vi.mock('../apps/web/src/lib/playerPass', () => ({ passSyncSoon: () => undefined }));

const { STORY_KEY, loadStory, reportStoryWorldEvent, saveStory, storyMatch } = await import('../apps/web/src/lib/questStory');
const { SCOPED_KEYS, passBook } = await import('../apps/web/src/lib/passes');
const { STORY_CHAPTERS, MILL_CHAPTER, emptyStoryFacts, playStory, storyContractChecks, stepFact } = await import('../packages/quests/src');

const toolResult = (spec: string): string | null => {
  const tool = parseAnswerTool(spec);
  return typeof tool === 'string' || !tool ? null : answerToolResult(tool);
};

describe('Kapitel gegen die Engine (Antwortprüfung und Werkzeuge)', () => {
  for (const check of storyContractChecks(STORY_CHAPTERS, { match: storyMatch, toolResult })) it(check.name, check.run);
  it('gleichwertige Brüche und Einheiten zählen, falsche nicht', () => {
    for (const ok of ['1/4', '2/8', '0,25', '1/4 m']) expect(storyMatch(ok, '1/4')).toBe(true);
    expect(storyMatch('3/8 l', '3/8')).toBe(true);
    expect(storyMatch('1/2', '1/4')).toBe(false);
  });
});

describe('Speicher der Geschichten', () => {
  beforeEach(() => data.clear());

  it('gehört zum Pass, wächst nur und überschreibt nichts', () => {
    expect(SCOPED_KEYS).toContain(STORY_KEY);
    saveStory(playStory(MILL_CHAPTER, { weg: 'schaufeln' }, 5, storyMatch));
    const before = Object.keys(loadStory().facts).length;
    saveStory(emptyStoryFacts());
    expect(Object.keys(loadStory().facts).length).toBe(before);
  });

  it('der Quest-Block bleibt unberührt', () => {
    data.set('brett-und-blatt:quests', '{"version":1}');
    reportStoryWorldEvent('muehle:biber', 7);
    expect(loadStory().facts[stepFact('muehle', 'auftrag')]).toBe(7);
    expect(data.get('brett-und-blatt:quests')).toBe('{"version":1}');
  });

  it('ein Gast speichert nichts', () => {
    passBook.createNew({ name: '', avatar: '', hasCode: false }, { guest: true });
    expect(passBook.activeIsGuest()).toBe(true);
    data.delete(STORY_KEY);
    reportStoryWorldEvent('muehle:biber', 7);
    expect(data.has(STORY_KEY)).toBe(false);
    expect(loadStory().facts[stepFact('muehle', 'auftrag')]).toBe(7);
  });
});
