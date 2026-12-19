import { beforeEach, describe, expect, it, vi } from 'vitest';

// Ein Speicher wie localStorage: Pässe, Quest-Stand und Quests von zu Hause laufen echt (Q3, #1655).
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

const { HOME_QUESTS_KEY, HOME_QUESTS_MAX, keepHomeOffers, loadHome, setFirstTask, clearHomeSettings, resetHomeForTests } = await import('../apps/web/src/lib/homeQuestStore');
const { confirmHomeQuest, hasOpenHomeQuest, homeFirstApplies, homeQuestPraise, homeQuestStand, isLearningGame } = await import('../apps/web/src/lib/homeQuests');
const { loadQuests, countQuestEvent } = await import('../apps/web/src/lib/questStore');
const { activeQuestDefs } = await import('../apps/web/src/lib/questCatalog');
const { SCOPED_KEYS } = await import('../apps/web/src/lib/passes');
const { askMailbox, reportDue, sanitizeLastReport, sanitizeOffers, sanitizeConfirmed } = await import('../apps/web/src/lib/mailboxCore');
const { cleanNoteText } = await import('../packages/online/src');
const { questContractChecks, homeQuestDef, homeQuestFromOffer } = await import('../packages/quests/src');

const offer = (patch: Record<string, unknown> = {}) => ({ id: 'tisch-decken', tpl: 'bestaetigt', n: 1, title: 'Tisch decken', text: 'Deckst du heute den Abendtisch?', from: 'Mama', reward: 'backzeit:10', coop: false, ...patch });

beforeEach(() => {
  data.clear();
  resetHomeForTests();
});

describe('Quests von zu Hause (Speicher und Quelle)', () => {
  it('liegen je Pass nur auf diesem Gerät (SCOPED_KEYS) und erscheinen als Quests „Von zu Hause“', () => {
    expect(SCOPED_KEYS).toContain(HOME_QUESTS_KEY);
    const { fresh, ack } = keepHomeOffers([offer()]);
    expect(fresh.map((q) => q.id)).toEqual(['tisch-decken']);
    expect(ack).toEqual(['tisch-decken']);
    const def = activeQuestDefs(Date.now()).find((d) => d.id === 'heim:tisch-decken')!;
    expect(def).toMatchObject({ source: 'family', giver: 'Von zu Hause (Mama)', binding: { by: 'family' } });
    // Wiederholtes Abholen legt nichts doppelt an, quittiert aber (der Briefkasten leert sich).
    const again = keepHomeOffers([offer()]);
    expect(again.fresh).toEqual([]);
    expect(again.ack).toEqual(['tisch-decken']);
    expect(loadHome().quests).toHaveLength(1);
  });

  it('ungültige Angebote werden verworfen und quittiert; ein volles Gerät lässt sie im Briefkasten', () => {
    const bad = keepHomeOffers([offer({ id: 'zu-teuer', reward: 'backzeit:60' })]);
    expect(bad.fresh).toEqual([]);
    expect(bad.ack).toEqual(['zu-teuer']);
    for (let i = 0; i < HOME_QUESTS_MAX; i++) keepHomeOffers([offer({ id: `quest-${String(i).padStart(3, '0')}` })]);
    const full = keepHomeOffers([offer({ id: 'noch-eine' })]);
    expect(full.fresh).toEqual([]);
    expect(full.ack).toEqual([]);
  });

  it('bestehen die Vertragsprüfungen', () => {
    keepHomeOffers([offer(), offer({ id: 'familie-spielt', tpl: 'partien', n: 5, coop: true, reward: 'stempel:Goldstern' })]);
    const defs = activeQuestDefs(Date.now()).filter((d) => d.source === 'family');
    expect(defs).toHaveLength(2);
    for (const check of questContractChecks(defs)) check.run();
  });
});

describe('Bestätigen, Lob und Zähler', () => {
  it('eine Bestätigung der Eltern schließt die Quest ab (Ereignis familyConfirmed) und gibt das Lob', () => {
    keepHomeOffers([offer()]);
    expect(confirmHomeQuest('unbekannt-123')).toBe('unknown');
    expect(confirmHomeQuest('tisch-decken', 100)).toBe('done');
    expect(loadQuests().done['heim:tisch-decken']).toBe(100);
    expect(confirmHomeQuest('tisch-decken', 200)).toBe('already');
    expect(loadQuests().done['heim:tisch-decken']).toBe(100);
    const praise = homeQuestPraise('tisch-decken', 100)!;
    expect(praise).toMatchObject({ text: 'Geschafft: Tisch decken', stamp: 'stern', at: 100 });
    expect(praise.id).toMatch(/^[0-9a-f]{16}$/);
    expect(homeQuestPraise('tisch-decken')!.id).toBe(praise.id);
    expect(cleanNoteText(praise.text)).toBe(praise.text);
  });

  it('eine Zähl-Quest gilt mit der Bestätigung als geschafft, auch eine gemeinsame der Familie', () => {
    keepHomeOffers([offer({ id: 'familie-spielt', tpl: 'partien', n: 5, coop: true, reward: 'stempel:Goldstern' })]);
    expect(homeQuestStand()).toEqual([{ quest: 'familie-spielt', n: 0 }]);
    countQuestEvent(null, { kind: 'gameFinished', at: 1, gameId: 'tic-tac-toe', mode: 'solo', outcome: 'win', rated: false });
    expect(homeQuestStand()).toEqual([{ quest: 'familie-spielt', n: 1 }]);
    expect(confirmHomeQuest('familie-spielt', 50)).toBe('done');
    expect(loadQuests().done['heim:familie-spielt']).toBe(50);
    // Fertig: der Zähler steht auf dem Soll.
    expect(homeQuestStand()).toEqual([{ quest: 'familie-spielt', n: 5 }]);
  });

  it('an den Briefkasten gehen nur Kennung und Zahl, höchstens zehn', () => {
    for (let i = 0; i < 12; i++) keepHomeOffers([offer({ id: `quest-${String(i).padStart(2, '0')}0`, tpl: 'partien', n: 3 })]);
    const stand = homeQuestStand();
    expect(stand).toHaveLength(10);
    for (const entry of stand) expect(Object.keys(entry).sort()).toEqual(['n', 'quest']);
    // Kein Titel, kein Text, kein Name im Gemeldeten.
    expect(JSON.stringify(stand)).not.toMatch(/Mama|Tisch|Abend/);
  });

  it('der Zähler geht in die Meldung (gedrosselt) und in den letzten Stand', () => {
    const stand = [{ quest: 'tisch-decken', n: 0 }];
    const first = reportDue(null, 'box', { avatar: null, pretzels: null, perMinute: null, stand }, 1000);
    expect(first).toEqual({ stand });
    const last = sanitizeLastReport({ box: 'box', at: 1000, stand })!;
    expect(last.stand).toEqual(stand);
    expect(reportDue(last, 'box', { avatar: null, pretzels: null, perMinute: null, stand }, 1000 + 60_000)).toBeNull();
    expect(reportDue(last, 'box', { avatar: null, pretzels: null, perMinute: null, stand: [{ quest: 'tisch-decken', n: 1 }] }, 1000 + 30_000)).toBeNull();
    expect(reportDue(last, 'box', { avatar: null, pretzels: null, perMinute: null, stand: [{ quest: 'tisch-decken', n: 1 }] }, 1000 + 61_000)).toEqual({ stand: [{ quest: 'tisch-decken', n: 1 }] });
    expect(reportDue(null, 'box', { avatar: null, pretzels: null, perMinute: null, stand: [] }, 1)).toBeNull();
  });
});

describe('Elternschalter „erst Aufgabe, dann spielen“', () => {
  it('ist standardmäßig aus', () => {
    keepHomeOffers([offer()]);
    expect(loadHome().firstTask).toBe(false);
    expect(homeFirstApplies('tic-tac-toe')).toBe(false);
  });

  it('gilt für Spiele, solange eine Quest von zu Hause offen ist; Lernspiele bleiben offen', () => {
    keepHomeOffers([offer()]);
    setFirstTask(true);
    expect(hasOpenHomeQuest()).toBe(true);
    expect(homeFirstApplies('tic-tac-toe')).toBe(true);
    expect(homeFirstApplies('schach')).toBe(true);
    // Lernspiele: Mathe-Spiele und Spiele mit Lernstoff.
    expect(isLearningGame('tic-tac-toe')).toBe(false);
    expect(isLearningGame('quiz-dame')).toBe(true);
    expect(homeFirstApplies('quiz-dame')).toBe(false);
    // Geschafft: kein Zwischenhalt mehr, nichts wurde gelöscht.
    confirmHomeQuest('tisch-decken');
    expect(homeFirstApplies('tic-tac-toe')).toBe(false);
    expect(loadHome().quests).toHaveLength(1);
    expect(loadHome().firstTask).toBe(true);
  });

  it('ohne offene Aufgabe hält er nichts auf, und die Eltern heben ihn auf (oder das Lösen der Verbindung)', () => {
    setFirstTask(true);
    expect(homeFirstApplies('tic-tac-toe')).toBe(false);
    keepHomeOffers([offer()]);
    expect(homeFirstApplies('tic-tac-toe')).toBe(true);
    setFirstTask(false);
    expect(homeFirstApplies('tic-tac-toe')).toBe(false);
    setFirstTask(true);
    clearHomeSettings();
    expect(homeFirstApplies('tic-tac-toe')).toBe(false);
    expect(loadHome().quests).toHaveLength(1);
  });
});

describe('Briefkasten-Antwort mit Quests', () => {
  it('liest Angebote, Bestätigungen und den Schalter aus der Antwort', async () => {
    const reply = { ok: true, codes: [], quests: [{ id: 'tisch-decken', vorlage: 'bestaetigt', soll: 1, titel: 'Tisch decken', text: '', von: 'Mama', belohnung: 'backzeit:10', koop: false }, { id: 'X' }, 'müll'], bestaetigt: ['tisch-decken', 'X!'], einstellungen: { erstAufgabe: true } };
    const fetchImpl = (async () => new Response(JSON.stringify(reply), { status: 200 })) as typeof fetch;
    const answer = await askMailbox('https://x.test', 'ab'.repeat(16), 'abholen', 'd'.repeat(32), fetchImpl);
    expect(answer).toMatchObject({ kind: 'ok', quests: [{ id: 'tisch-decken', tpl: 'bestaetigt', n: 1, title: 'Tisch decken', from: 'Mama', reward: 'backzeit:10', coop: false }], confirmed: ['tisch-decken'], settings: { firstTask: true } });
    expect(sanitizeOffers(null)).toEqual([]);
    expect(sanitizeConfirmed(['tisch-decken', 'tisch-decken'])).toEqual(['tisch-decken']);
    const none = await askMailbox('https://x.test', 'ab'.repeat(16), 'abholen', 'd'.repeat(32), (async () => new Response(JSON.stringify({ ok: true, codes: [] }))) as typeof fetch);
    expect(none).toMatchObject({ kind: 'ok', quests: [], confirmed: [], settings: {} });
    // Ein Angebot, das die Prüfung nicht besteht, wird nie zur Quest.
    expect(homeQuestFromOffer({ id: 'abc', tpl: 'bestaetigt', n: 1, title: 'x', text: '', from: '', reward: 'backzeit:99', coop: false })).toBeNull();
    expect(homeQuestDef(homeQuestFromOffer({ id: 'abc', tpl: 'bestaetigt', n: 1, title: 'x', text: '', from: '', reward: '', coop: false })!).id).toBe('heim:abc');
  });
});
