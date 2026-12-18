import { describe, expect, it } from 'vitest';
import { DEFAULT_FIGURE, FIGURE_CLIPS, FIGURE_GAITS, NEUTRAL_GAIT, SETTLE_MS, applyGait, blendFigurePoses, figureClip, figureFromSeed, figureGait, sampleFigureClip, serializePlayerFigure, settlePose, settleProgress, type FigurePose } from '../src';

describe('Gangart (#1585, Stufe B)', () => {
  it('Daten liegen in den Grenzen', () => {
    expect(new Set(FIGURE_GAITS.map((g) => g.id)).size).toBe(FIGURE_GAITS.length);
    for (const g of FIGURE_GAITS) {
      expect(g.tempo).toBeGreaterThanOrEqual(0.85);
      expect(g.tempo).toBeLessThanOrEqual(1.2);
      expect(g.swing).toBeGreaterThanOrEqual(0.8);
      expect(g.swing).toBeLessThanOrEqual(1.25);
      expect(g.bob).toBeGreaterThan(0);
    }
  });

  it('figureGait ist deterministisch, ändert den Figurtext nicht und nutzt mehrere Gangarten', () => {
    const before = serializePlayerFigure(DEFAULT_FIGURE);
    expect(figureGait(DEFAULT_FIGURE)).toBe(figureGait(DEFAULT_FIGURE));
    expect(figureGait(DEFAULT_FIGURE, 'Anna')).toBe(figureGait(DEFAULT_FIGURE, 'Anna'));
    expect(serializePlayerFigure(DEFAULT_FIGURE)).toBe(before);
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) seen.add(figureGait(figureFromSeed(`s${i}`), `n${i}`).id);
    expect(seen.size).toBe(FIGURE_GAITS.length);
  });

  it('applyGait: Kopie mit skalierten Schlüsselbildern, Original unverändert', () => {
    const walk = figureClip('laufen')!;
    const snapshot = JSON.stringify(walk);
    const gait = FIGURE_GAITS.find((g) => g.id === 'gemuetlich')!;
    const out = applyGait(walk, gait);
    expect(JSON.stringify(walk)).toBe(snapshot);
    expect(out).not.toBe(walk);
    expect(out.ms).toBeCloseTo(walk.ms / gait.tempo);
    expect(out.tracks.armR![0]!.rot).toBeCloseTo(walk.tracks.armR![0]!.rot! * gait.swing);
    expect(out.tracks.body![1]!.y).toBeCloseTo(walk.tracks.body![1]!.y! * gait.bob);
    expect(out.root!.x).toBeCloseTo(walk.root!.x * gait.swing);
    expect(out.events).toEqual(walk.events);
    expect(out.loops).toBe(walk.loops);
    // Ereignisse bleiben als Anteil des Durchlaufs, absolute Zeit folgt dem neuen ms.
    expect(out.events![1]!.at * out.ms).toBeCloseTo(walk.events![1]!.at * walk.ms / gait.tempo);
  });

  it('neutrale Gangart ergibt dieselben Werte; Nicht-Geh-Clips kommen unverändert zurück', () => {
    const walk = figureClip('gehen')!;
    expect(applyGait(walk, NEUTRAL_GAIT)).toEqual(walk);
    for (const clip of FIGURE_CLIPS.filter((c) => !c.forward)) expect(applyGait(clip, FIGURE_GAITS[0]!)).toBe(clip);
  });
});

describe('Nachschwingen (#1585, Stufe B)', () => {
  const bone = (rot: number) => ({ rot, rx: 0, ry: 0, x: 0, y: 0, sx: 1, sy: 1 });
  const pose = (rot: number): FigurePose => ({ phase: 1, done: true, bones: { armR: bone(rot) }, face: null, fx: [], hold: null });

  it('Anfang ist from, Ende ist to', () => {
    const from = pose(40);
    const to = pose(0);
    expect(settlePose(from, to, 0).bones.armR!.rot).toBeCloseTo(40);
    expect(settlePose(from, to, SETTLE_MS).bones.armR!.rot).toBeCloseTo(0);
    expect(settlePose(from, to, SETTLE_MS * 5).bones.armR!.rot).toBe(0);
    expect(settlePose(from, to, -5).bones.armR!.rot).toBeCloseTo(40);
    expect(settlePose(from, to, Number.NaN).bones.armR!.rot).toBeCloseTo(40);
  });

  it('Überschwingen höchstens 15 Prozent und die Hüllkurve klingt ab', () => {
    let peak = 0;
    for (let t = 0; t <= SETTLE_MS; t += 2) peak = Math.max(peak, settleProgress(t));
    expect(peak).toBeGreaterThan(1.03);
    expect(peak).toBeLessThanOrEqual(1.15);
    // Abstand zum Ziel: Ausschläge der aufeinanderfolgenden Spitzen werden kleiner.
    const peaks: number[] = [];
    for (let t = 2; t < SETTLE_MS; t += 1) {
      const a = Math.abs(settleProgress(t - 1) - 1);
      const b = Math.abs(settleProgress(t) - 1);
      const c = Math.abs(settleProgress(t + 1) - 1);
      if (b > a && b >= c && b > 0.005) peaks.push(b);
    }
    expect(peaks.length).toBeGreaterThanOrEqual(1);
    for (let i = 1; i < peaks.length; i++) expect(peaks[i]!).toBeLessThan(peaks[i - 1]!);
    expect(settleProgress(SETTLE_MS - 1)).toBeCloseTo(1, 1);
  });

  it('arbeitet mit echten Posen', () => {
    const from = sampleFigureClip(figureClip('gehen')!, 250);
    const to = sampleFigureClip(figureClip('stehen')!, 0);
    const mid = settlePose(from, to, 100);
    expect(Object.keys(mid.bones).length).toBeGreaterThan(0);
    expect(blendFigurePoses(from, to, 1).bones).toBeDefined();
  });
});
