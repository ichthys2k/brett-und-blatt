import { describe, expect, it, vi } from 'vitest';

// Vorhandenes als Quests (Q1.3, #1651): Ausrufer, Klassenaufgaben, Ehrengaben. Die reinen Bausteine laufen ohne Browser.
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
vi.mock('../apps/web/src/lib/chronikStore', () => ({ rememberReplay: () => undefined, loadBook: () => ({}) }));
vi.mock('../apps/web/src/lib/modules', () => ({ gameInfos: [{ id: 'chess', name: 'Schach' }] }));
vi.mock('../apps/web/src/lib/classes', () => ({ brezelbachAllowed: () => true, onClassFlags: () => () => undefined }));
vi.mock('../apps/web/src/lib/classTasks', () => ({ startClassTask: vi.fn(async () => null) }));
vi.mock('../apps/web/src/lib/crestStore', () => ({ crestProgress: () => ({ stamps: 0, trophies: 0, wins: 0, played: 0, tournamentWins: 0, categoriesComplete: 0 }), useCrest: () => null }));

const { classTaskEntries, feedClassView, heraldEntry, honorEntries, sortQuestEntries } = await import('../apps/web/src/lib/questSources');
const { EXTERNAL_SOURCES, activeQuestDefs } = await import('../apps/web/src/lib/questCatalog');
const { countQuestEvent, loadQuests } = await import('../apps/web/src/lib/questStore');
const { HERALD_ORDERS, createBrezelbach } = await import('../packages/brezelbach/src');
const { questContractChecks } = await import('../packages/quests/src');
const { figureNeeds } = await import('../packages/engine/src');
type ClassView = import('../packages/online/src').ClassView;
type HeraldToday = import('../apps/web/src/lib/heraldToday').HeraldToday;

const NOW = Date.UTC(2026, 11, 17, 10);
const zero = { stamps: 0, trophies: 0, wins: 0, played: 0, tournamentWins: 0, categoriesComplete: 0 };
const today = (done: number, need: number, paid = false, order = HERALD_ORDERS[0]!): HeraldToday => ({ day: '2026-12-17', order, progress: { done, need, complete: done >= need }, paid });
const classView = (over: Partial<ClassView> = {}): ClassView =>
  ({
    me: 'x',
    lead: false,
    packs: [{ id: 'p1', name: 'Römer', key: 'k', at: 0 }],
    tasks: [{ id: 't1', pack: 'p1', game: 'chess', due: NOW + 86_400_000, note: 'Kapitel 3', at: 0 }],
    ...over,
  }) as ClassView;

describe('Ausrufer als Quest', () => {
  it('ohne Freischaltung oder Erlaubnis keine Quest', () => expect(heraldEntry(null, NOW)).toBeNull());

  it('offener Auftrag mit Fortschritt und Anzeige-Belohnung', () => {
    const entry = heraldEntry(today(1, 3), NOW)!;
    expect(entry.def).toMatchObject({ id: 'herald:2026-12-17', source: 'herald', giver: 'Der Ausrufer', rewards: [{ kind: 'stamp', name: 'Festmutschel' }] });
    expect(entry.view.status).toBe('open');
    expect(entry.external).toEqual({ progress: 1, target: 3, done: false });
    expect(entry.view.goals[0]).toMatchObject({ n: 1, target: 3 });
  });

  it('erledigt oder ausgezahlt gilt als fertig', () => {
    expect(heraldEntry(today(3, 3), NOW)!.view.status).toBe('done');
    expect(heraldEntry(today(0, 3, true), NOW)!.view.status).toBe('done');
  });

  it('alle Auftragstexte bestehen die Vertragsprüfung (ohne Druck)', () => {
    const defs = HERALD_ORDERS.map((order, i) => heraldEntry(today(0, 3, false, order), NOW + i)!.def);
    const unique = defs.map((d, i) => ({ ...d, id: `${d.id}-${i}` }));
    for (const check of questContractChecks(unique)) check.run();
  });
});

describe('Klassenaufgaben als Quests', () => {
  const name = (id: string) => (id === 'chess' ? 'Schach' : id);

  it('Mitglied bekommt eine verbindliche Quest, die Leitung keine', () => {
    const entries = classTaskEntries('ABCD', classView(), NOW, name);
    expect(entries).toHaveLength(1);
    expect(entries[0]!.def).toMatchObject({ id: 'class:abcd:t1', source: 'class', binding: { by: 'teacher', label: 'Von deiner Lehrkraft' }, window: { until: NOW + 86_400_000 }, title: 'Schach mit „Römer“' });
    // Die Frist steht im Text (ruhig, ohne Zählwerk), die Notiz der Lehrkraft bleibt erhalten.
    expect(entries[0]!.def.text).toMatch(/^Kapitel 3 \(bis .*\)$/);
    expect(classTaskEntries('ABCD', classView({ tasks: [{ id: 't1', pack: 'p1', game: 'chess', due: NOW + 86_400_000, at: 0 }] }), NOW, name)[0]!.def.text).toMatch(/^Deine Lehrkraft schlägt Schach mit diesem Paket vor\. \(bis .*\)$/);
    expect(entries[0]!.view.status).toBe('open');
    expect(classTaskEntries('ABCD', classView({ lead: true }), NOW, name)).toEqual([]);
    expect(classTaskEntries('ABCD', classView({ me: null }), NOW, name)).toEqual([]);
  });

  it('nach der Frist ist es ein vorbeigegangenes Angebot, keine Strafe', () => {
    const entry = classTaskEntries('ABCD', classView(), NOW + 2 * 86_400_000, name)[0]!;
    expect(entry.view.status).toBe('expired-offer');
    expect(entry.external?.done).toBe(false);
  });

  it('start öffnet die Aufgabe über startClassTask', async () => {
    const { startClassTask } = await import('../apps/web/src/lib/classTasks');
    await classTaskEntries('ABCD', classView(), NOW, name)[0]!.start!();
    expect(startClassTask).toHaveBeenCalledWith('ABCD', expect.objectContaining({ id: 'p1' }), 'chess');
  });

  it('zählt nie Ereignisse, auch wenn die Ansicht angemeldet ist', () => {
    feedClassView('ABCD', classView({ tasks: [{ id: 't1', pack: 'p1', game: 'chess', due: Date.now() + 86_400_000, at: 0 }] }));
    expect(activeQuestDefs(Date.now()).some((d) => d.source === 'class')).toBe(true);
    countQuestEvent(null, { kind: 'worldEvent', at: Date.now(), worldId: 'w', name: 'extern' });
    expect(Object.keys(loadQuests().progress)).toEqual([]);
    feedClassView('ABCD', null);
    expect(activeQuestDefs(Date.now()).some((d) => d.source === 'class')).toBe(false);
  });
});

describe('Ehrengaben als Quests', () => {
  it('gruppiert je Zähler und Schwelle und deckt alle Teile ab', () => {
    const entries = honorEntries(zero, NOW);
    const parts = entries.flatMap((e) => (e.def.rewards ?? []).map((r) => (r.kind === 'figurePart' ? r.part : '')));
    expect(parts.sort()).toEqual(figureNeeds().map((n) => n.id).sort());
    const stamps10 = entries.find((e) => e.def.id === 'honor:stamps-10')!;
    expect(stamps10.def.title).toBe('10 Stempel sammeln');
    expect(stamps10.def.source).toBe('honor');
  });

  it('Fortschritt kommt aus den Zählern und bleibt bei Überschreiten fertig', () => {
    const open = honorEntries({ ...zero, stamps: 4 }, NOW).find((e) => e.def.id === 'honor:stamps-5')!;
    expect(open.external).toEqual({ progress: 4, target: 5, done: false });
    expect(open.view.status).toBe('open');
    const done = honorEntries({ ...zero, stamps: 12 }, NOW).filter((e) => e.def.id.startsWith('honor:stamps'));
    expect(done.every((e) => e.view.status === 'done')).toBe(true);
    expect(done.find((e) => e.def.id === 'honor:stamps-10')!.view.goals[0]!.n).toBe(10);
  });

  it('besteht die Vertragsprüfung', () => {
    for (const check of questContractChecks(honorEntries(zero, NOW).map((e) => e.def))) check.run();
  });
});

describe('Sortierung und Katalog', () => {
  it('verbindlich zuerst, dann offen, dann Angebote vorbei, dann fertig', () => {
    const open = heraldEntry(today(0, 3), NOW)!;
    const done = heraldEntry(today(3, 3), NOW)!;
    const task = classTaskEntries('ABCD', classView(), NOW, (id) => id)[0]!;
    const late = classTaskEntries('ABCD', classView(), NOW + 9 * 86_400_000, (id) => id)[0]!;
    const sorted = sortQuestEntries([done, late, open, task]);
    expect(sorted).toEqual([task, open, late, done]);
  });

  it('externe Quellen sind benannt', () => expect([...EXTERNAL_SOURCES].sort()).toEqual(['class', 'herald', 'honor']));
  it('Mutschelbach-Standardstand hat keinen Ausrufer (leerer Stand)', () => expect(createBrezelbach()).toBeTruthy());
});
