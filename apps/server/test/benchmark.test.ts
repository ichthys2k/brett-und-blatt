import { BENCH_KEEP, type BenchReport } from '@brett-und-blatt/online';
import { describe, expect, it } from 'vitest';
import { benchRuns, handleBenchReport, recordBench, type BenchStorage } from '../src/benchmark';

const report: BenchReport = {
  v: 1, run: 'AB23', version: '0123abc', kind: 'handy', browser: 'Android, Chrome 141', model: 'Pixel 10', gpu: 'Mali', screen: [412, 915], view: [412, 800], dpr: 2.6, cores: 8, memory: 8, refresh: 120, computeLarge: 1, computeWild: 2, hidden: false, stations: [],
};

function memory(): BenchStorage & { size: () => number } {
  const data = new Map<string, unknown>();
  return {
    put: async (key, value) => void data.set(key, value),
    delete: async (keys) => keys.filter((k) => data.delete(k)).length,
    list: async <T>({ prefix }: { prefix: string }) => new Map([...data].filter(([k]) => k.startsWith(prefix))) as Map<string, T>,
    size: () => data.size,
  };
}

const post = async (body: string) => {
  const seen: BenchReport[] = [];
  const result = await handleBenchReport(body, { brake: async () => 0, record: async (r) => void seen.push(r) });
  return { status: result.status, seen };
};

describe('POST /benchmark', () => {
  it('nimmt nur bekannte Felder an', async () => {
    const ok = await post(JSON.stringify({ ...report, name: 'Mia', model: '<b>Pixel</b> @x' }));
    expect(ok.status).toBe(204);
    expect(ok.seen[0]).not.toHaveProperty('name');
    expect(ok.seen[0]!.model).toBe('b Pixel /b x');
  });
  it('weist Unpassendes ab', async () => {
    expect((await post('nein')).status).toBe(400);
    expect((await post(JSON.stringify({ ...report, run: 'Mia!' }))).status).toBe(400);
    expect((await post(JSON.stringify({ ...report, stations: [{ id: 'fremd' }] }))).status).toBe(400);
    expect((await post('x'.repeat(9000))).status).toBe(413);
  });
  it('hält die Zahl und das Alter der Läufe begrenzt', async () => {
    const storage = memory();
    const day = 24 * 60 * 60 * 1000;
    await recordBench(storage, report, 0);
    for (let i = 0; i <= BENCH_KEEP; i++) await recordBench(storage, report, 100 * day + i);
    expect(storage.size()).toBe(BENCH_KEEP);
    expect((await benchRuns(storage, 100 * day + BENCH_KEEP))[0]!.at).toBe(new Date(100 * day + BENCH_KEEP).toISOString());
    expect(await benchRuns(storage, 200 * day)).toEqual([]);
  });
});
