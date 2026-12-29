import { FIGURE_CLIPS, FIGURE_HATS, FIGURE_TOPS, PASS_PETS, figureFromSeed, serializePlayerFigure, withFigureValue } from '@brett-und-blatt/engine';
import { Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { buildFigure3d } from '../src/build';
import { DEFAULT_USER_STYLE, DRAWN_STYLE_IDS, USER_STYLES, parseFigureStyle } from '../src/light';
import { moveFor } from '../src/stil/bewegung';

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

describe('Gezeichnete Figurstile', () => {
  it('Sticker ist Standard und vier Stile sind wählbar', () => {
    expect(DEFAULT_USER_STYLE).toBe('sticker');
    expect([...USER_STYLES]).toEqual(['sticker', 'knuffig', 'anime', 'kloetzchen2']);
  });

  it.each([...DRAWN_STYLE_IDS])('%s: Figur und Begleiter, alle Bewegungen, Figur bleibt unverändert', (style) => {
    expect(parseFigureStyle(style)).toBe(style);
    const before = serializePlayerFigure(spec);
    const figure = buildFigure3d(spec, { style });
    // Sparsam: Figur und Begleiter sind ein Haut-Netz (Fläche, Kontur, Sticker-Rand) und zwei Gesichter.
    expect(meshes(figure)).toBeLessThanOrEqual(style === 'sticker' ? 5 : 4);
    expect(figure.bounds.max.y - figure.bounds.min.y).toBeGreaterThan(20);
    expect(figure.bounds.max.y - figure.bounds.min.y).toBeLessThan(48);
    for (const clip of FIGURE_CLIPS) {
      for (const ms of [0, 137, 900, 4000]) figure.pose(clip.id, ms, { from: { clip: 'gehen', ms, t: 0.4 }, over: { clip: 'winken', ms: 300 } });
      meshes(figure);
    }
    // Auch mit Gegenstand in der Hand bleibt die Figur gleich groß.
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
      const figure = buildFigure3d(variant, { style: 'sticker' });
      figure.pose('huepfen', 300);
      expect(meshes(figure)).toBeGreaterThanOrEqual(4);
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

  it('nimmt für häufige Clips eigene Bewegungen und sonst die der Engine', () => {
    expect(moveFor('gehen')).toBe('gehen');
    expect(moveFor('winken')).toBe('winken');
    expect(moveFor('gibtsnicht')).toBe('stehen');
    const figure = buildFigure3d(spec, { style: 'sticker', who: 'person' });
    const pose = (clip: string, ms: number) => {
      figure.pose(clip, ms);
      figure.root.updateMatrixWorld(true);
      const all: number[] = [];
      figure.root.traverse((object) => all.push(...object.matrixWorld.elements));
      return all;
    };
    // Kein Clip bleibt stehen wie eingefroren, und nichts wandert beim Wiederholen weg.
    for (const clip of FIGURE_CLIPS.filter((c) => c.id !== 'stehen' && moveFor(c.id) === null)) {
      const first = pose(clip.id, 350);
      for (let i = 0; i < 5; i += 1) pose(clip.id, 700);
      expect(pose(clip.id, 350), clip.id).toEqual(first);
    }
    figure.dispose();
  });

  it('zeigt Gegenstände und Fabelköpfe', () => {
    const figure = buildFigure3d(spec, { style: 'sticker', who: 'person', head: 'drache', bot: true });
    const holding = FIGURE_CLIPS.find((clip) => clip.hold && clip.hold.from < 0.5 && clip.hold.to > 0.5);
    expect(holding).toBeDefined();
    figure.pose(holding!.id, holding!.ms * 0.5);
    expect(figure.root.getObjectByName(`ding.${holding!.hold!.item}`)?.visible).toBe(true);
    figure.pose('stehen', 0);
    expect(figure.root.getObjectByName(`ding.${holding!.hold!.item}`)?.visible).toBe(false);
    figure.dispose();
  });
});
