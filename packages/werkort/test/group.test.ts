import { createHash } from 'node:crypto';
import { WORK_SITES, advanceFactory, createFactory, loadFactory, saveFactory, type Factory } from '@brett-und-blatt/fabrik';
import { largeFactory } from '@brett-und-blatt/fabrik/testing';
import { TILE_CELLS, freezeForest, freezeGround, type Region } from '@brett-und-blatt/gelaende';
import { describe, expect, it } from 'vitest';
import { ABSENCE_FROM_MS, ABSENCE_MAX_MS } from '../src/absence';
import { EMPTY_BAG, HOME_PLANT, changedEntries, createWorksite, loadWorksite, openGrove, openPit, putDug, saveWorksite, type Worksite } from '../src';
import {
  GROUP_GONE_MS, GROUP_INVITE_MS, GROUP_MAX_MEMBERS, GROUP_TTL_MS, SHARED_SITE, groupAct, groupCard, groupCreate, groupDue, groupTidy,
  type GroupDeps, type GroupMeeting, type GroupRecord, type GroupStorage, type GroupView,
} from '../src/group';

const WORLD = { ground: 1, strata: 1 };
const key = (n: number): string => n.toString(16).padStart(32, '0');

function setup() {
  let now = 1_000_000;
  let count = 0;
  let saves = 0;
  const map = new Map<string, string>();
  const storage: GroupStorage = {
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
  const deps: GroupDeps = {
    now: () => now,
    hash: async (text) => createHash('sha256').update(text).digest('hex'),
    random: (bytes) => (++count).toString(16).padStart(bytes * 2, '0'),
    cleanName: (raw) => (raw.trim() === '' || raw === 'Mist' ? null : raw.trim()),
    world: WORLD,
    plantSites: (plant) => (plant === HOME_PLANT ? WORK_SITES : null),
  };
  let room: GroupMeeting | null = null;
  deps.meeting = { get: () => room, set: (place) => void (room = place) };
  const act = async (who: number, action: string, more: Record<string, unknown> = {}) => {
    const reply = await groupAct(storage, { key: key(who), action, ...more }, deps);
    return { ...reply, group: reply.value.group as GroupView };
  };
  /** Sichert `after` auf Grundlage von `before`. */
  const save = (who: number, site: string, before: Worksite | null, after: Worksite, more: Record<string, unknown> = {}) => {
    const { put, remove } = changedEntries(before ? saveWorksite(before) : {}, saveWorksite(after));
    return act(who, 'siteSave', { site, base: before?.revision ?? null, save: key(1000 + ++saves), put: Object.fromEntries(put), remove, ...more });
  };
  return {
    map, storage, deps, act, save,
    pass: (ms: number) => void (now += ms),
    /** Person 1 leitet, die übrigen kommen über ihren Link. Antwort: Kennungen in dieser Reihenfolge. */
    async group(people: number): Promise<string[]> {
      const made = await groupCreate(storage, { key: key(1), name: 'Mia' }, deps);
      if (made === 'taken' || made.status !== 201) throw new Error('nicht angelegt');
      const ids = [(made.value.group as GroupView).you];
      const invite = (await act(1, 'invite')).value.invite;
      for (let n = 2; n <= people; n++) ids.push((await act(n, 'join', { name: `Kind ${n}`, invite })).group.you);
      return ids;
    },
  };
}

function worksite(id: string, tx: number): Worksite {
  const region: Region = { id: 'grube', layer: 'group', owner: id, tx, tz: 0, tw: 1, th: 1 };
  const ground = freezeGround(region, () => 40);
  const index = 5 * TILE_CELLS + 5;
  return { ...createWorksite(id), revision: 7, pits: [{ ...openPit(region, ground, WORLD), columns: [[index, { firm: 3900, loose: [] }]], sliding: [index, index + 1] }] };
}
/** Ein Werkort, dessen Wald auf Kachel `forest` steht, mit oder ohne Grube auf Kachel `pit`. */
function wooded(id: string, forest: number, pit?: number): Worksite {
  const region: Region = { id: 'wald', layer: 'group', owner: id, tx: forest, tz: 0, tw: 1, th: 1 };
  return { ...(pit === undefined ? { ...createWorksite(id), revision: 7 } : worksite(id, pit)), groves: [openGrove(region, freezeForest(region, () => 1), 1000)] };
}
const next = (w: Worksite): Worksite => ({ ...w, revision: w.revision + 1, bag: putDug(EMPTY_BAG, [[1, 100]]) });

describe('Mitglieder und Einladung', () => {
  it('lässt nur mit gültigem Link hinein und höchstens acht', async () => {
    const t = setup();
    await t.group(GROUP_MAX_MEMBERS);
    const { invite } = (await t.act(1, 'invite')).value;
    expect(await t.act(20, 'join', { name: 'Neu', invite })).toMatchObject({ status: 409, value: { error: 'full' } });
    expect((await t.act(20, 'join', { name: 'Neu', invite: key(99) })).status).toBe(404);
    await t.act(8, 'leave');
    expect((await t.act(20, 'join', { name: 'Mist', invite })).status).toBe(400);
    t.pass(GROUP_INVITE_MS);
    expect((await t.act(20, 'join', { name: 'Neu', invite })).status).toBe(404);
  });

  it('verrät Fremden nicht, dass es die Gruppe gibt', async () => {
    const t = setup();
    const none = await t.act(9, 'view');
    await t.group(2);
    for (const action of ['view', 'siteLoad', 'siteSave', 'leave', 'invite']) expect(await t.act(9, action)).toEqual(none);
  });

  it('speichert Schlüssel und Einladung nur als Prüfwert und zeigt sie nie', async () => {
    const t = setup();
    await t.group(2);
    const { invite, group } = (await t.act(1, 'invite')).value;
    for (const secret of [key(1), key(2), invite as string]) expect(t.map.get('gruppe')).not.toContain(secret);
    expect(JSON.stringify(group)).not.toContain('"key"');
    expect((await t.act(2, 'view')).group.inviteUntil).toBeNull();
  });

  it('lässt nur die Leitung einladen, herausnehmen und abgeben', async () => {
    const t = setup();
    const [first, second, third] = await t.group(3);
    for (const [action, more] of [['invite', {}], ['uninvite', {}], ['remove', { member: third }], ['lead', { member: second }]] as const) expect((await t.act(2, action, more)).status, action).toBe(403);
    expect((await t.act(1, 'remove', { member: first })).status).toBe(404);
    expect((await t.act(1, 'lead', { member: second })).group.lead).toBe(second);
    expect((await t.act(1, 'invite')).status).toBe(403);
  });

  it('gibt die Leitung weiter, wenn sie geht, und löscht mit der letzten Person alles', async () => {
    const t = setup();
    const [first, second] = await t.group(2);
    await t.save(1, first!, null, worksite('a', 0));
    await t.act(1, 'leave');
    expect((await t.act(2, 'view')).group).toMatchObject({ lead: second, members: [{ id: second }], sites: [] });
    await t.act(2, 'leave');
    expect(t.map.size).toBe(0);
  });

  it('hebt den Werkort einer herausgenommenen Person 30 Tage nur für sie auf', async () => {
    const t = setup();
    const [first, second] = await t.group(2);
    const { invite } = (await t.act(1, 'invite')).value;
    await t.save(2, second!, null, worksite('b', 0));
    await t.act(1, 'remove', { member: second });
    expect((await t.act(2, 'join', { name: 'Kind', invite })).status).toBe(404);
    expect((await t.act(2, 'siteLoad', { site: second })).status).toBe(200);
    for (const [action, more] of [['view', {}], ['siteLoad', { site: first }], ['siteSave', { site: second }], ['rename', { name: 'X' }]] as const) expect((await t.act(2, action, more)).status, action).toBe(403);
    // Neu eingeladen: Der Werkort ist wieder da.
    const again = (await t.act(1, 'invite')).value.invite;
    expect((await t.act(2, 'join', { name: 'Kind', invite: again })).group).toMatchObject({ you: second, sites: [{ site: second, mayBuild: true }] });
    await t.act(1, 'remove', { member: second });
    expect(groupDue((await t.storage.get())!)).toBe(t.deps.now() + GROUP_GONE_MS);
    t.pass(GROUP_GONE_MS);
    expect((await t.act(2, 'siteLoad', { site: second })).status).toBe(404);
    expect([...t.map.keys()]).toEqual(['gruppe']);
  });

  it('löscht eine Gruppe erst nach 400 Tagen ohne Zugriff', async () => {
    const t = setup();
    await t.group(1);
    t.pass(GROUP_TTL_MS - 1);
    expect((await t.act(1, 'view')).status).toBe(200);
    t.pass(GROUP_TTL_MS - 1);
    expect(await groupTidy(t.storage, t.deps.now())).not.toBeNull();
    t.pass(1);
    expect(await groupTidy(t.storage, t.deps.now())).toBeNull();
    expect(t.map.size).toBe(0);
  });
});

describe('Werkorte', () => {
  it('gibt denselben Stand samt Warteschlange des Rutschens zurück und schreibt nur Geändertes', async () => {
    const t = setup();
    const [first] = await t.group(2);
    const start = worksite('a', 0);
    expect(await t.save(1, first!, null, start)).toMatchObject({ status: 200, value: { revision: 7 } });
    const later = next(start);
    expect(await t.save(1, first!, start, later)).toMatchObject({ status: 200, value: { revision: 8 } });
    const loaded = (await t.act(2, 'siteLoad', { site: first })).value.entries as Record<string, string>;
    expect(loaded).toEqual(saveWorksite(later));
    expect(loadWorksite(loaded, WORLD)).toMatchObject({ ok: true, worksite: { pits: [{ sliding: later.pits[0]!.sliding }] } });
    expect((await t.act(2, 'siteLoad', { site: first, revision: 8 })).value).toEqual({ revision: 8, unchanged: true });
  });

  it('zählt eine doppelt gesendete Sicherung einmal und überschreibt nie einen fremden Stand', async () => {
    const t = setup();
    const [site] = await t.group(2);
    const start = worksite('a', 0);
    const twice = { save: key(77) };
    await t.save(1, site!, null, start, twice);
    await t.act(1, 'siteOpen', { open: true });
    expect(await t.save(1, site!, null, start, twice)).toMatchObject({ status: 200, value: { revision: 7, repeated: true } });
    await t.save(1, site!, start, next(start));
    const before = [...t.map];
    expect(await t.save(2, site!, start, { ...start, revision: 8 })).toMatchObject({ status: 409, value: { error: 'revision', revision: 8 } });
    expect([...t.map]).toEqual(before);
  });

  it('löst am gemeinsamen Werkort nur einen Stand ab, den die laufende Reihe angefordert hat', async () => {
    const t = setup();
    await t.group(2);
    const start = worksite('a', 0);
    expect((await t.save(1, SHARED_SITE, null, start)).status).toBe(200);
    const live = { seq: 4, tick: 900, ms: 5_000_000 };
    expect(await t.save(2, SHARED_SITE, start, next(start), { live })).toMatchObject({ status: 409, value: { error: 'live' } });
    const stored: unknown[] = [];
    t.deps.live = { mayStore: (point) => point.seq === 4 && point.tick === 900, stored: async (point) => void stored.push(point) };
    for (const bad of [undefined, { ...live, tick: 901 }, { ...live, ms: -1 }, 'x']) expect((await t.save(2, SHARED_SITE, start, next(start), { live: bad })).status).toBe(409);
    expect(stored).toEqual([]);
    expect((await t.save(2, SHARED_SITE, start, next(start), { live })).status).toBe(200);
    expect(stored).toEqual([live]);
    expect((await t.storage.get())!.sites[SHARED_SITE]!.live).toEqual(live);
  });

  it('lässt an fremden Werkorten nur bauen, wenn die Person es erlaubt', async () => {
    const t = setup();
    const [first] = await t.group(2);
    const start = worksite('a', 0);
    await t.save(1, first!, null, start);
    expect((await t.save(2, first!, start, next(start))).status).toBe(403);
    expect((await t.act(1, 'siteOpen', { open: true })).group.sites[0]).toMatchObject({ open: true });
    expect((await t.save(2, first!, start, next(start))).status).toBe(200);
    // Mitbauen heißt nicht löschen: Das trifft immer nur den eigenen Werkort.
    await t.act(2, 'siteDelete');
    expect((await t.act(1, 'siteLoad', { site: first })).status).toBe(200);
    expect((await t.save(1, 'erfunden', null, worksite('c', 9))).status).toBe(403);
  });

  it('vergibt jede Geländekachel in der Gruppe nur einmal', async () => {
    const t = setup();
    const [first, second] = await t.group(2);
    await t.save(1, first!, null, worksite('a', 0));
    expect(await t.save(2, second!, null, worksite('b', 0))).toMatchObject({ status: 409, value: { error: 'overlap', site: first } });
    expect(await t.save(2, second!, null, worksite('a', 4))).toMatchObject({ status: 409, value: { error: 'twin' } });
    expect((await t.save(2, second!, null, worksite('b', 1))).status).toBe(200);
  });

  it('zählt Waldgebiete dabei mit', async () => {
    const t = setup();
    const [first, second] = await t.group(2);
    // Im eigenen Werkort liegen Grube und Wald auf derselben Kachel.
    expect((await t.save(1, first!, null, wooded('a', 0, 0))).status).toBe(200);
    expect((await t.save(1, first!, wooded('a', 0, 0), next(wooded('a', 1, 0)))).status).toBe(200);
    const taken = { status: 409, value: { error: 'overlap', site: first } };
    expect(await t.save(2, second!, null, worksite('b', 1))).toMatchObject(taken);
    expect(await t.save(2, second!, null, wooded('b', 0))).toMatchObject(taken);
    expect(await t.save(2, second!, null, wooded('b', 1))).toMatchObject(taken);
    expect((await t.save(2, second!, null, wooded('b', 2, 3))).status).toBe(200);
  });

  it('nimmt nichts Beschädigtes, Neueres, Übersprungenes oder Unbekanntes an', async () => {
    const t = setup();
    const [first] = await t.group(1);
    const start = worksite('a', 0);
    await t.save(1, first!, null, start);
    const before = [...t.map];
    const put = (key: string, text: string) => t.save(1, first!, start, next(start), { put: { ...Object.fromEntries(changedEntries(saveWorksite(start), saveWorksite(next(start))).put), [key]: text } });
    expect((await put('beutel', '{')).value.error).toBe('broken');
    expect((await put('notiz', '"Hallo"')).value.error).toBe('broken');
    expect((await put('__proto__', '1')).status).toBe(400);
    expect((await t.save(1, first!, start, { ...next(start), revision: 9 })).value.error).toBe('broken');
    expect((await t.save(1, first!, start, { ...next(start), id: 'b', pits: [] })).value.error).toBe('broken');
    const pit = start.pits[0]!;
    expect((await t.save(1, first!, start, { ...next(start), pits: [{ ...pit, stamp: { ...pit.stamp, ground: 2 } }] })).value.error).toBe('newer');
    expect([...t.map]).toEqual(before);
  });

  it('lässt übernommene Fabriken nicht in den Gruppenstand', async () => {
    const t = setup();
    const [first] = await t.group(1);
    const plant = { id: 'platz-1', saved: { kopf: '{}' }, computedUntil: null, anchors: [], origin: { adoptedAt: 1, level: null } };
    expect((await t.save(1, first!, null, { ...worksite('a', 0), plants: [plant] })).value.error).toBe('adopted');
    expect((await t.save(1, first!, null, { ...worksite('a', 0), plants: [{ ...plant, origin: null }] })).status).toBe(200);
  });

  it('wirft Felder weg, die das Format nicht kennt', async () => {
    const t = setup();
    const [first] = await t.group(1);
    const start = wooded('a', 0, 0);
    const put = Object.fromEntries(Object.entries(saveWorksite(start)).map(([key, text]) => {
      const value = JSON.parse(text) as { stamp?: object; region?: object; tools?: object } | string | unknown[];
      if (typeof value === 'string' || Array.isArray(value)) return [key, text];
      for (const part of [value, value.stamp, value.region, value.tools]) if (part) Object.assign(part, { notiz: 'geheim' });
      return [key, JSON.stringify(value)];
    }));
    expect((await t.save(1, first!, null, start, { put })).status).toBe(200);
    expect(JSON.stringify([...t.map])).not.toContain('geheim');
  });
});

describe('Nachholen', () => {
  const HOUR = 60 * 60 * 1000;
  const START = 1_000_000;
  const read = (saved: Record<string, string>): Factory => {
    const loaded = loadFactory(WORK_SITES, saved);
    if (!loaded.ok) throw new Error(loaded.reason);
    return loaded.factory;
  };
  /** Ein voller Ort, eine halbe Stunde eingelaufen. */
  const running = (() => {
    let saved: Record<string, string> | undefined;
    return () => {
      if (!saved) {
        const factory = createFactory([largeFactory().sites[0]!]);
        advanceFactory(factory, 36_000);
        saved = saveFactory(factory);
      }
      return saved;
    };
  })();
  const plant = (more: Partial<Worksite['plants'][number]> = {}) => ({ id: HOME_PLANT, saved: running(), computedUntil: START, anchors: [], origin: null, ...more });
  const factorySite = (more = {}): Worksite => ({ ...createWorksite('a'), revision: 7, plants: [plant(more)] });
  const loadedSite = (entries: unknown): Worksite => {
    const result = loadWorksite(entries as Record<string, string>, WORLD);
    if (!result.ok) throw new Error(result.reason);
    return result.worksite;
  };

  it('rechnet beim Laden genau das, was die Fabrik durchgehend geschafft hätte, und nur einmal', async () => {
    const t = setup();
    const [first] = await t.group(2);
    await t.save(1, first!, null, factorySite());
    t.pass(HOUR);
    const { value } = await t.act(2, 'siteLoad', { site: first, revision: 7 });
    expect(value).toMatchObject({ revision: 8, absence: { from: START, until: START + HOUR, estimated: false } });
    const [after] = loadedSite(value.entries).plants;
    const whole = read(running());
    advanceFactory(whole, whole.sites[0]!.tick + 72_000);
    expect(after).toEqual(plant({ saved: saveFactory(whole), computedUntil: START + HOUR }));
    const before = [...t.map];
    expect((await t.act(1, 'siteLoad', { site: first })).value).toEqual({ revision: 8, entries: value.entries });
    expect([...t.map]).toEqual(before);
  });

  it('lässt kurze Lücken dem Gerät, damit Zuschauen niemandem die Sicherung verdirbt', async () => {
    const t = setup();
    const [first] = await t.group(2);
    const start = factorySite();
    await t.save(1, first!, null, start);
    t.pass(ABSENCE_FROM_MS - 1);
    expect((await t.act(2, 'siteLoad', { site: first, revision: 7 })).value).toEqual({ revision: 7, unchanged: true });
    expect((await t.save(1, first!, start, next(start))).status).toBe(200);
  });

  it('holt höchstens 30 Tage nach, der Rest verfällt', async () => {
    const t = setup();
    const [first] = await t.group(1);
    await t.save(1, first!, null, factorySite());
    t.pass(ABSENCE_MAX_MS + 9 * HOUR);
    const { value } = await t.act(1, 'siteLoad', { site: first });
    const [after] = loadedSite(value.entries).plants;
    expect(after!.computedUntil).toBe(t.deps.now());
    expect(read(after!.saved).sites[0]!.tick - read(running()).sites[0]!.tick).toBe(ABSENCE_MAX_MS / 50);
  });

  it('führt die Uhr selbst: nie voraus, nie zurück, ohne Angabe ab jetzt', async () => {
    const t = setup();
    const [first] = await t.group(1);
    const clock = async () => loadedSite((await t.act(1, 'siteLoad', { site: first })).value.entries).plants[0]!.computedUntil;
    const start = factorySite({ computedUntil: null });
    await t.save(1, first!, null, start);
    expect(await clock()).toBe(START);
    t.pass(1000);
    const ahead = { ...start, revision: 8, plants: [plant({ computedUntil: START + HOUR })] };
    await t.save(1, first!, start, ahead);
    expect(await clock()).toBe(START + 1000);
    await t.save(1, first!, ahead, { ...ahead, revision: 9, plants: [plant({ computedUntil: 5 })] });
    expect(await clock()).toBe(START + 1000);
  });

  it('verwirft eine Sicherung, die auf dem Stand vor dem Nachholen beruht', async () => {
    const t = setup();
    const [first] = await t.group(1);
    const start = factorySite();
    const twice = { save: key(77) };
    await t.save(1, first!, null, start, twice);
    t.pass(HOUR);
    await t.act(1, 'siteLoad', { site: first });
    // Kam nur die Antwort nicht an, erfährt das Gerät die Revision seiner Sicherung und nicht die spätere.
    expect((await t.save(1, first!, null, start, twice)).value).toEqual({ revision: 7, repeated: true });
    expect(await t.save(1, first!, start, next(start))).toMatchObject({ status: 409, value: { revision: 8 } });
  });

  it('lässt unlesbare und unbekannte Fabriken sowie den Werkort Herausgenommener in Ruhe', async () => {
    const t = setup();
    const [first, second] = await t.group(2);
    await t.save(1, first!, null, { ...factorySite({ saved: { kopf: '{}' } }), plants: [plant({ saved: { kopf: '{}' } }), plant({ id: 'andere' })] });
    await t.save(2, second!, null, { ...factorySite(), id: 'b' });
    await t.act(1, 'remove', { member: second });
    t.pass(HOUR);
    const before = [...t.map];
    expect((await t.act(1, 'siteLoad', { site: first })).value.revision).toBe(7);
    expect((await t.act(2, 'siteLoad', { site: second })).value.revision).toBe(7);
    expect([...t.map]).toEqual(before);
  });

  it('gibt den Stand auf Wunsch auch ohne Nachholen heraus', async () => {
    const t = setup();
    const [first] = await t.group(1);
    await t.save(1, first!, null, factorySite());
    t.pass(HOUR);
    expect((await t.act(1, 'siteLoad', { site: first, catchUp: false })).value.revision).toBe(7);
  });
});

describe('Treffpunkt der Gruppe', () => {
  const [a, b, c] = ['a', 'b', 'c'].map((x) => ({ code: x, invite: x.repeat(16) }));
  it('von zweien, die zugleich einen Raum anlegen, gilt der erste; ein verschwundener wird ersetzt', async () => {
    const { group, act } = setup();
    await group(2);
    expect((await act(1, 'meet')).value).toEqual({ room: null });
    expect((await act(1, 'meet', { room: a, instead: null })).value).toEqual({ room: a });
    expect((await act(2, 'meet', { room: b, instead: null })).value).toEqual({ room: a });
    expect((await act(2, 'meet', { room: c, instead: 'a' })).value).toEqual({ room: c });
    expect((await act(2, 'meet', { room: { code: 'x', invite: '../' }, instead: 'c' })).value).toEqual({ room: c });
    expect((await act(3, 'meet')).status).toBe(404);
  });
});

describe('Beitritt aus Klasse oder Lobby', () => {
  it('geht nur geprüft und nur, solange die Leitung es erlaubt; nach dem Herausnehmen ist zu', async () => {
    const { group, act, storage, deps } = setup();
    const [, second] = await group(2);
    const enter = (who: number) => groupAct(storage, { key: key(who), action: 'join', name: 'Neu' }, { ...deps, vouched: true });
    expect((await enter(3)).status).toBe(404);
    expect((await act(2, 'door', { open: true })).status).toBe(403);
    expect((await act(1, 'door', { open: true })).group.door).toBe(true);
    expect((await act(3, 'join', { name: 'Neu', vouched: true })).status).toBe(404);
    expect((await enter(3)).status).toBe(200);
    expect(groupCard((await storage.get())!)).toEqual({ members: ['Mia', 'Kind 2', 'Neu'], open: true });
    expect((await act(1, 'remove', { member: second })).group.door).toBe(false);
    expect((await enter(2)).status).toBe(404);
    expect((await act(3, 'view')).group.door).toBeNull();
  });
});
