import { BUILDING, BUILDINGS, type BuildingKey, type BuildingNode } from '@brett-und-blatt/fabrik';
import { digPlace, holeSpielWelt } from '@brett-und-blatt/world-mutschelbach';
import { Euler, InstancedMesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { hausGeometrie } from '../src/console/echazwerk/haeuser';
import { drivenShafts, isBusy, RECENT } from '../src/console/fabrikGelaende/busy';
import { exampleHill, Hill, SIDE, type Ground } from '@brett-und-blatt/fabrik-gelaende/hill';
import { pose, WorkScene, WORKS } from '../src/console/fabrikGelaende/workScene';
import { HOUSES } from '@brett-und-blatt/fabrik-gelaende/works';

const ground: Ground = digPlace(holeSpielWelt());

describe('Fabrik: Wer arbeitet, bewegt sich', () => {
  it('hat für jedes Haus im Angebot eine Bewegung; das Wasserrad dreht sich beim Wasser', () => {
    // Zaun und Ackerstück stehen nur da, an ihnen arbeitet nichts.
    const missing = HOUSES.map((t) => BUILDINGS[t]!).filter((b) => b.kind !== 'fence').map((b) => b.key).filter((key) => !WORKS[key as BuildingKey]);
    expect(missing).toEqual(['undershot-wheel']);
  });

  it('nennt ein Haus ohne Zutaten nicht beschäftigt und eine laufende Quelle schon', () => {
    const hill = new Hill(ground);
    const put = (key: 'woodlot' | 'stonemason', x: number): BuildingNode => {
      expect(hill.build({ art: 'haus', type: BUILDING[key], feld: 90 * SIDE + x, ware: -1 })).toBeNull();
      return hill.site.buildings.get(hill.site.owner[90 * SIDE + x]!)!;
    };
    const [wood, mason] = [put('woodlot', 20), put('stonemason', 40)];
    hill.skip(20);
    const none = drivenShafts(hill.site);
    expect(isBusy(wood, hill.site.tick, none)).toBe(true);
    expect(isBusy(mason, hill.site.tick, none)).toBe(false);
    // Ohne Abfluss läuft das Lager der Quelle voll: Dann steht auch sie.
    hill.skip(20 * 300);
    expect(isBusy(wood, hill.site.tick, none)).toBe(false);
  });

  it('erkennt in der Beispielfabrik Arbeit, Durchgang und angetriebene Wellen', () => {
    const hill = exampleHill(ground);
    hill.skip(20 * 60);
    const shafts = drivenShafts(hill.site);
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      hill.skip(10);
      for (const b of hill.site.buildings.values()) if (isBusy(b, hill.site.tick, shafts)) seen.add(b.type.key);
    }
    expect([...seen]).toEqual(expect.arrayContaining(['quarry', 'target']));
    expect(shafts.size > 0).toBe([...hill.site.buildings.values()].some((b) => b.type.kind === 'shaft'));
    // Lange nach der letzten Ware ruht jedes Lager wieder.
    const store = [...hill.site.buildings.values()].find((b) => b.type.kind === 'store')!;
    const last = Math.max(store.went, ...store.ins.map((s) => s.lastOut), ...store.outs.flatMap((s) => [...s.entered]));
    expect(isBusy(store, last + RECENT, shafts)).toBe(false);
  });

  it('beginnt jede Bewegung in der Ausgangslage und bewegt sich danach', () => {
    const [turn, move] = [new Euler(), new Vector3()];
    for (const work of Object.values(WORKS)) for (const rig of work.rigs) {
      pose(rig, 0, turn, move);
      expect(Math.abs(turn.x) + Math.abs(turn.y) + Math.abs(turn.z) + move.length()).toBeCloseTo(0, 9);
      pose(rig, 0.45, turn, move);
      expect(Math.abs(turn.x) + Math.abs(turn.y) + Math.abs(turn.z) + move.length()).toBeGreaterThan(0.05);
    }
  });

  it('bewegt in 3D nur beschäftigte Häuser, mit zwei Netzen für alle', () => {
    const hill = new Hill(ground);
    const spots = (['woodlot', 'stonemason'] as const).map((key, n) => {
      const feld = 90 * SIDE + 20 + n * 20;
      expect(hill.build({ art: 'haus', type: BUILDING[key], feld, ware: -1 })).toBeNull();
      return { id: hill.site.owner[feld]!, type: BUILDING[key], x: 20 + n * 20, y: 0, z: 90, yaw: 0 };
    });
    hill.skip(20);
    const scene = new WorkScene(hill.site);
    scene.set(spots);
    expect(scene.root.children).toHaveLength(2);
    const [boxes, clouds] = scene.root.children as [InstancedMesh, InstancedMesh];
    const axe = WORKS.woodlot!.rigs[0]!.boxes.length;
    scene.update(hill.site.tick, false);
    const before = Array.from(boxes.instanceMatrix.array);
    scene.update(hill.site.tick + 9, false);
    const after = Array.from(boxes.instanceMatrix.array);
    expect(after.slice(0, axe * 16)).not.toEqual(before.slice(0, axe * 16));
    expect(after.slice(axe * 16)).toEqual(before.slice(axe * 16));
    // Nur die arbeitende Quelle staubt, auf einfachen Geräten genauso.
    expect(clouds.count).toBe(3);
    scene.dispose();
  });

  it('lässt die beweglichen Teile aus dem festen Haus weg', () => {
    for (const key of ['mill', 'sawmill', 'crusher', 'stonemason', 'kneading-room', 'shaft', 'warehouse', 'well'] as const) {
      for (const level of [0, 1, 2] as const) {
        const [full, bare] = [hausGeometrie(BUILDING[key], level), hausGeometrie(BUILDING[key], level, true)];
        expect(bare.getAttribute('position').count).toBeLessThanOrEqual(full.getAttribute('position').count);
      }
      expect(hausGeometrie(BUILDING[key], 0, true).getAttribute('position').count).toBeLessThan(hausGeometrie(BUILDING[key], 0).getAttribute('position').count);
    }
  });
});
