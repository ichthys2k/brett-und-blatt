import { ERROR_KEEP_DAYS, type ErrorReport } from '@brett-und-blatt/online';
import { describe, expect, it } from 'vitest';
import { ERROR_MAX_PER_DAY, errorFingerprint, errorOverview, handleErrorReport, recordError, sweepErrors, type ErrorStorage } from '../src/errors';

const DAY = 24 * 60 * 60 * 1000;
const NOON = Date.parse('2026-12-25T12:00:00Z');
const report: ErrorReport = { name: 'TypeError', text: 'x is not a function', file: 'index-abc.js', route: 'partie', version: '1a2b3c4', device: 'handy' };

function memoryStorage() {
  const data = new Map<string, unknown>();
  const storage = {
    get: async (key: string | string[]) => (Array.isArray(key) ? new Map(key.filter((k) => data.has(k)).map((k) => [k, data.get(k)])) : data.get(key)),
    put: async (entries: Record<string, unknown>) => void Object.entries(entries).forEach(([k, v]) => data.set(k, structuredClone(v))),
    delete: async (keys: string[]) => keys.filter((k) => data.delete(k)).length,
    list: async ({ prefix }: { prefix: string }) => new Map([...data].filter(([k]) => k.startsWith(prefix)).sort(([a], [b]) => (a < b ? -1 : 1))),
  } as unknown as ErrorStorage;
  return { data, storage };
}

describe('Zähler der Fehlermeldungen', () => {
  it('zählt je Tag und Fingerabdruck und schreibt nur Neues und runde Zahlen ins Protokoll', async () => {
    const { storage } = memoryStorage();
    const lines: { heute: number; neu: boolean }[] = [];
    const log = (line: string) => void lines.push(JSON.parse(line));
    const id = await errorFingerprint(report);
    for (let i = 0; i < 1001; i++) await recordError(storage, id, { ...report, route: i % 2 ? 'raum' : 'partie' }, NOON, log);
    expect(lines.map((l) => [l.heute, l.neu])).toEqual([[1, true], [10, false], [100, false], [1000, false]]);
    // Am nächsten Tag ist derselbe Fehler nicht mehr neu.
    await recordError(storage, id, report, NOON + DAY, log);
    expect(lines).toHaveLength(4);
    const seen = await errorOverview(storage, 72, NOON + DAY);
    expect(seen.errors).toHaveLength(1);
    expect(seen.errors[0]).toMatchObject({ count: 1002, days: { '2026-12-25': 1001, '2026-12-26': 1 }, routes: { partie: 502, raum: 500 } });
  });

  it('der Fingerabdruck hängt an Art, Text, Datei und Version, nicht an Seite und Gerät', async () => {
    const id = await errorFingerprint(report);
    expect(id).toMatch(/^[0-9a-f]{16}$/);
    expect(await errorFingerprint({ ...report, route: 'raum', device: 'tv' })).toBe(id);
    for (const other of [{ name: 'RangeError' }, { text: 'y' }, { file: '' }, { version: '9999999' }]) expect(await errorFingerprint({ ...report, ...other })).not.toBe(id);
  });

  it('Übersicht der letzten 24 Stunden: nur dieser Zeitraum, „neu“ auch über Versionen hinweg', async () => {
    const { storage } = memoryStorage();
    const none = () => undefined;
    await recordError(storage, 'aa', report, NOON - 2 * DAY, none);
    await recordError(storage, 'bb', { ...report, version: '9999999' }, NOON - 60_000, none);
    await recordError(storage, 'cc', { ...report, text: 'anders' }, NOON - 60_000, none);
    await recordError(storage, 'cc', { ...report, text: 'anders' }, NOON - 20 * 60 * 60 * 1000, none);
    const { errors } = await errorOverview(storage, 24, NOON);
    expect(errors.map((e) => [e.text, e.count, e.isNew])).toEqual([['anders', 2, true], ['x is not a function', 1, false]]);
  });

  it('begrenzt verschiedene Fehler je Tag und zählt den Rest nur', async () => {
    const { storage, data } = memoryStorage();
    const lines: string[] = [];
    for (let i = 0; i < ERROR_MAX_PER_DAY + 5; i++) await recordError(storage, `id${i}`, report, NOON, (l) => void lines.push(l));
    expect(data.size).toBe(ERROR_MAX_PER_DAY + 1);
    expect(lines.filter((l) => l.includes('zu viele'))).toHaveLength(1);
    expect((await errorOverview(storage, 24, NOON)).more).toBe(5);
  });

  it(`löscht nach ${ERROR_KEEP_DAYS} Tagen`, async () => {
    const { storage, data } = memoryStorage();
    await recordError(storage, 'alt', report, NOON - ERROR_KEEP_DAYS * DAY, () => undefined);
    await recordError(storage, 'jung', report, NOON - (ERROR_KEEP_DAYS - 1) * DAY, () => undefined);
    expect(await sweepErrors(storage, NOON)).toBe(true);
    expect([...data.keys()].filter((k) => k.includes('tag:'))).toEqual(['fehler:tag:2026-11-26:jung']);
    expect(await sweepErrors(storage, NOON + 2 * DAY)).toBe(false);
    expect(data.size).toBe(0);
  });
});

describe('Route für Fehlermeldungen', () => {
  const run = async (body: string, wait = 0) => {
    const calls: string[] = [];
    const result = await handleErrorReport(body, { brake: async () => (calls.push('bremse'), wait), record: async (_id, r) => void calls.push(r.text) });
    return { ...result, calls };
  };

  it('zählt Gültiges, bremst und lehnt Ungültiges ohne Bremse und Speicher ab', async () => {
    expect(await run(JSON.stringify(report))).toEqual({ status: 204, calls: ['bremse', report.text] });
    expect(await run(JSON.stringify(report), 30)).toEqual({ status: 429, retryAfter: 30, calls: ['bremse'] });
    expect(await run('{')).toEqual({ status: 400, calls: [] });
    expect(await run(JSON.stringify({ ...report, name: 'x', token: 'y' }))).toEqual({ status: 400, calls: [] });
    expect(await run('x'.repeat(5000))).toEqual({ status: 413, calls: [] });
  });
});
