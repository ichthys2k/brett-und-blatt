import { BLOCK_PATTERNS, DEFAULT_FIGURE, FIGURE_CLIPS, FIGURE_HEADS, FIGURE_PETS, figureBlocks, withFigureValue } from '@brett-und-blatt/engine';
import { Mesh, type MeshToonMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { buildFigure3d } from '../src/build';
import { PATTERN_SIZE, patternPixels } from '../src/patterns';

const bone = (figure: ReturnType<typeof buildFigure3d>, who: 'person' | 'pet', name: string) => (who === 'person' ? figure.person : figure.pet)!.bones.get(name)!;

describe('Klötzchen-Figur in 3D (#1587)', () => {
  it('baut je Klötzchen ein Netz mit Umriss und je Gelenk eine Gruppe', () => {
    for (const quality of ['einfach', 'schoen'] as const) {
      const figure = buildFigure3d(DEFAULT_FIGURE, { quality });
      const model = figureBlocks(DEFAULT_FIGURE, 'person');
      expect(figure.person!.bones.size).toBe(model.rig.length);
      const meshes: Mesh[] = [];
      figure.person!.group.traverse((object) => object instanceof Mesh && !object.name.endsWith('.umriss') && meshes.push(object));
      expect(meshes).toHaveLength(model.blocks.length);
      expect(figure.pet).not.toBeNull();
      expect(figure.bounds.isEmpty()).toBe(false);
      expect(figure.bounds.max.y).toBeGreaterThan(25);
      figure.dispose();
    }
  });

  it('baut alle Tierarten, Fabelköpfe und nur das Kind bzw. nur das Tier', () => {
    for (const kind of FIGURE_PETS) {
      const figure = buildFigure3d(withFigureValue(DEFAULT_FIGURE, 'tier', kind, null));
      expect(figure.pet === null).toBe(kind === 'keins');
      figure.dispose();
    }
    for (const head of FIGURE_HEADS) buildFigure3d(DEFAULT_FIGURE, { head, bot: true }).dispose();
    expect(buildFigure3d(DEFAULT_FIGURE, { who: 'person' }).pet).toBeNull();
    expect(buildFigure3d(DEFAULT_FIGURE, { who: 'pet' }).person).toBeNull();
  });

  it('spielt die Clips der 2D-Figur auf den Gelenken', () => {
    const figure = buildFigure3d(DEFAULT_FIGURE);
    figure.pose('winken', 500);
    const arm = bone(figure, 'person', 'armR');
    expect(Math.abs(arm.rotation.z)).toBeGreaterThan(0.1);
    figure.pose('stehen', 0);
    expect(bone(figure, 'person', 'armR').rotation.z).toBeCloseTo(0);
    // Hüpfen hebt den ganzen Körper an.
    figure.pose('huepfen', 300);
    expect(bone(figure, 'person', 'body').position.y).toBeGreaterThan(0);
    for (const clip of FIGURE_CLIPS) for (let t = 0; t <= clip.ms; t += clip.ms / 4) figure.pose(clip.id, t);
    expect(figure.pose('winken', 1e7)).toBe(true);
    expect(figure.pose('stehen', 1e7)).toBe(false);
    figure.dispose();
  });

  it('blendet Effekte, Gegenstände und Clip-Gesichter ein', () => {
    const figure = buildFigure3d(DEFAULT_FIGURE);
    const clip = FIGURE_CLIPS.find((item) => item.fx?.length && item.hold && item.face?.length) ?? FIGURE_CLIPS.find((item) => item.fx?.length)!;
    const fx = clip.fx![0]!;
    figure.pose(clip.id, (fx.at + 0.01) * clip.ms);
    const shown = figure.person!.shows.filter((entry) => entry.mesh.visible).map((entry) => entry.block.id);
    expect(shown.some((id) => id.startsWith(`fx.${fx.fx}`))).toBe(true);
    figure.pose('stehen', 0);
    expect(figure.person!.shows.every((entry) => !entry.mesh.visible)).toBe(true);
    const withFace = FIGURE_CLIPS.find((item) => item.face?.length)!;
    const material = figure.person!.face!.material as MeshToonMaterial;
    const before = material.map;
    figure.pose(withFace.id, ((withFace.face![0]!.from + withFace.face![0]!.to) / 2) * withFace.ms);
    expect(material.map).not.toBe(before);
    figure.pose('stehen', 0);
    expect(material.map).toBe(before);
    figure.dispose();
  });

  it('malt jedes Muster anders und lässt Gläser durchscheinen', () => {
    const pictures = new Set(BLOCK_PATTERNS.map((pattern) => patternPixels({ color: '#3b82d8', accent: '#c9a227', pattern }).join(',')));
    expect(pictures.size).toBe(BLOCK_PATTERNS.length);
    const lens = patternPixels({ color: '#3b82d8', pattern: 'rahmen', alpha: 0.3 });
    expect(lens.length).toBe(PATTERN_SIZE * PATTERN_SIZE * 4);
    expect(lens[3]).toBe(255);
    const middle = ((PATTERN_SIZE / 2) * PATTERN_SIZE + PATTERN_SIZE / 2) * 4;
    expect(lens[middle + 3]).toBe(Math.round(0.3 * 255));
  });
});

describe('Bewegungsformat v2 in 3D (#1587)', () => {
  it('kippt beim Gehen die Beine nach vorn und hinten, mischt Winken darüber', () => {
    const figure = buildFigure3d(DEFAULT_FIGURE);
    figure.pose('gehen', 0);
    const leg = bone(figure, 'person', 'legL');
    expect(Math.abs(leg.rotation.x)).toBeGreaterThan(0.1);
    expect(leg.rotation.z).toBeCloseTo(0);
    // Tier im Kreuzgang: Vorderpfote links mit Hinterpfote rechts.
    expect(Math.sign(bone(figure, 'pet', 'armL').rotation.x)).toBe(Math.sign(bone(figure, 'pet', 'legR').rotation.x));
    figure.pose('gehen', 100, { over: { clip: 'winken', ms: 400 } });
    expect(Math.abs(bone(figure, 'person', 'armR').rotation.z)).toBeGreaterThan(0.1);
    expect(Math.abs(bone(figure, 'person', 'legL').rotation.x)).toBeGreaterThan(0.01);
    figure.dispose();
  });
});
