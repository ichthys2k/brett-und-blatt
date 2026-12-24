import { describe, expect, it } from 'vitest';

import { createRound, inCapsule, moveStep, stepRound, viewFor, type Figure, type FigureInput, type MapSpec, type RoundState } from '../src';
import { FrameReader, FrameWriter, sanitizeHeld } from '../src/net';
import { Predictor } from '../src/predict';
import { CAPSULE_HIGH, DT, SPRINT_SPEED, TICK_HZ, WALK_SPEED } from '../src/tuning';

/* Laufen, Rennen, Springen und Ducken mit dem Bewegungskern der 3D-Welten. */

const WIESE: MapSpec = { id: 'bewegungswiese', size: 1000, places: [{ id: 'm', name: 'Mitte', class: 'hot', x: 500, z: 500, r: 40 }], obstacles: [], campfires: [], trees: [] };

function field(obstacles: MapSpec['obstacles'] = []): { s: RoundState; f: Figure } {
  const map = { ...WIESE, id: `bewegungswiese-${obstacles.length}`, obstacles };
  const s = createRound({ seed: 'bewegung', squadSize: 1, slots: 2, map });
  s.phase = 'play';
  Object.assign(s.figures[0]!, { state: 'up', x: 400, y: 0, z: 400, yaw: 0 });
  Object.assign(s.figures[1]!, { state: 'up', x: 700, y: 0, z: 700 });
  return { s, f: s.figures[0]! };
}

/** Rechnet `seconds` lang dieselbe Eingabe und gibt die höchste erreichte Höhe zurück. */
function run(s: RoundState, f: Figure, seconds: number, input: FigureInput): number {
  let top = f.y;
  for (let i = 0; i < Math.round(seconds * TICK_HZ); i += 1) {
    moveStep(s, f, input);
    top = Math.max(top, f.y);
  }
  return top;
}

const east = { x: 1, z: 0 };

describe('Bewegung', () => {
  it('geht, rennt und schleicht geduckt', () => {
    const pace = (input: FigureInput): number => {
      const { s, f } = field();
      run(s, f, 1, input);
      const from = f.x;
      run(s, f, 1, input);
      return f.x - from;
    };
    expect(pace({ move: east })).toBeCloseTo(WALK_SPEED, 5);
    expect(pace({ move: east, sprint: true })).toBeCloseTo(SPRINT_SPEED, 5);
    expect(pace({ move: east, sprint: true, duck: true })).toBeLessThan(WALK_SPEED / 2);
  });

  it('springt je Tastendruck einmal und flacher, wenn man früh loslässt', () => {
    const jump = (held: boolean): number => {
      const { s, f } = field();
      return run(s, f, 1.5, { hop: 1, jumpHeld: held });
    };
    expect(jump(true)).toBeGreaterThan(1.4);
    expect(jump(false)).toBeLessThan(jump(true) / 2);
    const { s, f } = field();
    run(s, f, 1.5, { hop: 1, jumpHeld: true });
    expect(f.y).toBe(0);
    expect(f.motion).toBeUndefined();
    // Derselbe Zählerstand ist kein neuer Druck.
    expect(run(s, f, 1, { hop: 1, jumpHeld: true })).toBe(0);
    expect(run(s, f, 0.3, { hop: 2, jumpHeld: true })).toBeGreaterThan(1);
  });

  it('kommt mit Sprung auf einen Kasten, an dem man zu Fuß hängen bleibt', () => {
    const box = { x: 405, z: 400, w: 4, d: 4, h: 1.2 };
    const walk = field([box]);
    run(walk.s, walk.f, 2, { move: east });
    expect(walk.f.x).toBeLessThan(403);
    expect(walk.f.y).toBe(0);
    const hop = field([box]);
    run(hop.s, hop.f, 0.3, { move: east });
    for (let i = 0; i < TICK_HZ; i += 1) moveStep(hop.s, hop.f, hop.f.x < 405 ? { move: east, hop: 1, jumpHeld: true } : { hop: 1 });
    expect(hop.f.y).toBeCloseTo(1.2, 5);
    expect(hop.f.x).toBeGreaterThan(403);
  });

  it('eingeschneit wird nicht gesprungen oder gerannt', () => {
    const { s, f } = field();
    f.state = 'snowed';
    expect(run(s, f, 1, { move: east, sprint: true, duck: true, hop: 1, jumpHeld: true })).toBe(0);
    expect(f.x - 400).toBeLessThan(1.3);
    expect(f.duck).toBeUndefined();
  });

  it('geduckt ist man kleiner', () => {
    const { s, f } = field();
    const head = { y: f.y + CAPSULE_HIGH };
    expect(inCapsule(f, f.x, head.y, f.z, 0.1)).toBe(true);
    moveStep(s, f, { duck: true });
    expect(f.duck).toBe(true);
    expect(inCapsule(f, f.x, head.y, f.z, 0.1)).toBe(false);
    moveStep(s, f, {});
    expect(f.duck).toBeUndefined();
  });

  it('rechnet dieselben Eingaben Zahl für Zahl gleich', () => {
    const play = (): string => {
      const { s } = field([{ x: 405, z: 400, w: 4, d: 4, h: 1.2 }]);
      for (let i = 0; i < 200; i += 1) stepRound(s, { 0: { move: { x: 1, z: 0.3 }, sprint: i % 40 < 20, duck: i % 90 > 70, hop: Math.floor(i / 25) + 1, jumpHeld: true } });
      return JSON.stringify(s.figures);
    };
    expect(play()).toBe(play());
  });

  it('die Vorhersage folgt mitten im Sprung der Leitung', () => {
    const { s, f } = field();
    const input: FigureInput = { move: east, sprint: true, hop: 1, jumpHeld: true };
    const writer = new FrameWriter();
    const reader = new FrameReader();
    const predictor = new Predictor();
    for (let i = 0; i < 6; i += 1) stepRound(s, { 0: input });
    predictor.sent(1);
    const read = reader.read(writer.write(viewFor(s, f.squad), f.id), s.map)!;
    const mine = read.view.own[0]!;
    expect(mine.motion?.air).toBe(true);
    predictor.correct({ map: s.map, walls: [] }, mine, [1, 0]);
    for (let i = 0; i < 16; i += 1) {
      predictor.advance({ map: s.map, walls: [] }, input, DT);
      stepRound(s, { 0: input });
    }
    const at = predictor.spot(true)!;
    // Der gezeigte Ort liegt zwischen den letzten beiden Schritten der Vorhersage.
    expect(Math.abs(at.x - f.x)).toBeLessThan(SPRINT_SPEED * DT + 0.05);
    expect(Math.abs(at.y - f.y)).toBeLessThan(0.5);
  });

  it('gehaltene Eingaben aus dem Netz werden geprüft', () => {
    expect(sanitizeHeld({ sprint: true, duck: true, jumpHeld: true, hop: 3 })).toEqual({ sprint: true, duck: true, jumpHeld: true, hop: 3 });
    expect(sanitizeHeld({ sprint: 1, duck: 'ja', hop: 1.5 })).toEqual({});
  });
});
