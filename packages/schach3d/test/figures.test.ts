import { describe, expect, it } from 'vitest';
import { FABLE_SET, baseOffset, sideColor, sideKey, tintMaterials } from '../src/figures';

describe('Figurensätze (#1425)', () => {
  it('nimmt einen oder mehrere Materialnamen für die Seitenfarbe', () => {
    expect(tintMaterials({ tintMaterial: 'Atlas' })).toEqual(['Atlas']);
    expect(tintMaterials({ tintMaterial: ['Gewand', 'Sockel'] })).toEqual(['Gewand', 'Sockel']);
  });

  it('kennt weitere Seiten neben Weiß und Schwarz', () => {
    const set = { tint: { white: '#fff', black: '#333', red: '#c33' }, baseColor: { white: '#eee', black: '#222' } };
    expect(sideColor(set, sideKey(true), 'tint')).toBe('#fff');
    expect(sideColor(set, sideKey(false), 'base')).toBe('#222');
    expect(sideColor(set, 'red', 'tint')).toBe('#c33');
    // Ohne eigene Sockelfarbe nimmt die Seite ihre Gewandfarbe, unbekannte Seiten fallen auf Weiß zurück.
    expect(sideColor(set, 'red', 'base')).toBe('#c33');
    expect(sideColor(set, 'green', 'tint')).toBe('#fff');
    expect(sideColor({ tint: set.tint }, 'black', 'base')).toBe('#333');
  });

  it('hält den eigenen Sockel beim Sprung am Boden', () => {
    expect(baseOffset(0, 0, 0.5)).toBe(0);
    // Die Figur steigt um 0,55; im halb so großen Elternraum muss der Sockel 1,1 zurück.
    expect(baseOffset(0.02, 0.55, 0.5)).toBeCloseTo(0.02 - 1.1);
    expect(baseOffset(0.02, 0.55, 0)).toBe(0.02);
  });
});

describe('Fabeltiere (#1425)', () => {
  it('färbt nur Gewand und Sockel und bringt den eigenen Sockel mit', async () => {
    const { figureSetById, FIGURE_SETS } = await import('../src/figures');
    expect(tintMaterials(FABLE_SET)).toEqual(['Gewand']);
    expect(FABLE_SET.baseMaterial).toBe('Sockel');
    expect(FABLE_SET.ownBase).toBe('Sockel');
    expect(figureSetById('fabel')).toBe(FABLE_SET);
    expect(figureSetById('gibt-es-nicht')).toBe(FABLE_SET);
    expect(Object.keys(FIGURE_SETS)).toEqual(['fabel', 'sticker']);
  });
});

describe('Sticker-Bande', () => {
  it('baut jede Figur für beide Seiten mit allen Bewegungen, die der Satz nennt', async () => {
    const { STICKER_SET } = await import('../src/figures');
    for (const type of ['k', 'q', 'r', 'b', 'n', 'p'] as const) {
      for (const white of [true, false]) {
        const { scene, animations } = STICKER_SET.build!(type, white);
        const names = animations.map((clip) => clip.name);
        for (const clip of [...Object.values(STICKER_SET.clips), ...Object.values(STICKER_SET.attackFor!)]) expect(names).toContain(clip);
        // Jede Spur trifft einen Knoten der Figur.
        for (const clip of animations) for (const track of clip.tracks) expect(scene.getObjectByName(track.name.split('.')[0]!), track.name).toBeDefined();
      }
    }
  });
});
