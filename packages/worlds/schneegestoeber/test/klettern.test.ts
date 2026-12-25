import { describe, expect, it } from 'vitest';

import { ladderContact, ledgeContact } from '../src/klettern';
import { buildingsOf, floorAt, withBuilding, type MapSpec } from '../src/map';
import { moveStep, noThrow, type MoveWorld } from '../src/sim';
import { Predictor } from '../src/predict';
import * as T from '../src/tuning';
import type { Figure, FigureInput } from '../src/types';

const FLAT: MapSpec = { id: 'klettertest', size: 200, places: [], obstacles: [], campfires: [] };
const BOX: MapSpec = { ...FLAT, id: 'kletterkiste', obstacles: [{ x: 0, z: -5, w: 6, d: 6, h: 2.4 }] };

const figure = (x = 0, z = 0): Figure => ({
  id: 0, by: 'p', squad: 0, state: 'up', x, y: 0, z, yaw: 0, warmth: 100, clothing: 0, balls: 3, bar: [null, null, null, null, null, null], gear: -1, ammo: -1, shield: -1,
  cooldown: 0, catchT: 0, catchCooldown: 0, dazeT: 0, slowT: 0, springT: 0, gliderT: 0, coldT: 0, snowT: 0, thaw: null, glide: null, using: null, packT: 0, redeemT: 0, pingT: 0, caps: [], sled: -1,
} as unknown as Figure);

function run(world: MoveWorld, f: Figure, steps: number, input: (i: number) => FigureInput): string[] {
  const poses: string[] = [];
  for (let i = 0; i < steps; i += 1) {
    moveStep(world, f, input(i));
    if (f.pose && poses.at(-1) !== f.pose) poses.push(f.pose);
  }
  return poses;
}
const forward = { x: 0, z: -1 };

describe('Klettern', () => {
  it('greift eine Kante im Sprung, zieht sich von selbst hoch und steht dann oben', () => {
    const world: MoveWorld = { map: BOX, walls: [] };
    const f = figure(0, -1.5);
    const poses = run(world, f, 80, (i) => ({ move: i < 40 ? forward : undefined, hop: 1, jumpHeld: true, look: 0 }));
    expect(poses).toEqual(['hang', 'mantle']);
    expect(f.y).toBeGreaterThan(2.3);
    expect(f.z).toBeLessThan(-2);
    expect(f.pose).toBeUndefined();
  });

  it('wirft nicht, solange sie hängt, und lässt mit der Hecht-Taste los', () => {
    const world: MoveWorld = { map: BOX, walls: [] };
    const f = figure(0, -1.5);
    let i = 0;
    for (; i < 60 && f.pose !== 'hang'; i += 1) moveStep(world, f, { move: forward, hop: 1, jumpHeld: true });
    expect(f.pose).toBe('hang');
    expect(noThrow(f)).toBe(true);
    run(world, f, 40, () => ({ hop: 1, dive: 1 }));
    expect(f.pose).toBeUndefined();
    expect(f.y).toBeCloseTo(0, 1);
  });

  it('kennt keine Kante, wo die Wand zu hoch ist', () => {
    expect(ledgeContact(BOX, [], 0, 0, -1.6, 0, -1)).toBeNull();
    expect(ledgeContact(BOX, [], 0, 1.4, -1.6, 0, -1)).not.toBeNull();
  });

  it('Hechtsprung: weiter als Rennen, kleiner, ohne Wurf, mit Abklingzeit', () => {
    const world: MoveWorld = { map: FLAT, walls: [] };
    const f = figure();
    const poses = run(world, f, 12, () => ({ move: forward, dive: 1 }));
    expect(poses).toEqual(['dive']);
    expect(-f.z).toBeGreaterThan(T.SPRINT_SPEED * 0.3);
    const g = figure();
    moveStep(world, g, { move: forward, dive: 1 });
    expect(g.duck).toBe(true);
    expect(noThrow(g)).toBe(true);
  });

  it('Bauchrutschen beim Rennen: rutscht weiter und endet', () => {
    const world: MoveWorld = { map: FLAT, walls: [] };
    const f = figure();
    run(world, f, 20, () => ({ move: forward, sprint: true }));
    const at = f.z;
    const poses = run(world, f, 60, () => ({ sprint: true, duck: true }));
    expect(poses).toEqual(['slide']);
    expect(at - f.z).toBeGreaterThan(5);
    expect(f.pose).toBeUndefined();
    expect(f.duck).toBe(true);
  });

  it('Eingeschneite hechten, rutschen und klettern nicht', () => {
    const f = figure(0, -1.5);
    f.state = 'snowed';
    expect(run({ map: BOX, walls: [] }, f, 40, () => ({ move: forward, hop: 1, dive: 1, duck: true, sprint: true }))).toEqual([]);
  });

  it('klettert Leitern hinauf: Heuboden der Scheune und Turmplattform', () => {
    for (const kit of ['scheune', 'turm'] as const) {
      const map = withBuilding(FLAT, kit, 0, 0);
      const ladder = buildingsOf(map).flatMap((b) => b.ladders ?? [])[0]!;
      const f = figure(ladder.x + ladder.nx * 0.6, ladder.z + ladder.nz * 0.6);
      f.y = floorAt(map, f.x, f.z, ladder.y1 - 100);
      expect(ladderContact(map, f.x, f.y, f.z), kit).not.toBeNull();
      const world: MoveWorld = { map, walls: [] };
      let top = 0;
      const poses = run(world, f, 110, () => {
        top = Math.max(top, f.y);
        return { move: { x: -ladder.nx, z: -ladder.nz }, look: 0 };
      });
      expect(poses, kit).toContain('ladder');
      expect(top, kit).toBeGreaterThan(kit === 'turm' ? 9 : 2.8);
      expect(f.y, kit).toBeGreaterThan(kit === 'turm' ? 8.9 : 2.8);
    }
  });

  it('Gast rechnet dasselbe wie die Leitung', () => {
    const world: MoveWorld = { map: BOX, walls: [] };
    const host = figure(0, -1.5);
    const guest = figure(0, -1.5);
    const predictor = new Predictor();
    predictor.sent(1);
    predictor.correct(world, guest, [1, 0]);
    const held = { move: forward, hop: 1, jumpHeld: true };
    for (let i = 0; i < 80; i += 1) {
      const input = i < 40 ? held : { hop: 1 };
      moveStep(world, host, input);
      predictor.advance(world, input, T.DT);
      if (i === 30) expect(predictor.spot(true)!.y).toBeGreaterThan(0.5);
    }
    const spot = predictor.spot(true)!;
    expect(spot.y).toBeCloseTo(host.y, 1);
    expect(spot.z).toBeCloseTo(host.z, 1);
  });
});
