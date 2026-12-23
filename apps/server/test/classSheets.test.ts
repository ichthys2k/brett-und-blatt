import { describe, expect, it } from 'vitest';
import {
  CLASS_MAX_SHEETS,
  SHEET_BLOB_MAX_CHARS,
  SHEET_SUBMISSION_TTL_MS,
  classFeatureBlocked,
  classView,
  createClass,
  joinClass,
  leaveClass,
  nextSheetExpiry,
  removeMember,
  setLeadKey,
  type ClassState,
  type Feature,
} from '@brett-und-blatt/online';
import { classSheetAnswers, classSheetChange, sweepClassSheets, type SheetStorage } from '../src/classSheets';

const LEAD = 'token-leitung-0001';
const KIM = 'token-kind-kim-01';
const ALEX = 'token-kind-alex-1';
const FREMD = 'token-fremd-00001';
const LINK = 'k'.repeat(43);
const NOW = Date.UTC(2026, 11, 23);
const DAY = 86_400_000;

function memory() {
  const data = new Map<string, unknown>();
  const storage: SheetStorage = {
    get: async <T>(key: string) => data.get(key) as T | undefined,
    put: async <T>(key: string, value: T) => void data.set(key, value),
    delete: async (keys: string[]) => {
      expect(keys.length).toBeLessThanOrEqual(128);
      for (const key of keys) data.delete(key);
    },
  };
  const blobs = () => [...data.keys()].filter((k) => k.startsWith('abgabe:'));
  return { data, storage, blobs };
}

async function setup() {
  const state = createClass('🦊🦊🦊🦊🦊🦊', '4b', { token: LEAD, name: 'Lehrerin', avatar: '🦊' }, NOW) as ClassState;
  joinClass(state, { token: KIM, name: 'Kim' }, NOW);
  joinClass(state, { token: ALEX, name: 'Alex' }, NOW);
  const store = memory();
  setLeadKey(state, LEAD, 'p'.repeat(87));
  const act = (action: string, token: string, extra: Record<string, unknown> = {}, now = NOW) => classSheetChange(state, { action, token, ...extra }, store.storage, now);
  expect(await act('sheetAdd', LEAD, { name: 'Brüche', key: LINK, version: 'A' })).toEqual({ ok: true });
  const id = state.sheets![0]!.id;
  const submit = (token: string, blob = 'abc', now = NOW) => act('sheetSubmit', token, { id, blob }, now);
  const answers = (token: string) => classSheetAnswers(state, { token, id }, store.storage);
  const member = (token: string) => state.members[token]!.id;
  return { state, store, act, id, submit, answers, member };
}

describe('Arbeitsblatt-Abgabe: Schalter', () => {
  it('ohne `blatt-abgabe` werden Geben, Abgeben und Lesen abgelehnt; Löschen geht immer', () => {
    const none = () => false;
    const all = (f: Feature) => f === 'blatt-abgabe';
    for (const action of ['sheetAdd', 'sheetSubmit', 'sheetAnswers']) {
      expect(classFeatureBlocked({ action }, {}, none)).toBe('blatt-abgabe');
      expect(classFeatureBlocked({ action }, {}, all)).toBeNull();
    }
    for (const action of ['sheetRemove', 'sheetWithdraw']) expect(classFeatureBlocked({ action }, {}, none)).toBeNull();
  });

  it('ohne Schalter zeigt die Sicht weder Blätter noch Schlüssel der Leitung', async () => {
    const { state } = await setup();
    const off = classView(state, KIM, NOW);
    expect(off.sheets).toBeUndefined();
    expect(off.leadKeys).toEqual([]);
    const on = classView(state, KIM, NOW, [], false, true);
    expect(on.sheets).toEqual([{ id: state.sheets![0]!.id, name: 'Brüche', key: LINK, version: 'A', at: NOW, submitted: false }]);
    expect(on.leadKeys).toHaveLength(1);
    expect(classView(state, FREMD, NOW, [], false, true).sheets).toBeUndefined();
  });
});

describe('Arbeitsblatt-Abgabe: Berechtigungen', () => {
  it('nur die Leitung gibt Blätter, nimmt sie zurück und liest Abgaben', async () => {
    const { act, answers, submit, id } = await setup();
    await submit(KIM);
    for (const token of [KIM, FREMD]) {
      expect(await act('sheetAdd', token, { name: 'X', key: 'z'.repeat(43) })).toMatchObject({ error: expect.any(String) });
      expect(await act('sheetRemove', token, { id })).toMatchObject({ error: expect.any(String) });
      expect((await answers(token)).status).toBe(403);
    }
    expect((await answers(LEAD)).status).toBe(200);
  });

  it('nur ein Mitglied gibt ab, die Leitung nicht, und nur zu einem Blatt der Klasse', async () => {
    const { submit, act, store } = await setup();
    expect(await submit(FREMD)).toMatchObject({ error: 'Du bist nicht in dieser Klasse.' });
    expect(await submit(LEAD)).toMatchObject({ error: 'Die Leitung gibt nichts ab.' });
    expect(await act('sheetSubmit', KIM, { id: 'nirgends', blob: 'abc' })).toMatchObject({ error: expect.any(String) });
    expect(await submit(KIM, '')).toMatchObject({ error: expect.any(String) });
    expect(await submit(KIM, 'nicht base64!')).toMatchObject({ error: expect.any(String) });
    expect(await submit(KIM, 'a'.repeat(SHEET_BLOB_MAX_CHARS + 1))).toMatchObject({ error: expect.any(String) });
    expect(store.blobs()).toEqual([]);
  });

  it('erneutes Abgeben ersetzt; die Leitung bekommt Kennung und Block, keine Zeiten', async () => {
    const { submit, answers, member, store, state } = await setup();
    await submit(KIM, 'erste');
    await submit(KIM, 'zweite', NOW + 1000);
    expect(store.blobs()).toHaveLength(1);
    expect((await answers(LEAD)).value).toEqual({ submissions: [{ id: member(KIM), blob: 'zweite' }] });
    const kim = classView(state, KIM, NOW, [], false, true).sheets![0]!;
    expect(kim.submitted).toBe(true);
    expect(kim.by).toBeUndefined();
    expect(classView(state, ALEX, NOW, [], false, true).sheets![0]!.submitted).toBe(false);
    expect(classView(state, LEAD, NOW, [], false, true).sheets![0]!.by).toEqual([member(KIM)]);
  });

  it('braucht den Schlüssel einer Leitung und begrenzt die Zahl der Blätter', async () => {
    const { state, act } = await setup();
    for (let i = 1; i < CLASS_MAX_SHEETS; i++) expect(await act('sheetAdd', LEAD, { name: `Blatt ${i}`, key: String(i).padStart(43, 'x') })).toEqual({ ok: true });
    expect(await act('sheetAdd', LEAD, { name: 'zu viel', key: 'y'.repeat(43) })).toMatchObject({ error: expect.any(String) });
    delete state.members[LEAD]!.key;
    expect(await act('sheetAdd', LEAD, { name: 'ohne', key: LINK })).toMatchObject({ error: expect.any(String) });
  });
});

describe('Arbeitsblatt-Abgabe: Löschen', () => {
  it('beim Zurückziehen (nur die eigene)', async () => {
    const { submit, act, id, store, member } = await setup();
    await submit(KIM);
    await submit(ALEX);
    await act('sheetWithdraw', KIM, { id });
    expect(store.blobs()).toEqual([`abgabe:${id}:${member(ALEX)}`]);
  });

  it('wenn das Kind geht oder entfernt wird', async () => {
    const { state, submit, store, member } = await setup();
    await submit(KIM);
    await submit(ALEX);
    leaveClass(state, KIM);
    removeMember(state, LEAD, member(ALEX));
    await sweepClassSheets(state, store.storage, NOW);
    expect(store.blobs()).toEqual([]);
    expect(state.sheets![0]!.done).toEqual({});
  });

  it('wenn die Leitung das Blatt zurücknimmt', async () => {
    const { state, submit, act, id, store } = await setup();
    await submit(KIM);
    await submit(ALEX);
    expect(await act('sheetRemove', LEAD, { id })).toEqual({ ok: true });
    expect(store.blobs()).toEqual([]);
    expect(state.sheets).toBeUndefined();
  });

  it('spätestens 90 Tage nach der Abgabe; der Wecker zeigt auf die nächste', async () => {
    const { state, submit, store, answers } = await setup();
    await submit(KIM, 'alt', NOW);
    await submit(ALEX, 'neu', NOW + 5 * DAY);
    expect(nextSheetExpiry(state)).toBe(NOW + SHEET_SUBMISSION_TTL_MS);
    await sweepClassSheets(state, store.storage, NOW + SHEET_SUBMISSION_TTL_MS - 1);
    expect(store.blobs()).toHaveLength(2);
    await sweepClassSheets(state, store.storage, NOW + SHEET_SUBMISSION_TTL_MS);
    expect(store.blobs()).toHaveLength(1);
    expect((await answers(LEAD)).value.submissions).toHaveLength(1);
    expect(nextSheetExpiry(state)).toBe(NOW + 5 * DAY + SHEET_SUBMISSION_TTL_MS);
  });
});
