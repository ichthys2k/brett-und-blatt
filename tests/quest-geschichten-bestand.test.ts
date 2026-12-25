import { describe, expect, it, vi } from 'vitest';
import { applyBackupPut, type StoredBackup } from '../packages/online/src/backup';

// Geschichten (#2452): Bestehende Quest- und Lernstände eines Passes laden, mischen und gleichen ab wie zuvor. Der neue Block
// `geschichten` ist ein eigener Eintrag und fasst die anderen weder auf dem Gerät noch auf dem Server an.
const data = new Map<string, string>();
const vault = new Map<string, StoredBackup>();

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
// Nachgebauter Spieleserver mit den echten Regeln für Sicherungen.
vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
  const id = url.split('/').pop()!;
  if (!init?.method) {
    const stored = vault.get(id);
    return stored ? new Response(JSON.stringify(stored)) : new Response('', { status: 404 });
  }
  const result = applyBackupPut(vault.get(id) ?? null, JSON.parse(init.body as string), 1);
  if (result.status === 200) vault.set(id, result.stored);
  if (result.status === 409) return new Response(JSON.stringify(result.current ? { data: result.current.data, rev: result.current.rev } : { rev: 0 }), { status: 409 });
  return new Response('{}', { status: result.status });
});
vi.mock('../apps/web/src/lib/playerPass', () => ({ passSyncSoon: () => undefined }));

const { deriveBlockKeys, randomPassKey, registerPassBlock, syncPassBlocks } = await import('../packages/ui/src/sync');
const { loadQuests, saveQuests, QUESTS_KEY } = await import('../apps/web/src/lib/questStore');
const { loadStory, saveStory, reportStoryWorldEvent, STORY_KEY } = await import('../apps/web/src/lib/questStory');
const { mergeQuestStatesForSync, sameQuestState, sanitizeQuestState, mergeStoryFacts, sameStoryFacts, sanitizeStoryFacts } = await import('../packages/quests/src');
const { emptyLearnBook, sanitizeLearnBook, learnBookToStored, mergeLearnBooks, sameLearnBook } = await import('../packages/engine/src');

const LEARN_KEY = 'brett-und-blatt:lernen';
const server = () => 'http://server';

/** Stände, wie sie eine Fassung ohne Geschichten gespeichert hat. */
const QUESTS = JSON.stringify({ version: 1, progress: { 'lernen:themen': { themen: { n: 2, seen: ['bruche', 'geld'] } } }, done: { 'welt:kloetzchenland:bauen': 1000 }, claimed: { 'welt:kloetzchenland:bauen': 0 } });
const LEARN = JSON.stringify(learnBookToStored({ ...emptyLearnBook(), crt: 1_700_000_000, older: 3, days: [1, 2] }));

/** Dieselben Regeln wie in `lib/passBlocks.ts` (unverändert durch #2452). */
function registerOldBlocks() {
  registerPassBlock({
    name: 'quests',
    read: () => loadQuests(),
    write: (state) => saveQuests(state, false),
    sanitize: sanitizeQuestState,
    merge: (remote, local) => mergeQuestStatesForSync(sanitizeQuestState(remote), sanitizeQuestState(local)),
    same: (a, b) => sameQuestState(sanitizeQuestState(a), sanitizeQuestState(b)),
  });
  registerPassBlock({
    name: 'lernen',
    read: () => sanitizeLearnBook(JSON.parse(data.get(LEARN_KEY) ?? 'null')),
    write: (book) => void data.set(LEARN_KEY, JSON.stringify(learnBookToStored(book))),
    sanitize: sanitizeLearnBook,
    merge: mergeLearnBooks,
    same: sameLearnBook,
  });
}

describe('Bestehende Stände bleiben, wie sie sind', () => {
  it('lädt, gleicht ab und mischt Quests und Lernstand unverändert; der neue Block steht daneben', async () => {
    const key = randomPassKey();
    data.set(QUESTS_KEY, QUESTS);
    data.set(LEARN_KEY, LEARN);
    const questsBefore = loadQuests();
    expect(questsBefore).toEqual(JSON.parse(QUESTS));

    // Alte Fassung: lädt ihre beiden Blöcke hoch.
    registerOldBlocks();
    expect((await syncPassBlocks(key, server)).failed).toEqual({});
    const ids = await Promise.all(['quests', 'lernen', 'geschichten'].map(async (name) => (await deriveBlockKeys(key, name)).id));
    const [questsId, learnId, storyId] = ids as [string, string, string];
    const onServer = { quests: vault.get(questsId), learn: vault.get(learnId) };
    expect(vault.has(storyId)).toBe(false);

    // Neue Fassung: dazu die Geschichten.
    registerPassBlock({
      name: 'geschichten',
      read: () => loadStory(),
      write: (state) => saveStory(state, false),
      sanitize: sanitizeStoryFacts,
      merge: (remote, local) => mergeStoryFacts(sanitizeStoryFacts(remote), sanitizeStoryFacts(local)),
      same: (a, b) => sameStoryFacts(sanitizeStoryFacts(a), sanitizeStoryFacts(b)),
    });
    reportStoryWorldEvent('muehle:biber', 7);
    expect((await syncPassBlocks(key, server)).failed).toEqual({});

    expect(data.get(QUESTS_KEY)).toBe(QUESTS);
    expect(data.get(LEARN_KEY)).toBe(LEARN);
    expect(loadQuests()).toEqual(questsBefore);
    expect(vault.get(questsId)).toEqual(onServer.quests);
    expect(vault.get(learnId)).toEqual(onServer.learn);
    expect(vault.has(storyId)).toBe(true);

    // Ein leeres zweites Gerät bekommt alles.
    data.clear();
    expect((await syncPassBlocks(key, server)).failed).toEqual({});
    expect(loadQuests()).toEqual(questsBefore);
    expect(sameLearnBook(sanitizeLearnBook(JSON.parse(data.get(LEARN_KEY)!)), sanitizeLearnBook(JSON.parse(LEARN)))).toBe(true);
    expect(JSON.parse(data.get(STORY_KEY)!).facts).toEqual({ 'muehle:schritt:auftrag': 7 });
  });
});
