import { BENCH_STATIONS, parseBenchReport, type BenchReport } from '@brett-und-blatt/online';
import { benchAusAdresse, ohneAusAdresse } from '../../../packages/welt3d/src/grafik/bench';
import { describe, expect, it } from 'vitest';
import { DIAGNOSIS, STATIONS, emptyResult, frameNumbers, reportText, runCode } from '../src/console/benchmark/report';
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
