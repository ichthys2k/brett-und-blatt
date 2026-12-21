import { beforeEach, describe, expect, it, vi } from 'vitest';

// Tages-, Wochen- und Festquests in der App (Q7, #1659): Quelle, Zählen im Pass und Bleiben im Buch.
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

const { activeQuestDefs } = await import('../apps/web/src/lib/questCatalog');
const { QUESTS_KEY, countQuestEvent, loadQuests, questDefsNow, takeCompletedQuests } = await import('../apps/web/src/lib/questStore');
const { createPassBook } = await import('../apps/web/src/lib/passes');
const { timedQuestDefs } = await import('../apps/web/src/lib/questTimed');
const { todayEntries, plainOpenEntries, seasonGroups } = await import('../apps/web/src/console/quests/questBook');
const { ownEntry } = await import('../apps/web/src/lib/questSources');
const { RESIDENTS } = await import('../packages/brezelbach/src');
const { QUEST_TEMPLATES, QUEST_SEASONS, questContractChecks, isTimedQuest } = await import('../packages/quests/src');

const noon = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12).getTime();
const at = noon(2026, 12, 19);

describe('Tages-, Wochen- und Festquests (#1659)', () => {
  beforeEach(() => {
    data.clear();
    takeCompletedQuests();
  });

  it('der Katalog liefert Quest des Tages, der Woche und das laufende Fest (Advent)', () => {
    const defs = activeQuestDefs(at, { passId: 'pass-1', done: {} });
    const timed = defs.filter(isTimedQuest).map((d) => d.id.split(':')[0]);
    expect(timed.filter((p) => p === 'tag')).toHaveLength(1);
    expect(timed.filter((p) => p === 'woche')).toHaveLength(1);
    expect(defs.filter((d) => d.id.startsWith('fest:advent-2026:'))).toHaveLength(2);
    // Gleiche Auswahl beim zweiten Aufruf (Seed = Pass, kein Zufall); ein anderer Pass darf eine andere haben.
    expect(activeQuestDefs(at, { passId: 'pass-1', done: {} }).map((d) => d.id)).toEqual(defs.map((d) => d.id));
  });

  it('Auftraggeber sind Bewohner von Mutschelbach; alle erzeugten Quests bestehen die Vertragsprüfungen', () => {
    const names = new Set(RESIDENTS.map((r) => r.name));
    for (const t of QUEST_TEMPLATES) expect(names.has(t.giver), t.id).toBe(true);
    for (const s of QUEST_SEASONS) for (const q of s.quests) expect(names.has(q.giver), `${s.id}/${q.key}`).toBe(true);
    const all = [...timedQuestDefs(at, 'p', {}), ...timedQuestDefs(noon(2027, 4, 1), 'p', {}), ...timedQuestDefs(noon(2027, 7, 15), 'p', {})];
    for (const check of questContractChecks(all)) check.run();
  });

  /** Ereignisse, die das (einzige) Ziel der Quest erfüllen. */
  function eventsFor(def: import('../packages/quests/src').QuestDef, from: number) {
    const goal = def.goals[0]!;
    const m = goal.match;
    return Array.from({ length: goal.target }, (_, i): import('../packages/quests/src').QuestEvent => {
      const base = { at: from + i };
      if (m.kind === 'gameFinished') return { kind: 'gameFinished', ...base, gameId: `spiel${i}`, mode: m.modes?.[0] === 'online' ? 'online' : m.modes ? 'hotseat' : 'bots', outcome: 'win', rated: false, ...(m.minBotLevel ? { botLevel: 'hard' as const } : {}) };
      if (m.kind === 'answerCorrect') return { kind: 'answerCorrect', ...base, ...(m.packId ? { packId: m.packId } : {}), topic: `thema${i}` };
      if (m.kind === 'worldEvent') return { kind: 'worldEvent', ...base, worldId: m.worldId ?? 'x', name: m.name };
      throw new Error(`unerwartet: ${m.kind}`);
    });
  }

  it('die Tagesquest eines Passes zählt, wird fertig, und danach kommt eine weitere (je Pass, auch im Hot-Seat)', () => {
    const book = createPassBook({ get: (k) => data.get(k) ?? null, set: (k, v) => void data.set(k, v), remove: (k) => void data.delete(k), keys: () => [...data.keys()] });
    const a = book.touch({ name: 'Mia', avatar: '🦊', hasCode: true })!;
    const b = book.createNew({ name: 'Lena', avatar: '🐸', hasCode: true })!;
    book.switchTo(a, { name: 'Lena', avatar: '🐸', hasCode: true });
    const dayA = timedQuestDefs(at, a, {}).find((d) => d.id.startsWith('tag:'))!;
    for (const event of eventsFor(dayA, at)) countQuestEvent(null, event);
    expect(loadQuests().done[dayA.id]).toBeDefined();
    // Jetzt ist die nächste ausstehend; die erste bleibt in der Liste.
    const after = questDefsNow(at).filter((d) => d.id.startsWith('tag:'));
    expect(after[0]!.id).toBe(dayA.id);
    expect(after).toHaveLength(2);
    // Der andere Pass hat seine eigene Tagesquest und zählt unabhängig (sein Stand liegt unter seinem Schlüssel).
    const dayB = timedQuestDefs(at, b, {}).find((d) => d.id.startsWith('tag:'))!;
    for (const event of eventsFor(dayB, at)) countQuestEvent(b, event);
    const other = JSON.parse(data.get(`brett-und-blatt:pass:${b}:${QUESTS_KEY}`)!);
    expect(other.done[dayB.id]).toBeDefined();
    if (dayB.id !== dayA.id) expect(loadQuests().done[dayB.id]).toBeUndefined();
  });

  it('am nächsten Tag zählt die Tagesquest von gestern nicht mehr und nichts wird abgezogen', () => {
    const book = createPassBook({ get: (k) => data.get(k) ?? null, set: (k, v) => void data.set(k, v), remove: (k) => void data.delete(k), keys: () => [...data.keys()] });
    const a = book.touch({ name: 'Mia', avatar: '🦊', hasCode: true })!;
    const dayA = timedQuestDefs(at, a, {}).find((d) => d.id.startsWith('tag:'))!;
    const events = eventsFor(dayA, at);
    if (events.length > 1) countQuestEvent(null, events[0]!);
    const n = loadQuests().progress[dayA.id]?.ziel?.n ?? 0;
    for (const event of eventsFor(dayA, at + 86_400_000)) countQuestEvent(null, event);
    expect(loadQuests().progress[dayA.id]?.ziel?.n ?? 0).toBe(n);
    expect(loadQuests().done[dayA.id]).toBeUndefined();
  });

  it('Fertiges bleibt im Buch, auch am nächsten Tag und nach dem Fest; Nicht-Gespieltes ist einfach weg', () => {
    const today = timedQuestDefs(at, 'pass-1', {});
    const day = today.find((d) => d.id.startsWith('tag:'))!;
    const fest = today.find((d) => d.id.startsWith('fest:advent-2026:spiele'))!;
    const done = { [day.id]: at, [fest.id]: at };
    const later = timedQuestDefs(noon(2027, 3, 3), 'pass-1', done);
    expect(later.map((d) => d.id)).toContain(day.id);
    expect(later.map((d) => d.id)).toContain(fest.id);
    const notDone = timedQuestDefs(noon(2027, 3, 3), 'pass-1', {});
    expect(notDone.map((d) => d.id)).not.toContain(day.id);
    expect(notDone.map((d) => d.id)).not.toContain(fest.id);
    const state = { version: 1 as const, progress: {}, done, claimed: {} };
    const entries = later.map((d) => ownEntry(d, state, noon(2027, 3, 3)));
    expect(entries.find((e) => e.def.id === day.id)!.view.status).toBe('done');
    // Gestriges taucht nicht unter „Heute“ auf, und die Liste „Offen“ kennt keine Tages- oder Festquests.
    expect(todayEntries(entries, noon(2027, 3, 3)).map((e) => e.def.id)).not.toContain(day.id);
    expect(plainOpenEntries(entries).some((e) => isTimedQuest(e.def))).toBe(false);
  });

  it('Abschnitte: heute zeigt Tag und Woche, Feste zeigen die laufende Festzeit und die nächste', () => {
    const entries = timedQuestDefs(at, 'pass-1', {}).map((d) => ownEntry(d, loadQuests(), at));
    expect(todayEntries(entries, at)).toHaveLength(2);
    const groups = seasonGroups(entries, at);
    expect(groups.current.map((g) => g.span.season.id)).toEqual(['advent']);
    expect(groups.current[0]!.entries).toHaveLength(2);
    expect(groups.next!.season.id).toBe('winterfest');
    const summer = seasonGroups([], noon(2027, 5, 20));
    expect(summer.current).toEqual([]);
    expect(summer.next!.season.id).toBe('sommer');
  });

  it('questDefsNow nimmt das Fertige des Passes mit', () => {
    expect(questDefsNow(at).some((d) => d.id.startsWith('tag:'))).toBe(true);
  });
});
