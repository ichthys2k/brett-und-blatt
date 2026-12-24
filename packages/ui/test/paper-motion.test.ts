import { DEFAULT_FIGURE, FIGURE_CLIPS, figureClipFor } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { figureSvg } from '../src/figure/figureSvg';
import { paperClip } from '../src/figure/paperMotion';
import { walkPlan } from '../src/figure/useFigureWalk';

describe('Bewegungen der Papierfigur', () => {
  it('watschelt beim Gehen und Laufen, der Kopf folgt versetzt', () => {
    for (const id of ['gehen', 'laufen']) {
      const clip = paperClip(figureClipFor(id)!);
      expect(clip.tracks.body!.map((key) => Math.sign(key.rot ?? 0))).toEqual([0, -1, 0, 1, 0]);
      const head = clip.tracks.head!;
      expect(head[0]!.rot).toBe(head[head.length - 1]!.rot);
    }
  });

  it('lässt jeden Clip mit aufsteigenden Zeitpunkten und unveränderter Dauer', () => {
    for (const clip of FIGURE_CLIPS) {
      const paper = paperClip(clip);
      expect(paper.ms).toBe(clip.ms);
      for (const keys of Object.values(paper.tracks)) {
        keys!.forEach((key, i) => expect(key.at).toBeGreaterThanOrEqual(i === 0 ? 0 : keys![i - 1]!.at));
        expect(keys![keys!.length - 1]!.at).toBeLessThanOrEqual(1);
      }
    }
  });

  it('zeigt von hinten weder Gesicht noch Augen', () => {
    const spec = { ...DEFAULT_FIGURE, pet: { ...DEFAULT_FIGURE.pet, kind: 'fuchs' } };
    const front = figureSvg(spec);
    const back = figureSvg(spec, { back: true });
    for (const part of ['data-face="normal"', 'data-gaze="person"', 'data-gaze="pet"', 'data-eyes="pet"']) {
      expect(front).toContain(part);
      expect(back).not.toContain(part);
    }
    expect(back).toContain('data-sticker="rand"');
  });

  it('merkt, wenn ein Lauf vom Betrachter weg führt', () => {
    expect(walkPlan([{ x: 0, y: 100 }, { x: 10, y: 0 }])!.away).toBe(true);
    expect(walkPlan([{ x: 0, y: 0 }, { x: 10, y: 100 }])!.away).toBe(false);
    expect(walkPlan([{ x: 0, y: 0 }, { x: 100, y: -10 }])!.away).toBe(false);
  });
});
