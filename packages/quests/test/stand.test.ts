import { describe, expect, it } from 'vitest';
import { applyQuestEvent, emptyQuestState, questContractChecks, type QuestDef } from '../src';

/* Ereignis customerServed (#1769): Der Brezelstand zählt nur richtig bediente Kundschaft. */

describe('Ereignis customerServed in Quests', () => {
  const T = 1_800_000_000_000;
  const quest: QuestDef = {
    id: 'stand:test',
    title: 'Ein Tag am Stand',
    text: 'Bediene drei Kundinnen oder Kunden.',
    source: 'builtin',
    goals: [{ id: 'kundschaft', text: 'Bediene 3 Kundinnen und Kunden', match: { kind: 'customerServed', stand: 'brezelstand' }, target: 3 }],
    rewards: [{ kind: 'backzeit', minutes: 15 }],
  };
  it('zählt nur den eigenen Stand, bis zum Ziel, danach nie doppelt', () => {
    for (const check of questContractChecks([quest])) check.run();
    let state = emptyQuestState();
    state = applyQuestEvent(state, [quest], { kind: 'customerServed', at: T, stand: 'anderer' }).state;
    expect(state.progress['stand:test']).toBeUndefined();
    state = applyQuestEvent(state, [quest], { kind: 'customerServed', at: T, stand: 'brezelstand' }).state;
    state = applyQuestEvent(state, [quest], { kind: 'customerServed', at: T + 1, stand: 'brezelstand' }).state;
    expect(state.progress['stand:test']?.kundschaft?.n).toBe(2);
    const last = applyQuestEvent(state, [quest], { kind: 'customerServed', at: T + 2, stand: 'brezelstand' });
    expect(last.completed).toEqual(['stand:test']);
    expect(applyQuestEvent(last.state, [quest], { kind: 'customerServed', at: T + 3, stand: 'brezelstand' }).completed).toEqual([]);
  });
});
