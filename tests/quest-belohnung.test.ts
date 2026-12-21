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
const { loadQuests, saveQuests } = await import('../apps/web/src/lib/questStore');
const { saveBrezelbach, updateBrezelbach } = await import('../apps/web/src/lib/brezelbachStore');
const { BUILTIN_QUESTS } = await import('../apps/web/src/lib/questCatalog');
const { chooseQuestReward, claimQuest, payClaimed, rewardPartKey, backzeitWaits } = await import('../apps/web/src/lib/questRewards');
const { loadBrezelbach } = await import('../apps/web/src/lib/brezelbachStore');
const { shopOwned, applyQuestBackzeit, createBrezelbach, dayKey, secondsOn, rewardRoomSeconds, DAILY_CAP_SECONDS, questBackzeitBooked } = await import('../packages/brezelbach/src');
const { mergeQuestStates, mergeQuestStatesForSync, claimQuestReward, emptyQuestState, questContractChecks } = await import('../packages/quests/src');
const { shopTier, FIGURE_PART_SLOTS, figureLabel } = await import('../packages/engine/src');
const { choosableEntries, chosenText, collectableEntries, backzeitNote } = await import('../apps/web/src/console/quests/questBook');

const first = BUILTIN_QUESTS.find((d) => d.id === 'erstes-mal:partie')!;
const mia = { kind: 'human' as const, name: 'Mia' };
const bot = { kind: 'bot' as const, name: 'Computer', level: 'easy' as const };
const play = () => saveRows(rowsFor({ gameId: 'chess', sessionId: 's1', result: { kind: 'win', winners: [0] }, seats: [mia, bot], endedAt: 5000, durationMs: 1000 }), [mia, bot]);
const owned = () => shopOwned(loadBrezelbach());

describe('Belohnungsauswahl (#1665)', () => {
  beforeEach(() => data.clear());

  it('die eingebauten Auswahlen: je drei verschiedene Teile des Ladens, ohne Überschneidung, Vertragsprüfung grün', () => {
    const choices = BUILTIN_QUESTS.filter((d) => d.rewardChoice && d.rewards!.every((r) => r.kind === 'figurePart'));
    expect(choices.map((d) => d.id)).toEqual(expect.arrayContaining(['erstes-mal:partie', 'erstes-mal:sieg', 'erstes-mal:online', 'erstes-mal:schwer', 'rubrik:brett', 'rubrik:karten', 'rubrik:familie', 'rubrik:mathe']));
    // Neben den Teilen der Figur gibt es die Fellmuster des Begleittiers (`muster`, Quest „Stillarbeits-Wiese“).
    const slots = new Set([...FIGURE_PART_SLOTS.map((s) => s.key), 'muster']);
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

describe('Backzeit-Belohnung mit Tagesration (#1666)', () => {
  const NOON = new Date(2026, 11, 17, 12, 0, 0).getTime();
  const quest = BUILTIN_QUESTS.find((d) => d.id === 'mit-menschen:zu-zweit')!;
  const doneState = (id = quest.id) => ({ ...emptyQuestState(), done: { [id]: 1 } });
  const today = () => secondsOn(loadBrezelbach(), dayKey(NOON));
  /** Lässt heute genau `roomMinutes` Minuten Platz in der Tagesration (Füllbuchung mit eigener Kennung). */
  const leaveRoom = (roomMinutes: number) => updateBrezelbach((state) => applyQuestBackzeit(state, 'x', `fuellung${roomMinutes}`, DAILY_CAP_SECONDS / 60 - roomMinutes, NOON).state);
  beforeEach(() => data.clear());

  it('acht eingebaute Quests schenken eine feste Backzeit (drei Bot-Stufen und Turnier aus Q2, drei mit Menschen, der Mutschelstand #1769, die Stillarbeits-Wiese #1771); Vertragsprüfung grün', () => {
    const fixed = BUILTIN_QUESTS.filter((d) => !d.rewardChoice && d.rewards?.some((r) => r.kind === 'backzeit'));
    expect(fixed.map((d) => d.id)).toEqual(['erstes-mal:mittel', 'erstes-mal:bezwinger', 'erstes-mal:turnier', 'mit-menschen:zu-zweit', 'mit-menschen:abwechslung', 'mit-menschen:online-vielfalt', 'stand:brezelstand', 'stille:wiese']);
    for (const d of fixed) {
      expect(d.rewardChoice).not.toBe(true);
      expect(d.rewards).toHaveLength(1);
    }
    for (const check of questContractChecks(BUILTIN_QUESTS)) check.run();
  });

  it('abholen bucht die Minuten, einmal; Marke im Quest-Stand und im Kassenbuch', () => {
    saveQuests(doneState());
    expect(claimQuest(quest, 1)).toBeNull();
    const payout = claimQuest(quest, 0, null, NOON)!;
    expect(payout.reward).toEqual({ kind: 'backzeit', minutes: 10 });
    expect(payout.backzeit).toEqual({ seconds: 600 });
    expect(payout.waiting).toBeUndefined();
    expect(today()).toBe(600);
    expect(loadQuests().claimed[quest.id]).toBe(0);
    expect(loadQuests().paid?.[quest.id]).toBe(NOON);
    expect(questBackzeitBooked(loadBrezelbach(), quest.id)).toBe(true);
    expect(claimQuest(quest, 0, null, NOON + 1000)).toBeNull();
    expect(today()).toBe(600);
  });

  it('noch nicht fertig: nichts', () => {
    expect(claimQuest(quest, 0, null, NOON)).toBeNull();
    expect(today()).toBe(0);
  });

  it('Ration voll oder fast voll: nichts wird gebucht, nichts gewählt, nichts markiert; die Belohnung bleibt abholbar (Q2.4)', () => {
    for (const room of [0, 9]) {
      data.clear();
      saveQuests(doneState());
      leaveRoom(room);
      const before = today();
      expect(before).toBe(DAILY_CAP_SECONDS - room * 60);
      expect(backzeitWaits(10, quest.id, NOON)).toBe(true);
      const payout = claimQuest(quest, 0, null, NOON)!;
      expect(payout).toEqual({ reward: { kind: 'backzeit', minutes: 10 }, waiting: true });
      expect(today()).toBe(before);
      expect(loadQuests().claimed).toEqual({});
      expect(loadQuests().paid).toBeUndefined();
      expect(questBackzeitBooked(loadBrezelbach(), quest.id)).toBe(false);
      // Weiter sichtbar unter „Belohnung abholen“, auch nach erneutem Versuch und nach payClaimed.
      expect(collectableEntries([{ def: quest, view: { status: 'done' as const, goals: [] } }], loadQuests().claimed)).toHaveLength(1);
      expect(claimQuest(quest, 0, null, NOON + 1000)!.waiting).toBe(true);
      expect(payClaimed(loadQuests(), BUILTIN_QUESTS, NOON)).toEqual([]);
      expect(loadQuests().claimed).toEqual({});
    }
  });

  it('genau passend wird ganz gebucht; danach wartet die nächste', () => {
    saveQuests(doneState());
    leaveRoom(10);
    expect(backzeitWaits(10, quest.id, NOON)).toBe(false);
    expect(claimQuest(quest, 0, null, NOON)!.backzeit).toEqual({ seconds: 600 });
    expect(today()).toBe(DAILY_CAP_SECONDS);
    const other = BUILTIN_QUESTS.find((d) => d.id === 'mit-menschen:online-vielfalt')!;
    saveQuests({ ...loadQuests(), done: { ...loadQuests().done, [other.id]: 2 } });
    expect(claimQuest(other, 0, null, NOON)!.waiting).toBe(true);
    expect(loadQuests().claimed[other.id]).toBeUndefined();
    expect(today()).toBe(DAILY_CAP_SECONDS);
  });

  it('Tageswechsel: am nächsten Tag ist die wartende Belohnung abholbar und wird ganz gebucht', () => {
    saveQuests(doneState());
    leaveRoom(0);
    expect(claimQuest(quest, 0, null, NOON)!.waiting).toBe(true);
    const tomorrow = NOON + 24 * 3600_000;
    expect(backzeitWaits(10, quest.id, tomorrow)).toBe(false);
    expect(claimQuest(quest, 0, null, tomorrow)!.backzeit).toEqual({ seconds: 600 });
    expect(secondsOn(loadBrezelbach(), dayKey(tomorrow))).toBe(600);
    expect(loadQuests().claimed[quest.id]).toBe(0);
    expect(loadQuests().paid?.[quest.id]).toBe(tomorrow);
    expect(claimQuest(quest, 0, null, tomorrow + 1000)).toBeNull();
    expect(secondsOn(loadBrezelbach(), dayKey(tomorrow))).toBe(600);
  });

  it('payClaimed: Wahl schon vermerkt, aber heute kein Platz – wartet, bucht nach Tageswechsel genau einmal', () => {
    const chosen = { ...emptyQuestState(), done: { [quest.id]: 1 }, claimed: { [quest.id]: 0 } };
    saveQuests(chosen);
    leaveRoom(5);
    const before = today();
    expect(payClaimed(chosen, BUILTIN_QUESTS, NOON)).toEqual([]);
    expect(today()).toBe(before);
    expect(loadQuests().paid).toBeUndefined();
    const tomorrow = NOON + 24 * 3600_000;
    expect(payClaimed(loadQuests(), BUILTIN_QUESTS, tomorrow)).toEqual([`backzeit:${quest.id}`]);
    expect(secondsOn(loadBrezelbach(), dayKey(tomorrow))).toBe(600);
    expect(payClaimed(loadQuests(), BUILTIN_QUESTS, tomorrow)).toEqual([]);
    expect(secondsOn(loadBrezelbach(), dayKey(tomorrow))).toBe(600);
  });

  it('nach dem Geräteabgleich wird nie doppelt gebucht', () => {
    // Ein anderes Gerät hat abgeholt und gebucht: Stand kommt mit Wahl und Marke, das Dorf aber ohne Kassenbuch-Eintrag.
    const synced = { ...emptyQuestState(), done: { [quest.id]: 1 }, claimed: { [quest.id]: 0 }, paid: { [quest.id]: 5 } };
    saveQuests(synced);
    expect(payClaimed(synced, BUILTIN_QUESTS, NOON)).toEqual([]);
    expect(today()).toBe(0);
    // Kassenbuch kennt die Buchung, nur die Marke fehlt: nichts buchen, Marke nachtragen.
    data.clear();
    saveQuests(doneState());
    const booked = claimQuest(quest, 0, null, NOON)!;
    expect(booked.backzeit?.seconds).toBe(600);
    const noMark = { ...loadQuests() };
    delete noMark.paid;
    saveQuests(noMark);
    expect(payClaimed(noMark, BUILTIN_QUESTS, NOON + 5)).toEqual([]);
    expect(today()).toBe(600);
    expect(loadQuests().paid?.[quest.id]).toBe(NOON + 5);
  });

  it('zwei Geräte: Gerät A hat gebucht, Gerät B kennt nur die Wahl – nach dem Abgleich bucht keines noch einmal', () => {
    const chosen = { ...emptyQuestState(), done: { [quest.id]: 1 }, claimed: { [quest.id]: 0 } };
    const deviceA = { ...chosen, paid: { [quest.id]: 50 } };
    for (const merged of [mergeQuestStatesForSync(deviceA, chosen), mergeQuestStatesForSync(chosen, deviceA)]) {
      expect(merged.paid?.[quest.id]).toBe(50);
      expect(merged.claimed[quest.id]).toBe(0);
      expect(merged.done[quest.id]).toBe(1);
      data.clear();
      saveQuests(merged);
      expect(payClaimed(merged, BUILTIN_QUESTS, NOON)).toEqual([]);
      expect(today()).toBe(0);
    }
    // Beide Geräte haben (offline) gebucht: die frühere Marke gilt, der Stand bleibt gleich, nichts wird verdoppelt.
    const deviceB = { ...chosen, paid: { [quest.id]: 20 } };
    const both = mergeQuestStatesForSync(deviceA, deviceB);
    expect(both.paid?.[quest.id]).toBe(20);
    expect(mergeQuestStatesForSync(both, both)).toEqual(both);
  });

  it('gewählt, aber weder gebucht noch markiert (Absturz): payClaimed bucht genau einmal nach', () => {
    const state = { ...emptyQuestState(), done: { [quest.id]: 1 }, claimed: { [quest.id]: 0 } };
    saveQuests(state);
    expect(payClaimed(state, BUILTIN_QUESTS, NOON)).toEqual([`backzeit:${quest.id}`]);
    expect(today()).toBe(600);
    expect(payClaimed(loadQuests(), BUILTIN_QUESTS, NOON)).toEqual([]);
    expect(payClaimed(state, BUILTIN_QUESTS, NOON)).toEqual([]);
    expect(today()).toBe(600);
  });

  it('die Marke im Quest-Stand schützt auch, wenn das Kassenbuch die Quest vergessen hat', () => {
    saveQuests(doneState());
    claimQuest(quest, 0, null, NOON);
    saveBrezelbach({ ...createBrezelbach() });
    expect(payClaimed(loadQuests(), BUILTIN_QUESTS, NOON)).toEqual([]);
    expect(today()).toBe(0);
  });

  it('Anzeige: abholbar, ruhige Meldungen', () => {
    const entry = { def: quest, view: { status: 'done' as const, goals: [] } };
    expect(collectableEntries([entry], {})).toHaveLength(1);
    expect(collectableEntries([entry], { [quest.id]: 0 })).toHaveLength(0);
    expect(collectableEntries([{ def: { ...quest, source: 'herald' as const }, view: entry.view }], {})).toHaveLength(0);
    expect(backzeitNote(10, { backzeit: { seconds: 600 } })).toEqual({ key: 'booked', minutes: '10 Min.' });
    expect(backzeitNote(20, { waiting: true })).toEqual({ key: 'waiting', minutes: '20 Min.' });
    expect(backzeitNote(10, undefined).key).toBe('off');
  });
});

describe('Belohnung der Bewohner-Quests (Welten-Ausbau 3.G)', () => {
  const NOON = new Date(2026, 11, 17, 12, 0, 0).getTime();
  const gans = BUILTIN_QUESTS.find((d) => d.id === 'welt:kloetzchenland:baeckerin')!;
  const done = () => ({ ...emptyQuestState(), done: { [gans.id]: 1 } });
  beforeEach(() => data.clear());

  it('Wahl: Backzeit bucht gegen die Tagesration, Laden-Teil kommt in den Besitz, Stempel ist reine Anzeige', () => {
    expect(gans.rewards!.map((r) => r.kind)).toEqual(['backzeit', 'figurePart', 'stamp']);
    saveQuests(done());
    const payout = claimQuest(gans, 0, null, NOON)!;
    expect(payout.backzeit).toEqual({ seconds: 600 });
    expect(claimQuest(gans, 1, null, NOON)).toBeNull(); // nur eine Wahl

    saveQuests(done());
    expect(claimQuest(gans, 1, null, NOON)!.reward).toEqual({ kind: 'figurePart', part: 'muster:punkte' });
    expect(owned().has('muster:punkte')).toBe(true);

    saveQuests(done());
    const stamp = claimQuest(gans, 2, null, NOON)!;
    expect(stamp.reward.kind).toBe('stamp');
    expect(stamp.backzeit).toBeUndefined();
    expect(loadQuests().claimed[gans.id]).toBe(2);
  });
});
