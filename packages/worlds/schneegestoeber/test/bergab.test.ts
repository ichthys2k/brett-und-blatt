import { beforeAll, describe, expect, it } from 'vitest';

import { throwFromRay, throwFromSwing } from '../src/brille';
import { createBots, botInputs } from '../src/bot';
import { mapById } from '../src/karten';
import { stage } from '../src/lagen';
import { GRAUKARTE_1KM, heightAt, type MapSpec } from '../src/map';
import { sanitizeOneShot } from '../src/net';
import { LIFT, createRound, launchFrom, stepRound } from '../src/sim';
import * as T from '../src/tuning';
import type { BotLevelId, RoundState } from '../src/types';
import { Controller, LOOK_DOWN } from '../src/ui/controller';
import type { ClientStore } from '../src/ui/store';
import { loadLichtenstein, loadUrach } from './hoehen';

beforeAll(async () => {
  await loadUrach();
  await loadLichtenstein();
});

/*
 * „Man kann nicht genügend nach unten zielen, um Gegner, die unter einem stehen, zu treffen“ (24.12.2026): Jeder Wurf ging höchstens
 * waagerecht hinaus. Hier stehen zwei Figuren am Hang übereinander.
 */
const HILL: MapSpec = { ...GRAUKARTE_1KM, id: 'bergab', places: [], campfires: [], obstacles: [], trees: [], hills: [{ x: 0, z: 0, r: 40, h: 34 }] };

/** Figur 0 oben am Hang, Figur 1 `d` Meter weiter östlich darunter; alle anderen sind weit weg. */
function slope(d = 20, x = 8, botLevel: BotLevelId = 'mittel'): RoundState {
  const s = createRound({ seed: 'bergab', squadSize: 1, slots: 16, map: HILL, botLevel });
  s.phase = 'play';
  s.items = [];
  Object.assign(s.storm, { t: 1e6, r: 1e5 });
  s.figures.forEach((f, i) => {
    const at = i === 0 ? { x, z: 0 } : i === 1 ? { x: x + d, z: 0 } : { x: -400 + i * 6, z: 400 };
    Object.assign(f, { state: 'up', balls: 12, sled: -1, glide: null, warmth: T.MAX_WARMTH, clothing: 0, ...at, y: heightAt(s.map, at.x, at.z) });
  });
  return s;
}

/** Wirft mit dieser Steigung nach Osten und wartet, bis der Ball irgendwo angekommen ist. */
function hits(s: RoundState, pitch: number): boolean {
  stepRound(s, { 0: { throw: { yaw: Math.PI / 2, pitch, power: 1 } } });
  for (let i = 0; i < 6 * T.TICK_HZ && s.balls.length > 0; i += 1) stepRound(s, {});
  return s.figures[0]!.hits > 0;
}

describe('Schneegestöber: bergab werfen', () => {
  it('trifft jemanden, der 15 m tiefer steht, nur mit einem Wurf nach unten', () => {
    const s = slope();
    expect(s.figures[0]!.y - s.figures[1]!.y).toBeGreaterThan(14);
    const steps = Array.from({ length: 41 }, (_, i) => -1 + i * 0.05);
    const good = steps.filter((pitch) => hits(slope(), pitch));
    expect(good.length).toBeGreaterThan(0);
    expect(Math.max(...good)).toBeLessThan(-0.3);
  });

  it('der Ball bleibt nicht vor den eigenen Füßen am Hang hängen', () => {
    const s = slope();
    stepRound(s, { 0: { throw: { yaw: Math.PI / 2, pitch: -0.55, power: 1 } } });
    const from = s.figures[0]!.x;
    let far = 0;
    for (let i = 0; i < 80 && s.balls.length > 0; i += 1) {
      far = s.balls[0]!.x - from;
      stepRound(s, {});
    }
    expect(far).toBeGreaterThan(12);
  });

  it('steiler als die Grenze wirft niemand, auch nicht mit unsinnigen Werten', () => {
    const f = slope().figures[0]!;
    const steepest = launchFrom(f, f, { yaw: 0, pitch: T.THROW_PITCH_MIN, power: 1 })!;
    expect(launchFrom(f, f, { yaw: 0, pitch: -3, power: 1 })).toEqual(steepest);
    expect(Math.atan2(steepest.vy, -steepest.vz)).toBeCloseTo(T.THROW_PITCH_MIN);
    expect(steepest.y).toBeCloseTo(f.y + T.HAND_HEIGHT + LIFT);
  });

  it('ein Bot oben am Hang wirft nach unten und trifft', () => {
    const s = slope(12, 10, 'schwer');
    const bot = createBots(s).find((b) => b.id === 0)!;
    const below = { x: s.figures[1]!.x, y: s.figures[1]!.y, z: 0 };
    let lowest = 0;
    for (let i = 0; i < 120 * T.TICK_HZ && s.figures[0]!.hits === 0; i += 1) {
      // Beide bleiben stehen (am Steilhang rutscht man sonst weg), damit der Höhenunterschied bleibt.
      const input = botInputs(s, [bot])[0] ?? {};
      s.figures[0]!.balls = 12;
      Object.assign(s.figures[1]!, below);
      lowest = Math.min(lowest, input.throw?.pitch ?? 0);
      stepRound(s, { 0: { ...(input.throw ? { throw: input.throw } : {}), ...(input.look !== undefined ? { look: input.look } : {}) } });
    }
    expect(lowest).toBeLessThan(-0.4);
    expect(s.figures[0]!.hits).toBe(1);
  });

  it.each(['uracher-kessel', 'lichtenstein'])('auf der Karte „%s“ trifft man in der Testlage „bergab“ von der Kante hinunter', (id) => {
    const s = createRound({ seed: 'kante', squadSize: 1, slots: 16, map: mapById(id)! });
    stage(s, 0, 'bergab');
    const me = s.figures[0]!;
    const foe = s.figures.find((f) => f.id !== 0 && Math.hypot(f.x - me.x, f.z - me.z) < 25)!;
    expect(me.y - foe.y).toBeGreaterThan(8);
    const save = JSON.stringify(s.figures);
    const yaw = Math.atan2(foe.x - me.x, -(foe.z - me.z));
    const good = Array.from({ length: 60 }, (_, i) => -1 + i / 50).filter((pitch) => {
      s.figures = JSON.parse(save) as typeof s.figures;
      s.balls = [];
      stepRound(s, { 0: { throw: { yaw, pitch, power: 1 } } });
      for (let i = 0; i < 80 && s.balls.length > 0; i += 1) stepRound(s, {});
      return s.figures[0]!.hits > 0;
    });
    expect(good.length).toBeGreaterThan(0);
    expect(Math.max(...good)).toBeLessThan(-0.4);
  });
});

describe('Schneegestöber: nach unten zielen mit jeder Eingabe', () => {
  it('Maus, Finger und Stick: ganz nach unten geschaut erreicht der Wurf die tiefste Steigung', () => {
    const c = new Controller({ view: null } as unknown as ClientStore);
    c.pitch = LOOK_DOWN;
    expect(c.aimPitch()).toBeCloseTo(T.THROW_PITCH_MIN);
    c.pitch = 0;
    expect(c.aimPitch()).toBeCloseTo(0.18);
    c.pitch = -0.6;
    expect(c.aimPitch()).toBeCloseTo(-0.42);
  });

  it('Brille: Schwung und Strahl nach unten', () => {
    expect(throwFromSwing([0, -3, -3], 0)!.pitch).toBeCloseTo(-Math.PI / 4);
    expect(throwFromSwing([0, -5, -0.5], 0)!.pitch).toBe(T.THROW_PITCH_MIN);
    // Wer geradeaus wirft und die Hand dabei leicht fallen lässt, wirft weiter waagerecht; danach ohne Sprung nach unten.
    expect(throwFromSwing([0, -0.5, -5], 0)!.pitch).toBeCloseTo(0);
    let last = 0;
    for (let a = 0; a <= 1.4; a += 0.01) {
      const { pitch } = throwFromSwing([0, -5 * Math.sin(a), -5 * Math.cos(a)], 0)!;
      expect(pitch).toBeLessThanOrEqual(last + 1e-9);
      expect(last - pitch).toBeLessThan(0.02);
      last = pitch;
    }
    const down = throwFromRay([0, T.HAND_HEIGHT, 0], [0, -1, -1], [0, 0, 0])!;
    expect(down.pitch).toBeCloseTo(-Math.PI / 4 + 0.12);
    expect(throwFromRay([0, T.HAND_HEIGHT, 0], [0, -1, 0], [0, 0, 0])!.pitch).toBe(T.THROW_PITCH_MIN);
  });

  it('Netz: Die Leitung nimmt Würfe nach unten an und begrenzt Unsinn', () => {
    const at = (pitch: number, power = 1) => sanitizeOneShot({ throw: { yaw: 1, pitch, power } }).throw;
    expect(at(-0.7)).toEqual({ yaw: 1, pitch: -0.7, power: 1 });
    expect(at(-1.5)!.pitch).toBe(T.THROW_PITCH_MIN);
    expect(at(9, 40)).toEqual({ yaw: 1, pitch: T.THROW_PITCH_MAX, power: 1 });
    expect(at(-Infinity)).toBeUndefined();
    expect(at(NaN)).toBeUndefined();
  });
});
