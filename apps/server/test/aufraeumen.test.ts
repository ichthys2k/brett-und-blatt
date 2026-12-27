import { describe, expect, it } from 'vitest';
import { FEATURE_NAMES, createClass, type ClassState } from '@brett-und-blatt/online';
import {
  CLASS_CLEANUPS,
  NO_CLEANUP,
  SHARED_CLEANUPS,
  cleanupClass,
  cleanupMailboxes,
  cleanupOrder,
  cleanupPublicRank,
  cleanupRings,
  runCleanup,
  type CleanupResult,
  type CleanupStorage,
} from '../src/aufraeumen';

const LEAD = 'token-leitung-0001';
const ID = 'a'.repeat(64);

function memory(entries: Record<string, unknown>) {
  const data = new Map(Object.entries(structuredClone(entries)));
  const storage: CleanupStorage = {
    get: async <T>(key: string) => structuredClone(data.get(key)) as T | undefined,
    put: async (key, value) => void data.set(key, structuredClone(value)),
    delete: async (keys) => {
      if (keys.length > 128) throw new Error('zu viele Schlüssel');
      for (const key of keys) data.delete(key);
    },
    list: async <T>({ prefix, startAfter = '', limit = Infinity }: { prefix: string; startAfter?: string; limit?: number }) =>
      new Map([...data].filter(([k]) => k.startsWith(prefix) && k > startAfter).sort(([a], [b]) => (a < b ? -1 : 1)).slice(0, limit)) as Map<string, T>,
  };
  return { storage, dump: () => Object.fromEntries(data) };
}

/** Eine Klasse, in der jeder Schalter etwas hinterlassen hat. */
function fullClass(): Record<string, unknown> {
  const state = createClass('🦊🍀🌙🎲🐢🌙', 'Probe', { token: LEAD, name: 'Leitung', avatar: '🦊' }, 1000) as ClassState;
  Object.assign(state, { learning: true, dueCards: true, aiPerWeek: 2, school: { code: 'x', name: 'Schule' }, passes: { v: 1, at: 1, by: 'x', leads: [] }, sheets: [{ id: 's1' }, { id: 's2' }] });
  Object.assign(state.members[LEAD]!, { progressAt: 5, pet: 'fuchs.3.punkte', seenAt: 7, key: 'schluessel', viaSchool: true });
  return {
    class: state,
    stadt: 'ABCDE',
    passes: 'verschluesselt',
    rank: { seen: ['p'], entries: { [LEAD]: {}, b: {} } },
    [`progress:${LEAD}`]: { at: 1, blob: 'x' },
    [`due:${LEAD}`]: { at: 1, cards: ['k'] },
    'run:strecke': { [LEAD]: {}, b: {}, c: {} },
    [`runstart:${LEAD}`]: { level: 'strecke', at: 1 },
    'abgabe:s1:m1': { at: 1, blob: 'x' },
    'welt:1': { bloecke: 'Bauwerk' },
  };
}

/** Was je Schalter verschwindet: Speichereinträge, Felder der Klasse, Felder des Mitglieds, gezählte Einträge. */
const EXPECTED: Record<(typeof CLASS_CLEANUPS)[number], { keys: string[]; fields?: (keyof ClassState)[]; member?: string[]; count: number }> = {
  auswertung: { keys: [`progress:${LEAD}`, `due:${LEAD}`], fields: ['learning', 'dueCards'], member: ['progressAt'], count: 5 },
  'ki-schueler': { keys: [], fields: ['aiPerWeek'], count: 1 },
  mitleitung: { keys: ['passes'], fields: ['passes'], count: 2 },
  'speedrun-liste': { keys: ['run:strecke', `runstart:${LEAD}`], count: 4 },
  'tafelrunde-rangliste': { keys: ['rank'], count: 2 },
  'stillarbeit-klassentiere': { keys: [], member: ['pet', 'seenAt'], count: 1 },
  'blatt-abgabe': { keys: ['abgabe:s1:m1'], fields: ['sheets'], count: 3 },
};

describe('Aufräumen nach dem Ausschalten: Klassen', () => {
  it.each(CLASS_CLEANUPS)('%s: der Probelauf ändert nichts, das Löschen trifft nur eigene Daten', async (feature) => {
    const before = fullClass();
    const { storage, dump } = memory(before);
    const want = EXPECTED[feature];
    expect(await cleanupClass(feature, storage, false)).toBe(want.count);
    expect(dump()).toEqual(before);

    expect(await cleanupClass(feature, storage, true)).toBe(want.count);
    const rest = structuredClone(before);
    for (const key of want.keys) delete rest[key];
    const state = rest.class as ClassState;
    for (const field of want.fields ?? []) delete state[field];
    for (const field of want.member ?? []) delete (state.members[LEAD] as unknown as Record<string, unknown>)[field];
    expect(dump()).toEqual(rest);
    expect(await cleanupClass(feature, storage, false)).toBe(0);
  });

  it('kommt mit vielen Einträgen zurecht', async () => {
    const many = Object.fromEntries(Array.from({ length: 1000 }, (_, i) => [`progress:t${i}`, { at: 1, blob: 'x' }]));
    const { storage, dump } = memory({ ...fullClass(), ...many });
    expect(await cleanupClass('auswertung', storage, true)).toBe(1005);
    expect(Object.keys(dump()).some((key) => key.startsWith('progress:'))).toBe(false);
  });

  it('ohne Klasse gibt es nichts zu tun', async () => {
    const { storage, dump } = memory({});
    expect(await cleanupClass('auswertung', storage, true)).toBe(0);
    expect(dump()).toEqual({});
  });
});

describe('Aufräumen nach dem Ausschalten: gemeinsame Speicher', () => {
  it('Briefkästen behalten Gutscheine und Verbindung', async () => {
    const kept = { keyHash: 'h', codes: ['b1.x'], touched: 5 };
    const { storage, dump } = memory({ 'box:a': { ...kept, avatar: '🦊', village: { at: 1 }, settings: {} }, 'box:b': kept, 'code:1': { at: 1 } });
    expect(await cleanupMailboxes(storage, false)).toBe(3);
    expect(await cleanupMailboxes(storage, true)).toBe(3);
    expect(dump()).toEqual({ 'box:a': kept, 'box:b': kept, 'code:1': { at: 1 } });
  });

  it('Mitteilungen und öffentliche Rangliste', async () => {
    const { storage, dump } = memory({ 'klingel:a': {}, 'fach:a': {}, 'rang:tafelrunde': { entries: { x: {}, y: {} } }, board: {} });
    expect(await cleanupRings(storage, false)).toBe(1);
    expect(await cleanupPublicRank(storage, false)).toBe(2);
    expect(Object.keys(dump())).toHaveLength(4);
    await cleanupRings(storage, true);
    await cleanupPublicRank(storage, true);
    expect(dump()).toEqual({ 'fach:a': {}, board: {} });
  });
});

describe('Aufräumen: Auftrag und Bestätigung', () => {
  it('jeder Schalter ist eingeordnet, Bauten der Kinder sind ausgenommen', () => {
    expect([...CLASS_CLEANUPS, ...SHARED_CLEANUPS, ...Object.keys(NO_CLEANUP)].sort()).toEqual([...FEATURE_NAMES].sort());
    for (const feature of ['welten-speichern', 'stadtbau']) expect(cleanupOrder(feature, { klassen: [ID] })).toMatchObject({ error: 'ohne-daten' });
    expect(cleanupOrder('unsinn', {})).toEqual({ error: 'schalter' });
  });

  it('ohne ausdrückliches Löschen bleibt es beim Probelauf', () => {
    expect(cleanupOrder('auswertung', { klassen: [ID] })).toMatchObject({ expected: null });
    expect(cleanupOrder('auswertung', { klassen: [ID], bestaetigt: 'auswertung 3' })).toMatchObject({ expected: null });
    expect(cleanupOrder('briefkasten-pass', {})).toMatchObject({ expected: null, ids: [], code: null });
  });

  it('Löschen verlangt Schalter und Zahl', () => {
    expect(cleanupOrder('auswertung', { klassen: [ID], loeschen: true, bestaetigt: 'auswertung 3' })).toMatchObject({ expected: 3 });
    for (const bestaetigt of [undefined, 'auswertung', '3', 'blatt-abgabe 3', 'auswertung drei']) expect(cleanupOrder('auswertung', { klassen: [ID], loeschen: true, bestaetigt })).toEqual({ error: 'bestaetigt' });
    expect(cleanupOrder('auswertung', { klassen: [ID], loeschen: 'ja' })).toEqual({ error: 'loeschen' });
  });

  it('braucht genau ein passendes Ziel', () => {
    for (const body of [{}, { klassen: [ID], klasse: 'x' }]) expect(cleanupOrder('auswertung', body)).toEqual({ error: 'ziel' });
    expect(cleanupOrder('briefkasten-pass', { klasse: 'x' })).toEqual({ error: 'ziel' });
    for (const klassen of [['x'], [ID, ID], 'x', Array.from({ length: 51 }, (_, i) => String(i).padStart(64, '0'))]) expect(cleanupOrder('auswertung', { klassen })).toEqual({ error: 'klassen' });
  });

  const target = (results: { count: CleanupResult; applied?: boolean }) => ({
    cleanup: async (_: unknown, apply: boolean) => {
      if (apply && typeof results.count === 'number') results.applied = true;
      return results.count;
    },
  });

  it('löscht nur, wenn die bestätigte Zahl noch stimmt', async () => {
    const stores: { count: CleanupResult; applied?: boolean }[] = [{ count: 4 }, { count: 0 }, { count: 'an' }, { count: 'fehlt' }];
    const targets = stores.map(target);
    expect(await runCleanup('auswertung', targets, null)).toEqual({ status: 200, body: { schalter: 'auswertung', eintraege: 4, speicher: 1, ausgelassen: 1, fehlt: 1, probelauf: true } });
    expect((await runCleanup('auswertung', targets, 5)).status).toBe(409);
    expect(stores.some((s) => s.applied)).toBe(false);
    expect(await runCleanup('auswertung', targets, 4)).toMatchObject({ status: 200, body: { ok: true, geloescht: 4, fehlgeschlagen: 0 } });
  });
});
