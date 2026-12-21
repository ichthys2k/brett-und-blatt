import { describe, expect, it } from 'vitest';

import { cameraPosition, clampView, easeStep, fovFor, groundFrame, groundPoint, projectPoint, zoomView } from '../src/stage/camera';
import { colorOf } from '../src/stage/decals';
import { meltScale, popIn, remainScale } from '../src/stage/actors';
import { fxSeconds, throwHeight } from '../src/stage/effects';
import { floorBytes, frameGeometry } from '../src/stage/ground';
import { pickActor, segmentDistance, type PickTarget } from '../src/stage/picking';
import { sceneryShadows } from '../src/stage/StratStage';
import type { CameraView } from '../src/stage/types';

const port = { width: 844, height: 390 };
const limits = { half: 32, minDist: 12, maxDist: 46 };
const view: CameraView = { x: 3, z: -4, dist: 25 };

describe('Kamera der Bühne', () => {
  it('der Blickpunkt liegt in der Bildmitte', () => {
    const p = projectPoint(view, port, 3, 0, -4)!;
    expect(p.x).toBeCloseTo(422, 5);
    expect(p.y).toBeCloseTo(195, 5);
    expect(p.depth).toBeCloseTo(25, 5);
  });
  it('Bildpunkt → Boden → Bildpunkt kommt zurück', () => {
    for (const [x, y] of [[0, 0], [844, 390], [100, 300], [700, 40]] as const) {
      const g = groundPoint(view, port, x, y)!;
      const p = projectPoint(view, port, g[0], 0, g[1])!;
      expect(p.x).toBeCloseTo(x, 4);
      expect(p.y).toBeCloseTo(y, 4);
    }
  });
  it('Norden ist oben, Höhe zeigt nach oben', () => {
    expect(projectPoint(view, port, 3, 0, -9)!.y).toBeLessThan(195);
    expect(projectPoint(view, port, 3, 2, -4)!.y).toBeLessThan(195);
    expect(projectPoint(view, port, 6, 0, -4)!.x).toBeGreaterThan(422);
  });
  it('hinter der Kamera gibt es keinen Bildpunkt', () => {
    const [x, y, z] = cameraPosition(view);
    expect(projectPoint(view, port, x, y + 3, z + 10)).toBeNull();
  });
  it('der ganze Ausschnitt trifft den Boden, auch im Hochformat', () => {
    for (const v of [port, { width: 390, height: 844 }, { width: 1920, height: 1080 }]) {
      expect(fovFor(v)).toBeGreaterThan(30);
      const f = groundFrame(view, v);
      expect(f).toHaveLength(4);
      expect(groundPoint(view, v, 0, 0)).not.toBeNull();
      expect(f[0]![1]).toBeLessThan(f[3]![1]);
      expect(f[1]![0]).toBeGreaterThan(f[0]![0]);
    }
  });
  it('bleibt auf der Karte und im Abstand, auch bei kaputten Zahlen', () => {
    expect(clampView({ x: 900, z: -900, dist: 1 }, limits)).toEqual({ x: 32 - 12 * 0.14, z: -(32 - 12 * 0.14), dist: 12 });
    expect(clampView({ x: Number.NaN, z: 0, dist: Infinity }, limits)).toEqual({ x: 0, z: 0, dist: 46 });
    expect(clampView({ x: 5, z: 5, dist: 200 }, { half: 2, minDist: 5, maxDist: 100 })).toEqual({ x: 0, z: 0, dist: 100 });
  });
  it('Zoom hält den Punkt unter dem Zeiger fest', () => {
    const g = groundPoint(view, port, 600, 120)!;
    const near = zoomView(view, 0.7, limits, g);
    const p = projectPoint(near, port, g[0], 0, g[1])!;
    expect(near.dist).toBeCloseTo(17.5, 5);
    expect(p.x).toBeCloseTo(600, 3);
    expect(p.y).toBeCloseTo(120, 3);
  });
  it('die Annäherung hängt nicht an der Bildrate', () => {
    const once = easeStep(8, 0.1);
    const twice = 1 - (1 - easeStep(8, 0.05)) ** 2;
    expect(once).toBeCloseTo(twice, 10);
  });
});

describe('Treffen mit dem Zeiger', () => {
  const at = (id: number, x: number, z: number, radius = 0.5, height = 1.6): PickTarget => ({ id, x, z, radius, height });
  const px = (x: number, y: number, z: number) => projectPoint(view, port, x, y, z)!;

  it('Abstand zur Strecke', () => {
    expect(segmentDistance(0, 5, -3, 0, 3, 0)).toBe(5);
    expect(segmentDistance(7, 3, -3, 0, 3, 0)).toBe(5);
    expect(segmentDistance(3, 4, 0, 0, 0, 0)).toBe(5);
  });
  it('trifft Kopf und Fuß, aber nichts daneben', () => {
    const list = [at(1, 3, -4), at(2, 6, -4)];
    const head = px(3, 1.5, -4);
    expect(pickActor(view, port, head.x, head.y, list)).toBe(1);
    const foot = px(6, 0.1, -4);
    expect(pickActor(view, port, foot.x, foot.y, list)).toBe(2);
    const gap = px(4.5, 0.8, -4);
    expect(pickActor(view, port, gap.x, gap.y, list)).toBeNull();
  });
  it('Zugabe für Finger nimmt die nächste Figur; ein echter Treffer geht vor', () => {
    const list = [at(1, 3, -4), at(2, 6, -4)];
    const p = px(4.2, 0.8, -4);
    expect(pickActor(view, port, p.x, p.y, list, 30)).toBe(1);
    const hit = px(6, 0.8, -4);
    expect(pickActor(view, port, hit.x, hit.y, list, 200)).toBe(2);
  });
  it('eine Figur vor einem großen Gebäude bleibt wählbar', () => {
    const list = [at(9, 3, -5, 2, 4), at(1, 4.2, -3.2)];
    const p = px(4.2, 0.8, -3.2);
    expect(pickActor(view, port, p.x, p.y, list)).toBe(1);
  });
});

describe('Kleine Rechnungen', () => {
  it('Hereinploppen endet genau bei 1', () => {
    expect(popIn(0)).toBeLessThan(0.1);
    expect(popIn(1)).toBe(1);
    expect(popIn(0.999)).toBeCloseTo(1, 2);
    expect(popIn(0.7)).toBeGreaterThan(1);
  });
  it('Blume und Baum schrumpfen, verschwinden aber nicht', () => {
    expect(remainScale(255)).toBe(1);
    expect(remainScale(0)).toBeCloseTo(0.42);
    expect(remainScale(100)).toBeLessThan(remainScale(200));
  });
  it('ein nasser Schneemann ist flacher und breiter', () => {
    expect(meltScale(1)).toEqual([1, 1]);
    const [w, h] = meltScale(0);
    expect(w).toBeGreaterThan(1);
    expect(h).toBeCloseTo(0.3);
  });
  it('Würfe starten in Handhöhe und enden am Boden', () => {
    expect(throwHeight(0, 8)).toBeCloseTo(0.9);
    expect(throwHeight(1, 8)).toBeCloseTo(0);
    expect(throwHeight(0.5, 12)).toBeGreaterThan(throwHeight(0.5, 3));
  });
  it('jede Wirkung endet', () => {
    expect(fxSeconds({ kind: 'throw', look: 'wasser', x: 0, z: 0, tx: 1, tz: 1, seconds: 1e9, team: 1 })).toBeLessThanOrEqual(6);
    expect(fxSeconds({ kind: 'float', x: 0, z: 0, text: '+5', color: '#fff' })).toBeGreaterThan(0.5);
  });
  it('Bodenarten landen im richtigen Kanal', () => {
    const b = floorBytes(2, new Uint8Array([0, 1, 2, 3]), new Uint8Array([1, 0, 0, 0]));
    expect([...b]).toEqual([0, 0, 0, 255, 255, 0, 0, 0, 0, 255, 0, 0, 0, 0, 255, 0]);
  });
  it('der Rahmen umschließt das Land', () => {
    const g = frameGeometry(32);
    const pos = g.getAttribute('position').array as Float32Array;
    expect(pos.every((v) => Number.isFinite(v))).toBe(true);
    for (let i = 0; i < pos.length; i += 3) expect(Math.max(Math.abs(pos[i]!), Math.abs(pos[i + 2]!))).toBeGreaterThanOrEqual(32);
  });
  it('Schatten nur unter Landschaft, die aufragt', () => {
    const list = sceneryShadows([
      { kit: 'nature-kit', model: 'tree_default', pos: [2, 0, 3], scale: 2 },
      { kit: 'nature-kit', model: 'ground_grass', pos: [0, 0, 0] },
      { kit: 'gibt-es-nicht', model: 'x', pos: [0, 0, 0] },
    ]);
    expect(list).toHaveLength(1);
  });
  it('Farben werden wiederverwendet', () => expect(colorOf('#ff0000')).toBe(colorOf('#ff0000')));
});
