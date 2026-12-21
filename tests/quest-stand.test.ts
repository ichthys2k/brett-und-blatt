import { beforeEach, describe, expect, it, vi } from 'vitest';

// Brezelstand (#1769): Stand auf dem Gerät, Ereignis customerServed und die Quest „Führe den Brezelstand einen Tag“.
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

const { CUSTOMERS_PER_DAY, loadStand, newStandDay, serveCustomer } = await import('../apps/web/src/lib/brezelstand');
const { BUILTIN_QUESTS } = await import('../apps/web/src/lib/questCatalog');
const { loadQuests, takeCompletedQuests } = await import('../apps/web/src/lib/questStore');
const { questView, questContractChecks } = await import('../packages/quests/src');
const { questStandHref } = await import('../apps/web/src/console/quests/questBook');
const { standCustomer, answerToolResult, parseAnswerTool, checkTypedAnswer } = await import('../packages/engine/src');

const quest = BUILTIN_QUESTS.find((q) => q.id === 'stand:brezelstand')!;

describe('Mutschelstand (#1769)', () => {
  beforeEach(() => {
    data.clear();
    takeCompletedQuests();
  });

  it('die Quest besteht die Vertragsprüfung (keine Druckwörter), zahlt eine feste Backzeit und verweist auf den Stand', () => {
    for (const check of questContractChecks(BUILTIN_QUESTS)) check.run();
    expect(quest.giver).toBe('Bäckerin Gans');
    expect(quest.goals).toHaveLength(1);
    expect(quest.goals[0]!.target).toBe(CUSTOMERS_PER_DAY);
    expect(quest.rewards).toEqual([{ kind: 'backzeit', minutes: 15 }]);
    expect(questStandHref({ def: quest, view: questView(quest, loadQuests(), 1) })).toBe('#/questbuch?seite=stand');
  });

  it('der Stand zählt richtig Bediente, merkt sich den Tag und beginnt auf Wunsch einen neuen', () => {
    expect(loadStand()).toEqual({ round: 0, served: 0 });
    let state = serveCustomer(loadStand());
    expect(state).toEqual({ round: 0, served: 1 });
    expect(loadStand()).toEqual({ round: 0, served: 1 });
    for (let i = 0; i < 10; i++) state = serveCustomer(state);
    expect(state.served).toBe(CUSTOMERS_PER_DAY);
    expect(newStandDay(state)).toEqual({ round: 1, served: 0 });
    expect(loadStand()).toEqual({ round: 1, served: 0 });
  });

  it('fünf bediente Kunden schließen die Quest ab; weniger nicht', () => {
    let state = loadStand();
    for (let i = 0; i < CUSTOMERS_PER_DAY - 1; i++) state = serveCustomer(state, 2_000_000 + i);
    expect(questView(quest, loadQuests(), 3_000_000).status).toBe('open');
    expect(questView(quest, loadQuests(), 3_000_000).goals[0]!.n).toBe(CUSTOMERS_PER_DAY - 1);
    state = serveCustomer(state, 2_100_000);
    expect(questView(quest, loadQuests(), 3_000_000).status).toBe('done');
    expect(takeCompletedQuests()).toContain('stand:brezelstand');
  });

  it('kaputter Speicher: der Stand beginnt von vorn', () => {
    data.set('brett-und-blatt:brezelstand', '{"round":"x","served":-3}');
    expect(loadStand()).toEqual({ round: 0, served: 0 });
    data.set('brett-und-blatt:brezelstand', 'kein json');
    expect(loadStand()).toEqual({ round: 0, served: 0 });
  });

  it('die Kundschaft jedes Tages hat ein Werkzeug, dessen Antwort das Wechselgeld ist', () => {
    for (let round = 0; round < 4; round++) {
      for (let n = 1; n <= CUSTOMERS_PER_DAY; n++) {
        const customer = standCustomer(n, round);
        const tool = parseAnswerTool(customer.tool)!;
        const result = answerToolResult(tool);
        const cents = Math.round(Number(result.replace(',', '.')) * 100);
        expect(cents).toBe(customer.paid - customer.total);
        expect(checkTypedAnswer(result, result, false)).toBe(true);
      }
    }
  });
});
