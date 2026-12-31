import { describe, expect, it } from 'vitest';
import type { HeightField } from '@brett-und-blatt/gelaende';
import { SUGGEST_POINTS, alignment, suggestTrack, surveyTrack, type Site, type Spot, type SuggestOptions, type Track } from '../src';

const field = (cm: (i: number, j: number) => number, material = 1): Pick<HeightField, 'cm' | 'surface'> => ({ cm, surface: () => ({ material, loose: false }) });
const flat: Site = { field: field(() => 1000) };
/** Punkt auf dem Boden, in Metern (gerade Zahlen liegen auf dem Raster). */
const at = (site: Site, x: number, z: number): Spot => ({ x: x * 100, z: z * 100, y: site.field.cm(x / 2, z / 2) });

/** Vorschlag, der wirklich da ist, die Enden trifft und keine Meldung hat. */
function good(site: Site, from: [number, number], to: [number, number], options: SuggestOptions = {}): { track: Track; length: number; bridge: number } {
  const [a, b] = [at(site, ...from), at(site, ...to)];
  const track = suggestTrack(site, a, b, options);
  if (!track) throw new Error('Kein Vorschlag');
  const survey = surveyTrack(track, site);
  expect(survey.issues).toEqual([]);
  expect(track.kind).toBe('rail');
  expect(track.points[0]).toMatchObject(a);
  expect(track.points.at(-1)).toMatchObject(b);
  expect(track.points.length).toBeLessThanOrEqual(options.maxPoints ?? SUGGEST_POINTS);
  expect(track.points.every((p) => !p.rack)).toBe(true);
  return { track, length: survey.line!.length, bridge: survey.bridgeLength };
}

/** Sanfte Hügel ohne Zufall. */
const hills: Site = { field: field((i, j) => 2000 + Math.round((((i * i + 3 * i * j) % 7) + ((Math.abs((i % 100) - 50) * Math.abs((j % 80) - 40)) / 3)))) };

describe('Streckenvorschlag', () => {
  it('fährt auf ebenem Land geradeaus', () => {
    expect(good(flat, [0, 0], [500, 0]).track.points).toHaveLength(2);
    expect(good(flat, [4, 6], [404, 306]).track.points).toHaveLength(2);
    expect(good(flat, [0, 0], [20, 10]).track.points).toHaveLength(2);
  });

  it('holt am Hang aus, statt zu steil zu fahren', () => {
    for (const [percent, far] of [[6, 300], [10, 300], [16, 150]] as const) {
      const slope: Site = { field: field((i) => 1000 + i * 2 * percent) };
      const { length } = good(slope, [0, 0], [far, 0]);
      expect(length).toBeGreaterThanOrEqual((far * percent * 100) / 4);
    }
  });

  it('fährt um ein Haus herum, auch mit weiten Bogen', () => {
    const house: Site = { field: flat.field, blocked: (i, j) => (i >= 115 && i <= 135 && j >= -20 && j <= 12 ? 'protected' : null) };
    for (const radius of [4_000, 6_000, 9_000]) {
      const { track, length } = good(house, [0, 0], [500, 0], { radius });
      expect(length).toBeLessThan(52_000);
      expect(track.points.slice(1, -1).every((p) => p.radius === radius)).toBe(true);
    }
  });

  it('überquert einen Fluss auf einer Brücke, auch schräg und zwischen Ufern', () => {
    const river: Site = {
      field: field((i, j) => (Math.abs(i + (j >> 1) - 120) <= 6 ? 600 : 1000)),
      blocked: (i, j) => (Math.abs(i + (j >> 1) - 120) <= 4 ? 'water' : null),
    };
    const { bridge, length } = good(river, [0, 0], [500, 0]);
    expect(bridge).toBeGreaterThan(1_600);
    expect(bridge).toBeLessThan(6_000);
    expect(length).toBeLessThan(52_000);
  });

  it('umfährt einen Teich, wenn das günstiger ist als eine lange Brücke', () => {
    const pond: Site = { field: flat.field, blocked: (i, j) => ((i - 120) ** 2 + (j - 3) ** 2 < 900 ? 'water' : null) };
    expect(good(pond, [0, 0], [500, 0]).bridge).toBe(0);
  });

  it('gibt ohne Lösung null zurück', () => {
    const fence: Site = { field: flat.field, blocked: (i, j) => (Math.max(Math.abs(i), Math.abs(j)) === 40 ? 'protected' : null) };
    expect(suggestTrack(fence, at(fence, 0, 0), at(fence, 500, 0))).toBeNull();
    const onHouse: Site = { field: flat.field, blocked: (i, j) => (i === 0 && j === 0 ? 'protected' : null) };
    expect(suggestTrack(onHouse, at(flat, 0, 0), at(flat, 500, 0))).toBeNull();
    const cliff: Site = { field: field((i) => (i < 100 ? 1000 : 9000)) };
    expect(suggestTrack(cliff, at(cliff, 0, 0), at(cliff, 300, 0))).toBeNull();
    expect(suggestTrack(flat, at(flat, 0, 0), at(flat, 0, 0))).toBeNull();
    expect(suggestTrack(flat, at(flat, 0, 0), at(flat, 7000, 0))).toBeNull();
    expect(suggestTrack(flat, { x: 0.5, z: 0, y: 1000 }, at(flat, 100, 0))).toBeNull();
    expect(suggestTrack(flat, at(flat, 0, 0), at(flat, 100, 0), { maxGrade: Number.NaN })).toBeNull();
  });

  it('hält eine strengere Steigung ein und lockert die Regel nie', () => {
    const slope: Site = { field: field((i) => 1000 + i * 6) };
    const { track } = good(slope, [0, 0], [300, 0], { maxGrade: 20 });
    const line = alignment(track);
    expect(line.ok && line.value.legs.every((leg) => Math.abs(leg.rise) * 1000 <= 20 * leg.length)).toBe(true);
    const steep: Site = { field: field((i) => 1000 + i * 12) };
    expect(good(steep, [0, 0], [300, 0], { maxGrade: 150, radius: 100 }).length).toBeGreaterThan(44_000);
  });

  it('kommt mit wenigen Punkten aus oder sagt null', () => {
    const free = good(hills, [0, 0], [400, 300]).track.points.length;
    expect(free).toBeGreaterThan(6);
    good(hills, [0, 0], [400, 300], { maxPoints: free - 1 });
    expect(suggestTrack(hills, at(hills, 0, 0), at(hills, 400, 300), { maxPoints: 2 })).toBeNull();
    expect(suggestTrack(flat, at(flat, 0, 0), at(flat, 100, 0), { maxPoints: 1 })).toBeNull();
  });

  it('liefert bei gleicher Eingabe denselben Vorschlag', () => {
    const [a, b] = [at(hills, 0, 0), at(hills, 400, 300)];
    expect(suggestTrack(hills, a, b)).toEqual(suggestTrack(hills, a, b));
  });

  it('braucht für 500 m auf dem Testfeld unter einer Sekunde', () => {
    const run = (): number => {
      const from = performance.now();
      good(hills, [0, 0], [400, 300]);
      return performance.now() - from;
    };
    // Der beste von drei Läufen: Gemessen wird die Rechnung, nicht der Rechner nebenan.
    expect(Math.min(run(), run(), run())).toBeLessThan(1_000);
  });
});
