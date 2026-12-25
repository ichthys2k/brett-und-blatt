import { describe, expect, it } from 'vitest';

import { createRound, moveStep, viewFor, type Figure, type FigureInput, type MapSpec, type RoundState } from '../src';
import { FrameReader, FrameWriter } from '../src/net';
import { TICK_HZ } from '../src/tuning';

/* Notfall-Gleitschirm: in der Luft mit gehaltener Sprungtaste, erst ab einer gewissen Höhe über dem Boden. */

const WIESE: MapSpec = { id: 'notschirmwiese', size: 1000, places: [{ id: 'm', name: 'Mitte', class: 'hot', x: 500, z: 500, r: 40 }], obstacles: [], campfires: [], trees: [] };

function falling(y: number): { s: RoundState; f: Figure } {
  const s = createRound({ seed: 'notschirm', squadSize: 1, slots: 2, map: WIESE });
  s.phase = 'play';
  Object.assign(s.figures[0]!, { state: 'up', x: 400, y, z: 400, yaw: 0, motion: { vx: 0, vy: 0, vz: 0, air: true } });
  return { s, f: s.figures[0]! };
}

function run(s: RoundState, f: Figure, seconds: number, input: FigureInput): void {
  for (let i = 0; i < Math.round(seconds * TICK_HZ); i += 1) moveStep(s, f, input);
}

describe('Notfall-Gleitschirm', () => {
  it('bremst den Fall mit gehaltener Taste, ohne sie fällt man schnell', () => {
    const open = falling(60);
    run(open.s, open.f, 2, { jumpHeld: true });
    expect(open.f.pose).toBe('chute');
    expect(open.f.motion!.vy).toBeCloseTo(-2.6, 1);
    expect(open.f.y).toBeGreaterThan(52);
    const free = falling(60);
    run(free.s, free.f, 2, {});
    expect(free.f.pose).toBeUndefined();
    expect(free.f.y).toBeLessThan(30);
  });

  it('klappt beim Loslassen ein und beim erneuten Halten wieder auf; am Boden ist er zu', () => {
    const { s, f } = falling(80);
    run(s, f, 1, { jumpHeld: true });
    run(s, f, 1, {});
    expect(f.pose).toBeUndefined();
    expect(f.motion!.vy).toBeLessThan(-15);
    run(s, f, 1, { jumpHeld: true });
    expect(f.pose).toBe('chute');
    run(s, f, 40, { jumpHeld: true });
    expect(f.y).toBe(0);
    expect(f.pose).toBeUndefined();
    expect(f.motion?.k?.glide).toBeUndefined();
  });

  it('öffnet sich bei einem niedrigen Sprung nicht', () => {
    const { s, f } = falling(0);
    delete f.motion;
    for (let i = 0; i < 2 * TICK_HZ; i += 1) {
      moveStep(s, f, { hop: 1, jumpHeld: true });
      expect(f.pose).toBeUndefined();
    }
    expect(f.y).toBe(0);
  });

  it('kommt übers Netz an und verschwindet dort auch wieder', () => {
    const { s, f } = falling(60);
    const writer = new FrameWriter();
    const reader = new FrameReader();
    const read = (): Figure => reader.read(writer.write(viewFor(s, f.squad), f.id), s.map)!.view.own[0]!;
    run(s, f, 1, { jumpHeld: true });
    const open = read();
    expect(open.pose).toBe('chute');
    expect(open.motion?.k?.glide?.chute).toBe(true);
    run(s, f, 0.1, {});
    expect(read().pose).toBeUndefined();
  });
});
