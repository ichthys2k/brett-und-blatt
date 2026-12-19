import { beforeEach, describe, expect, it, vi } from 'vitest';

// Eigene und gemeinsame Quests (Q6, #1658): Speicher, Quelle, Zählen, Summen von Klasse und Familie.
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
  location: { origin: 'https://spiele.example', pathname: '/' },
});
vi.mock('../apps/web/src/lib/playerPass', () => ({ passSyncSoon: () => undefined }));
vi.mock('../apps/web/src/lib/chronikStore', () => ({ rememberReplay: () => undefined, loadBook: () => ({}) }));
const classAct = vi.fn();
vi.mock('../apps/web/src/lib/classes', () => ({ classAct: (...args: unknown[]) => classAct(...args), loadClasses: () => [], brezelbachAllowed: () => true, onClassFlags: () => () => undefined }));

const custom = await import('../apps/web/src/lib/questCustom');
const { countQuestEvent, loadQuests, QUESTS_KEY } = await import('../apps/web/src/lib/questStore');
const { activeQuestDefs } = await import('../apps/web/src/lib/questCatalog');
const { ownEntry } = await import('../apps/web/src/lib/questSources');
const { syncClasses, syncFamily, noteClassCoop } = await import('../apps/web/src/lib/questCoop');
const { passBook } = await import('../apps/web/src/lib/passes');
const { customContractChecks, customQuestDef, encodeCustomQuest, questContractChecks, sanitizeQuestState } = await import('../packages/quests/src');
const { customLink, emptyCustom, previewEntry, setAuthor, setCoop, setReward, setTemplate } = await import('../apps/web/src/console/quests/customDraft');
type CustomQuest = import('../packages/quests/src').CustomQuest;
type ClassCoopView = import('../packages/online/src').ClassCoopView;

const base: CustomQuest = { v: 1, id: 'abc-123', tpl: 'partien', n: 2, title: 'Zwei Runden', by: 'family' };
const game = (at: number) => ({ kind: 'gameFinished' as const, at, gameId: 'g', mode: 'solo' as const, outcome: 'loss' as const, rated: false });

beforeEach(() => {
  data.clear();
  custom.resetCustomForTests();
  classAct.mockReset();
  passBook.touch({ name: 'Mia', avatar: '🦊', hasCode: true });
});

describe('Eigene Quests auf dem Gerät', () => {
  it('speichert, liest wieder, ersetzt und löscht; Ungültiges kommt nicht hinein', () => {
    expect(custom.saveCustom(base, true, 5)).toBe(true);
    expect(custom.saveCustom({ ...base, n: 0 }, true)).toBe(false);
    expect(custom.saveCustom({ ...base, title: 'Zwei Runden!' }, true, 6)).toBe(true);
    custom.resetCustomForTests();
    expect(custom.loadCustom().map((c) => c.quest.title)).toEqual(['Zwei Runden!']);
    custom.deleteCustom('abc-123');
    expect(custom.loadCustom()).toEqual([]);
  });

  it('verwirft kaputte oder verbotene Einträge im Speicher', () => {
    data.set('brett-und-blatt:eigene-quests', JSON.stringify([{ quest: { ...base, by: 'child', reward: { kind: 'backzeit', minutes: 15 } }, own: true }, { quest: { ...base, id: 'ok-id-1' }, own: false }, 'kaputt', null]));
    expect(custom.loadCustom().map((c) => c.quest.id)).toEqual(['ok-id-1']);
    data.set('brett-und-blatt:eigene-quests', '{kaputt');
    custom.resetCustomForTests();
    expect(custom.loadCustom()).toEqual([]);
  });

  it('begrenzt die Zahl auf dem Gerät', () => {
    for (let i = 0; i < custom.MAX_CUSTOM; i++) expect(custom.saveCustom({ ...base, id: `quest-${i + 100}` }, true)).toBe(true);
    expect(custom.saveCustom({ ...base, id: 'quest-zu-viel' }, true)).toBe(false);
    expect(custom.saveCustom({ ...base, id: 'quest-100', title: 'ersetzt' }, true)).toBe(true);
  });

  it('liest Links und Texte; die Klasse kommt nicht über einen Link', () => {
    const code = encodeCustomQuest(base)!;
    expect(custom.customCodeFrom(`https://x.de/#/questbuch?seite=eigene&quest=${encodeURIComponent(code)}`)).toBe(code);
    expect(custom.customCodeFrom(` ${code} `)).toBe(code);
    expect(custom.customCodeFrom('1~abc')).toBeNull();
    expect(custom.customCodeFrom('?quest=%E0%A4%A')).toBeNull();
    expect(custom.readCustom(code)).toEqual({ ok: true, quest: base, known: false });
    custom.saveCustom(base, false);
    expect(custom.readCustom(code)).toMatchObject({ ok: true, known: true });
    expect(custom.readCustom('1q~kaputt')).toEqual({ ok: false, reason: 'bad' });
    const coop: CustomQuest = { ...base, by: 'teacher', coop: 'class', n: 10 };
    expect(custom.readCustom(encodeCustomQuest(coop, true)!)).toEqual({ ok: false, reason: 'class' });
  });

  it('die Quelle liefert eigene Quests (nicht die Vorlagen für die Klasse); Ereignisse zählen, Belohnung bleibt fest', () => {
    custom.saveCustom({ ...base, reward: { kind: 'stamp', name: 'Sonne' } }, true);
    custom.saveCustom({ ...base, id: 'klasse-1', by: 'teacher', coop: 'class', n: 10 }, true);
    const defs = activeQuestDefs(Date.now()).filter((d) => d.source === 'custom');
    expect(defs.map((d) => d.id)).toEqual(['eigen:abc-123']);
    expect(defs[0]).toMatchObject({ binding: { by: 'family' }, rewards: [{ kind: 'stamp', name: 'Sonne' }] });
    countQuestEvent(null, game(1));
    expect(loadQuests().done['eigen:abc-123']).toBeUndefined();
    countQuestEvent(null, game(2));
    expect(loadQuests().done['eigen:abc-123']).toBe(2);
    for (const check of questContractChecks(defs)) check.run();
  });

  it('der Editor-Entwurf folgt den Regeln (Absender, Belohnung, Gruppe, Vorlage)', () => {
    let q = emptyCustom('child', 'q-test01');
    expect(q).toMatchObject({ tpl: 'partien', n: 3, title: 'Spielt eine Runde' });
    expect(setReward(q, 'backzeit').reward).toBeUndefined();
    q = setReward(q, 'stamp');
    expect(q.reward).toEqual({ kind: 'stamp', name: 'Goldstern' });
    expect(setCoop(q, true).coop).toBeUndefined();
    const parent = setAuthor({ ...q, reward: { kind: 'backzeit', minutes: 10 } }, 'family');
    expect(parent.reward).toEqual({ kind: 'backzeit', minutes: 10 });
    expect(setCoop(parent, true).coop).toBe('family');
    expect(setAuthor(setCoop(parent, true), 'teacher').coop).toBeUndefined();
    expect(setAuthor(parent, 'child').reward).toBeUndefined();
    const t2 = setTemplate(q, 'vielfalt');
    expect(t2).toMatchObject({ tpl: 'vielfalt', n: 3, title: 'Mal etwas anderes' });
    expect(setTemplate({ ...q, title: 'Mein Titel' }, 'siege').title).toBe('Mein Titel');
    expect(previewEntry(parent).view.status).toBe('open');
    expect(customLink(emptyCustom('child', 'q-test02'))).toContain('seite=eigene&quest=1q~');
    expect(customLink({ ...emptyCustom('child', 'q-test03'), title: 'Eigener Titel' })).toBeNull();
    for (const check of customContractChecks([q, { ...parent, id: 'q-test09' }, { ...t2, id: 'q-test10' }])) check.run();
  });
});

describe('Gemeinsames Ziel der Klasse', () => {
  const quest: CustomQuest = { v: 1, id: 'pause-123', tpl: 'partien', n: 5, title: 'Pausenspiele', by: 'teacher', from: 'Frau Meier', coop: 'class' };
  const spec = encodeCustomQuest(quest, true)!;
  const coopView = (sum: number): ClassCoopView => ({ id: 'pause-123', spec, target: 5, sum });
  const member = { me: 'x', lead: false };

  it('Mitglieder bekommen die Quest, die Leitung nicht; ohne Klasse verschwindet sie aus der Liste', () => {
    noteClassCoop('🐶🐱🦊🐻🐸🐧', { ...member, coop: [coopView(1)] });
    const defs = custom.classCoopQuests();
    expect(defs).toHaveLength(1);
    expect(defs[0]!.def).toMatchObject({ id: expect.stringMatching(/^koop:[a-z0-9]+:pause-123$/), source: 'custom', coop: { scope: 'class' }, binding: { by: 'teacher', label: 'Von der Lehrkraft (Frau Meier)' } });
    expect(defs[0]!.def.id.length).toBeLessThanOrEqual(60);
    noteClassCoop('🐶🐱🦊🐻🐸🐧', { me: 'x', lead: true, coop: [coopView(1)] });
    expect(custom.classCoopQuests()).toEqual([]);
  });

  it('ignoriert Einträge, die nicht zur Klasse passen (falsches Soll, gefälschter Text)', () => {
    custom.setClassCoops('c1', [{ ...coopView(1), target: 9 }, { id: 'x-123', spec: '1q~kaputt', target: 5, sum: 0 }, { ...coopView(0), id: 'andere-id' }]);
    expect(custom.classCoopQuests()).toEqual([]);
  });

  it('zeigt die Summe der Klasse statt des eigenen Zählers und gilt bei erreichtem Soll als geschafft', () => {
    custom.setClassCoops('c1', [coopView(3)]);
    const { def } = custom.classCoopQuests()[0]!;
    const entry = ownEntry(def, loadQuests(), Date.now());
    expect(entry.view.goals[0]).toMatchObject({ n: 3, target: 5 });
    expect(entry.view.status).toBe('open');
    custom.setClassCoops('c1', [coopView(5)]);
    expect(ownEntry(def, loadQuests(), Date.now()).view.status).toBe('done');
    // Summe nur im Speicher, wächst nur.
    custom.setGroupSum(def.id, 1);
    expect(custom.groupSumOf(def.id)).toBe(5);
  });

  it('meldet nur die eigene Gesamtzahl (ohne Namen), nimmt die Summe aus der Antwort und markiert geschafft', async () => {
    custom.setClassCoops('c1', [coopView(2)]);
    const { def } = custom.classCoopQuests()[0]!;
    classAct.mockResolvedValue({ ok: true, view: { me: 'x', lead: false, coop: [coopView(5)] } });
    countQuestEvent(null, game(1));
    countQuestEvent(null, game(2));
    await syncClasses(7);
    expect(classAct).toHaveBeenCalledTimes(1);
    expect(classAct).toHaveBeenCalledWith('c1', 'coopReport', { id: 'pause-123', n: 2 });
    expect(Object.keys(classAct.mock.calls[0]![2]).sort()).toEqual(['id', 'n']);
    expect(custom.groupSumOf(def.id)).toBe(5);
    expect(loadQuests().done[def.id]).toBe(7);
    // Nichts Neues: keine neue Meldung.
    await syncClasses(8);
    expect(classAct).toHaveBeenCalledTimes(1);
  });

  it('ohne Verbindung wird später noch einmal gemeldet; ein Gast meldet nichts', async () => {
    custom.setClassCoops('c1', [coopView(0)]);
    countQuestEvent(null, game(1));
    classAct.mockResolvedValue({ ok: false, status: 0, error: 'Keine Verbindung' });
    await syncClasses();
    await syncClasses();
    expect(classAct).toHaveBeenCalledTimes(2);
    expect(Object.keys(loadQuests().done).filter((id) => id.startsWith('koop:'))).toEqual([]);
    classAct.mockClear();
    passBook.createNew({ name: '', avatar: '', hasCode: false }, { guest: true });
    await syncClasses();
    expect(classAct).not.toHaveBeenCalled();
  });

  it('nimmt die Leitung die Quest weg, bleibt sie im Buch, wenn sie geschafft ist', () => {
    custom.setClassCoops('c1', [coopView(5)]);
    const { def } = custom.classCoopQuests()[0]!;
    custom.setClassCoops('c1', null);
    expect(custom.customQuestDefs({}).some((d) => d.id === def.id)).toBe(false);
    expect(custom.customQuestDefs({ [def.id]: 5 }).some((d) => d.id === def.id)).toBe(true);
    custom.resetCustomForTests();
    expect(custom.customQuestDefs({ [def.id]: 5 }).some((d) => d.id === def.id)).toBe(true);
  });
});

describe('Gemeinsames Ziel der Familie', () => {
  const quest: CustomQuest = { v: 1, id: 'fam-spiel', tpl: 'partien', n: 4, title: 'Familienspiele', by: 'family', coop: 'family' };

  it('addiert die Zähler der Pässe auf diesem Gerät und markiert alle bei erreichtem Soll', () => {
    custom.saveCustom(quest, true);
    const def = customQuestDef(quest);
    const mia = passBook.activeId()!;
    const lena = passBook.createNew({ name: 'Lena', avatar: '🐸', hasCode: true })!;
    const stateOf = (id: string) => sanitizeQuestState(JSON.parse(data.get(id === passBook.activeId() ? QUESTS_KEY : `brett-und-blatt:pass:${id}:${QUESTS_KEY}`)!));
    // Lena (aktiv) spielt zwei, Mia (nicht aktiv) eine.
    countQuestEvent(null, game(1));
    countQuestEvent(null, game(2));
    countQuestEvent(mia, game(3));
    syncFamily(10);
    expect(custom.groupSumOf(def.id)).toBe(3);
    expect(stateOf(lena).done[def.id]).toBeUndefined();
    expect(ownEntry(def, loadQuests(), Date.now()).view.goals[0]!.n).toBe(3);
    countQuestEvent(mia, game(4));
    syncFamily(11);
    expect(custom.groupSumOf(def.id)).toBe(4);
    expect(stateOf(lena).done[def.id]).toBe(11);
    expect(stateOf(mia).done[def.id]).toBe(11);
  });

  it('ein Gast und Pässe ohne Beitrag zählen nichts; Zahlen wachsen nur', () => {
    custom.saveCustom(quest, true);
    const def = customQuestDef(quest);
    syncFamily(5);
    expect(custom.groupSumOf(def.id)).toBe(0);
    countQuestEvent(null, game(1));
    syncFamily(6);
    expect(custom.groupSumOf(def.id)).toBe(1);
    custom.setGroupSum(def.id, 0);
    expect(custom.groupSumOf(def.id)).toBe(1);
  });
});

describe('Verträge', () => {
  it('Beispiele bestehen customContractChecks', () => {
    const list: CustomQuest[] = [base, { ...base, id: 'lehrer-1', by: 'teacher', reward: { kind: 'backzeit', minutes: 15 }, coop: 'class', n: 20 }, { ...base, id: 'kind-1', by: 'child', reward: { kind: 'stamp', name: 'Herz' } }];
    for (const check of customContractChecks(list)) check.run();
  });
});
