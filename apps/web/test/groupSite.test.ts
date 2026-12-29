/*
 * Zwei Geräte an einem Gruppenstand (#2577): Verbindungen brechen ab, Antworten gehen verloren, Sicherungen gehen doppelt hinaus.
 * Läuft gegen die echten Regeln im Speicher, mit `GRUPPEN_SERVER` zusätzlich gegen einen lokalen Spieleserver mit dem Schalter:
 *
 *   GRUPPEN_SERVER=http://127.0.0.1:8787 corepack pnpm exec vitest run apps/web/test/groupSite.test.ts
 */
import 'fake-indexeddb/auto';
import { createHash } from 'node:crypto';
import { freezeGround, type Region } from '@brett-und-blatt/gelaende';
import { EMPTY_BAG, createWorksite, openPit, putDug, type Worksite } from '@brett-und-blatt/werkort';
import { SHARED_SITE, groupAct, groupCreate, type GroupDeps, type GroupRecord, type GroupStorage } from '@brett-und-blatt/werkort/group';
import { DIG_VERSIONS } from '@brett-und-blatt/world-mutschelbach';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { server } = vi.hoisted(() => ({ server: process.env['GRUPPEN_SERVER'] ?? '' }));
if (server && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(server)) throw new Error('Nur gegen einen lokalen Server.');
vi.mock('../src/lib/server', () => ({ GAME_SERVER: server || 'http://spiel.test' }));

const groups = await import('../src/lib/workGroups');
const { GroupSiteStore } = await import('../src/lib/groupSiteStore');
const { WORKSITE_PURGE_KEY, readNote, runWorksitePurge, writeNote } = await import('../src/lib/worksiteStore');
const { deviceStore } = await import('../src/lib/worksiteHub');
type Trouble = import('../src/lib/groupSiteStore').GroupTrouble;

// ---------------------------------------------------------------- Server im Speicher

const boxes = new Map<string, Map<string, string>>();
const storageOf = (id: string): GroupStorage => {
  const map = boxes.get(id) ?? boxes.set(id, new Map()).get(id)!;
  return {
    get: async () => (map.has('gruppe') ? (JSON.parse(map.get('gruppe')!) as GroupRecord) : undefined),
    site: async (site) => Object.fromEntries([...map].filter(([k]) => k.startsWith(`${site}/`)).map(([k, v]) => [k.slice(site.length + 1), v])),
    write: async ({ record, site, put = [], remove = [], dropSites = [] }) => {
      if (record === null) return map.clear();
      for (const k of remove) map.delete(`${site}/${k}`);
      for (const [k, v] of put) map.set(`${site}/${k}`, v);
      for (const k of [...map.keys()]) if (dropSites.some((s) => k.startsWith(`${s}/`))) map.delete(k);
      map.set('gruppe', JSON.stringify(record));
    },
  };
};
let count = 0;
const deps: GroupDeps = {
  now: () => Date.now(),
  hash: async (text) => createHash('sha256').update(text).digest('hex'),
  random: (bytes) => (++count).toString(16).padStart(bytes * 2, '0'),
  cleanName: (raw) => raw.trim() || null,
  world: DIG_VERSIONS,
  plantSites: () => null,
};
async function inMemory(url: string, body: Record<string, unknown>): Promise<Response> {
  const id = /\/gruppen\/(.+)$/.exec(url)?.[1];
  const fresh = (++count).toString(16).padStart(32, '0');
  const reply = id ? await groupAct(storageOf(id), body, deps) : await groupCreate(storageOf(fresh), body, deps);
  if (reply === 'taken') throw new Error('belegt');
  return new Response(JSON.stringify(id ? reply.value : { ...reply.value, id: fresh }), { status: reply.status });
}

// ---------------------------------------------------------------- Leitung mit Störungen

type Fault = 'offline' | 'request-lost' | 'answer-lost' | 'sent-twice' | 'server-error';
let faults: Fault[] = [];
let offline = false;
let saves = 0;
const realFetch = globalThis.fetch;

async function line(url: string, init: RequestInit): Promise<Response> {
  const body = JSON.parse(init.body as string) as Record<string, unknown>;
  const go = () => (server ? realFetch(url, { ...init, headers: { ...init.headers, Origin: 'http://localhost:5173' } }) : inMemory(url, body));
  // Störungen treffen die Sicherungen mit Inhalt.
  const fault = body.action === 'siteSave' && Object.keys(body.put as object).length > 0 ? faults.shift() : undefined;
  if (offline || fault === 'offline' || fault === 'request-lost') throw new TypeError('Failed to fetch');
  if (body.action === 'siteSave' && Object.keys(body.put as object).length > 0) saves += 1;
  const answer = await go();
  if (fault === 'sent-twice') return go();
  if (fault === 'answer-lost') throw new TypeError('Failed to fetch');
  if (fault === 'server-error') return new Response('{}', { status: 503 });
  return answer;
}

let devices: Map<string, string>[] = [];
function use(device: number): void {
  const map = (devices[device] ??= new Map());
  const localStorage = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k) };
  vi.stubGlobal('window', { location: { origin: 'https://x.test', pathname: '/', hash: '' }, localStorage });
  vi.stubGlobal('localStorage', localStorage);
}

beforeEach(() => {
  devices = [];
  faults = [];
  offline = false;
  saves = 0;
  vi.stubGlobal('fetch', line);
});
afterEach(() => vi.unstubAllGlobals());

// ---------------------------------------------------------------- Handgriffe

const SAND = 4;
const sandIn = (w: Worksite | null): number => w?.bag.materials.find(([m]) => m === SAND)?.[1] ?? 0;
const plus = (w: Worksite, units: number): Worksite => ({ ...w, tick: w.tick + 1, bag: putDug(w.bag, [[SAND, units]]) });
const fresh = (id: string): Worksite => {
  const region: Region = { id: 'grube', layer: 'group', owner: id, tx: 0, tz: 0, tw: 1, th: 1 };
  return { ...createWorksite(id), bag: EMPTY_BAG, pits: [openPit(region, freezeGround(region, () => 40), DIG_VERSIONS)] };
};

async function pair(): Promise<{ id: string; mia: string; ben: string }> {
  use(0);
  const made = (await groups.createGroup('Mia'))!;
  const invite = (await groups.groupAction(made.id, 'invite'))!.value.invite as string;
  use(1);
  const joined = await groups.joinGroup(`https://x.test/#/gruppe?${groups.groupInviteCode(made.id, invite)}`, 'Ben');
  if (typeof joined === 'string') throw new Error(joined);
  expect(joined.group.members.map((m) => m.name)).toEqual(['Mia', 'Ben']);
  return { id: made.id, mia: made.group.you, ben: joined.group.you };
}

/** Öffnet den Ort `site` auf einem Gerät; die Kopie dort überlebt das Neuladen. */
async function open(device: number, id: string, site: string, keepMine = false) {
  const troubles: (Trouble | null)[] = [];
  const asked = vi.fn(async () => keepMine);
  const { key } = groups.loadGroups()[id]!;
  const store = new GroupSiteStore({
    local: `geraet-${device}/${id}/${site}`, site, world: DIG_VERSIONS, everyMs: 1e6, keepMine: asked, onTrouble: (t) => troubles.push(t),
    call: (action, more) => groups.groupRequest(id, { key, action, ...more }),
  });
  const read = await store.load();
  return { store, troubles, asked, read, worksite: read.ok ? read.worksite : null };
}
const atServer = async (device: number, id: string, site: string): Promise<Worksite | null> => {
  use(device);
  return (await open(9, id, site)).worksite;
};

describe(server ? 'Gruppenstand am lokalen Spieleserver' : 'Gruppenstand im Speicher', () => {
  it('ein Stand wandert von einem Gerät zum anderen', async () => {
    const { id } = await pair();
    use(0);
    const a = await open(0, id, SHARED_SITE);
    expect(a.read).toEqual({ ok: true, worksite: null });
    const start = fresh(`${id}-gemeinsam`);
    expect(await a.store.save(plus(start, 25))).toBe('saved');
    await a.store.close();
    use(1);
    const b = await open(1, id, SHARED_SITE);
    expect(sandIn(b.worksite)).toBe(25);
    await b.store.save(plus(b.worksite!, 10));
    await b.store.close();
    use(0);
    const again = await open(0, id, SHARED_SITE);
    expect(sandIn(again.worksite)).toBe(35);
    expect(again.asked).not.toHaveBeenCalled();
  });

  it.each<Fault>(['request-lost', 'answer-lost', 'sent-twice', 'server-error'])('%s: jede Einheit zählt genau einmal', async (fault) => {
    const { id, mia } = await pair();
    use(0);
    const a = await open(0, id, mia);
    let mine = plus(fresh(`${id}-${mia}`), 25);
    await a.store.save(mine);
    await a.store.push();
    for (let n = 0; n < 4; n++) {
      mine = plus(mine, 10);
      await a.store.save(mine);
      if (n % 2 === 0) faults = [fault];
      await a.store.push();
      await a.store.push();
    }
    await a.store.close();
    expect(a.troubles.at(-1) ?? null).toBeNull();
    expect(sandIn(await atServer(0, id, mia))).toBe(65);
  });

  it.each<Fault>(['request-lost', 'answer-lost'])('%s und dann Neuladen: Der Stand auf dem Gerät geht nach, ohne Rückfrage', async (fault) => {
    const { id, mia } = await pair();
    use(0);
    const a = await open(0, id, mia);
    const first = plus(fresh(`${id}-${mia}`), 25);
    await a.store.save(first);
    await a.store.push();
    const second = plus(first, 10);
    await a.store.save(second);
    faults = [fault];
    await a.store.push();
    // Danach noch ein Stich, der nur auf dem Gerät landet; dann ist die Seite weg.
    await a.store.save(plus(second, 5));
    const b = await open(0, id, mia);
    expect(b.asked).not.toHaveBeenCalled();
    expect(sandIn(b.worksite)).toBe(40);
    expect(sandIn(await atServer(0, id, mia))).toBe(40);
  });

  it('ohne Verbindung geht es auf dem Gerät weiter und später zum Server', async () => {
    const { id, mia } = await pair();
    use(0);
    const a = await open(0, id, mia);
    const first = plus(fresh(`${id}-${mia}`), 25);
    await a.store.save(first);
    await a.store.close();
    offline = true;
    const b = await open(0, id, mia);
    expect(b.troubles).toEqual(['offline']);
    expect(sandIn(b.worksite)).toBe(25);
    await b.store.save(plus(b.worksite!, 10));
    await b.store.push();
    offline = false;
    await b.store.push();
    expect(b.troubles.at(-1)).toBeNull();
    expect(sandIn(await atServer(0, id, mia))).toBe(35);
    offline = true;
    expect((await open(5, id, mia)).read).toEqual({ ok: false, reason: 'blocked' });
  });

  it.each([true, false])('zwei Geräte haben weitergebaut: Die Person entscheidet (eigener Stand: %s)', async (keep) => {
    const { id } = await pair();
    use(0);
    const a = await open(0, id, SHARED_SITE);
    const start = plus(fresh(`${id}-gemeinsam`), 25);
    await a.store.save(start);
    await a.store.push();
    use(1);
    const b = await open(1, id, SHARED_SITE);
    await b.store.save(plus(b.worksite!, 100));
    await b.store.push();
    use(0);
    await a.store.save(plus(start, 1));
    await a.store.push();
    expect(a.troubles.at(-1)).toBe('other');
    // Auf dem Gerät bleibt der eigene Stand, bis die Person entschieden hat.
    expect(await a.store.save(plus(plus(start, 1), 1))).toBe('saved');
    const again = await open(0, id, SHARED_SITE, keep);
    expect(again.asked).toHaveBeenCalledTimes(1);
    expect(sandIn(again.worksite)).toBe(keep ? 27 : 125);
    expect(sandIn(await atServer(0, id, SHARED_SITE))).toBe(keep ? 27 : 125);
  });

  it('mit dem Pass verschwinden auch die Kopien der Gruppen, fremde bleiben', async () => {
    const box = new Map([[WORKSITE_PURGE_KEY, JSON.stringify(['pass-a'])]]);
    for (const id of ['pass-a', 'pass-a/gruppe/x', 'pass-ab', 'pass-b/gruppe/x']) {
      const store = deviceStore(id, DIG_VERSIONS);
      await store.load();
      expect(await store.save(fresh(id.replace(/\W/g, '-')))).toBe('saved');
      await writeNote(`${id}/abgleich`, id);
    }
    await runWorksitePurge({ get: (k) => box.get(k) ?? null, set: (k, v) => void box.set(k, v) });
    const left = await Promise.all(['pass-a', 'pass-a/gruppe/x', 'pass-ab', 'pass-b/gruppe/x'].map(async (id) => {
      const read = await deviceStore(id, DIG_VERSIONS).load();
      return [read.ok && read.worksite !== null, await readNote(`${id}/abgleich`)];
    }));
    expect(left).toEqual([[false, null], [false, null], [true, 'pass-ab'], [true, 'pass-b/gruppe/x']]);
  });

  it('sichert von selbst höchstens einmal je Frist', async () => {
    const { id, mia } = await pair();
    use(0);
    const { key } = groups.loadGroups()[id]!;
    const store = new GroupSiteStore({ local: `takt/${id}`, site: mia, world: DIG_VERSIONS, everyMs: 150, keepMine: async () => false, call: (action, more) => groups.groupRequest(id, { key, action, ...more }) });
    await store.load();
    let mine = fresh(`${id}-${mia}`);
    saves = 0;
    for (let n = 0; n < 20; n++) {
      mine = plus(mine, 1);
      await store.save(mine);
      await new Promise((done) => setTimeout(done, 20));
    }
    expect(saves).toBeGreaterThan(0);
    expect(saves).toBeLessThanOrEqual(5);
    await store.close();
    expect(sandIn(await atServer(0, id, mia))).toBe(20);
  });

  it('wer herausgenommen wird, sichert nicht mehr und kann den eigenen Werkort noch holen; Verlassen löscht ihn', async () => {
    const { id, ben } = await pair();
    use(1);
    const b = await open(1, id, ben);
    const mine = plus(fresh(`${id}-${ben}`), 25);
    await b.store.save(mine);
    await b.store.push();
    use(0);
    expect((await groups.groupAction(id, 'remove', { member: ben }))!.ok).toBe(true);
    use(1);
    await b.store.save(plus(mine, 5));
    await b.store.push();
    expect(b.troubles.at(-1)).toBe('left');
    expect(sandIn((await open(9, id, ben)).worksite)).toBe(25);
    expect(await groups.leaveAllGroups()).toBe(true);
    expect(groups.loadGroups()[id]!.gone).toBe(true);
    expect((await open(9, id, ben)).read).toEqual({ ok: false, reason: 'blocked' });
  });
});

describe('Liste der Gruppen im Pass', () => {
  const [A, B, C] = ['a', 'b', 'c'].map((c) => c.repeat(32)) as [string, string, string];
  const you = '0000000a';
  it('gleicht zwei Geräte ab, egal in welcher Reihenfolge', () => {
    const cases: [import('../src/lib/workGroups').GroupList, import('../src/lib/workGroups').GroupList, import('../src/lib/workGroups').GroupList][] = [
      [{ [A]: { key: A, you } }, { [B]: { key: B, you } }, { [A]: { key: A, you }, [B]: { key: B, you } }],
      [{ [A]: { key: A, you } }, { [A]: { key: A, you, gone: true } }, { [A]: { key: A, you, gone: true } }],
      [{ [A]: { key: C, you } }, { [A]: { key: A, you, gone: true } }, { [A]: { key: C, you } }],
      [{ [A]: { key: C, you } }, { [A]: { key: B, you } }, { [A]: { key: B, you } }],
    ];
    for (const [x, y, both] of cases) {
      expect(groups.mergeGroups(x, y)).toEqual(both);
      expect(groups.mergeGroups(y, x)).toEqual(both);
    }
  });
  it('nimmt nur gültige Einträge', () => {
    expect(groups.sanitizeGroups({ [A]: { key: 'x', you }, [B]: { key: B, you: '../' }, zu: { key: B, you }, [C]: { key: C, you, gone: 1 } })).toEqual({ [C]: { key: C, you, gone: true } });
  });
});
