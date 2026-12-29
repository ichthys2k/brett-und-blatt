import { FIGURE_CLIPS, FIGURE_HATS, FIGURE_TOPS, PASS_PETS, figureFromSeed, serializePlayerFigure, withFigureValue } from '@brett-und-blatt/engine';
import { Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { buildFigure3d } from '../src/build';
import { demoMoveFor } from '../src/demo/bewegung';
import { DEMO_STYLE_IDS, parseFigureStyle } from '../src/light';

const spec = figureFromSeed('Demo');

/** Alle Netze sichtbar und alle Lagen endliche Zahlen. */
function meshes(figure: ReturnType<typeof buildFigure3d>): number {
  let count = 0;
  figure.root.updateMatrixWorld(true);
  figure.root.traverse((object) => {
    expect(object.matrixWorld.elements.every(Number.isFinite)).toBe(true);
    if (object instanceof Mesh) count += 1;
  });
  return count;
}

describe('Stil-Demos', () => {
  it.each([...DEMO_STYLE_IDS])('%s: Figur und Begleiter, alle Bewegungen, Figur bleibt unverändert', (style) => {
    expect(parseFigureStyle(style)).toBe(style);
    const before = serializePlayerFigure(spec);
    const figure = buildFigure3d(spec, { style });
    // Sparsam: je Gelenk höchstens Fläche, Zierde, Kontur und Sticker-Rand.
    expect(meshes(figure)).toBeLessThan(80);
    expect(figure.bounds.max.y - figure.bounds.min.y).toBeGreaterThan(20);
    expect(figure.bounds.max.y - figure.bounds.min.y).toBeLessThan(48);
    for (const clip of FIGURE_CLIPS) {
      for (const ms of [0, 137, 900, 4000]) figure.pose(clip.id, ms, { from: { clip: 'gehen', ms, t: 0.4 }, over: { clip: 'winken', ms: 300 } });
      meshes(figure);
    }
    expect(serializePlayerFigure(spec)).toBe(before);
    figure.dispose();
  });

  it('baut jeden Begleiter, jeden Hut und jedes Oberteil', () => {
    const variants = [
      ...PASS_PETS.map((pet) => withFigureValue(spec, 'tier', pet.id, null)),
      ...FIGURE_HATS.map((form) => ({ ...spec, hat: { ...spec.hat, form } })),
      ...FIGURE_TOPS.map((form) => ({ ...spec, top: { ...spec.top, form } })),
    ];
    for (const variant of variants) {
      const figure = buildFigure3d(variant, { style: 'comic' });
      figure.pose('huepfen', 300);
      expect(meshes(figure)).toBeGreaterThan(10);
      figure.dispose();
    }
  });

  it('baut Figur oder Begleiter auch einzeln (so die Welten)', () => {
    for (const who of ['person', 'pet'] as const) {
      const figure = buildFigure3d(spec, { style: 'knuffig', who });
      expect(figure.root.children.length).toBeGreaterThan(0);
      figure.dispose();
    }
  });

  it('bildet die Clips der Engine auf Bewegungen ab', () => {
    expect(demoMoveFor('gehen')).toBe('gehen');
    expect(demoMoveFor('huepfen')).toBe('huepfen');
    expect(demoMoveFor('winken')).toBe('winken');
    expect(demoMoveFor('gibtsnicht')).toBe('stehen');
  });
});
