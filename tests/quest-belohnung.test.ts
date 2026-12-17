import { beforeEach, describe, expect, it, vi } from 'vitest';

// Belohnungsauswahl aus drei Teilen der Spielfigur (Q2.2, #1665): Wahl, Doppelwahl, ungültiger Index, Zusammenführen.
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
vi.mock('../apps/web/src/lib/chronikStore', () => ({ rememberReplay: () => undefined }));

const { rowsFor, saveRows } = await import('../apps/web/src/lib/passRecorder');
const { loadQuests } = await import('../apps/web/src/lib/questStore');
const { BUILTIN_QUESTS } = await import('../apps/web/src/lib/questCatalog');
const { chooseQuestReward, payClaimed, rewardPartKey } = await import('../apps/web/src/lib/questRewards');
const { loadBrezelbach } = await import('../apps/web/src/lib/brezelbachStore');
const { shopOwned } = await import('../packages/brezelbach/src');
const { mergeQuestStates, claimQuestReward, emptyQuestState, questContractChecks } = await import('../packages/quests/src');
const { shopTier, FIGURE_PART_SLOTS, figureLabel } = await import('../packages/engine/src');
const { choosableEntries, chosenText } = await import('../apps/web/src/console/quests/questBook');

const first = BUILTIN_QUESTS.find((d) => d.id === 'erstes-mal:partie')!;
const mia = { kind: 'human' as const, name: 'Mia' };
const bot = { kind: 'bot' as const, name: 'Computer', level: 'easy' as const };
const play = () => saveRows(rowsFor({ gameId: 'chess', sessionId: 's1', result: { kind: 'win', winners: [0] }, seats: [mia, bot], endedAt: 5000, durationMs: 1000 }), [mia, bot]);
const owned = () => shopOwned(loadBrezelbach());

describe('Belohnungsauswahl (#1665)', () => {
  beforeEach(() => data.clear());

  it('die eingebauten Auswahlen: je drei verschiedene Teile des Ladens, ohne Überschneidung, Vertragsprüfung grün', () => {
    const choices = BUILTIN_QUESTS.filter((d) => d.rewardChoice);
    expect(choices.map((d) => d.id)).toEqual(expect.arrayContaining(['erstes-mal:partie', 'erstes-mal:sieg', 'erstes-mal:online', 'erstes-mal:schwer', 'rubrik:brett', 'rubrik:karten', 'rubrik:familie', 'rubrik:mathe']));
    const slots = new Set([...FIGURE_PART_SLOTS.map((s) => s.key)]);
    const all: string[] = [];
    for (const def of choices) {
      expect(def.rewards).toHaveLength(3);
      for (const reward of def.rewards!) {
        const key = rewardPartKey(reward)!;
        expect(key, `${def.id} ${JSON.stringify(reward)}`).toBeTruthy();
        const [slot, form] = key.split(':') as [string, string];
        expect(slots.has(slot)).toBe(true);
        expect(['schlicht', 'schoen']).toContain(shopTier(slot, form));
        expect(figureLabel(slot, form)).not.toBe(form);
        all.push(key);
      }
    }
    expect(new Set(all).size).toBe(all.length);
    for (const check of questContractChecks(BUILTIN_QUESTS)) check.run();
  });

  it('vor dem Abschluss und mit ungültigem Index passiert nichts', () => {
    expect(chooseQuestReward(first, 0)).toBe(false);
    play();
    for (const bad of [-1, 3, 1.5, Number.NaN]) expect(chooseQuestReward(first, bad)).toBe(false);
    expect(loadQuests().claimed).toEqual({});
    expect(owned().size).toBe(0);
  });

  it('die Wahl gilt nur einmal; das Teil gehört dem Pass, ein zweiter Versuch ändert nichts', () => {
    play();
    expect(loadQuests().done[first.id]).toBe(5000);
    expect(chooseQuestReward(first, 1)).toBe(true);
    expect(loadQuests().claimed[first.id]).toBe(1);
    expect([...owned()]).toEqual(['brille:rund']);
    expect(chooseQuestReward(first, 2)).toBe(false);
    expect(chooseQuestReward(first, 1)).toBe(false);
    expect(loadQuests().claimed[first.id]).toBe(1);
    expect([...owned()]).toEqual(['brille:rund']);
  });

  it('payClaimed holt ein gewähltes, aber fehlendes Teil nach (Abgleich), doppelt nichts', () => {
    const claimed = { ...emptyQuestState(), done: { [first.id]: 1 }, claimed: { [first.id]: 2 } };
    expect(payClaimed(claimed, BUILTIN_QUESTS)).toEqual(['extra:schal']);
    expect([...owned()]).toEqual(['extra:schal']);
    expect(payClaimed(claimed, BUILTIN_QUESTS)).toEqual([]);
  });

  it('Zusammenführen zweier Geräte: Wahl und Abschluss bleiben, beide Teile bleiben im Besitz', () => {
    const a = claimQuestReward({ ...emptyQuestState(), done: { [first.id]: 100 } }, first, 0)!.state;
    const b = claimQuestReward({ ...emptyQuestState(), done: { [first.id]: 200 } }, first, 1)!.state;
    const merged = mergeQuestStates(a, b);
    expect(merged.claimed[first.id]).toBe(0);
    expect(mergeQuestStates(b, a).claimed[first.id]).toBe(0);
    expect(merged.done[first.id]).toBe(100);
    // Nur ein Gerät hat gewählt: die Wahl geht durch das Zusammenführen nicht verloren.
    expect(mergeQuestStates(a, claimQuestReward({ ...emptyQuestState(), done: { [first.id]: 100 } }, first, 0)!.state).claimed[first.id]).toBe(0);
    expect(mergeQuestStates(emptyQuestState(), a).claimed[first.id]).toBe(0);
    expect(claimQuestReward(merged, first, 2)).toBeNull();
  });

  it('Anzeige: noch zu wählen und gewählter Text', () => {
    const entry = { def: first, view: { status: 'done' as const, goals: [] } };
    expect(choosableEntries([entry], {})).toHaveLength(1);
    expect(choosableEntries([entry], { [first.id]: 0 })).toHaveLength(0);
    expect(chosenText(first, 0)).toContain('Mütze');
    expect(chosenText(first, undefined)).toBeNull();
  });
});
