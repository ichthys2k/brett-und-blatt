import { describe, expect, it } from 'vitest';
import { Rng } from '../../engine/src/random';
import {
  QUEST_SEASONS,
  QUEST_TEMPLATES,
  applyQuestEvent,
  dayKey,
  easterSunday,
  emptyQuestState,
  firstAdvent,
  mergeQuestStates,
  nextSeason,
  periodWindow,
  questView,
  sanitizeQuestState,
  seasonQuests,
  seasonQuestFromId,
  seasonsAt,
  templateContractChecks,
  timedOffers,
  weekKey,
  type QuestEvent,
  type RngFactory,
} from '../src';

const rng: RngFactory = (seed) => Rng.fromSeed(seed, 'quests');
const noon = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12).getTime();

describe('Vorlagen und Kalender (Q7, #1659)', () => {
  for (const check of templateContractChecks(rng)) it(check.name, check.run);

  it('Tage und Wochen: Schlüssel und Fenster', () => {
    expect(dayKey(noon(2026, 12, 19))).toBe('2026-12-19');
    expect(weekKey(noon(2026, 12, 19))).toBe('2026-w51');
    expect(weekKey(noon(2027, 1, 1))).toBe('2026-w53');
    expect(weekKey(noon(2024, 12, 30))).toBe('2025-w01');
    const w = periodWindow('week', '2026-w51')!;
    expect(new Date(w.from).getDay()).toBe(1);
    expect(w.until - w.from).toBeGreaterThan(6.9 * 86_400_000);
    expect(periodWindow('day', '2026-02-30')).toBeNull();
    expect(periodWindow('week', '2026-w54')).toBeNull();
  });

  it('gleicher Pass und Tag: dieselbe Quest; anderer Tag oder Pass darf anders sein', () => {
    const a = timedOffers(QUEST_TEMPLATES, 'day', 'pass-1', noon(2026, 12, 19), rng, {});
    expect(timedOffers(QUEST_TEMPLATES, 'day', 'pass-1', noon(2026, 12, 19) + 3_600_000, rng, {})).toEqual(a);
    const ids = new Set(Array.from({ length: 30 }, (_, i) => timedOffers(QUEST_TEMPLATES, 'day', 'pass-1', noon(2026, 12, 1 + i), rng, {})[0]!.id.split(':')[2]));
    expect(ids.size).toBeGreaterThan(3);
  });

  it('ist die Tagesquest geschafft, kommt eine weitere; Geschafftes bleibt in der Liste', () => {
    const at = noon(2026, 12, 19);
    const first = timedOffers(QUEST_TEMPLATES, 'day', 'pass-1', at, rng, {})[0]!;
    const next = timedOffers(QUEST_TEMPLATES, 'day', 'pass-1', at, rng, { [first.id]: at });
    expect(next.map((d) => d.id)[0]).toBe(first.id);
    expect(next).toHaveLength(2);
    expect(next[1]!.id).not.toBe(first.id);
  });

  it('eine Tagesquest zählt nur am eigenen Tag; geschafft bleibt sie geschafft', () => {
    const at = noon(2026, 12, 19);
    const def = timedOffers(QUEST_TEMPLATES, 'day', 'pass-1', at, rng, {}).find((d) => d.goals[0]!.match.kind === 'gameFinished') ?? timedOffers(QUEST_TEMPLATES, 'day', 'pass-1', at, rng, {})[0]!;
    const ev: QuestEvent = { kind: 'gameFinished', at, gameId: 'chess', mode: 'solo', outcome: 'win', rated: false, botLevel: 'hard' };
    if (def.goals[0]!.match.kind === 'gameFinished') {
      let state = emptyQuestState();
      const tomorrow = at + 86_400_000;
      expect(applyQuestEvent(state, [def], { ...ev, at: tomorrow }).state.progress[def.id]).toBeUndefined();
      for (let i = 0; i < 12; i++) state = applyQuestEvent(state, [def], { ...ev, gameId: `g${i}` }).state;
      expect(questView(def, state, tomorrow).status).toBe(state.done[def.id] !== undefined ? 'done' : 'expired-offer');
    }
  });

  it('Zusammenführen bleibt das Maximum je Zähler (nichts wird abgezogen)', () => {
    const at = noon(2026, 12, 19);
    const def = timedOffers(QUEST_TEMPLATES, 'day', 'pass-1', at, rng, {})[0]!;
    const goal = def.goals[0]!;
    const a = sanitizeQuestState({ progress: { [def.id]: { ziel: { n: 1 } } } });
    const b = sanitizeQuestState({ progress: { [def.id]: { ziel: { n: 2 } } }, done: { [def.id]: at } });
    expect(mergeQuestStates(a, b).progress[def.id]![goal.id]!.n).toBe(2);
    expect(mergeQuestStates(b, a).done[def.id]).toBe(at);
  });

  it('Festzeiten: Advent, Ostern und Wintersprung ins neue Jahr', () => {
    expect(firstAdvent(2026)).toEqual([2026, 11, 29]);
    expect(easterSunday(2027)).toEqual([2027, 3, 28]);
    const names = (at: number) => seasonsAt(at).map((s) => s.season.id);
    expect(names(noon(2026, 12, 19))).toEqual(['advent']);
    expect(names(noon(2026, 12, 27))).toEqual(['winterfest']);
    expect(names(noon(2027, 1, 3))).toEqual(['winterfest']);
    expect(seasonsAt(noon(2027, 1, 3))[0]!.year).toBe(2026);
    expect(names(noon(2027, 2, 10))).toEqual([]);
    expect(nextSeason(noon(2027, 2, 10))!.season.id).toBe('ostern');
  });

  it('Festquests: nur im Zeitraum angeboten, fertige bleiben (auch nach dem Zeitraum und im nächsten Jahr)', () => {
    const during = seasonQuests(noon(2026, 12, 19));
    expect(during.map((d) => d.id)).toEqual(['fest:advent-2026:spiele', 'fest:advent-2026:gemeinsam']);
    expect(seasonQuests(noon(2026, 12, 26)).some((d) => d.id.startsWith('fest:advent'))).toBe(false);
    const def = during[0]!;
    let state = emptyQuestState();
    for (let i = 0; i < 4; i++) state = applyQuestEvent(state, [def], { kind: 'gameFinished', at: noon(2026, 12, 19) + i, gameId: 'chess', mode: 'solo', outcome: 'loss', rated: false }).state;
    expect(questView(def, state, noon(2027, 5, 1)).status).toBe('done');
    expect(seasonQuestFromId(def.id)).toEqual(def);
    expect(seasonQuestFromId('fest:gibtsnicht-2026:x')).toBeNull();
    // Nach dem Zeitraum zählt nichts mehr für die Quest.
    expect(applyQuestEvent(emptyQuestState(), [def], { kind: 'gameFinished', at: noon(2026, 12, 28), gameId: 'chess', mode: 'solo', outcome: 'win', rated: false }).state.progress[def.id]).toBeUndefined();
  });

  it('Kalender und Vorlagen sind vollständig', () => {
    expect(QUEST_SEASONS.length).toBeGreaterThanOrEqual(4);
    expect(QUEST_TEMPLATES.filter((t) => t.scope === 'day').length).toBeGreaterThanOrEqual(8);
  });
});
