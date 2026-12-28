import { beforeEach, describe, expect, it, vi } from 'vitest';

// Ein Speicher wie localStorage, damit Recorder, Pässe und Quest-Stand echt laufen (Q1.2, #1650).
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
const { QUESTS_KEY, countWorldEvent, countWorldEvents, loadQuests, setQuestsHidden, takeCompletedQuests } = await import('../apps/web/src/lib/questStore');
const { registerQuestSource, activeQuestDefs } = await import('../apps/web/src/lib/questCatalog');
const { createPassBook, SCOPED_KEYS } = await import('../apps/web/src/lib/passes');
const { sanitizeQuestState } = await import('../packages/quests/src');
type QuestDef = import('../packages/quests/src').QuestDef;

const winThree: QuestDef = {
  id: 'test:drei-siege',
  title: 'Drei Siege',
  text: 'Gewinne drei Partien.',
  source: 'builtin',
  goals: [{ id: 'g1', text: 'Gewinne 3 Partien', match: { kind: 'gameFinished', outcome: 'win' }, target: 3 }],
};
const anyGame: QuestDef = {
  id: 'test:eine-partie',
  title: 'Eine Partie',
  text: 'Spiele eine Partie.',
  source: 'builtin',
  goals: [{ id: 'g1', text: 'Spiele 1 Partie', match: { kind: 'gameFinished' }, target: 1 }],
};
registerQuestSource(() => [winThree, anyGame]);
let digging: QuestDef[] = [];
registerQuestSource(() => digging);

// Die eingebauten Quests (Q2.1) zählen mit; diese Tests prüfen nur die eigenen Test-Quests.
const ownCompleted = () => takeCompletedQuests().filter((id) => id.startsWith('test:'));
const memoryBook = () =>
  createPassBook({ get: (k) => data.get(k) ?? null, set: (k, v) => void data.set(k, v), remove: (k) => void data.delete(k), keys: () => [...data.keys()] });
const bot = { kind: 'bot' as const, name: 'Computer', level: 'hard' as const };
const mia = { kind: 'human' as const, name: 'Mia' };
const finish = (id: string, winners: number[], seats: Parameters<typeof rowsFor>[0]['seats'], at = 5000) =>
  saveRows(rowsFor({ gameId: 'chess', sessionId: id, result: { kind: 'win', winners }, seats, endedAt: at, durationMs: 1000 }), seats);

describe('Quest-Stand je Pass (#1650)', () => {
  beforeEach(() => {
    data.clear();
    takeCompletedQuests();
  });

  it('Welten melden viele Taten auf einmal: nur wenn eine Quest darauf wartet, und nichts doppelt', () => {
    const deeds = [{ name: 'dug:clay', count: 3 }, { name: 'dug:soil', count: 2 }];
    expect(countWorldEvents('mutschelbach', deeds)).toEqual([]);
    expect(data.has(QUESTS_KEY)).toBe(false);
    const goal = (id: string, name: string, target: number) => ({ id, text: 'Grabe', match: { kind: 'worldEvent' as const, worldId: 'mutschelbach', name }, target });
    digging = [{ id: 'test:graben', title: 'Graben', text: 'Grabe.', source: 'builtin', goals: [goal('alles', 'dug', 6), goal('lehm', 'dug:clay', 4)] }];
    countWorldEvents('kloetzchenland', deeds);
    expect(data.has(QUESTS_KEY)).toBe(false);
    countWorldEvents('mutschelbach', deeds);
    expect(loadQuests().progress['test:graben']).toMatchObject({ alles: { n: 5 }, lehm: { n: 3 } });
    expect(countWorldEvents('mutschelbach', deeds)).toEqual(['test:graben']);
    digging = [];
  });

  it('Katalog: angemeldete Quellen zählen, doppelte IDs nur einmal, kaputte Quellen stören nicht', () => {
    registerQuestSource(() => {
      throw new Error('kaputt');
    });
    registerQuestSource(() => [{ ...winThree, title: 'doppelt' }]);
    const defs = activeQuestDefs(1);
    const own = defs.filter((d) => d.id.startsWith('test:'));
    expect(own.map((d) => d.id)).toEqual(['test:drei-siege', 'test:eine-partie']);
    expect(own[0]!.title).toBe('Drei Siege');
  });

  it('SCOPED_KEYS enthält den Quest-Schlüssel', () => {
    expect(SCOPED_KEYS).toContain(QUESTS_KEY);
  });

  it('eine Zeile wird zu einem gameFinished-Ereignis mit Modus, Ergebnis, Wertung und Bot-Stufe', () => {
    finish('s1', [0], [mia, bot]);
    const state = sanitizeQuestState(JSON.parse(data.get(QUESTS_KEY)!));
    expect(state.progress['test:drei-siege']).toEqual({ g1: { n: 1 } });
    expect(state.done['test:eine-partie']).toBe(5000);
    expect(ownCompleted()).toEqual(['test:eine-partie']);
    expect(ownCompleted()).toEqual([]);
  });

  it('Niederlage zählt für „Partie spielen“, nicht für „Siege“', () => {
    finish('s1', [1], [mia, bot]);
    const state = loadQuests();
    expect(state.progress['test:drei-siege']).toBeUndefined();
    expect(state.done['test:eine-partie']).toBe(5000);
  });

  it('Hot-Seat zählt je Pass, auch für den nicht aktiven', () => {
    const book = memoryBook();
    const a = book.touch({ name: 'Mia', avatar: '🦊', hasCode: true })!;
    const b = book.createNew({ name: 'Lena', avatar: '🐸', hasCode: true })!;
    book.switchTo(a, { name: 'Lena', avatar: '🐸', hasCode: true });
    const hot = [{ kind: 'human' as const, name: 'Mia', passId: a }, { kind: 'human' as const, name: 'Lena', passId: b }];
    finish('h1', [1], hot);
    const active = sanitizeQuestState(JSON.parse(data.get(QUESTS_KEY)!));
    const other = sanitizeQuestState(JSON.parse(data.get(`brett-und-blatt:pass:${b}:${QUESTS_KEY}`)!));
    expect(active.progress['test:drei-siege']).toBeUndefined();
    expect(active.done['test:eine-partie']).toBeDefined();
    expect(other.progress['test:drei-siege']).toEqual({ g1: { n: 1 } });
    // Nur der aktive Pass meldet Abschlüsse.
    expect(ownCompleted()).toEqual(['test:eine-partie']);
  });

  it('ein Gast zählt nicht', () => {
    memoryBook().createNew({ name: '', avatar: '', hasCode: false }, { guest: true });
    finish('g1', [0], [mia, bot]);
    expect(data.get(QUESTS_KEY)).toBeUndefined();
    expect(ownCompleted()).toEqual([]);
  });

  it('Welt-Ereignisse aus dem Klötzchenland zählen für den aktiven Pass (#1668)', () => {
    for (let i = 0; i < 19; i++) countWorldEvent('kloetzchenland', 'mined', 100 + i);
    let state = loadQuests();
    expect(state.progress['welt:kloetzchenland:schuerfen']).toEqual({ schuerfen: { n: 19 } });
    expect(state.done['welt:kloetzchenland:schuerfen']).toBeUndefined();
    expect(countWorldEvent('kloetzchenland', 'mined', 200)).toEqual(['welt:kloetzchenland:schuerfen']);
    expect(countWorldEvent('kloetzchenland', 'crafted', 201)).toEqual(['welt:kloetzchenland:basteln']);
    // Eine andere Welt oder ein anderer Name zählt nicht.
    countWorldEvent('gipfel', 'placed', 202);
    countWorldEvent('kloetzchenland', 'unbekannt', 203);
    for (let i = 0; i < 10; i++) countWorldEvent('kloetzchenland', 'placed', 300 + i);
    state = loadQuests();
    expect(state.done['welt:kloetzchenland:schuerfen']).toBe(200);
    expect(state.done['welt:kloetzchenland:basteln']).toBe(201);
    expect(state.done['welt:kloetzchenland:bauen']).toBe(309);
    // Fertig bleibt fertig, weiteres Schürfen ändert nichts.
    expect(countWorldEvent('kloetzchenland', 'mined', 400)).toEqual([]);
  });

  it('Welt-Ereignisse aus Gipfelhüpfer und Mutschelbach 3D zählen (#1657)', () => {
    expect(countWorldEvent('gipfelhuepfer', 'goal', 100)).toEqual(['welt:gipfelhuepfer:ziel']);
    for (let i = 0; i < 9; i++) countWorldEvent('gipfelhuepfer', 'star', 110 + i);
    countWorldEvent('gipfelhuepfer', 'checkpoint', 120);
    expect(countWorldEvent('gipfelhuepfer', 'star', 130)).toEqual(['welt:gipfelhuepfer:sterne']);
    expect(countWorldEvent('brezelbach-3d', 'built', 140)).toEqual(['welt:brezelbach-3d:erstes']);
    for (let i = 0; i < 3; i++) countWorldEvent('brezelbach-3d', 'built', 150 + i);
    expect(countWorldEvent('brezelbach-3d', 'built', 160)).toEqual(['welt:brezelbach-3d:bauen']);
    // Sammelfieber ist Entwurf: `delivered` zählt für keine Quest.
    expect(countWorldEvent('sammelfieber', 'delivered', 170)).toEqual([]);
    const state = loadQuests();
    expect(state.done['welt:gipfelhuepfer:ziel']).toBe(100);
    expect(state.done['welt:brezelbach-3d:bauen']).toBe(160);
  });

  it('ein Gast zählt in der Welt nicht (#1668)', () => {
    memoryBook().createNew({ name: '', avatar: '', hasCode: false }, { guest: true });
    expect(countWorldEvent('kloetzchenland', 'mined', 100)).toEqual([]);
    expect(data.get(QUESTS_KEY)).toBeUndefined();
  });

  it('„Quest-Buch ausblenden“ bleibt gespeichert und lässt sich zurücknehmen', () => {
    finish('s1', [0], [mia, bot]);
    setQuestsHidden(true);
    expect(loadQuests().hidden).toBe(true);
    expect(loadQuests().done['test:eine-partie']).toBeDefined();
    setQuestsHidden(false);
    expect(loadQuests().hidden).toBeUndefined();
  });

  it('kaputte gespeicherte Daten ergeben einen leeren Stand', () => {
    data.set(QUESTS_KEY, '{kaputt');
    expect(loadQuests()).toEqual({ version: 1, progress: {}, done: {}, claimed: {} });
  });
});

describe('Pass-Block quests (#1650)', () => {
  it('führt zusammen: Maximum je Zähler, früheste Abschlusszeit', async () => {
    const { mergeQuestStates, sameQuestState } = await import('../packages/quests/src');
    const a = sanitizeQuestState({ progress: { q: { g: { n: 2 } } }, done: { x: 9 } });
    const b = sanitizeQuestState({ progress: { q: { g: { n: 3 } } }, done: { x: 4 } });
    const m = mergeQuestStates(a, b);
    expect(m.progress.q!.g!.n).toBe(3);
    expect(m.done.x).toBe(4);
    expect(sameQuestState(m, mergeQuestStates(b, a))).toBe(true);
  });

});
