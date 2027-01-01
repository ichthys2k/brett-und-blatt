import { BENCH_STATIONS, parseBenchReport, type BenchReport } from '@brett-und-blatt/online';
import { benchAusAdresse, ohneAusAdresse } from '../../../packages/welt3d/src/grafik/bench';
import { describe, expect, it } from 'vitest';
import { DIAGNOSIS, STATIONS, emptyResult, frameNumbers, reportText, runCode } from '../src/console/benchmark/report';
import { closeRun, loadRun, restoreRun, saveRun } from '../src/console/benchmark/saved';
import { parseRoute } from '../src/lib/router';

const report: BenchReport = {
  v: 1, run: 'AB23', version: 'dev', kind: 'tablet', browser: 'Silk, Android, Chrome 138', model: 'KFTRWI', gpu: 'PowerVR Rogue GE8300', screen: [1280, 800], view: [1280, 752], dpr: 1.5, cores: 8, memory: 2, refresh: 60, computeLarge: 1.2, computeWild: 5.8, hidden: false,
  stations: [{ ...emptyResult('stadt'), ok: true, fps: 12.3, p95: 120, calls: 128, triangles: 450_000, stufe: 0 }],
};

describe('Benchmark', () => {
  it('rechnet Bilder je Sekunde, 95 % und das längste Bild', () => {
    const numbers = frameNumbers([...Array<number>(19).fill(10), 110]);
    expect(numbers).toMatchObject({ p95: 10, worst: 110, frames: 20 });
    expect(numbers.fps).toBeCloseTo(66.67, 1);
  });
  it('lädt jede Station im Messbetrieb', () => {
    expect(parseRoute('#/benchmark')).toEqual({ name: 'benchmark' });
    for (const station of STATIONS) {
      expect(benchAusAdresse(station.hash), station.id).not.toBeNull();
      expect(parseRoute(station.hash).name, station.id).not.toBe('menu');
    }
  });
  it('misst beide Städte und nennt in jeder Adresse, welche', () => {
    for (const station of [...STATIONS, ...DIAGNOSIS].filter((s) => s.hash.includes('/welt/'))) {
      const welche = station.id.includes('neu') ? 'neu' : 'alt';
      expect(station.hash, station.id).toMatch(new RegExp(`[?&]stadt=${welche}(&|$)`));
      expect(station.title, station.id).toMatch(welche === 'neu' ? /neue|Neue/ : /alte|Alte/);
      expect(BENCH_STATIONS).toContain(station.id);
    }
    expect(parseBenchReport({ ...report, stations: STATIONS.map((s) => emptyResult(s.id)) })).not.toBeNull();
  });
  it('erzeugt ein Ergebnis, das der Server annimmt', () => {
    expect(parseBenchReport(report)).toEqual(report);
    expect(parseBenchReport({ ...report, run: runCode() })).not.toBeNull();
    expect(reportText(report)).toContain('Alte Stadt: 12,3 Bilder/s');
  });
});

describe('Vergleichsmessung', () => {
  it('kennt der Server alle Stationen, mit passender Adresse', () => {
    for (const station of DIAGNOSIS) {
      expect(BENCH_STATIONS).toContain(station.id);
      expect(benchAusAdresse(station.hash)).toBe('1');
      expect(ohneAusAdresse(station.hash)).toBe(/-(klein|flach|leer)$/.exec(station.id)?.[1] ?? null);
    }
  });
});

describe('Gemerkter Lauf', () => {
  const memory = () => {
    const map = new Map<string, string>();
    return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k) };
  };

  it('schließt einen mitten im Lauf abgebrochenen Lauf ab, den der Server annimmt', () => {
    const store = memory();
    saveRun({ at: 1000, report, current: 'stadt-neu', uploaded: false }, store);
    const closed = closeRun(loadRun(2000, store)!);
    expect(closed.current).toBeNull();
    expect(closed.report.stations.map((s) => [s.id, s.ok])).toEqual([['stadt', true], ['stadt-neu', false]]);
    expect(parseBenchReport(closed.report)).not.toBeNull();
  });

  it('vergisst Läufe nach einem Tag', () => {
    const store = memory();
    saveRun({ at: 0, report, current: null, uploaded: true }, store);
    expect(loadRun(25 * 60 * 60 * 1000, store)).toBeNull();
  });
});

describe('Weiterlaufen nach dem Neuladen', () => {
  const queue = ['stadt', 'stadt-neu', 'weit'] as const;
  const saved = { at: 0, report, current: null, uploaded: false, queue: [...queue] };

  it('macht zwischen zwei Stationen einfach weiter', () => {
    expect(restoreRun(saved, 1000)).toMatchObject({ resume: true, brokeAt: null, run: { current: null } });
  });
  it('versucht eine abgebrochene Station einmal neu und überspringt sie dann', () => {
    const first = restoreRun({ ...saved, current: 'stadt-neu' }, 1000);
    expect(first).toMatchObject({ resume: true, run: { retried: 'stadt-neu' } });
    const second = restoreRun({ ...first.run, current: 'stadt-neu' }, 2000);
    expect(second.resume).toBe(true);
    expect(second.run.report.stations.map((s) => [s.id, s.ok])).toEqual([['stadt', true], ['stadt-neu', false]]);
  });
  it('setzt einen alten Lauf nicht mehr fort', () => {
    expect(restoreRun({ ...saved, current: 'stadt-neu' }, 60 * 60 * 1000)).toMatchObject({ resume: false, brokeAt: 'stadt-neu' });
  });
});
