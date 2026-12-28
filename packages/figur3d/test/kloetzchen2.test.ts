import { DEFAULT_FIGURE, FINE_FACE_SIZE, figureBlocks, figureFacePixelsFine, figureFromSeed, petFacePixelsFine } from '@brett-und-blatt/engine';
import { Mesh, SkinnedMesh } from 'three';
import { describe, expect, it } from 'vitest';
import { buildFigure3d } from '../src/build';

const specs = Array.from({ length: 40 }, (_, i) => figureFromSeed(`fein-${i}`));

describe('Klötzchen 2.0', () => {
  it('zeichnet die gespeicherte Figur, ohne sie zu verändern', () => {
    for (const spec of specs) {
      const before = JSON.stringify(spec);
      figureBlocks(spec, 'person', { fine: true });
      buildFigure3d(spec, { style: 'kloetzchen2' }).dispose();
      expect(JSON.stringify(spec)).toBe(before);
    }
  });

  it('hat dieselben Gelenke wie die alte Figur und eindeutige Klötzchen', () => {
    for (const spec of specs) {
      const old = figureBlocks(spec, 'person');
      const fine = figureBlocks(spec, 'person', { fine: true });
      expect(fine.rig).toEqual(old.rig);
      expect(fine.height).toBe(old.height);
      expect(new Set(fine.blocks.map((b) => b.id)).size).toBe(fine.blocks.length);
    }
  });

  it('macht aus Hemd und Turnschuh Tunika und Bundschuh', () => {
    const spec = { ...DEFAULT_FIGURE, top: { ...DEFAULT_FIGURE.top, form: 'tshirt' as const }, shoes: { ...DEFAULT_FIGURE.shoes, form: 'turnschuh' as const } };
    const ids = figureBlocks(spec, 'person', { fine: true }).blocks.map((b) => b.id);
    expect(ids).toContain('tunika.guertel');
    expect(ids).toContain('schuh.riemenL');
    expect(figureBlocks(spec, 'person').blocks.map((b) => b.id)).not.toContain('tunika.guertel');
  });

  it('macht aus Schirmmütze und Latzhose Filzhut und Lederschürze', () => {
    const spec = { ...DEFAULT_FIGURE, hat: { ...DEFAULT_FIGURE.hat, form: 'kappe' as const }, bottom: { ...DEFAULT_FIGURE.bottom, form: 'latz' as const } };
    const ids = figureBlocks(spec, 'person', { fine: true }).blocks.map((b) => b.id);
    expect(ids).toEqual(expect.arrayContaining(['hut.krempe', 'hut.feder', 'schuerze']));
    expect(ids).not.toContain('hut.schirm');
    expect(figureBlocks(spec, 'person').blocks.map((b) => b.id)).toContain('hut.schirm');
  });

  it('fasst zusammen: höchstens 20 sichtbare Netze samt Tier, mit Tuschekontur, in beiden Qualitäten', () => {
    for (const quality of ['einfach', 'schoen'] as const) {
      for (const spec of specs) {
        const figure = buildFigure3d(spec, { style: 'kloetzchen2', quality });
        let visible = 0;
        let hulls = 0;
        figure.root.traverse((o) => {
          if (!(o instanceof Mesh) || !o.visible) return;
          visible++;
          if (o instanceof SkinnedMesh && o.name.endsWith('.umriss')) hulls++;
        });
        expect(visible).toBeLessThanOrEqual(20);
        expect(hulls).toBeGreaterThanOrEqual(1);
        figure.pose('winken', 350);
        figure.dispose();
      }
    }
  });

  it('malt feine Gesichter vollständig deckend, auch in den Clips', () => {
    for (const spec of specs) {
      for (const face of [null, 'zu', 'weit', 'froh', 'angestrengt'] as const) {
        for (const pixels of [figureFacePixelsFine(spec, { face }), petFacePixelsFine('#c96a2b', { face })]) {
          expect(pixels.size).toBe(FINE_FACE_SIZE);
          expect(pixels.data.length).toBe(FINE_FACE_SIZE * FINE_FACE_SIZE * 4);
          expect(pixels.data.filter((_, i) => i % 4 === 3).every((a) => a === 255)).toBe(true);
        }
      }
    }
  });
});
