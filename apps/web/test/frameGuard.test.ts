import { describe, expect, it } from 'vitest';
import { blockedInFrame, isFramed, inOwnBenchmark } from '../src/lib/frameGuard';

/** Fremde Rahmen bekommen nur die Einbettungs-Ansichten (WEB-S-8). */
describe('frameGuard', () => {
  it('erkennt Rahmen, auch bei gesperrtem Zugriff', () => {
    const win = { self: {} } as Window;
    expect(isFramed({ self: win, top: win } as unknown as Window)).toBe(false);
    expect(isFramed({ self: win, top: {} } as unknown as Window)).toBe(true);
    const locked = { self: win, get top(): never { throw new Error('SecurityError'); } } as unknown as Window;
    expect(isFramed(locked)).toBe(true);
  });

  it('sperrt im Rahmen alles außer Turnier- und Serien-Einbettung', () => {
    expect(blockedInFrame('home', false)).toBe(false);
    expect(blockedInFrame('home', true)).toBe(true);
    expect(blockedInFrame('pass', true)).toBe(true);
    expect(blockedInFrame('tournamentEmbed', true)).toBe(false);
    expect(blockedInFrame('seriesEmbed', true)).toBe(false);
  });
});

describe('Benchmark-Rahmen', () => {
  const location = (hash: string, origin = 'https://spiele.lipponer.de') => ({ hash, origin }) as Location;
  const framedBy = (parent: Window) => ({ parent, top: parent, location: location('#/kulissen?bench=1') }) as unknown as Window;
  const page = (at: Location) => ({ location: at }) as unknown as Window;

  it('lässt nur die eigene Benchmark-Seite einrahmen', () => {
    expect(inOwnBenchmark(framedBy(page(location('#/benchmark'))))).toBe(true);
    expect(inOwnBenchmark(framedBy(page(location('#/bibliothek'))))).toBe(false);
    expect(inOwnBenchmark(framedBy(page(location('#/benchmark', 'https://fremd.example'))))).toBe(false);
    const foreign = { get location(): Location { throw new Error('fremd'); } } as unknown as Window;
    expect(inOwnBenchmark(framedBy(foreign))).toBe(false);
  });
});
