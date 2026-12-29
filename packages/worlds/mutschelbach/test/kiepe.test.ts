import { figureFromSeed } from '@brett-und-blatt/engine';
import { buildFigure3d } from '@brett-und-blatt/figur3d';
import { Box3, BoxGeometry, Group, Mesh, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { wearKiepe } from '../src/ui/stage/Kiepe';

/** So groß wie das Modell: 0,8 m hoch, 0,73 m tief, Boden bei null. */
function kiepeModel(): Group {
  const box = new BoxGeometry(0.7, 0.8, 0.726);
  box.translate(0, 0.4, 0);
  return new Group().add(new Mesh(box));
}

describe('Rückentrage', () => {
  const spec = figureFromSeed('Demo');
  it.each(['sticker', 'knuffig', 'anime', 'kloetzchen2', undefined] as const)('sitzt bei %s am Rücken', (style) => {
    const figure = buildFigure3d(spec, { who: 'person', ...(style ? { style } : {}) });
    let body: Object3D | undefined;
    figure.root.traverse((o) => {
      if (o.name === 'body') body ??= o;
    });
    const kiepe = kiepeModel();
    wearKiepe(kiepe, body!, spec);
    figure.root.updateMatrixWorld(true);
    const box = new Box3().setFromObject(kiepe);
    const height = figure.bounds.max.y - figure.bounds.min.y;
    // Zwischen Knie und Scheitel, nicht größer als die halbe Figur, und die Vorderseite dicht an der Körpermitte.
    expect(box.min.y).toBeGreaterThan(figure.bounds.min.y + height * 0.1);
    expect(box.max.y).toBeLessThan(figure.bounds.max.y - height * 0.15);
    expect(box.max.y - box.min.y).toBeLessThan(height / 2);
    expect(box.max.z).toBeLessThan(0);
    expect(box.max.z).toBeGreaterThan(-height * 0.08);
    figure.dispose();
  });
});
